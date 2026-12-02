// Deferred by user request. Only isolated profiles/public synthetic skill files are used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startDesktopHost } from './desktop-host.mjs';

test('skill management is project scoped and exposes no arbitrary source-reading or shell endpoint',async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'muma-extensions-'))),profileDir=join(root,'profile'),source=join(root,'fixture');await mkdir(source);await mkdir(profileDir,{mode:0o700});
 await writeFile(join(source,'SKILL.md'),'---\nname: ui-fixture\ndescription: Public fixture skill.\n---\nRead actual results.\n');
 const host=await startDesktopHost({profileDir});t.after(async()=>{await host.close();await rm(root,{recursive:true,force:true});});let n=0;
 const call=(method,params={})=>host.call({version:1,id:'e-'+(++n),method,params});
 const catalog=call('projects.list').result;assert.equal(catalog.desktopSkills,true);assert.equal(catalog.computerUsePlugin,true);
 const projectId=catalog.projects[0].id,other=catalog.projects[1].id;
 const request=async p=>{const reply=await call('models.manage',p);assert.equal(reply.ok,true);return reply.result;};
 const saved=await request({action:'skills-install',projectId,scope:'project',source,ref:'',subdirectory:''});assert.equal(saved.skills.length,1);
 assert.equal((await request({action:'skills-list',projectId:other})).skills.length,0);
 assert.ok((await request({action:'skills-remove',projectId:other,id:saved.skills[0].id})).extensionError);
 assert.ok((await request({action:'skills-list',projectId,path:'/private'})).extensionError);
 const status=await request({action:'computer-status'});assert.equal(status.computer.enabled,false);assert.equal(status.computer.available,false);
 assert.ok((await request({action:'computer-enable',enabled:true})).extensionError);
});
