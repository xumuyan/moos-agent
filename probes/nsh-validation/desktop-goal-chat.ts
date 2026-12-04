import type { TeamGoal } from './desktop-contract';
import type { TurnRow } from './desktop-theme';
export function goalSummaryInChat(rows: TurnRow[], text: string) {
  const publicRows = rows.filter(row => row.role === 'PI 公开文本' || row.role === '目标状态');
  return publicRows.some(row => row.body.includes(text)) || publicRows.map(row => row.body).join('').includes(text);
}
// Read-only projection of an already public, persisted goal summary. No invented answer,
// history rewrite or new model request. Stable key prevents appending on every poll.
export function appendGoalChatSummary(rows: TurnRow[], goal?: TeamGoal): TurnRow[] {
  const text = goal?.lastGap;
  if (!goal || !text?.trim() || !['waiting', 'blocked'].includes(goal.status) || goalSummaryInChat(rows, text)) return rows;
  return [...rows, { role: 'PI 公开文本', body: text, presentation: 'progress', phase: 'checking', round: goal.round,
    key: `goal-summary:${goal.id}:${goal.taskId}:${goal.round}` }];
}
