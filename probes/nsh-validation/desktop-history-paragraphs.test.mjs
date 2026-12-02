import test from 'node:test';
import assert from 'node:assert/strict';
import { eventRows, historyParagraphs } from './desktop-session-controller.ts';
const text=(body,sequence,extra={})=>({role:'PI 公开文本',body,sequence,phase:'working',round:2,...extra});
test('history joins streamed characters losslessly and keeps their source event range',()=>{
 const source=[text('尚',71459),text('未',71461),text('提交',71463),text('、',71465),text('推',71467),text('送',71469),text('或',71471),text('安装',71473),text('。\n',71475)];
 const before=structuredClone(source),rows=historyParagraphs(source);
 assert.equal(rows.length,1);assert.equal(rows[0].body,'尚未提交、推送或安装。\n');assert.equal(rows[0].firstSequence,71459);assert.equal(rows[0].sequence,71475);assert.deepEqual(source,before);
 assert.equal(historyParagraphs([...source,text('继续',71477)])[0].key,rows[0].key);
});
test('tools, state, round and phase boundaries never merge distinct messages',()=>{
 const source=[text('读完',1),{role:'工具',body:'tool_start · bash',sequence:2,toolCallId:'a',commandPreview:'git status'},text('继续',3),text('独立验收',4,{phase:'checking'}),text('下一轮',5,{round:3}),{role:'状态',body:'succeeded',sequence:6},text('总结',7)];
 const rows=historyParagraphs(source);assert.equal(rows.length,7);assert.equal(rows[1].commandPreview,'git status');assert.equal(rows[5].body,'succeeded');
});
test('display grouping never changes the durable cursor or mixes independent pages',()=>{
 const events=[{sequence:2001,type:'text_delta',payload:{delta:'上一页结尾',truncated:false,phase:'working',round:1}},{sequence:2003,type:'text_delta',payload:{delta:'。',truncated:false,phase:'working',round:1}}];
 const parsed=eventRows(events,2000,true),rows=historyParagraphs(parsed.rows);assert.equal(parsed.sequence,2003);assert.equal(rows[0].body,'上一页结尾。');
 const next=historyParagraphs(eventRows([{...events[0],sequence:2005,payload:{...events[0].payload,delta:'下一页'}}],2003,true).rows);assert.equal(next[0].body,'下一页');assert.equal(next[0].firstSequence,2005);
});
