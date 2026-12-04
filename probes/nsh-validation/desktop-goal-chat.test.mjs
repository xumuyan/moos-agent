import test from 'node:test';
import assert from 'node:assert/strict';
import { appendGoalChatSummary, goalSummaryInChat } from './desktop-goal-chat.ts';
test('waiting goal summary uses normal chat Markdown with one stable row across repeated projections',()=>{
 const goal={id:'a',taskId:'t',round:3,status:'waiting',lastGap:'# 审核\n\n**尚未完成**。'};
 const rows=appendGoalChatSummary([],goal);assert.equal(rows.length,1);assert.equal(rows[0].body,goal.lastGap);
 assert.equal(rows[0].role,'PI 公开文本');assert.equal(rows[0].presentation,'progress');
 assert.equal(appendGoalChatSummary(rows,goal),rows);assert.equal(appendGoalChatSummary([],goal)[0].key,rows[0].key);
 assert.equal(appendGoalChatSummary([], {...goal,status:'running'}).length,0);
});
test('already streamed or historical public text is never duplicated; user and tool text cannot hide the summary',()=>{
 const goal={id:'a',taskId:'t',round:3,status:'blocked',lastGap:'真实审核😀'};
 const chunks=[{role:'PI 公开文本',body:'真实'},{role:'PI 公开文本',body:'审核😀'}];
 assert.equal(appendGoalChatSummary(chunks,goal),chunks);
 assert.equal(goalSummaryInChat([{role:'你',body:goal.lastGap},{role:'工具',body:goal.lastGap}],goal.lastGap),false);
 assert.equal(appendGoalChatSummary([{role:'你',body:goal.lastGap}],goal).length,2);
});
