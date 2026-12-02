import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMessageRows, presentTurns, toolCard } from './desktop-theme.ts';
test('presentation rows preserve height identity through polls but update mutated stream text', () => {
  const snapshot = createMessageRows(), rows = [{ role: '你', body: 'hello' }, { role: 'PI', body: 'chunk' }];
  const a = snapshot('p/s', rows);
  assert.notEqual(a[1], rows[1]);
  assert.equal(snapshot('p/s', rows), a);
  rows[1].body += ' two';
  const b = snapshot('p/s', rows);
  assert.notEqual(b, a); assert.equal(b[0], a[0]); assert.notEqual(b[1], a[1]);
  assert.equal(a[1].body, 'chunk'); assert.equal(b[1].body, 'chunk two');
  rows.push({ role: '工具', body: 'tool_end' });
  const c = snapshot('p/s', rows); assert.equal(c[1], b[1]); assert.equal(c.length, 3);
  assert.equal(snapshot('p/s', rows), c);
});
test('presentation row identity never crosses project/session or truncation boundaries', () => {
  const snapshot = createMessageRows(), row = { role: 'PI', body: 'same' };
  const a = snapshot('one', [row]), b = snapshot('two', [row]);
  assert.notEqual(a, b); assert.notEqual(a[0], b[0]);
  assert.deepEqual(snapshot('two', []), []);
  assert.notEqual(snapshot('two', [row])[0], b[0]);
});

test('tool cards project public phase without treating Markdown as a tool event', () => {
  for (const dark of [false, true]) {
    const cases = [
      ['tool_start · read', 'start', '读取 · 开始'],
      ['tool_end · read · 错误', 'error', '读取 · 失败'],
      ['tool_end · write', 'end', '写入 · 完成'],
    ];
    for (const [body, phase, label] of cases) {
      const card = toolCard('工具', body, dark);
      assert.equal(card.phase, phase);
      assert.equal(card.label, label);
      for (const role of ['你', 'PI 公开文本', '状态']) assert.equal(toolCard(role, body, dark), null);
    }
    for (const body of ['tool_start · read · 错误', 'tool_end · read\n', 'tool_end · __proto__', 'tool_end · read · extra']) {
      assert.equal(toolCard('工具', body, dark), null);
    }
    for (const name of ['read', 'write', 'edit', 'bash', 'grep', 'find', 'ls', 'other']) {
      assert.equal(toolCard('工具', `tool_start · ${name}`, dark).name, name);
    }
  }
});

test('presentation separates progress from adjacent tools and keeps changed files last', () => {
 const rows=[{role:'你',body:'处理'}, {role:'PI 公开文本',body:'先查看。'}, {role:'工具',body:'tool_start · read',toolCallId:'r'}, {role:'工具',body:'tool_end · read',toolCallId:'r'}, {role:'PI 公开文本',body:'完成'}, {role:'状态',body:'succeeded'}];
 const changed=new Map([[0,{files:[{path:'a.txt',summary:'修改'}],limited:false}]]);
 const view=presentTurns(rows,{live:false,stopping:false,error:''},changed);
 assert.deepEqual(view.map(r=>r.role),['你','PI 公开文本','执行过程','PI 公开文本','运行状态','工作区变化']);
 assert.equal(JSON.parse(view[2].body).count,1);assert.equal(view[1].body,'先查看。');assert.equal(view[3].presentation,'answer');assert.equal(view.at(-1).changes.files[0].path,'a.txt');
});
test('one stable status key follows queue, running, stopping, terminal and history prepends', () => {
 const rows=[{role:'你',body:'处理'},{role:'状态',body:'queued'}];
 const view=(finish,items=rows)=>presentTurns(items,{error:'',...finish},new Map()).find(r=>r.role==='运行状态');
 const queued=view({live:true,stopping:false,state:'queued'}), stopping=view({live:true,stopping:true,state:'running'}), terminal=view({live:false,stopping:false,state:'cancelled'},[...rows,{role:'状态',body:'cancelled'}]);
 assert.equal(JSON.parse(queued.body).label,'等待执行');assert.equal(JSON.parse(stopping.body).label,'正在停止');assert.equal(JSON.parse(terminal.body).label,'已停止');
 assert.equal(queued.key,stopping.key);assert.equal(queued.key,terminal.key);
 const snapshot=createMessageRows(),a=snapshot('s',[terminal]),b=snapshot('s',[{role:'你',body:'旧消息',key:'old'},terminal]);assert.equal(b[1],a[0]);
});
test('goal public progress and tool output remain complete and inspectable', () => {
 const long='实际公开进展'.repeat(100);
 const view=presentTurns([{role:'你',body:'目标'}, {role:'PI 公开文本',body:long,phase:'working'}, {role:'工具',body:'tool_end · bash',outputPreview:'实际输出',phase:'working'},{role:'PI 公开文本',body:'核验中',phase:'checking'}],{live:true,stopping:false,state:'running',error:''},new Map());
 assert.equal(view[1].body,long);assert.equal(JSON.parse(view.find(r=>r.role==='执行过程').body).operations[0].outputPreview,'实际输出');
 assert.equal(JSON.parse(view.at(-1).body).label,'正在独立验收');
});
