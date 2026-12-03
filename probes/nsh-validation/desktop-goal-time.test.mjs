import test from 'node:test';
import assert from 'node:assert/strict';
import { goalElapsed, goalTimeLabel } from './desktop-goal-time.ts';
import { desktopGoalView } from './desktop-team-goal.mjs';
test('goal time counts only active intervals, formats Chinese hours and freezes terminal values',()=>{
 const active={elapsedMs:74000,runningSince:1000};
 assert.equal(goalElapsed(active,3000),76000);assert.equal(goalElapsed(active,0),74000);
 assert.equal(goalTimeLabel(active,3000),'已用时 1 分 16 秒');
 assert.equal(goalTimeLabel({elapsedMs:3602000},9e12),'已用时 1 小时 0 分 2 秒');
 assert.equal(goalTimeLabel({elapsedMs:0},0),'已用时 0 秒');
 assert.equal(goalTimeLabel({elapsedMs:74000,partial:true},100),'已记录用时 1 分 14 秒');
 assert.equal(goalElapsed({elapsedMs:-1},0),null);assert.equal(goalElapsed({elapsedMs:0,runningSince:NaN},0),null);
});
test('Host projection carries a stable running anchor and accumulates only the resumed execution segment',()=>{
 const goal={taskId:'task',elapsedBaseMs:74000};let status='running';
 const store={getTask:()=>({id:'task',status}),taskExecutionWindow:()=>({start:status==='queued'?undefined:'2026-12-03T00:00:00Z',end:status==='running'?undefined:'2026-12-03T00:00:02Z'})};
 const active=desktopGoalView(store,goal).timing;assert.equal(active.elapsedMs,74000);assert.equal(active.runningSince,Date.parse('2026-12-03T00:00:00Z'));
 assert.deepEqual(desktopGoalView(store,goal).timing,active);
 status='cancelled';assert.deepEqual(desktopGoalView(store,goal).timing,{elapsedMs:76000});
 status='queued';assert.deepEqual(desktopGoalView(store,goal).timing,{elapsedMs:74000});
 assert.equal(desktopGoalView(store,{taskId:'legacy'}).timing.partial,true);
});
