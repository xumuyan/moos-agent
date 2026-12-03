import type { TeamGoal } from './desktop-contract';
export type GoalTiming = NonNullable<TeamGoal['timing']>;
export function goalElapsed(timing: GoalTiming, now: number) {
  if (!Number.isSafeInteger(timing.elapsedMs) || timing.elapsedMs < 0) return null;
  if (timing.runningSince !== undefined && (!Number.isSafeInteger(timing.runningSince) || timing.runningSince < 0 || !Number.isFinite(now))) return null;
  return timing.elapsedMs + (timing.runningSince === undefined ? 0 : Math.max(0, now - timing.runningSince));
}
export function goalTimeLabel(timing: GoalTiming, now: number) {
  const elapsed = goalElapsed(timing, now);
  if (elapsed === null) return '用时暂不可用';
  const seconds = Math.floor(elapsed / 1000), minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60);
  return `${timing.partial ? '已记录用时' : '已用时'} ${hours ? `${hours} 小时 ` : ''}${minutes ? `${minutes % 60} 分 ` : ''}${seconds % 60} 秒`;
}
