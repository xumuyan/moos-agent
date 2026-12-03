import { cleanup, effect, signal, Text } from 'nsh';
import type { TeamGoal } from './desktop-contract';
import { goalTimeLabel } from './desktop-goal-time';
import { desktopTheme as t } from './desktop-theme';
// A local one-second label update. No Host request or main transcript invalidation.
export function DesktopGoalTime(props: { goal: TeamGoal; color: string }) {
  const now = signal(Date.now());
  effect(() => {
    if (props.goal.status !== 'running' || props.goal.timing?.runningSince === undefined) return;
    now.set(Date.now());
    const timer = setInterval(() => now.set(Date.now()), 1000);
    cleanup(() => clearInterval(timer));
  });
  return <Text testID="team-goal-elapsed" style={{ fontFamily: t.fontFamily, color: props.color, fontSize: 12 }}>
    {props.goal.timing ? goalTimeLabel(props.goal.timing, now()) : '用时暂不可用'}
  </Text>;
}
