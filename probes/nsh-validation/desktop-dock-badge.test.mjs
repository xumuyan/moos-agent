import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {dockBadgeSync} from './desktop-dock-badge.ts';
const flush=()=>delay(0), run=promisify(execFile);
test('badge writes serialize and coalesce so delayed old counts never overwrite the newest clear',async()=>{
 const writes=[],reports=[];let release;
 const badge=dockBadgeSync(async n=>{writes.push(n);if(writes.length===1)await new Promise(r=>release=r);return n},v=>reports.push(v));
 badge.sync(2);badge.sync(1);badge.sync(0);assert.deepEqual(writes,[2]);release();await flush();assert.deepEqual(writes,[2,0]);assert.equal(reports.at(-1),false);
 badge.sync(0);await flush();assert.equal(writes.length,2);badge.sync(0,true);await flush();assert.deepEqual(writes,[2,0,0]);badge.dispose();
});
test('readback mismatch is reported, explicit retry can restore the same count and disposal prevents late reports',async()=>{
 let broken=true,calls=0;const reports=[];
 const badge=dockBadgeSync(async n=>{calls++;return broken?0:n},v=>reports.push(v));
 badge.sync(2);await flush();assert.deepEqual(reports,[true]);await flush();assert.equal(calls,1);
 broken=false;badge.sync(2,true);await flush();assert.deepEqual(reports,[true,false]);
 badge.dispose();badge.sync(1,true);await flush();assert.equal(calls,2);
});
test('invalid counts never reach native code and rejection is reported without an infinite retry',async()=>{
 let calls=0;const reports=[];const badge=dockBadgeSync(async()=>{calls++;throw Error('closed')},v=>reports.push(v));
 for(const count of [-1,0.5,10000,NaN,Infinity])badge.sync(count);assert.equal(calls,0);
 badge.sync(0);await flush();assert.equal(calls,1);assert.deepEqual(reports,[true]);badge.dispose();
});
test('actual AppKit dockTile writes and readback use the production Swift handler without starting a model Host',{skip:process.platform!=='darwin',timeout:90000},async()=>{
 const dir=await mkdtemp('/private/tmp/n01-dock-badge-');
 try{
  const app=join(dir,'BadgeCheck.app'),mac=join(app,'Contents/MacOS');await import('node:fs/promises').then(fs=>fs.mkdir(mac,{recursive:true}));
  await writeFile(join(app,'Contents/Info.plist'),'<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>dev.muma.check.dock-badge</string><key>CFBundleExecutable</key><string>BadgeCheck</string><key>CFBundleName</key><string>BadgeCheck</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>');
  const binary=join(mac,'BadgeCheck');
  await run('/usr/bin/xcrun',['swiftc','-swift-version','5','-Osize','-D','N01_APPKIT_CHAT','-parse-as-library','-framework','AppKit',resolve('probes/nsh-validation/DesktopPipe.swift'),resolve('probes/nsh-validation/appkit-hostcheck/AppKitPipe.swift'),resolve('probes/nsh-validation/appkit-hostcheck/DockBadgeCheck.swift'),'-o',binary],{timeout:60000});
  const result=await run(binary,[],{timeout:15000});const record=JSON.parse(result.stdout.trim());assert.equal(record.passed,true);assert.equal(record.checks,10);assert.deepEqual(record.nativeDockTileCounts,[2,1,0]);assert.equal(record.hostStarted,false);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('a stale failure proceeds to the latest count and disposed in-flight replies do not update UI state',async()=>{
 const writes=[],reports=[];let reject;
 const badge=dockBadgeSync(async n=>{writes.push(n);if(writes.length===1)await new Promise((_,r)=>reject=r);return n},v=>reports.push(v));
 badge.sync(2);badge.sync(0);reject(Error('old failure'));await flush();assert.deepEqual(writes,[2,0]);assert.deepEqual(reports,[false]);
 let resolve;const disposedReports=[];const other=dockBadgeSync(n=>new Promise(r=>resolve=()=>r(n)),v=>disposedReports.push(v));
 other.sync(2);other.dispose();resolve();await flush();assert.deepEqual(disposedReports,[]);badge.dispose();
});
