import test from 'node:test';
import assert from 'node:assert/strict';
import { presentTurns, createMessageRows } from './desktop-theme.ts';
const user = { role: '你', body: '修复问题', key: 'task:user' };
const text = (body, n, extra = {}) => ({ role: 'PI 公开文本', body, sequence: n, key: `task:${n}`, ...extra });
const tool = (kind, id, name, n, extra = {}) => ({ role: '工具', body: `${kind} · ${name}`, toolCallId: id, sequence: n, key: `task:${n}`, ...extra });
const show = (rows, state = 'running', extra = {}) => presentTurns([user, ...rows], { live: state === 'running', stopping: false, error: '', state, ...extra }, new Map());
const status = view => JSON.parse(view.findLast(row => row.role === '运行状态').body);
const group = view => JSON.parse(view.find(row => row.role === '执行过程').body);

test('public progress stays in chronological flow and is never shortened or hidden inside tools', () => {
 const long = '完整公开进展。'.repeat(100) + '\n```js\nrealCode()\n```';
 const rows = [text(long, 1), tool('tool_start','r','read',2), tool('tool_end','r','read',3), text('定位原因，开始修改',4),tool('tool_start','w','edit',5),tool('tool_end','w','edit',6),text('修复并验证完成',7)];
 const view = show(rows,'succeeded');
 assert.deepEqual(view.map(r=>r.role),['你','PI 公开文本','执行过程','PI 公开文本','执行过程','PI 公开文本','运行状态']);
 assert.equal(view[1].body,long); assert.equal(view[1].presentation,'progress');assert.equal(view[5].presentation,'answer');
 assert.equal(group(view).count,1);assert.equal(group(view).operations.length,1);
});
test('tool pairs keep full command/output and parallel same-name calls remain distinct', () => {
 const view = show([tool('tool_start','a','bash',1,{commandPreview:'printf "a"\nprintf "b"'}),tool('tool_start','b','bash',2,{commandPreview:'echo second'}),tool('tool_end','b','bash',3,{outputPreview:'second'}),tool('tool_end','a','bash',4,{outputPreview:'ab'})],'succeeded');
 const g=group(view);assert.equal(g.count,2);assert.equal(g.operations.length,2);
 assert.deepEqual(g.operations.map(x=>[x.id,x.state,x.commandPreview,x.outputPreview]),[['a','end','printf "a"\nprintf "b"','ab'],['b','end','echo second','second']]);
});
test('running command remains visible in the activity summary and disappears only when finished', () => {
 const view=show([tool('tool_start','a','bash',1,{commandPreview:'npm test'})]);
 assert.equal(group(view).activeCommand,'npm test');assert.equal(status(view).label,'正在运行命令');assert.equal(status(view).active,true);
 const done=show([tool('tool_start','a','bash',1),tool('tool_end','a','bash',2)],'succeeded');assert.equal(group(done).activeCommand,'');assert.equal(status(done).active,false);
});
test('streamed text retains its identity on completion and partial/stopped text is never a final answer', () => {
 const rows=[text('完整答复',1)];const cache=createMessageRows();const active=cache('s',show(rows));const finished=cache('s',show(rows,'succeeded'));
 assert.equal(active[1].key,finished[1].key);assert.notEqual(active[1],finished[1]);assert.equal(finished[1].presentation,'answer');
 assert.equal(show(rows,'cancelled')[1].presentation,'progress');assert.equal(status(show(rows,'cancelled')).label,'已停止');
});
test('loading, response, waiting, stopping, failure and interrupted states have distinct non-fabricated feedback', () => {
 assert.equal(status(show([])).label,'思考中…');assert.equal(status(show([],'queued',{live:true})).label,'等待执行');
 assert.equal(status(show([text('实际回复',1)])).label,'正在回复…');
 const waiting=show([{role:'目标状态',body:'服务限流，60 秒后重试',phase:'waiting',key:'notice'}]);
 assert.equal(status(waiting).label,'等待恢复');assert.equal(status(waiting).active,false);assert.equal(waiting[1].body,'服务限流，60 秒后重试');
 assert.equal(status(show([], 'running',{stopping:true})).label,'正在停止');assert.equal(status(show([], 'running',{stopping:true})).active,false);
 assert.equal(status(show([], 'failed',{error:'中文错误\n服务端原文：HTTP 429'})).error,'中文错误\n服务端原文：HTTP 429');
 assert.equal(status(show([], 'interrupted')).label,'已中断');
});
test('tool completion after a progress update updates its original position without adding duplicate actions', () => {
 const view=show([tool('tool_start','a','bash',1),text('命令仍在运行',2),tool('tool_end','a','bash',3,{outputPreview:'done'}),text('完成',4)],'succeeded');
 assert.equal(view.filter(r=>r.role==='执行过程').length,1);assert.equal(group(view).operations[0].outputPreview,'done');assert.equal(group(view).operations[0].state,'end');
});

test('failed and stopped operations are not marked successful when their owner drains', () => {
 const failed=show([tool('tool_start','a','bash',1,{commandPreview:'npm test'}),{...tool('tool_end','a','bash',2,{outputPreview:'test failed'}),body:'tool_end · bash · 错误'}],'failed',{error:'执行检查失败'});
 assert.equal(group(failed).state,'有操作失败');assert.equal(group(failed).operations[0].state,'error');
 const stopped=show([tool('tool_start','a','bash',1)],'cancelled');assert.equal(group(stopped).operations[0].state,'stopped');assert.equal(group(stopped).activeCommand,'');
});

test('authoritative terminal state stops loading and overrides older running events while records drain',()=>{
 for(const [state,label]of [['cancelled','已停止'],['interrupted','已中断'],['failed','执行失败'],['succeeded','已完成']]){
  const rows=show([tool('tool_start','a','bash',1),{role:'状态',body:'running'}],state,{live:true,stopping:true});
  assert.equal(status(rows).label,label);assert.equal(status(rows).active,false);
  assert.equal(status(rows).detail,'正在读取剩余执行记录…');
  assert.equal(group(rows).activeCommand,'');
 }
 assert.equal(status(show([],'cancelled')).detail,'');
 assert.equal(status(show([],'running',{stopping:true})).label,'正在停止');
});
