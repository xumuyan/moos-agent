import type { DesktopController } from './desktop-ui-controller';

type ControllerViewState = Pick<DesktopController,
  'projects' | 'sessions' | 'projectId' | 'sessionId' | 'loading' | 'error' | 'current' | 'conversations'>;

export function desktopViewRefresh() {
  let previous: unknown[] = [];
  return (controller: ControllerViewState) => {
    const current = controller.current;
    const next: unknown[] = [
      controller.projects, controller.sessions, controller.projectId, controller.sessionId,
      controller.loading, controller.error, current, current?.sequence, current?.rows.length,
    ];
    for (const conversation of controller.conversations.values()) {
      const { task, busy, stopping, drained, error } = conversation;
      next.push(conversation, task?.id, task?.status, task?.errorCode, busy, stopping, drained, error);
    }
    // The controller mutates conversations in place and replaces task objects on every poll.
    // Only the selected transcript and the status of each task affect the main view.
    const changed = next.length !== previous.length || next.some((value, index) => value !== previous[index]);
    previous = next;
    return changed;
  };
}
