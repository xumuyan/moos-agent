// Authored under the user's defer-tests instruction; execution/acceptance is pending.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { skillStore, githubSkillSource } from './skill-store.mjs';
import { workspaceTools } from './tool-policy.mjs';
async function fixture(t) {
 const root=await realpath(await mkdtemp(join(tmpdir(),'muma-skills-')));t.after(()=>rm(root,{recursive:true,force:true}));
 const a=join(root,'a'),b=join(root,'b'),source=join(root,'source'),managed=join(root,'managed');
 for(const dir of [a,b,source])await mkdir(dir);
 await writeFile(join(source,'SKILL.md'),'---\nname: sample-skill\ndescription: Read the local reference for this fixture.\n---\nRead references/detail.txt.\n');
 await mkdir(join(source,'references'));await writeFile(join(source,'references/detail.txt'),'skill-reference-content');
 return {root,a,b,source,managed,store:skillStore(managed)};
}
test('managed global/project skills prefer the project, survive reopening, and never modify the source',async t=>{
 const f=await fixture(t),original=await readFile(join(f.source,'SKILL.md'),'utf8');
 await f.store.install({cwd:f.a,scope:'global',source:f.source});await f.store.install({cwd:f.a,scope:'project',source:f.source});
 const rows=await f.store.list(f.a);assert.equal(rows.length,2);assert.equal(rows.find(s=>s.scope==='global').status,'shadowed');
 assert.equal((await f.store.list(f.b)).length,1);
 const acquired=await f.store.acquire(f.a);assert.equal(acquired.skills.length,1);assert.match(acquired.skills[0].filePath,/SKILL.md$/);
 const project=rows.find(s=>s.scope==='project');await assert.rejects(f.store.remove(f.a,project.id),/使用/);
 await f.store.toggle(f.a,project.id,false);assert.equal((await f.store.list(f.a)).find(s=>s.id===project.id).inUse,true);
 acquired.release();await f.store.remove(f.a,project.id);
 assert.equal((await skillStore(f.managed).list(f.a)).length,1);assert.equal(await readFile(join(f.source,'SKILL.md'),'utf8'),original);
});
test('skill read roots allow references while writes and unrelated external reads stay blocked',async t=>{
 const f=await fixture(t);await f.store.install({cwd:f.a,scope:'global',source:f.source});const lease=await f.store.acquire(f.a);t.after(()=>lease.release());
 const tools=workspaceTools(f.a,{getMode:()=> 'workspace-write',readRoots:lease.readRoots});
 const reference=join(lease.readRoots[0],'references/detail.txt');
 const result=await tools.find(t=>t.name==='read').execute('read',{path:reference});assert.ok(JSON.stringify(result).includes('skill-reference-content'));
 await assert.rejects(tools.find(t=>t.name==='write').execute('write',{path:reference,content:'changed'}),/只允许/);
 await assert.rejects(tools.find(t=>t.name==='read').execute('foreign',{path:join(f.source,'SKILL.md')}),/只允许/);
});
test('links, malformed skills and foreign project removal cannot publish a partial install',async t=>{
 const f=await fixture(t);await symlink(join(f.root,'outside'),join(f.source,'linked'));
 await assert.rejects(f.store.install({cwd:f.a,scope:'project',source:f.source}),/链接|ENOENT/);assert.deepEqual(await f.store.list(f.a),[]);
 await rm(join(f.source,'linked'));const [entry]=await f.store.install({cwd:f.a,scope:'project',source:f.source});
 await assert.rejects(f.store.remove(f.b,entry.id),/项目/);
 await writeFile(join(f.managed,'index.json'),'broken');await assert.rejects(f.store.list(f.a),/损坏/);
});
test('GitHub source accepts explicit ref/subdirectory and rejects credentials, traversal and other hosts',()=>{
 assert.deepEqual(githubSkillSource('https://github.com/example/skills/tree/main/pdf'),{url:'https://github.com/example/skills.git',ref:'main',path:'pdf'});
 for(const url of ['https://user:token@github.com/a/b','https://elsewhere.invalid/a/b','file:///tmp/a'])assert.throws(()=>githubSkillSource(url));
 assert.throws(()=>githubSkillSource('https://github.com/a/b','main','../outside'));
});
