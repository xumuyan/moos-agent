// Source-level fake-native integration. Real background AX and TCC acceptance remains required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createComputerTools, stopComputerTools } from './computer-tools.mjs';
import { createDesktopQueue } from './desktop-queue.mjs';

test('background observation/action consumes authority, holds the shared queue and never exposes foreground tools',async t=>{
 const root=await mkdtemp(join(tmpdir(),'muma-background-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const helper=join(root,'helper');await writeFile(helper,'fixture');const calls=[];let n=0,closed=false;
 const client={get closed(){return closed;},close:async()=>{closed=true;},call:async(method,p)=>{
  calls.push(method);
  if(method==='observe'){await writeFile(p.output,Buffer.from('89504e470d0a1a0a','hex'));return{snapshotId:'snapshot-'+(++n),bundleId:p.bundleId,pid:12,windowId:2,controls:[{ref:'e1'}],imageWidth:1,imageHeight:1};}
  return {performed:true};
 }};
 const queue=createDesktopQueue(),tools=createComputerTools({helperPath:helper,dataDir:root,ownerId:'fixture',queue,clientFactory:()=>client});t.after(()=>tools.dispose());
 assert.ok(tools.every(t=>t.name.startsWith('desktop_background')));
 const observe=tools.find(t=>t.name==='desktop_backgroundobserve'),action=tools.find(t=>t.name==='desktop_backgroundact'),end=tools.find(t=>t.name==='desktop_backgroundend');
 const initial=await observe.execute('o',{bundleId:'local.fixture'}),token=JSON.parse(initial.content[0].text);
 assert.equal(queue.status().locked,true);
 const input={transactionId:token.transactionId,observationId:token.observationId,ref:'e1',operation:'press'};
 await action.execute('a',input);await assert.rejects(action.execute('replay',input),/观察/);
 const next=JSON.parse((await observe.execute('again',{bundleId:'local.fixture',transactionId:token.transactionId})).content[0].text);
 await end.execute('end',{transactionId:token.transactionId,observationId:next.observationId,action:'verify'});
 assert.equal(queue.status().locked,false);assert.equal(calls.filter(c=>c==='action').length,1);assert.ok(!calls.includes('activate'));
});
test('disabling a plugin closes only its own registered background services',async t=>{
 const root=await mkdtemp(join(tmpdir(),'muma-background-stop-'));t.after(()=>rm(root,{recursive:true,force:true}));const helper=join(root,'helper');await writeFile(helper,'fixture');
 let closed=0;const tools=createComputerTools({helperPath:helper,dataDir:root,ownerId:'fixture',clientFactory:()=>({close:async()=>{closed++;},call:async()=>({apps:[]})})});
 await stopComputerTools(helper);assert.equal(closed,1);await assert.rejects(tools[0].execute('closed',{}),/停用/);
});
