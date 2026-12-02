import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { startDesktopHost } from './desktop-host.mjs';
import { eventRows } from './desktop-session-controller.ts';

test('ordinary desktop process reopens with full public commentary and paired tool identity, without replay', { timeout: 30000 }, async t => {
 const profileDir=await realpath(await mkdtemp(join(tmpdir(),'muma-flow-history-')));let runs=0;
 const run=async options=>{runs++;options.emit('text_delta',{delta:'先读取实际文件。'});options.emit('tool_start',{toolCallId:'read-a',toolName:'read',args:{path:'src/a.ts'}});options.emit('tool_end',{toolCallId:'read-a',toolName:'read',isError:false,result:{content:[{type:'text',text:'actual fixture content'}]}});options.emit('text_delta',{delta:'读取并检查完成。'});return {text:'实际最终答复'};};
 let host=await startDesktopHost({profileDir,run});t.after(async()=>{await host.close();await rm(profileDir,{recursive:true,force:true});});let n=0;
 const ok=(method,params={})=>{const r=host.call({version:1,id:'call-'+(++n),method,params});assert.equal(r.ok,true,JSON.stringify(r));return r.result;};
 const projectId=ok('projects.list').projects[0].id;const scope={projectId,sessionId:ok('sessions.list',{projectId}).sessions[0].id};
 const task=ok('tasks.submit',{...scope,text:'读取并检查',requestId:'flow-read'}).task;
 let page;const deadline=Date.now()+25000;do{await delay(10);page=ok('tasks.events',{...scope,taskId:task.id,cursor:null,limit:100});}while(!page.terminal&&Date.now()<deadline);
 assert.equal(page.task.status,'succeeded');await host.close();host=await startDesktopHost({profileDir,run});
 const history=ok('sessions.history',{...scope,before:null});assert.equal(history.messages.at(-1).taskId,task.id);
 page=ok('tasks.events',{...scope,taskId:task.id,cursor:null,limit:100});assert.equal(page.eventProtocol,'durable-v1');
 const rows=eventRows(page.events,0,true).rows;const tools=rows.filter(r=>r.role==='工具');assert.equal(tools.length,2);assert.equal(tools[0].toolCallId,tools[1].toolCallId);assert.equal(tools[0].commandPreview,'src/a.ts');assert.equal(tools[1].outputPreview,'actual fixture content');assert.equal(rows.filter(r=>r.role==='PI 公开文本').map(r=>r.body).join(''),'先读取实际文件。读取并检查完成。');assert.equal(runs,1);
 const other=ok('projects.list').projects[1].id;assert.equal(host.call({version:1,id:'foreign',method:'tasks.events',params:{projectId:other,sessionId:scope.sessionId,taskId:task.id,cursor:null,limit:100}}).error.code,'not_found');
});
