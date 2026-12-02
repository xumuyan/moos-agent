// Deferred execution: this tests the actual SDK against a loopback model, not a live provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { skillStore } from './skill-store.mjs';
import { runPiSdk } from './sdk-runtime.mjs';

test('actual PI loads a managed skill and can read its instructions within workspace permissions', {timeout:90000},async t=>{
 const root=await mkdtemp(join(tmpdir(),'muma-skill-sdk-')),cwd=join(root,'workspace'),source=join(root,'source'),dataDir=join(root,'data');
 for(const dir of [cwd,source])await mkdir(dir);
 await writeFile(join(source,'SKILL.md'),'---\nname: sdk-skill\ndescription: Use the unique fixture skill for this request.\n---\nThe fixture instruction is skill-reference-verified.\n');
 const manager=skillStore(join(dataDir,'skills'));await manager.install({cwd,scope:'global',source});
 const lease=await manager.acquire(cwd),filePath=lease.skills[0].filePath;lease.release();
 const controller=new AbortController();let calls=0;const events=[];
 const server=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw);assert.ok(JSON.stringify(input.messages).includes('sdk-skill'));
  const hasRead=input.messages.some(m=>m.role==='tool');calls++;
  const delta=hasRead?{content:'技能已读取并核对。'}:{tool_calls:[{index:0,id:'skill-read',type:'function',function:{name:'read',arguments:JSON.stringify({path:filePath})}}]};
  res.writeHead(200,{'content-type':'text/event-stream'});
  res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason:null}]})+'\n\n');
  res.write('data: '+JSON.stringify({id:'fixture',object:'chat.completion.chunk',choices:[{index:0,delta:{},finish_reason:hasRead?'stop':'tool_calls'}]})+'\n\n');res.end('data: [DONE]\n\n');
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const deadline=setTimeout(()=>controller.abort(),80000);
 t.after(async()=>{clearTimeout(deadline);controller.abort();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});});
 const result=await runPiSdk({task:{id:'skill-sdk',text:'使用sdk-skill技能并核对',timeoutMs:600000},project:{path:cwd},conversation:{id:'skill-sdk'},dataDir,
  provider:{id:'fixture',name:'Skill fixture',model:'fixture',api:'openai-completions',baseUrl:`http://127.0.0.1:${server.address().port}/v1`,contextWindow:64000,maxTokens:2048},apiKey:'local-public-fixture',signal:controller.signal,
  permissions:{getMode:()=> 'workspace-write'},emit:(type,payload)=>events.push({type,payload})});
 assert.match(result.text,/技能已读取/);assert.equal(calls,2);assert.ok(events.some(e=>e.type==='skill_status'&&e.payload.loaded.includes('sdk-skill')));
 assert.ok(events.some(e=>e.type==='tool_end'&&!e.payload.isError&&JSON.stringify(e.payload.result).includes('skill-reference-verified')));
 assert.equal((await manager.list(cwd))[0].inUse,false);
});
