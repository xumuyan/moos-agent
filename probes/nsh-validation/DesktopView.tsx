import { batch, cleanup, Clipboard, colorScheme, computed, createMotion, effect, host, Image, keymap, List, openUrl, Picker, platform, reduceMotion, Scroll, setColorScheme, signal, Storage, Text, View, windowSize, type Bounds, type InputRef, type ListRef, type ScrollEvent } from 'nsh';
import { currentWindow, isAvailable as desktopAvailable } from 'nsh/desktop';
import { Button, Dialog, Input, Menu, MenuItem, MenuSeparator, TextView, Tooltip } from 'nsh/base';
import { sessionAge, sessionPreviews, sessionPreviewStatus } from './desktop-session-preview';
import type { WorkspaceArchiveRequest, BackgroundTask, Calls, DesktopModelCatalog, ExecutionSettingsRequest, ImageSettingsRequest, ImportedSession, LocalAsset, ModelSettingsRequest, Project, Scope, Session, SessionAction, TaskRef, TeamGoal, TeamGoalAction, WorkspaceChanges } from './desktop-contract';
import { defaultChoice, modelCatalog, type ModelChoice } from './desktop-model-picker';
import { DesktopModelPicker } from './DesktopModelPicker';
import { DesktopComposerStatistics } from './DesktopComposerStatistics';
import { composerStatistics } from './desktop-composer-statistics';
import { copyImageBytes, DesktopChatAttachment, DesktopImportedHistory, type HistoryImage } from './DesktopImportedHistory';
import { DesktopPlugins } from './DesktopPlugins';
import type { SkillsRequest, ComputerRequest, ManagedSkill, ComputerPluginStatus } from './desktop-contract';
import { DesktopGoalEditor } from './DesktopGoalEditor';
import { DesktopGoalHistory } from './DesktopGoalHistory';
import { DesktopWorkspaceTools } from './DesktopWorkspaceTools';
import { defaultShortcuts, DesktopSettings, validShortcuts, type DesktopAppearance, type DesktopShortcuts } from './DesktopSettings';
import { DesktopTurnQueue } from './DesktopTurnQueue';
import { appendGoalChatSummary, goalSummaryInChat } from './desktop-goal-chat';
import { DesktopGoalTime } from './DesktopGoalTime';
import { dockBadgeSync } from './desktop-dock-badge';
import { editorDrafts } from './desktop-editor-drafts';
import { nextTurnReady, turnQueue, validTurnText } from './desktop-turn-queue';
import { DesktopController, isTerminal, type DesktopCall, type Conversation } from './desktop-session-controller';
import { desktopCall } from './desktop-ui-transport';
import { desktopViewRefresh } from './desktop-view-refresh';
import { desktopTheme as t, displayedTaskError, desktopLayout, styleLayout, composerAttachmentHeight, composerFrame, createMessageRows, presentTurns, toolCard, type TurnActivity, type TurnStatus } from './desktop-theme';
import { Art, NineSlice, Wallpaper, TopTrim, BottomTrim, SidebarCorners, artAvailable } from './desktop-theme-layers';
import { liveSidebar } from './desktop-live-sidebar';
import { sidebarTree as tree, projectTreeHeight, sessionCompletions, sessionTreeState } from './desktop-sidebar-tree';
import { sidebarFooter } from './desktop-sidebar-footer';
import { DesktopIcon } from './DesktopIcon';
import { controlFocus, controlHover, controlPressed, controlSurface } from './desktop-control-style';
import brandIcon from './assets/desktop/sidebar-icon.png';

const navigationRows = [
  { icon: 'plugins', label: '插件' }, { icon: 'background', label: '后台任务' }, { icon: 'more', label: '更多' },
] as const;
const activityRays = [
  { left: 5, top: 0, opacity: [1, .18, .42, .72, 1] },
  { left: 10, top: 5, opacity: [.72, 1, .18, .42, .72] },
  { left: 5, top: 10, opacity: [.42, .72, 1, .18, .42] },
  { left: 0, top: 5, opacity: [.18, .42, .72, 1, .18] },
];

function activityRayStyle(ray: typeof activityRays[number]) {
  return { position: 'absolute', left: ray.left, top: ray.top, width: 2, height: 2, borderRadius: 1, backgroundColor: '#e2bd6e' } as const;
}

function AnimatedActivityRays() {
  const motion = createMotion({ enter: { keyframes: { opacity: [0, 1] }, duration: 1000, easing: 'linear', iterations: 'infinite', frameRate: 12 } });
  cleanup(() => motion.stop());
  return <>{activityRays.map(ray => <View style={{ ...activityRayStyle(ray),
    opacity: motion.opacity.interpolate({ inputRange: [0, .25, .5, .75, 1], outputRange: ray.opacity }) }} />)}</>;
}

function SessionActivity(props: { id: string; animated: boolean; onLayout?: (e: { bounds: Bounds }) => void }) {
  return <View testID={`session-activity-${props.id}`} onLayout={props.onLayout} style={{ position: 'absolute',
    pointerEvents: 'none', left: tree.branchX - 2, top: tree.sessionHeight / 2 - 6, width: 12, height: 12 }}>
    <View style={{ position: 'absolute', left: 3, top: 3, width: 6, height: 6, borderRadius: 3,
      backgroundColor: '#1a356f', borderWidth: 1, borderColor: '#6887c2', boxShadow: '0 0 3px #e7c7809e' }}>
      <View style={{ position: 'absolute', left: 1, top: 0, width: 2, height: 2, borderRadius: 1, backgroundColor: '#e7efff' }} />
    </View>
    {props.animated ? <AnimatedActivityRays /> : activityRays.map(ray => <View style={{ ...activityRayStyle(ray), opacity: .6 }} />)}
  </View>;
}

// One native opacity animation for the current activity; no JS polling timer.
function TurnPulse(props: { color: string }) {
  if (reduceMotion()) return <View testID="turn-loading-static" style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: props.color }} />;
  const motion = createMotion({ enter: { keyframes: { opacity: [.35, 1, .35] }, duration: 1200, easing: 'linear', iterations: 'infinite', frameRate: 12 } });
  cleanup(() => motion.stop());
  return <View testID="turn-loading-animated" style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: props.color, opacity: motion.opacity }} />;
}

export type DesktopActions = { controller: DesktopController; type: (text: string) => void; send: () => void; stop: () => void; project: (id: string) => Promise<void>; session: (id: string) => void; create: () => Promise<void>; history: () => HistoryPage | null;
  attachImages: (files: File[]) => void; chooseModel: (choice: ModelChoice) => void; toggleGoal: () => void; resumeGoal: () => void; goal: () => TeamGoal | undefined };
type Attachment = { file: File; url: string; image: boolean };
const isImage = (mime: string) => ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(mime);
type HistoryPage = Calls['sessions.history']['result'];
const completionStorageKey = 'sidebar.session-completions.v1';
const teamGoalStatuses = { queued: '排队中', running: '进行中', paused: '已停止', blocked: '待处理', waiting: '等待恢复', completed: '已完成' };
const teamGoalPhases = { planning: '准备执行', working: '执行目标', checking: '独立验收', continuing: '补齐验收差距', verified: '验收通过', recovering: '正在恢复', waiting: '等待恢复' };
function goalSnapshot(value: unknown, scope: Scope, taskId?: string): TeamGoal | undefined {
  if (!value || typeof value !== 'object') return;
  const goal = value as TeamGoal;
  const id = (v: unknown) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
  if (!id(goal.id) || !id(goal.taskId) || (taskId && goal.taskId !== taskId) ||
      goal.projectId !== scope.projectId || goal.sessionId !== scope.sessionId ||
      typeof goal.objective !== 'string' || !goal.objective.trim() || goal.objective.length > 4096 ||
      !Number.isSafeInteger(goal.round) || goal.round < 0 ||
      !Number.isSafeInteger(goal.verifiedMembers) || goal.verifiedMembers < 0 || goal.verifiedMembers > 6 ||
      typeof goal.toolPreviewLimited !== 'boolean' ||
      !Object.hasOwn(teamGoalStatuses, goal.status) || !Object.hasOwn(teamGoalPhases, goal.phase)) return;
  return goal;
}

export function DesktopView(props: { ready?: (actions: DesktopActions) => void; call?: DesktopCall; persistentHistory?: boolean; chooseWorkspaceFolder?: () => Promise<Project | null>; onGeometry?: (name: string, bounds: Bounds) => void; onMessageScroll?: (event: ScrollEvent) => void; onDockBadge?: (count: number) => void } = {}) {
  const macWindow = platform.os === 'macos' && desktopAvailable ? currentWindow() : null;
  // Preserve the native window frame and controls, but extend artwork under them.
  macWindow?.set({ titleBar: { style: 'hidden', height: 32 } });
  const titleBar = () => macWindow?.titleBar();
  const titleBarHeight = () => titleBar()?.height ?? 0;
  const pendingDraft = signal<Scope | null>(null);
  const draftNonce = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  let draftNumber = 0;
  const revision = signal(0), draft = signal(''), right = signal(false), navigation = signal(true);
  const visibleImported = signal<ImportedSession[]>([]), selectedImported = signal<ImportedSession | null>(null);
  const migrated = signal(false);
  const backgroundAvailable = signal(false), backgroundOpen = signal(false);
  const backgroundRows = signal<BackgroundTask[]>([]), backgroundStatus = signal<'loading' | 'ready' | 'error'>('loading');
  const skillsAvailable = signal(false), computerAvailable = signal(false), pluginsOpen = signal(false);
  const managed = signal(false), sessionDetails = signal<Session[]>([]);
  const sessionError = signal(''), sessionPending = signal(false);
  const workspacePaths = signal(new Map<string, string>());
  const workspaceFolders = signal(false), workspaceChoice = signal(false), workspaceBusy = signal(false), workspaceError = signal('');
  const canChooseWorkspace = () => managed() && workspaceFolders() && !!props.chooseWorkspaceFolder;
  const validWorkspacePath = (path: unknown): path is string => typeof path === 'string' && path.startsWith('/') && path.length <= 4096 && !path.includes('\0');
  const rename = signal<string | null>(null), renameTitle = signal('');
  const archiveProject = signal(''), archivedSessions = signal<Session[]>([]), archivedImported = signal<ImportedSession[]>([]);
  const archiveLoading = signal(false), archiveError = signal('');
  let archiveRequest = 0;
  const sessionHover = signal(''), sessionMenu = signal('');
  const workspaceArchiveAvailable = signal(false), workspaceArchiveBusy = signal(false);
  const files = signal<Attachment[]>([]), attachmentError = signal(''), uploading = signal(false);
  const sentAssets = new WeakMap<Conversation['rows'][number], LocalAsset[]>();
  const changes = signal(new Map<string, { row: number; summary: WorkspaceChanges }>());
  const openGroups = signal(new Set<string>());
  let editorVersion = 0, nextImageBatch = 0;
  const editorDraftCache = editorDrafts<File, ModelChoice>();
  let editorKey = '';
  const newDraftKey = (projectId: string) => JSON.stringify([projectId, null]);
  let renameInput: InputRef | undefined;
  const settingsOpen = signal(false), appearance = signal<DesktopAppearance>('system');
  const shortcuts = signal<DesktopShortcuts>(defaultShortcuts), shortcutStatus = signal('');
  const shortcutStorage = 'desktop.shortcuts.v1';
  function saveShortcuts(value: DesktopShortcuts) {
    shortcuts.set(value); shortcutStatus.set('已保存');
    if (!props.call && platform.os === 'macos') void Storage.setItem(shortcutStorage, JSON.stringify(value)).catch(() => {});
  }
  const showCharacters = signal(true), showStatistics = signal(true);
  const changeAppearance = (next: DesktopAppearance) => {
    setColorScheme(next);
    appearance.set(next);
  };
  cleanup(() => { if (appearance() !== 'system') setColorScheme('system'); });
  const catalog = signal<DesktopModelCatalog | undefined>(undefined);
  const defaultModelLabel = () => {
    const directory = catalog();
    const model = directory?.options.find(model => model.id === directory.defaultId);
    const effort = model?.reasoning?.levels.find(level => level.id === model.reasoning?.defaultId)?.label ?? '关闭';
    return model ? `${model.label} · ${effort}` : undefined;
  };
  const choices = signal(new Map<string, ModelChoice>());
  const scopeKey = (scope: { projectId: string; sessionId: string }) => JSON.stringify([scope.projectId, scope.sessionId]);
  const modelChoice = (key: string) => {
    const directory = catalog();
    return choices().get(key) ?? (directory && defaultChoice(directory.options.find(m => m.id === directory.defaultId)!));
  };
  const submitting = new Set<string>(), cancelling = new Set<string>();
  const queue = turnQueue();
  const queueRevision = signal(0);
  const queueChanged = () => queueRevision.set(queueRevision() + 1);
  const editTurn = signal<{ id: number; text: string } | null>(null);
  const outboundChoices = new Map<string, { choice?: ModelChoice; teamGoal?: TeamGoalAction; imageBatch?: string; retryOf?: string; draft?: true }>();
  const goalHistory = signal<TaskRef | null>(null), goalEditor = signal<TeamGoal | null>(null);
  const goalAvailable = signal(false), goalSelected = signal(false), goalDetailsOpen = signal(false);
  const teamGoals = signal(new Map<string, TeamGoal>());
  const clearedGoalIds = new Map<string, string>();
  function rememberGoal(scope: Scope, value: unknown, taskId?: string) {
    const goal = goalSnapshot(value, scope, taskId);
    if (!goal) return;
    const key = scopeKey(scope), before = teamGoals().get(key);
    if (clearedGoalIds.get(key) === goal.id) return;
    if (before?.taskId === goal.taskId && before.round === goal.round && before.phase === goal.phase &&
        JSON.stringify(before.timing) === JSON.stringify(goal.timing) && before.status === goal.status && before.objective === goal.objective && before.revision === goal.revision && before.verifiedMembers === goal.verifiedMembers &&
        before.detailVersion === goal.detailVersion && before.toolPreviewLimited === goal.toolPreviewLimited && before.errorCode === goal.errorCode) return;
    teamGoals.set(new Map(teamGoals()).set(key, goal));
  }
  const completions = sessionCompletions();
  const unread = signal(completions.snapshot());
  const saveCompletions = props.persistentHistory === true && !props.call && platform.os === 'macos';
  const badgeFailed = signal(false);
  const badge = dockBadgeSync(async count => {
    const result = await (props.call ?? desktopCall)('app.badge', { count });
    if (result?.count === count) props.onDockBadge?.(count);
    return result?.count;
  }, badgeFailed.set);
  function syncCompletions(persist = true) {
    const previous = unread();
    const next = completions.snapshot();
    if (previous === next) return;
    unread.set(next);
    if (persist && saveCompletions) void Storage.setItem(completionStorageKey, JSON.stringify([...next])).catch(() => {});
    if (platform.os === 'macos' && previous.size !== next.size) {
      badge.sync(next.size);
    }
  }
  function viewCompletion(scope: Scope) {
    completions.view(scopeKey(scope));
    syncCompletions();
  }
  let disposed = false, pumpScheduled = false;
  const connectionLost = signal(false);
  const sendCall = props.call ?? desktopCall;
  const transport: DesktopCall = async (method, params) => {
    try { return await sendCall(method, params); }
    catch (error) {
      const known = ['invalid_request', 'unsupported_method', 'not_found', 'conflict', 'limit',
        'invalid_cursor', 'cursor_expired', 'closed', 'internal', 'invalid_response'];
      if (!(error instanceof Error) || !known.includes(error.message)) connectionLost.set(true);
      throw error;
    }
  };
  const previews = sessionPreviews();
  const statistics = composerStatistics();
  const taskFailures = signal(new Map<string, string>());
  const pendingCommands = new Map<Conversation, { cursor: string; rowCount: number; previews: { commandPreview?: string; name?: string }[] }>();
  const commandRows = new WeakMap<Conversation['rows'][number], { commandPreview?: string; name?: string }>();
  let preparedProject: { id: string; list: Calls['sessions.list']['result'] } | undefined;
  const call: DesktopCall = async (method, params) => {
    if (method === 'sessions.list' && preparedProject?.id === (params as { projectId: string }).projectId) {
      return preparedProject.list as Calls[typeof method]['result'];
    }
    const key = method === 'tasks.submit' ? scopeKey(params as { projectId: string; sessionId: string }) : '';
    const outbound = outboundChoices.get(key);
    const choice = key ? (outbound ? outbound.choice : modelChoice(key)) : undefined;
    const result = await transport(method, key && (choice || outbound)
      ? { ...params, ...choice, ...(outbound?.teamGoal && { teamGoal: outbound.teamGoal }),
        ...(outbound?.imageBatch && { imageBatch: outbound.imageBatch }),
        ...(outbound?.retryOf && { retryOf: outbound.retryOf }), ...(outbound?.draft && { draft: true }) } : params);
    if (!disposed && method === 'tasks.submit') {
      const { assets } = result as Calls['tasks.submit']['result'];
      const userRow = controller.conversations.get((params as Scope).sessionId)?.rows.findLast(row => row.role === '你');
      if (userRow && assets?.length) sentAssets.set(userRow, assets);
    }
    if (!disposed && method === 'tasks.submit' && outbound?.draft) {
      const scope = params as Scope;
      const { session, task } = result as Calls['tasks.submit']['result'];
      if (!session || session.id !== scope.sessionId || session.projectId !== scope.projectId ||
          typeof session.title !== 'string' || !session.title || session.title.length > 100 ||
          task?.sessionId !== scope.sessionId || task.projectId !== scope.projectId) throw Error('invalid_response');
      if (controller.projectId === scope.projectId && !controller.sessions.some(s => s.id === session.id)) {
        controller.sessions = [...controller.sessions, session];
        sessionDetails.set([...sessionDetails(), session]);
        previews.remember(scope.projectId, [session]);
      }
      if (pendingDraft()?.sessionId === scope.sessionId) { pendingDraft.set(null); editorKey = scopeKey(scope); }
    }
    if (!disposed && (method === 'sessions.list' || method === 'sessions.create')) {
      const { projectId } = params as { projectId: string };
      const data = result as { sessions?: unknown; session?: unknown; imported?: ImportedSession[] } | null;
      previews.remember(projectId, method === 'sessions.list' ? data?.sessions : [data?.session]);
      if (managed() && projectId === controller.projectId) {
        if (Array.isArray(data?.sessions)) {
          visibleImported.set(data.imported ?? []);
          sessionDetails.set(data.sessions);
        }
        else if (data?.session) sessionDetails.set([...sessionDetails(), data.session as Session]);
      }
    }
    if (method === 'tasks.events' && !disposed) {
      const ref = params as TaskRef;
      const failedTask = (result as { task?: { id: string; projectId: string; sessionId: string; status: string; errorMessage?: string } }).task;
      if (failedTask?.id === ref.taskId && failedTask.projectId === ref.projectId &&
          failedTask.sessionId === ref.sessionId && failedTask.status === 'failed' &&
          typeof failedTask.errorMessage === 'string' && failedTask.errorMessage.length <= 1500) {
        taskFailures.set(new Map(taskFailures()).set(ref.taskId, failedTask.errorMessage));
      }
      statistics.stage(ref, result);
      const page = result as Calls['tasks.events']['result'];
      const conversation = controller.conversations.get(ref.sessionId);
      if (conversation?.task?.id === ref.taskId && page.task?.id === ref.taskId &&
          page.task.projectId === ref.projectId && page.task.sessionId === ref.sessionId &&
          Array.isArray(page.events) && page.events.length <= 100) {
        const descriptions = page.events.filter(event => event?.type === 'tool_start' || event?.type === 'tool_end').map(event => {
          const command = event.type === 'tool_start' && event.payload?.toolName === 'bash' ? event.payload.commandPreview : undefined;
          return {
            commandPreview: typeof command === 'string' && command.length <= 328 && !/[\x00-\x1f\x7f]/.test(command) ? command : undefined,
            name: event.payload.toolName === 'generate_image' ? 'generate_image' :
              /^desktop_[a-z]+$/.test(event.payload.toolName) ? 'desktop' : undefined,
          };
        });
        if (descriptions.some(value => value.commandPreview || value.name)) pendingCommands.set(conversation, { cursor: page.cursor, rowCount: conversation.rows.length, previews: descriptions });
      }
      const id = scopeKey(params as Scope) + ':' + page.task?.id;
      if (page.terminal && !page.hasMore && page.workspaceChanges && !changes().has(id)) {
        const row = controller.conversations.get((params as Scope).sessionId)?.rows.findLastIndex(r => r.role === '你');
        if (row !== undefined && row >= 0) changes.set(new Map(changes()).set(id, { row, summary: page.workspaceChanges }));
      }
    }
    if (goalAvailable() && !disposed && (method === 'tasks.submit' || method === 'tasks.events')) {
      const taskId = method === 'tasks.events' ? (params as TaskRef).taskId : (result as Calls['tasks.submit']['result']).task?.id;
      rememberGoal(params as Scope, (result as { teamGoal?: unknown }).teamGoal, taskId);
    }
    // The original controller validates the stable core tool vocabulary.
    if (method === 'tasks.events') {
      const page = result as Calls['tasks.events']['result'];
      if (!Array.isArray(page?.events)) return result;
      return { ...page, events: page.events.map(event => {
        if ((event?.type === 'tool_start' || event?.type === 'tool_end') && event.payload &&
          (event.payload.toolName === 'generate_image' || /^desktop_[a-z]+$/.test(event.payload.toolName))) {
          return { ...event, payload: { ...event.payload, toolName: 'other' } };
        }
        return event;
      }) } as typeof result;
    }
    return result;
  };
  effect(() => {
    if (!backgroundOpen()) return;
    let closed = false;
    let poll: ReturnType<typeof setTimeout> | undefined;
    backgroundStatus.set('loading');
    backgroundRows.set([]);
    async function refreshBackground() {
      try {
        const result = await transport('sessions.manage', { action: 'backgroundTasks' });
        if (closed) return;
        if (!Array.isArray(result.background) || result.background.length > 32) throw Error('invalid_response');
        const prior = backgroundRows();
        if (prior.length !== result.background.length || result.background.some((row, index) =>
          row.id !== prior[index]?.id || row.status !== prior[index].status || row.sessionTitle !== prior[index].sessionTitle ||
          row.projectName !== prior[index].projectName)) backgroundRows.set(result.background);
        backgroundStatus.set('ready');
      } catch {
        if (!closed) backgroundStatus.set('error');
      } finally {
        if (!closed) poll = setTimeout(refreshBackground, 1500);
      }
    }
    void refreshBackground();
    return () => { closed = true; clearTimeout(poll); };
  });
  const viewChanged = desktopViewRefresh();
  const refresh = (onlyIfChanged = false) => {
    if (disposed || preparedProject) return;
    statistics.confirm(controller.conversations.values());
    for (const [conversation, page] of pendingCommands) {
      if (conversation.error) { pendingCommands.delete(conversation); continue; }
      // Tool rows are appended in wire order after the controller validates a page.
      if (conversation.cursor !== page.cursor) continue;
      pendingCommands.delete(conversation);
      const rows = conversation.rows.slice(page.rowCount).filter(row => row.role === '工具');
      if (rows.length !== page.previews.length) continue;
      rows.forEach((row, index) => {
        const preview = page.previews[index];
        if (preview.commandPreview || preview.name) commandRows.set(row, preview);
      });
    }
    if (!viewChanged(controller) && onlyIfChanged) return;
    batch(() => {
      if (managed()) {
        for (const conversation of controller.conversations.values()) {
          completions.observe(conversation);
        }
        syncCompletions();
      }
      revision.set(revision() + 1);
      syncHistory();
    });
    if (!pumpScheduled) {
      pumpScheduled = true;
      // Run outside controller emissions, then recheck selection, errors and drain.
      void Promise.resolve().then(() => { pumpScheduled = false; pumpQueue(false); });
    }
  };
  // The product controller follows durable cursors without an observation lifetime budget.
  let controller = new DesktopController(call, () => refresh(true), 250);
  function snapshot() { revision(); return controller; }
  const sessions = computed(() => snapshot().sessions);
  // Keep the native row/tooltip anchors stable across the per-task polling ticks.
  const selectedProject = computed(() => snapshot().projectId);
  const selectedSession = computed(() => snapshot().sessionId);
  const projects = computed(() => snapshot().projects);
  const historyPage = signal<HistoryPage | null>(null);
  const historyState = signal<'loading' | 'ready' | 'error'>('loading');
  const switchingSession = signal<'idle' | 'waiting' | 'slow'>('idle');
  const historyCache = new Map<string, HistoryPage>();
  let historyScope = '', historyRequest = 0, selectionRequest = 0;
  let selectionTimer: ReturnType<typeof setTimeout> | undefined;
  let messageList: ListRef | undefined;
  const followDistance = 48;
  const awayFromLatest = signal(false);
  function onMessageScroll(event: ScrollEvent) {
    const away = event.contentSize.height - event.size.height - Math.max(0, event.offset.y) > followDistance;
    if (away !== awayFromLatest()) awayFromLatest.set(away);
    props.onMessageScroll?.(event);
  }
  function goToLatest() {
    messageList?.scrollToEnd({ animated: false });
    awayFromLatest.set(false);
  }
  function cancelSessionSwitch() {
    selectionRequest++;
    if (selectionTimer !== undefined) clearTimeout(selectionTimer);
    selectionTimer = undefined;
    switchingSession.set('idle');
  }
  const selectedHistory = () => {
    const page = historyPage();
    return page && page.projectId === selectedProject() && page.sessionId === selectedSession() ? page : null;
  };
  const scrollScope = computed(() => !selectedImported() && selectedSession() &&
    (!props.persistentHistory || pendingDraft() || selectedHistory()) ? scopeKey({ projectId: selectedProject(), sessionId: selectedSession() }) : '');
  const messageLoading = signal('');
  async function expandSavedMessage(id: string) {
    const page = selectedHistory(), item = page?.messages.find(message => message.id === id);
    if (!page || !item?.truncated || messageLoading()) return;
    const { projectId, sessionId } = page;
    const key = scopeKey(page), offset = [...item.text].length;
    messageLoading.set(id);
    try {
      const { messageText } = await transport('sessions.manage', { action: 'messageText', projectId, sessionId, messageId: id, offset });
      if (disposed || pickerScope() !== key) return;
      if (!messageText || typeof messageText.text !== 'string' || typeof messageText.end !== 'boolean' ||
          messageText.next !== offset + [...messageText.text].length || (!messageText.text && !messageText.end)) throw Error('invalid_response');
      const current = selectedHistory();
      if (!current) return;
      const messages = current.messages.map(message => message.id === id && message.text === item.text ?
        { ...message, text: message.text + messageText.text, truncated: !messageText.end } : message);
      historyPage.set({ ...current, messages });
    } catch { if (!disposed && pickerScope() === key) sessionError.set('读取完整消息失败，可重试。'); }
    finally { messageLoading.set(''); }
  }
  function cacheHistory(page: HistoryPage) {
    if (!managed()) return;
    const key = scopeKey(page);
    const messages = page.messages.slice(-120).map(message => [...message.text].length > 4096 ?
      { ...message, text: [...message.text].slice(0, 4096).join(''), truncated: true } : message);
    historyCache.delete(key);
    historyCache.set(key, { ...page, messages, before: messages.length < page.messages.length ? messages[0].id : page.before });
    if (historyCache.size > 6) historyCache.delete(historyCache.keys().next().value!);
  }
  async function readHistory(scope: Scope, before: string | null, existing: HistoryPage['messages'] = []) {
    const page = await transport('sessions.history', { ...scope, before });
    const ids = new Set(existing.map(m => m.id));
    if (page.projectId !== scope.projectId || page.sessionId !== scope.sessionId ||
        !Array.isArray(page.messages) || page.messages.length > 12 || (page.before !== null &&
          (page.messages.length !== 12 || page.before !== page.messages[0]?.id)) || page.messages.some(m => {
          if (!m || typeof m.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(m.id) || ids.has(m.id) ||
              !['user', 'assistant'].includes(m.role) || typeof m.text !== 'string' || m.text.length > 8192 ||
              typeof m.truncated !== 'boolean' || (m.taskId !== undefined && (typeof m.taskId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(m.taskId)))) return true;
          ids.add(m.id); return false;
        })) throw Error('invalid history page');
    const lastFailure = typeof page.lastFailure === 'string' && page.lastFailure.length <= 1500 ? page.lastFailure : undefined;
    return { ...scope, before: page.before, messages: [...page.messages, ...existing], teamGoal: page.teamGoal,
      retryTaskId: page.retryTaskId, lastFailure };
  }
  async function loadHistory(older = false) {
    const scope = controller.current?.scope;
    if (!props.persistentHistory || disposed || !scope || pendingDraft()?.sessionId === scope.sessionId) return;
    const prior = selectedHistory();
    const before = older && prior ? prior.before : null;
    if (older && (!before || historyState() === 'loading')) return;
    const request = ++historyRequest;
    historyState.set('loading');
    try {
      const page = await readHistory(scope, before, older ? prior?.messages : undefined);
      if (disposed || request !== historyRequest) return;
      cacheHistory(page);
      batch(() => {
        historyPage.set(page);
        if (goalAvailable()) {
          rememberGoal(scope, page.teamGoal);
          const goal = goalSnapshot(page.teamGoal, scope);
          if (goal && clearedGoalIds.get(scopeKey(scope)) !== goal.id && ['queued', 'running'].includes(goal.status)) controller.attach({ id: goal.taskId, ...scope, status: goal.status, errorCode: null }, goal.objective);
        }
        historyState.set('ready');
        // Quiesce the queue until the selected history is available.
        refresh();
      });
    } catch { if (!disposed && request === historyRequest) historyState.set('error'); }
  }
  function syncHistory() {
    if (!props.persistentHistory) return;
    const current = controller.current?.scope;
    const scope = pendingDraft()?.sessionId === current?.sessionId ? undefined : current;
    const key = scope ? scopeKey(scope) : '';
    if (key === historyScope) return;
    historyScope = key;
    historyRequest++;
    const saved = historyCache.get(key);
    historyPage.set(saved ?? null);
    if (saved) historyState.set('ready');
    else if (scope) void loadHistory();
  }
  const cachedRows = createMessageRows();
  const messageRows = () => {
    const c = snapshot().current;
    const key = c ? scopeKey(c.scope) : '';
    const live = c?.rows.map(row => {
      const details = commandRows.get(row) ?? (row.commandPreview || row.toolName ? { commandPreview: row.commandPreview, name: row.toolName } : undefined), attachments = sentAssets.get(row);
      return details || attachments ? { ...row, attachments, commandPreview: details?.commandPreview,
        body: details?.name ? row.body.replace(' · other', ' · ' + details.name) : row.body } : row;
    }) ?? [];
    if (!props.persistentHistory) return cachedRows(key, live);
    const history = selectedHistory();
    const saved = history?.messages.flatMap(message => {
      const { assets, localAssets, workspaceChanges } = message;
      const attachments = assets?.length && localAssets?.length ? [...assets, ...localAssets] : assets ?? localAssets;
      return [
        ...(message.role === 'assistant' && message.taskId ? [{ role: '历史过程', body: message.taskId, key: `saved-process-${message.id}` }] : []),
        { role: message.role === 'user' ? '你' : 'PI 公开文本', body: message.text, key: `saved-${message.id}`,
          ...(message.truncated && { continuedMessageId: message.id }), attachments },
        ...(workspaceChanges?.files.length ? [{ role: '工作区变化', key: `saved-changes-${message.id}`,
          body: '', changes: workspaceChanges }] : []),
      ];
    }) ?? [];
    if (!managed()) return cachedRows(key, [...saved, ...live]);
    if (!live.length && history?.lastFailure) saved.push({ role: '任务失败', body: history.lastFailure, key: 'saved-task-failure', attachments: undefined });
    const byTurn = new Map([...changes()].filter(([id]) => id.startsWith(key + ':')).map(([, value]) => [value.row, value.summary]));
    const grouped = presentTurns(live, { live: !!c?.busy, stopping: !!c?.stopping, state: c?.task?.status,
      error: c?.error || (!c?.busy && c?.task?.errorCode) ? error() : '' }, byTurn);
    return cachedRows(key, appendGoalChatSummary([...saved, ...grouped], teamGoals().get(key)));
  };
  const hasImage = () => files().some(asset => asset.image);
  const modelCanSee = () => catalog()?.options.some(m => m.id === modelChoice(pickerScope())?.modelId && m.imageInput);
  function removeImages(index?: number) {
    files.set(files().filter((asset, i) => {
      if (index !== undefined && i !== index) return true;
      if (imagePreview()?.url === asset.url) closeImagePreview();
      if (asset.url) URL.revokeObjectURL(asset.url);
      return false;
    }));
  }
  function attachImages(incoming: File[]) {
    if (!managed() || !controller.current || !incoming.length) return;
    const next = incoming.filter(file => file.size > 0 && file.size <= 5 * 1024 * 1024 &&
      (backgroundAvailable() || isImage(file.type)));
    const room = Math.max(0, 8 - files().length);
    let remaining = editorDraftCache.remaining(files().map(asset => asset.file));
    const accepted = next.slice(0, room).filter(file => { if (file.size > remaining) return false; remaining -= file.size; return true; });
    files.set([...files(), ...accepted.map(file => ({ file, image: isImage(file.type), url: isImage(file.type) ? URL.createObjectURL(file) : '' }))]);
    attachmentError.set(accepted.length < Math.min(next.length, room) ? '附件草稿总量已达 64 MiB，请发送或移除已有附件后重试。' : next.length !== incoming.length || next.length > room ? '每条消息最多附加 8 个文件，单个文件不超过 5 MiB。' : '');
  }
  async function dropAttachments(uris: string[]) {
    const scope = controller.current?.scope, version = editorVersion, key = pickerScope();
    if (!scope || !backgroundAvailable() || uploading()) return;
    const root = sessionDetails().find(item => item.id === scope.sessionId)?.preview?.workspacePath ??
      sessionDetails().find(item => item.projectId === scope.projectId)?.preview?.workspacePath;
    if (!root) { attachmentError.set('请用「添加文件」选择附件。'); return; }
    const room = Math.max(0, 8 - files().length), pending: File[] = [];
    const current = () => !disposed && editorVersion === version && pickerScope() === key;
    uploading.set(true);
    try {
    for (const uri of uris.slice(0, room)) {
      try {
        const url = new URL(uri);
        if (url.protocol !== 'file:' || url.hostname) throw Error('file');
        const path = decodeURIComponent(url.pathname);
        if (!path.startsWith(root + '/')) throw Error('scope');
        const relative = path.slice(root.length + 1), parts: ArrayBuffer[] = [];
        for (let offset = 0; current();) {
          const { attachment } = await transport('sessions.manage', { ...scope, action: 'workspaceAttachment',
            ...(pendingDraft()?.sessionId === scope.sessionId && { draft: true }), path: relative, offset });
          if (!attachment || !Number.isInteger(attachment.bytes) || attachment.bytes > 5 * 1024 * 1024) throw Error('file');
          const bytes = Uint8Array.from(atob(attachment.data), char => char.charCodeAt(0));
          if (!bytes.length || offset + bytes.length > attachment.bytes) throw Error('file');
          offset += bytes.length; parts.push(bytes.buffer);
          if (attachment.end) {
            if (offset !== attachment.bytes) throw Error('file');
            pending.push(new File(parts, attachment.name, { type: attachment.mime }));
            break;
          }
        }
      } catch { if (current()) attachmentError.set('工作区外的文件请用「添加文件」选择。'); }
    }
    if (current() && pending.length) attachImages(pending);
    } finally { uploading.set(false); }
  }
  async function chooseAttachments() {
    const version = editorVersion, key = pickerScope();
    try {
      const picked = await Picker.pickFiles({ multiple: true, limit: Math.max(1, 8 - files().length) });
      if (!disposed && editorVersion === version && pickerScope() === key) attachImages(picked.map(item => item.file));
    } catch { if (!disposed && editorVersion === version) attachmentError.set('无法打开文件选择器。'); }
  }
  async function stageImages(scope: Scope, batchId: string, images: File[], version: number, opening: boolean) {
    const target = { ...scope, ...(opening && { draft: true as const }) };
    try {
      for (const [index, image] of images.entries()) {
        const bytes = new Uint8Array(await image.arrayBuffer());
        for (let offset = 0; offset < bytes.length; offset += 9216) {
          if (disposed || editorVersion !== version) throw Error('stale');
          const data = btoa(String.fromCharCode(...bytes.subarray(offset, offset + 9216)));
          const mime = isImage(image.type) ? image.type : 'application/octet-stream';
          const name = image.name.replace(/[\/\\\x00-\x1f\x7f]/g, '_').slice(0, 160) || '附件';
          await transport('images.stage', { ...target, batchId, index, offset, data, mime, ...(backgroundAvailable() && { name }) });
        }
      }
    } catch (error) {
      if (!disposed) void transport('images.stage', { ...target, batchId, index: 0, offset: 0, data: '', mime: 'image/png' }).catch(() => {});
      throw error;
    }
  }
  async function refreshWorkspaceRegistry() {
    const visible: Project[] = [], paths = new Map(workspacePaths());
    let offset: number | undefined;
    do {
      const page = await transport('projects.list', offset === undefined ? {} : { offset });
      for (const item of page.projects) {
        if (visible.some(p => p.id === item.id)) throw Error('invalid_response');
        visible.push({ id: item.id, name: item.name });
        if (validWorkspacePath(item.path)) paths.set(item.id, item.path);
      }
      offset = page.nextOffset;
      if (offset !== undefined && (!page.projects.length || offset !== visible.length)) throw Error('invalid_response');
    } while (offset !== undefined);
    if (disposed) return;
    controller.projects = visible; workspacePaths.set(paths);
    if (!visible.some(item => item.id === controller.projectId)) {
      resetEditor(); controller.projectId = ''; controller.sessionId = ''; controller.sessions = [];
      if (visible[0]) await project(visible[0].id);
    }
    refresh();
  }
  async function workspaceManagement(request: WorkspaceArchiveRequest): Promise<Project[]> {
    if (request.action !== 'listArchivedProjects') {
      await transport('sessions.manage', request);
      await refreshWorkspaceRegistry();
    }
    const archived: Project[] = []; let offset = 0;
    for (;;) {
      const page = await transport('sessions.manage', { action: 'listArchivedProjects', offset });
      if (!Array.isArray(page.archivedProjects) || page.archivedProjects.length > 32) throw Error('invalid_response');
      for (const item of page.archivedProjects) {
        if (archived.some(p => p.id === item.id)) throw Error('invalid_response');
        archived.push(item);
      }
      if (page.nextOffset === undefined) break;
      if (!page.archivedProjects.length || page.nextOffset !== archived.length) throw Error('invalid_response');
      offset = page.nextOffset;
    }
    return archived;
  }
  async function hideWorkspace(projectId: string) {
    if (workspaceArchiveBusy() || sessionPending()) return;
    workspaceArchiveBusy.set(true); sessionError.set('');
    try { await workspaceManagement({ action: 'archiveProject', projectId }); }
    catch { if (!disposed) sessionError.set('工作区列表更新失败，请在设置中刷新归档列表核对。'); }
    finally { if (!disposed) workspaceArchiveBusy.set(false); }
  }
  async function skillSettings(params: SkillsRequest): Promise<ManagedSkill[]> {
    const result = await transport('models.manage', { ...params, projectId: selectedProject() });
    if ('extensionError' in result && result.extensionError) throw Error(result.extensionError);
    if (!('skills' in result) || !result.skills) throw Error('技能服务响应无效');
    return result.skills;
  }
  async function computerSettings(params: ComputerRequest): Promise<ComputerPluginStatus> {
    const result = await transport('models.manage', params);
    if ('extensionError' in result && result.extensionError) throw Error(result.extensionError);
    if (!('computer' in result) || !result.computer) throw Error('后台插件响应无效');
    return result.computer;
  }
  async function readUsage() {
    const result = await transport('models.manage', { action: 'usage' });
    if (!('usage' in result)) throw Error('invalid_response');
    return result.usage;
  }
  async function executionSettings(params: ExecutionSettingsRequest) {
    const result = await transport('models.manage', params);
    if (!('execution' in result)) throw Error('invalid_response');
    return result.execution;
  }
  async function desktopPermissions() {
    const result = await transport('models.manage', { action: 'execution-permissions' });
    if (!('desktopPermissions' in result)) throw Error('invalid_response');
    return result.desktopPermissions;
  }
  function imageSettings(params: ImageSettingsRequest) {
    return transport('models.manage', params).then(result => {
      if (!('imageSettings' in result) && !('imageProbe' in result)) throw Error('invalid_response');
      return result;
    });
  }
  async function modelSettings(params: ModelSettingsRequest) {
    const result = await transport('models.manage', params);
    if (!('models' in result)) throw Error('invalid_response');
    if (!disposed) {
      const next = modelCatalog(result.models);
      if (params.action === 'setDefault') {
        const saved = new Map(choices());
        for (const c of controller.conversations.values()) {
          const key = scopeKey(c.scope), previous = modelChoice(key);
          if (!saved.has(key) && previous) saved.set(key, previous);
        }
        choices.set(saved);
      }
      catalog.set(next);
      const valid = new Map([...choices()].flatMap(([key, choice]) => {
        const model = next.options.find(m => m.id === choice.modelId);
        if (!model) return [];
        return [[key, model.reasoning?.levels.some(e => e.id === choice.reasoningEffort) ? choice : defaultChoice(model)] as const];
      }));
      choices.set(valid);
    }
    return result;
  }
  const closeArchive = () => { archiveRequest++; archiveProject.set(''); };
  async function openArchive() {
    const projectId = controller.projectId;
    if (!managed() || !projectId || controller.loading) return;
    const request = ++archiveRequest;
    archiveProject.set(projectId);
    archivedSessions.set([]); archivedImported.set([]); archiveError.set(''); archiveLoading.set(true);
    try {
      const { sessions, imported } = await transport('sessions.manage', { action: 'listArchived', projectId });
      if (!disposed && request === archiveRequest && projectId === controller.projectId) {
        archivedSessions.set(sessions);
        archivedImported.set(imported ?? []);
      }
    } catch {
      if (!disposed && request === archiveRequest) archiveError.set('无法读取已归档会话，请重试。');
    } finally {
      if (!disposed && request === archiveRequest) archiveLoading.set(false);
    }
  }
  async function sessionAction(action: SessionAction | 'copy', id: string, name = '') {
    if (controller.loading || disposed || editorTransferPending()) return;
    cancelSessionSwitch();
    const projectId = controller.projectId;
    sessionError.set(''); sessionPending.set(true);
    try {
      if (action === 'copy') { await Clipboard.writeText(id); return; }
      const target = { projectId, sessionId: id };
      const result = await transport('sessions.manage', action === 'rename' ? { ...target, action, title: name } : { ...target, action });
      if (disposed || action === 'reveal') return;
      if (action === 'archive') viewCompletion(target);
      if (projectId !== controller.projectId) return;
      const selected = result.selectedId || controller.sessionId;
      if (!result.sessions.some(s => s.id === controller.sessionId) || result.selectedId) resetEditor();
      if (action === 'fork' || action === 'restore') {
        if (action === 'restore') closeArchive();
        await controller.selectProject(projectId);
        if (projectId === controller.projectId) controller.selectSession(selected);
      } else {
        controller.sessions = result.sessions;
        sessionDetails.set(result.sessions);
        if (result.sessions.some(s => s.id === selected)) controller.selectSession(selected);
        else if (result.sessions[0]) controller.selectSession(result.sessions[0].id);
        else { controller.sessionId = ''; refresh(); }
      }
      restoreEditor();
      if (action === 'rename') rename.set(null);
    } catch (error) {
      if (!disposed && projectId === controller.projectId) {
        const code = error instanceof Error ? error.message : '';
        if (action === 'restore') archiveError.set(code === 'limit' ? '当前工作区已有 16 个活跃会话，请先归档一个。' : '恢复会话失败，请重试。');
        else sessionError.set(code === 'conflict' ? '任务结束后才能归档或分叉。' : '未能完成会话操作，请重试。');
      }
    } finally { sessionPending.set(false); }
  }
  const layout = () => desktopLayout(windowSize().width, right());
  const title = () => selectedImported()?.title ?? snapshot().sessions.find(s => s.id === snapshot().sessionId)?.title ?? '新会话';
  const status = () => snapshot().current ? `${snapshot().current!.task?.status ?? (snapshot().current!.busy ? 'submitting' : 'idle')} · ${snapshot().current!.busy ? (snapshot().current!.stopping ? '停止请求中，等待收尾' : '读取事件中') : snapshot().current!.drained ? '已排空' : '未确认完成'} · 游标 ${snapshot().current!.sequence}` : '加载项目/会话';
  const error = () => snapshot().error || snapshot().current?.error ? `Host/任务错误：${snapshot().error || snapshot().current?.error}；不自动重放。任务结果未确认时请勿重复提交。` : snapshot().current?.task?.errorCode === 'timeout' && !taskFailures().has(snapshot().current!.task!.id) ? '任务达到运行时限，已停止。' :
    snapshot().current?.task?.errorCode ? taskFailures().get(snapshot().current!.task!.id) ?? `任务错误码：${snapshot().current!.task!.errorCode}` : '';
  const imagePreview = signal<(HistoryImage & { source: 'draft' | 'history' }) | null>(null);
  const imageCopy = signal<'idle' | 'copying' | 'copied' | 'error'>('idle');
  function closeImagePreview() {
    const preview = imagePreview();
    if (preview?.source === 'history') URL.revokeObjectURL(preview.url);
    imagePreview.set(null); imageCopy.set('idle');
  }
  function showDraftImage(asset: Attachment) {
    closeImagePreview();
    imagePreview.set({ url: asset.url, source: 'draft', copy: async () =>
      copyImageBytes(asset.file.type, [await asset.file.arrayBuffer()]) });
  }
  function showHistoryImage(preview: HistoryImage) {
    closeImagePreview();
    imagePreview.set({ ...preview, source: 'history' });
  }
  const dispose = () => { disposed = true; badge.dispose(); cancelSessionSwitch(); historyCache.clear(); editorDraftCache.clear(); closeImagePreview(); removeImages(); queue.clear(); statistics.clear(); outboundChoices.clear(); controller.dispose(); };
  const detach = host.on('desktop.dispose', dispose);
  cleanup(() => { detach(); dispose(); });
  const busy = computed(() => !!snapshot().current?.busy || submitting.has(snapshot().sessionId) || cancelling.has(snapshot().sessionId));
  const blocked = computed(() => connectionLost() || disposed || !snapshot().current || snapshot().loading || !!snapshot().current?.error || !!snapshot().error);
  const historyPending = () => !!props.persistentHistory && !pendingDraft() && !selectedHistory();
  const pickerScope = () => { const c = snapshot().current; return c ? scopeKey(c.scope) : ''; };
  const teamGoal = () => teamGoals().get(pickerScope());
  const goalInFlight = () => ['queued', 'running'].includes(teamGoal()?.status ?? '') || !!outboundChoices.get(pickerScope())?.teamGoal;
  const canSelectGoal = () => goalAvailable() && !blocked() && !historyPending() && !busy() && !uploading() &&
    !queuedRows().length && (!teamGoal() || teamGoal()?.status === 'completed');
  const canResumeGoal = () => !blocked() && !historyPending() && !busy() &&
    !queuedRows().length && ['paused', 'blocked', 'waiting'].includes(teamGoal()?.status ?? '');
  const queuedRows = computed(() => { queueRevision(); return queue.rows(pickerScope()); });
  const hasQueuedRows = computed(() => queuedRows().length > 0);
  const canEnqueue = () => { queueRevision(); return !blocked() && !historyPending() && !pendingDraft() && !uploading() && switchingSession() === 'idle' && (busy() || hasQueuedRows()) && catalog()?.defaultId !== 'configure-model' && !files().length && !queue.full(pickerScope()) && validTurnText(draft()); };
  const disabled = () => switchingSession() !== 'idle' || catalog()?.defaultId === 'configure-model' || blocked() || historyPending() || busy() || uploading() || !!queuedRows().length ||
    !(validTurnText(draft()) || (files().length > 0 && !draft().trim())) || (hasImage() && !modelCanSee());
  const canStop = () => {
    const { current, sessionId } = snapshot();
    return !!current?.task && !isTerminal(current.task.status) &&
      !current.stopping && !submitting.has(sessionId) && !cancelling.has(sessionId);
  };
  const stopMode = () => canStop() || (busy() && !isTerminal(snapshot().current?.task?.status ?? ''));
  const queueIntent = () => (busy() || hasQueuedRows()) && !!draft().trim();
  const pickerDisabled = () => switchingSession() !== 'idle' || blocked() || uploading() || !catalog();
  const queueHeld = () => queue.paused(pickerScope()) || !nextTurnReady(snapshot().current);
  const canResume = () => !blocked() && !historyPending() && !busy() && !editTurn() && queuedRows().length > 0 && queueHeld() && nextTurnReady(snapshot().current, true);
  const queueStatus = computed(() => {
    if (snapshot().error || snapshot().current?.error) return '发送状态未确认 · 队列暂停';
    if (canResume()) return '队列已暂停';
    if (editTurn()) return '编辑完成后继续';
    if (queue.full(pickerScope())) return '排队已满 · 每个会话最多 4 条';
    return '待发送 · 当前任务完成后自动继续';
  });
  function submitTurn(text: string, choice?: ModelChoice, teamGoal?: TeamGoalAction, imageBatch?: string, opening = false, retryOf?: string, target = controller.current?.scope) {
    const conversation = target && controller.conversations.get(target.sessionId);
    if (!target || !conversation || conversation.scope.projectId !== target.projectId || disposed) return Promise.resolve(false);
    const sessionId = conversation.scope.sessionId, key = scopeKey(conversation.scope);
    submitting.add(sessionId);
    outboundChoices.set(key, { choice, teamGoal, imageBatch, retryOf, ...(opening && { draft: true }) });
    return controller.submit(text, conversation.scope).then(accepted => {
      if (!accepted && opening && conversation) {
        if (imageBatch && !disposed) {
          void transport('images.stage', { ...conversation.scope, draft: true, batchId: imageBatch, index: 0, offset: 0, data: '', mime: 'image/png' }).catch(() => {});
        }
        const visible = pendingDraft()?.sessionId === sessionId;
        if (!visible) {
          controller.conversations.delete(sessionId);
          choices.set(new Map([...choices()].filter(([id]) => id !== key)));
        } else if (['invalid_request', 'limit', 'not_found'].includes(conversation.error)) {
          const limited = conversation.error === 'limit';
          conversation.error = ''; conversation.rows.length = 0; conversation.drained = true;
          sessionError.set(limited ? '当前工作区会话已满，请先归档一个会话。' : '首条消息未提交，请检查模型和工作区后重试。');
        }
      }
      return accepted;
    }).finally(() => {
      outboundChoices.delete(key);
      submitting.delete(sessionId);
      refresh();
    });
  }
  function pumpQueue(resume: boolean) {
    if (disposed || connectionLost() || (resume && !canResume())) return;
    const conversations = resume ? [controller.current] : [...controller.conversations.values()];
    for (const conversation of conversations) {
      if (!conversation) continue;
      const key = scopeKey(conversation.scope);
      if (submitting.has(conversation.scope.sessionId) || cancelling.has(conversation.scope.sessionId)) continue;
      const goal = teamGoals().get(key);
      if (!resume && goal && goal.taskId === conversation.task?.id && goal.status !== 'completed') continue;
      const row = queue.take(key, conversation, resume);
      if (row) { void submitTurn(row.text, row.choice, undefined, undefined, false, undefined, conversation.scope); queueChanged(); }
    }
  }
  function enqueue() {
    if (disposed || !canEnqueue()) return;
    const key = pickerScope();
    if (!queue.enqueue(key, draft(), modelChoice(key))) return;
    if (controller.current?.stopping || cancelling.has(controller.sessionId)) queue.pause(key);
    draft.set('');
    queueChanged();
    refresh();
  }
  async function send() {
    if (settingsOpen() || pluginsOpen() || selectedImported() || archiveProject() || workspaceChoice() || disposed) return;
    if (busy() || hasQueuedRows()) { enqueue(); return; }
    if (disabled()) return;
    if (goalSelected() && !canSelectGoal()) return;
    const images = files().map(asset => asset.file), scope = controller.current!.scope, version = editorVersion;
    const opening = pendingDraft()?.sessionId === scope.sessionId;
    const text = draft().trim() ? draft() : '请查看附带的图片。';
    const choice = modelChoice(pickerScope());
    const startGoal = goalSelected();
    let imageBatch: string | undefined;
    if (images.length) {
      imageBatch = `image-${Date.now().toString(36)}-${++nextImageBatch}`;
      uploading.set(true);
      try { await stageImages(scope, imageBatch, images, version, opening); }
      catch { if (version === editorVersion && !disposed) attachmentError.set('图片准备失败，请重新发送。'); return; }
      finally { uploading.set(false); }
      if (disposed) return;
      if (version !== editorVersion || pickerScope() !== scopeKey(scope)) {
        void transport('images.stage', { ...scope, ...(opening && { draft: true }), batchId: imageBatch,
          index: 0, offset: 0, data: '', mime: 'image/png' }).catch(() => {});
        return;
      }
    }
    if (opening) {
      sessionError.set('');
      const accepted = await submitTurn(text, choice, startGoal ? 'start' : undefined, imageBatch, true);
      if (!accepted || disposed || version !== editorVersion || pickerScope() !== scopeKey(scope)) return;
    } else {
      void submitTurn(text, choice, startGoal ? 'start' : undefined, imageBatch);
    }
    draft.set(''); removeImages(); attachmentError.set('');
    goalSelected.set(false);
  }
  const retryTask = () => {
    if (!backgroundAvailable() || blocked() || busy() || uploading() || pendingDraft() || queuedRows().length ||
        ['paused', 'blocked', 'waiting'].includes(teamGoal()?.status ?? '')) return;
    const active = snapshot().current?.task;
    return active ? ['failed', 'cancelled', 'interrupted'].includes(active.status) && active.id :
      selectedHistory()?.retryTaskId;
  };
  function resumeTask() {
    const previous = retryTask();
    if (previous) void submitTurn('继续上次任务', undefined, undefined, undefined, false, previous);
  }
  function resumeGoal() {
    const goal = teamGoal();
    if (goal && !settingsOpen() && !pluginsOpen() && canResumeGoal()) submitTurn(goal.objective, undefined, 'resume');
  }
  async function saveGoalUpdate(text: string, goal: TeamGoal) {
    const scope = { projectId: goal.projectId, sessionId: goal.sessionId };
    try {
      const response = await transport('sessions.manage', { ...scope, action: 'updateGoal', goalId: goal.id, revision: goal.revision ?? 0, text });
      if (disposed || !response.teamGoal) return false;
      rememberGoal(scope, response.teamGoal);
      const c = controller.conversations.get(scope.sessionId);
      if (response.goalUpdated && c?.task?.id === goal.taskId) c.rows.push({ role: '你', body: '更新目标：\n' + text });
      refresh(); return true;
    } catch { return false; }
  }
  async function clearGoal() {
    const current = controller.current;
    const goal = teamGoal();
    if (!current || !goal || !['paused', 'blocked', 'waiting', 'completed'].includes(goal.status)) return;
    const scope = { ...current.scope }, key = scopeKey(scope);
    try {
      await transport('sessions.manage', { ...scope, action: 'clearGoal' });
      clearedGoalIds.set(key, goal.id);
      const cached = historyCache.get(key);
      if (cached?.teamGoal?.id === goal.id) historyCache.set(key, { ...cached, teamGoal: undefined });
      const page = historyPage();
      if (page && scopeKey(page) === key && page.teamGoal?.id === goal.id) historyPage.set({ ...page, teamGoal: undefined });
      if (teamGoals().get(key)?.id !== goal.id) return;
      const next = new Map(teamGoals()); next.delete(key); teamGoals.set(next);
      goalDetailsOpen.set(false); goalEditor.set(null);
    } catch { sessionError.set('目标仍在收尾或连接不可用，请稍后再删除。'); }
  }
  function toggleGoal() {
    if (canSelectGoal()) goalSelected.set(!goalSelected());
  }
  function stop() {
    if (disposed || !canStop()) return;
    const sessionId = snapshot().sessionId;
    queue.pause(pickerScope());
    cancelling.add(sessionId);
    void controller.stop().finally(() => { cancelling.delete(sessionId); refresh(); });
  }
  const setEdit = (edit: { id: number; text: string } | null) => {
    if (edit && !queue.rows(pickerScope()).some(row => row.id === edit.id)) return;
    queue.setEditing(pickerScope(), !!edit);
    editTurn.set(edit); if (!edit) refresh();
  };
  function restoreEditor(scope = controller.current?.scope, freshDraft = false) {
    if (!scope || selectedImported()) return;
    const key = freshDraft ? newDraftKey(scope.projectId) : scopeKey(scope);
    if (editorKey === key) return;
    editorKey = key;
    const saved = editorDraftCache.take(key);
    if (!saved) return;
    draft.set(saved.text); goalSelected.set(saved.goal);
    editTurn.set(saved.edit && queue.rows(scopeKey(scope)).some(row => row.id === saved.edit!.id) ? saved.edit : null);
    files.set(saved.files.map(file => ({ file, image: isImage(file.type), url: isImage(file.type) ? URL.createObjectURL(file) : '' })));
    if (saved.choice) choices.set(new Map(choices()).set(scopeKey(scope), saved.choice));
  }
  const resetEditor = () => {
    // editorKey belongs to the outgoing editor even when project validation has
    // already selected the destination controller. Imported history has no editor.
    if (editorKey && !selectedImported()) editorDraftCache.save(editorKey, {
      text: draft(), files: files().map(asset => asset.file), goal: goalSelected(), edit: editTurn(),
      ...(pendingDraft() && { choice: modelChoice(scopeKey(pendingDraft()!)) }),
    });
    editorKey = '';
    cancelSessionSwitch();
    awayFromLatest.set(false);
    goalDetailsOpen.set(false); goalEditor.set(null);
    const previous = pendingDraft();
    if (previous) {
      pendingDraft.set(null);
      if (!submitting.has(previous.sessionId)) {
        controller.conversations.delete(previous.sessionId);
        const key = scopeKey(previous);
        choices.set(new Map([...choices()].filter(([id]) => id !== key)));
      }
      if (controller.sessionId === previous.sessionId) controller.sessionId = controller.sessions[0]?.id ?? '';
    }
    closeImagePreview(); editorVersion++; draft.set(''); editTurn.set(null); goalSelected.set(false); removeImages(); attachmentError.set('');
    rename.set(null); sessionError.set(''); selectedImported.set(null);
  };
  function editorTransferPending() {
    const pending = uploading() || sessionPending() || submitting.has(controller.sessionId);
    if (pending) sessionError.set('附件正在准备或消息正在提交，请稍后切换。');
    return pending;
  }
  function startSessionSwitch() {
    const request = selectionRequest;
    const isCurrent = () => !disposed && request === selectionRequest;
    switchingSession.set('waiting');
    selectionTimer = setTimeout(() => {
      if (isCurrent()) switchingSession.set('slow');
    }, 140);
    return isCurrent;
  }

  const project = async (id: string, newDraft = false) => {
    if ((workspaceChoice() && !newDraft) || editorTransferPending()) return;
    cancelSessionSwitch();
    if (!newDraft && id === controller.projectId && managed()) return;
    if (!managed()) {
      closeArchive(); resetEditor();
      await controller.selectProject(id); restoreEditor();
      return;
    }
    const isCurrent = startSessionSwitch();
    const previous = { projectId: controller.projectId, sessionId: controller.sessionId, sessions: controller.sessions };
    try {
      const list = await transport('sessions.list', { projectId: id, ...(newDraft && { forDraft: true as const }) });
      if (!isCurrent()) return;
      const first = newDraft ? undefined : list.sessions[0];
      const scope = first && { projectId: id, sessionId: first.id };
      const cachedPage = scope && historyCache.get(scopeKey(scope));
      const page = cachedPage ?? (scope && await readHistory(scope, null));
      if (!isCurrent()) return;
      if (page) cacheHistory(page);

      if (editorTransferPending()) { cancelSessionSwitch(); return; }
      // Let the controller validate the list and register conversations before displaying the selection.
      preparedProject = { id, list };
      try {
        await controller.selectProject(id);
        if (controller.error) throw Error(controller.error);
      } catch (error) {
        Object.assign(controller, previous, { error: '' });
        throw error;
      } finally {
        preparedProject = undefined;
      }
      if (!isCurrent()) return;
      batch(() => {
        closeArchive(); resetEditor();
        visibleImported.set(list.imported ?? []);
        sessionDetails.set(list.sessions);
        previews.remember(id, list.sessions);
        // Cached history may predate the last terminal poll or a resumed task.
        // Keep the newer goal/clock already observed in this window.
        if (page && goalAvailable() && (!cachedPage || !teamGoals().has(scopeKey(page)))) rememberGoal(page, page.teamGoal);
        if (newDraft) setDraftScope(); else restoreEditor();
        refresh();
      });
      return true;
    } catch {
      if (!isCurrent()) return;
      cancelSessionSwitch();
      if (!newDraft) sessionError.set('无法读取目标工作区，请重试。');
    }
  };
  async function openBackgroundTask(task: BackgroundTask) {
    backgroundOpen.set(false);
    if (task.projectId !== controller.projectId) await project(task.projectId);
    if (controller.projectId === task.projectId) session(task.sessionId);
  }
  async function exportLog() {
    const scope = controller.current?.scope;
    if (!scope || pendingDraft() || !backgroundAvailable()) return;
    try {
      const { logFile } = await transport('sessions.manage', { ...scope, action: 'exportLog' });
      if (!logFile) throw Error('invalid_response');
      if (pickerScope() === scopeKey(scope)) sessionError.set('日志已保存到 ' + logFile);
    } catch { if (pickerScope() === scopeKey(scope)) sessionError.set('导出会话日志失败。'); }
  }
  const openImported = (item: ImportedSession) => {
    if (editorTransferPending()) return;
    resetEditor();
    closeArchive();
    right.set(false);
    selectedImported.set(item);
  };
  const session = (id: string) => {
    if (editorTransferPending()) return;
    cancelSessionSwitch();
    if (!controller.sessions.some(item => item.id === id)) return;
    const scope = { projectId: controller.projectId, sessionId: id };
    if (id === controller.sessionId && !selectedImported()) {
      viewCompletion(scope);
      return;
    }
    if (!managed()) { resetEditor(); controller.selectSession(id); restoreEditor(); return; }
    const request = selectionRequest;
    const isCurrent = () => !disposed && request === selectionRequest && scope.projectId === controller.projectId &&
      controller.sessions.some(item => item.id === id);
    const show = (page: HistoryPage, fresh: boolean) => {
      if (!isCurrent()) return;
      if (editorTransferPending()) { cancelSessionSwitch(); return; }
      cacheHistory(page);
      batch(() => {
        resetEditor();
        // Select only after the replacement is ready; the old header and list
        // remain paired while the private history request is in flight.
        controller.selectSession(id); restoreEditor();
        viewCompletion(scope);
        if (fresh && goalAvailable()) rememberGoal(scope, page.teamGoal);
      });
    };
    const saved = historyCache.get(scopeKey(scope));
    if (saved) { show(saved, false); return; }
    startSessionSwitch();
    void readHistory(scope, null).then(page => show(page, true)).catch(() => {
      if (!isCurrent()) return;
      cancelSessionSwitch();
      sessionError.set('无法读取目标会话，请重试。');
    });
  };
  const canStartDraft = () => !snapshot().loading && !uploading() && !sessionPending() && !submitting.has(controller.sessionId) &&
    (!pendingDraft() || !busy()) && (canChooseWorkspace() || !!snapshot().projectId);
  const create = async () => {
    if (disposed || !canStartDraft() || workspaceChoice()) return;
    if (canChooseWorkspace()) {
      cancelSessionSwitch();
      workspaceError.set(''); workspaceChoice.set(true);
      return;
    }
    if (!managed()) { closeArchive(); resetEditor(); await controller.createSession(); restoreEditor(); return; }
    openDraft();
  };
  function openDraft() {
    batch(() => { closeArchive(); resetEditor(); setDraftScope(); refresh(); });
  }
  function setDraftScope() {
    const scope = { projectId: controller.projectId, sessionId: `draft-${Date.now().toString(36)}-${draftNonce}-${++draftNumber}` };
    const conversation: Conversation = {
      scope, rows: [], task: null, busy: false, stopping: false, error: '', sequence: 0, cursor: null, drained: true, polls: 0,
    };
    controller.conversations.set(scope.sessionId, conversation);
    controller.sessionId = scope.sessionId;
    pendingDraft.set(scope); restoreEditor(scope, true);
  }
  function closeWorkspaceChoice() { if (!workspaceBusy()) workspaceChoice.set(false); }
  async function selectWorkspace(choose: () => Project | null | Promise<Project | null>) {
    if (disposed || !workspaceChoice() || workspaceBusy()) return;
    workspaceBusy.set(true); workspaceError.set('');
    try {
      const picked = await choose();
      if (picked === null || disposed) return;
      if (typeof picked.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(picked.id) ||
          typeof picked.name !== 'string' || !picked.name.trim() || picked.name.length > 100 ||
          !validWorkspacePath(picked.path)) throw Error('invalid_response');
      if (!controller.projects.some(p => p.id === picked.id)) {
        controller.projects = [...controller.projects, { id: picked.id, name: picked.name }];
      }
      workspacePaths.set(new Map(workspacePaths()).set(picked.id, picked.path));
      const opened = await project(picked.id, true);
      if (disposed) return;
      if (!opened) { refresh(); throw Error('not_found'); }
      workspaceChoice.set(false);
    } catch {
      if (!disposed) workspaceError.set('无法使用该目录，请检查目录是否存在后重试。');
    } finally { if (!disposed) workspaceBusy.set(false); }
  }
  const chooseModel = (choice: ModelChoice) => {
    if (!pickerDisabled() && !busy()) choices.set(new Map(choices()).set(pickerScope(), choice));
  };
  if (!props.call && props.persistentHistory && platform.os === 'macos') void Storage.getItem(shortcutStorage).then(value => {
    if (!value || disposed) return;
    const saved = JSON.parse(value);
    if (validShortcuts(saved)) shortcuts.set(saved);
  }).catch(() => {});
  effect(() => {
    if (!(backgroundAvailable() || canChooseWorkspace()) || settingsOpen() || pluginsOpen() || backgroundOpen() || imagePreview() || rename() || archiveProject() || workspaceChoice()) return;
    const keys = shortcuts();
    return keymap.bind({
      [keys.newSession]: () => void create(),
      [keys.settings]: () => settingsOpen.set(true),
      [keys.background]: () => backgroundOpen.set(true),
      [keys.latest]: goToLatest,
      [keys.rename]: () => {
        const item = controller.sessions.find(session => session.id === controller.sessionId);
        if (item) { renameTitle.set(item.title); rename.set(item.id); }
      },
      [keys.log]: () => void exportLog(),
    }, { when: 'always' });
  });
  props.ready?.({ controller, type: text => draft.set(text), send, stop, project: async id => { await project(id); }, session, create, history: selectedHistory,
    attachImages, chooseModel, toggleGoal, resumeGoal, goal: teamGoal });
  // The legacy probe controller starts from a single, capped registry. The workbench
  // loads its paged catalog before handing the initial selection to that controller.
  async function startWorkbench() {
    controller.loading = true; refresh();
    try {
      const projects: Project[] = [], seen = new Set<string>(), paths = new Map<string, string>();
      let page = await transport('projects.list', {});
      const catalogInfo = page;
      while (!disposed) {
        if (!Array.isArray(page?.projects)) throw Error('invalid_response');
        for (const p of page.projects) {
          if (!p || typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(p.id) || seen.has(p.id) ||
              typeof p.name !== 'string' || !p.name.trim() || p.name.length > 100) throw Error('invalid_response');
          if (catalogInfo.workspaceFolders) {
            if (!validWorkspacePath(p.path)) throw Error('invalid_response');
            paths.set(p.id, p.path);
          }
          projects.push({ id: p.id, name: p.name }); seen.add(p.id);
        }
        if (page.nextOffset === undefined) break;
        if (!page.projects.length || page.nextOffset !== projects.length) throw Error('invalid_response');
        page = await transport('projects.list', { offset: page.nextOffset });
      }
      if (disposed) return;
      connectionLost.set(false);
      catalog.set(catalogInfo.models === undefined ? undefined : modelCatalog(catalogInfo.models));
      workspacePaths.set(paths); workspaceFolders.set(catalogInfo.workspaceFolders === true);
      migrated.set(catalogInfo.workspaceMigration === true);
      backgroundAvailable.set(catalogInfo.backgroundTasks === true);
      skillsAvailable.set(catalogInfo.desktopSkills === true); computerAvailable.set(catalogInfo.computerUsePlugin === true);
      workspaceArchiveAvailable.set(catalogInfo.workspaceArchive === true);
      managed.set(props.persistentHistory === true && catalogInfo.desktopManagement === true);
      goalAvailable.set(props.persistentHistory === true && catalogInfo.teamGoals === true);
      controller.projects = projects;
      if (projects.length) { await controller.selectProject(projects[0].id); restoreEditor(); }
    } catch (error) {
      if (!disposed) controller.error = error instanceof Error && error.message === 'invalid_response' ? 'invalid_response' : 'desktop_unavailable';
    } finally { if (!disposed) { controller.loading = false; refresh(); if (saveCompletions) badge.sync(unread().size, true); } }
  }
  const reconnecting = signal(false);
  async function reconnectWorkbench() {
    if (disposed || reconnecting() || editorTransferPending()) return;
    reconnecting.set(true);
    sessionError.set('');
    const projectId = controller.projectId, sessionId = controller.sessionId;
    resetEditor();
    for (const c of controller.conversations.values()) queue.pause(scopeKey(c.scope));
    controller.dispose();
    controller = new DesktopController(call, () => refresh(true), 250);
    historyScope = '';
    historyRequest++;
    historyCache.clear();
    historyPage.set(null);
    pendingCommands.clear();
    try {
      await startWorkbench();
      if (!controller.error && controller.projects.some(p => p.id === projectId)) {
        resetEditor();
        await controller.selectProject(projectId);
        if (controller.sessions.some(s => s.id === sessionId)) controller.selectSession(sessionId);
        restoreEditor();
      }
    } finally {
      reconnecting.set(false);
      refresh();
    }
  }
  if (saveCompletions) {
    void Storage.getItem(completionStorageKey).then(saved => {
      if (disposed) return;
      completions.restore(saved);
      syncCompletions(false);
    }).catch(() => {}).finally(() => { if (!disposed) void startWorkbench(); });
  } else void startWorkbench();
  const dark = () => colorScheme() === 'dark';
  const ink = () => dark() ? t.dark.ink : t.ink;
  const muted = () => dark() ? '#b7c3dd' : t.muted;
  const button = { borderRadius: 10, padding: 10, backgroundColor: 'transparent' };
  let lastChromeActive = false;
  const active = computed(() => {
    if (managed() && snapshot().loading) return lastChromeActive;
    lastChromeActive = !!selectedImported() || (managed() && !pendingDraft() && !!selectedSession()) ||
      !!snapshot().current?.rows.length || !!selectedHistory()?.messages.length;
    return lastChromeActive;
  });
  const safe = () => styleLayout(active(), artAvailable, titleBarHeight());
  const headingShadow = () => dark() || showHeaderInTrim() ? '0 1px 3px #050b21e6' : '0 1px 3px #f8faffe6';
  const measured = (name: string) => (e: { bounds: Bounds }) => props.onGeometry?.(name, e.bounds);
  const sidebarStyle = () => liveSidebar(artAvailable, dark());
  const footer = () => sidebarFooter(layout().sidebar, true); // this view always renders a project tree
  const popup = () => ({ padding: 5, borderRadius: 11, borderWidth: 1, borderColor: '#9baad0',
    backgroundColor: dark() ? '#18294f' : '#e7edf9', boxShadow: '0 5px 18px #0812344d' });
  const menuLabel = () => ({ fontFamily: t.fontFamily, color: ink(), fontSize: 13 });
  const menuItem = { paddingHorizontal: 8, minHeight: 32, justifyContent: 'center', borderRadius: 6 } as const;
  const showHeaderInTrim = () => managed() && artAvailable && active();
  const headerInk = () => showHeaderInTrim() ? t.sidebarInk : ink();
  const laneInset = () => {
    if (!managed()) return layout().inset;
    const available = windowSize().width - sidebarWidth() - (layout().right ? t.rightWidth : 0);
    return Math.max(layout().compact ? 12 : 24, (available - 964) / 2);
  };
  const transcriptInset = () => managed() && !layout().compact ? 22 : 0;
  const sidebarWidth = () => navigation() ? layout().sidebar : 0;
  // Keep the glyph clear of both the traffic lights and the gold corner art.
  const navigationLeft = () => Math.max((titleBar()?.left ?? 0) + 8, sidebarWidth() - 54);
  const navigationHeight = () => titleBarHeight() || 32;
  const newSessionInk = artAvailable ? '#152246' : t.goldSoft;
  // A new conversation gets its own native list so variable-height row and
  // scroll anchors from the previous conversation cannot carry across.
  async function openChatLink(href: string, key: string) {
    if (disposed || key !== scrollScope()) return;
    if (/^https?:\/\//i.test(href)) {
      try { await openUrl(href); }
      catch { if (!disposed && key === scrollScope()) sessionError.set('无法打开网页链接。'); }
      return;
    }
    if (href.startsWith('#')) return; // Markdown anchor, not a local file.
    const scope = controller.current?.scope;
    if (!managed() || pendingDraft() || !scope || scopeKey(scope) !== key) {
      sessionError.set('本地文件链接需要在已保存的工作区会话中打开。');
      return;
    }
    sessionError.set('');
    try { await transport('sessions.manage', { ...scope, action: 'workspaceLink', href }); }
    catch (error) {
      if (disposed || key !== scrollScope()) return;
      const code = error instanceof Error ? error.message : '';
      sessionError.set(code === 'not_found' ? '文件或目录不存在，或不在当前工作区。' :
        code === 'invalid_request' ? '不支持此文件链接。' : '无法在 Finder 中定位此文件，请重试。');
    }
  }
  const transcript = computed(() => renderTranscript(scrollScope()));
  function renderTranscript(scope: string) {
    return <List testID="messages" ref={value => { messageList = value; }} onLayout={measured('messages')} onScroll={onMessageScroll} each={messageRows()} keyExtractor={(row, index) => scope + ':' + (row.key ?? index)} scrollbar={managed() ? { mode: 'hover', motion: { idle: 0, enter: 90, exit: 120 }, vertical: { thumbStyle: { backgroundColor: '#768eb67f' } } } : undefined} initialScrollAtEnd maintainVisibleContentPosition={{ autoscrollToBottomThreshold: followDistance }} estimatedItemSize={88} contentStyle={{ paddingBottom: 12 }} style={{ flex: 1, minHeight: 0 }}>
      {(r, index) => {
        const groupKey = () => pickerScope() + ':' + (r().key ?? index());
        const expanded = () => openGroups().has(groupKey());
        const toggleGroup = () => {
          const key = groupKey(), next = new Set(openGroups());
          if (next.has(key)) next.delete(key); else next.add(key);
          openGroups.set(next);
        };
        const activity = computed(() => r().role === '执行过程' ? JSON.parse(r().body) as TurnActivity : null);
        const activityTitle = () => {
          const turn = activity();
          return turn && [turn.title, `${turn.count} 项操作`, turn.state].filter(Boolean).join(' · ');
        };
        const liveStatus = computed(() => r().role === '运行状态' ? JSON.parse(r().body) as TurnStatus : null);
        const historyProcess = () => r().role === '历史过程';
        const commentary = () => r().presentation === 'progress' || r().role === '目标状态';
        const filesChanged = () => r().changes;
        const foldFiles = () => (filesChanged()?.files.length ?? 0) > 10;
        const savedFailure = () => r().role === '任务失败';
        const disclosure = () => !!activity() || r().role === '工作区变化' || savedFailure() || !!liveStatus() || historyProcess();
        const tool = computed(() => toolCard(r().role, r().body, dark(), r().commandPreview));
        const user = () => r().role === '你';
        const messageWidth = () => Math.max(0, Math.min(680,
          (windowSize().width - sidebarWidth() - (layout().right ? t.rightWidth : 0) - 2 * (laneInset() + transcriptInset())) * .96));
        const rowLayout = (e: { bounds: Bounds }) => {
          measured('message')(e);
          measured(`message-${r().role}`)(e);
          measured(`message-${tool() ? `tool-${tool()!.phase}` : 'row'}`)(e);
        };
        // List can reuse this view for another row; both style and subtree
        // must follow its accessor, not the role at first mount.
        return <View testID="message" onLayout={rowLayout} style={{
          width: activity() || r().role === '工作区变化' ? '100%' : 'fit-content', maxWidth: messageWidth(),
          alignSelf: user() ? 'flex-end' : 'flex-start',
          marginBottom: commentary() ? 14 : 10, paddingVertical: historyProcess() ? 4 : tool() || disclosure() || commentary() ? 7 : 14, paddingHorizontal: historyProcess() ? 0 : tool() || disclosure() || commentary() ? 11 : 18, gap: 6,
          borderRadius: disclosure() ? 10 : tool() ? 8 : 18, borderBottomLeftRadius: disclosure() ? 10 : tool() ? 8 : user() ? 18 : 7,
          borderBottomRightRadius: disclosure() ? 10 : tool() ? 8 : user() ? 7 : 18,
          borderWidth: historyProcess() ? 0 : 1, borderColor: activity()?.error || savedFailure() ? '#ab324868' : tool()?.edge ?? (user() ? '#c5a4687a' : dark() ? '#d3b47766' : t.line),
          backgroundColor: historyProcess() ? 'transparent' : commentary() || disclosure() ? (dark() ? t.dark.glass : t.glass) :
            tool()?.surface ?? (user() ? (dark() ? t.dark.user : '#e8edf9f2') : (dark() ? t.dark.assistant : t.paper)),
          backgroundImage: tool()?.gradient,
          boxShadow: commentary() || tool() || disclosure() ? undefined : (user() ? t.userShadow : dark() ? '0 4px 16px #00000038' : t.assistantShadow),
        }}>
          {liveStatus() ? <View testID="turn-status" style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {liveStatus()!.active ? <TurnPulse color={muted()} /> : liveStatus()!.error || liveStatus()!.label === '执行失败' ? <DesktopIcon testID="turn-status-failed" name="toolError" size={12} color={t.danger} /> : liveStatus()!.label === '已完成' ? <DesktopIcon testID="turn-status-success" name="toolDone" size={12} color={muted()} /> : null}
              <Text testID="turn-status-label" style={{ ...menuLabel(), color: liveStatus()!.error ? t.danger : muted() }}>{liveStatus()!.label}</Text>
            </View>
            {!!liveStatus()!.detail && <Text testID="turn-current-command" class="line-clamp-2" style={{ ...menuLabel(), fontSize: 12, fontFamily: t.monoFont }}>{liveStatus()!.detail}</Text>}
            {!!liveStatus()!.error && <Text testID="turn-error" style={{ ...menuLabel(), color: dark() ? '#ffc1cb' : t.danger }}>{displayedTaskError(liveStatus()!.error)}</Text>}
          </View> : historyProcess() ? <Button testID="history-process-open" onPress={() => goalHistory.set({ projectId: selectedProject(), sessionId: selectedSession(), taskId: r().body })} hoverStyle={controlHover} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3 }}>
            <DesktopIcon name="chevronRight" size={12} color={muted()} /><Text style={menuLabel()}>查看这一轮执行过程</Text>
          </Button> : activity() ? <>
            <Button testID="turn-process" onPress={toggleGroup} accessibilityLabel={`${expanded() ? '收起' : '展开'}工具操作，${activityTitle()}`}
              style={{ minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 7 }} hoverStyle={controlHover}>
              <DesktopIcon name={expanded() ? 'chevronDown' : 'chevronRight'} size={12} color={muted()} />
              <Text class="line-clamp-1" style={{ ...menuLabel(), flex: 1, minWidth: 0 }}>{activityTitle()}</Text>
            </Button>
            {!!activity()!.error && <Text testID="turn-tool-error" style={{ ...menuLabel(), color: dark() ? '#ffc1cb' : t.danger }}>{activity()!.error}</Text>}
            {!!activity()!.activeCommand && <Text testID="turn-active-command" class="line-clamp-2" style={{ ...menuLabel(), fontFamily: t.monoFont, fontSize: 12 }}>{activity()!.activeCommand}</Text>}
            {expanded() && <View testID="turn-activity-details" style={{ gap: 8, paddingLeft: 18, paddingVertical: 3 }}>
              {activity()!.operations.map(step => <View testID="turn-tool-operation" style={{ gap: 3 }}>
                <Text style={{ ...menuLabel(), color: toolCard('工具', step.body, dark())?.color ?? ink() }}>
                  {step.state === 'stopped' ? `${toolCard('工具', step.body, dark())?.label.split(' · ')[0] ?? '工具'} · 未完成` : toolCard('工具', step.body, dark())?.label}
                </Text>
                {!!step.commandPreview && <Text testID="turn-tool-command" style={{ ...menuLabel(), fontFamily: t.monoFont, fontSize: 12 }}>{step.commandPreview}</Text>}
                {!!step.outputPreview && <Text testID="goal-tool-output" style={{ ...menuLabel(), fontFamily: t.monoFont, fontSize: 12 }}>{step.outputPreview}</Text>}
              </View>)}
            </View>}
          </> : savedFailure() ? <>
            <Text testID="saved-task-failure" style={{ ...menuLabel(), color: dark() ? '#ffc1cb' : t.danger }}>{displayedTaskError(r().body)}</Text>
          </>
            : r().role === '工作区变化' ? null : tool() ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <DesktopIcon name={tool()?.phase === 'error' ? 'toolError' : tool()?.phase === 'end' ? 'toolDone' : 'toolStart'} size={12} color={tool()?.color ?? muted()} testID="icon-tool" />
            <Text style={{ flexShrink: 1, minWidth: 0, fontSize: 12, lineHeight: 18, fontFamily: t.fontFamily, color: tool()?.color }}>{tool()?.label ?? ''}</Text>
          </View> : <>
            {r().role !== '你' && r().role !== 'PI 公开文本' && <Text style={{ fontSize: 12, fontFamily: t.fontFamily, color: muted() }}>{r().role}</Text>}
            {!!r().body && <TextView testID={r().presentation === 'answer' ? 'turn-final-answer' : commentary() ? 'turn-progress-text' : undefined} styles={{ root: { color: ink(), fontFamily: t.fontFamily, fontSize: t.font, lineHeight: t.lineHeight }, code: { fontFamily: t.monoFont }, codeBlockCode: { fontFamily: t.monoFont } }} markdown={r().body} selectable onLinkPress={event => void openChatLink(event.url, scope)} />}
          </>}
          {!!r().attachments?.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {r().attachments!.map(asset =>
              <DesktopChatAttachment asset={asset} dark={dark()} onPreview={showHistoryImage}
                testID={'taskId' in asset ? `task-asset-${asset.taskId}-${asset.id}` : `history-asset-${asset.id}`}
                scope={{ projectId: selectedProject(), sessionId: selectedSession() }}
                read={(scope, offset, reveal) => transport('sessions.manage', 'taskId' in asset ?
                  { ...scope, action: 'taskAsset', taskId: asset.taskId, assetId: asset.id, offset, reveal } :
                  { ...scope, action: 'importedAsset', assetId: asset.id, offset, reveal })} />)}
          </View>}
          {filesChanged() && <View testID="workspace-changes" style={{ gap: 6 }}>
            {foldFiles() ? <Button testID="workspace-changes-more" onPress={toggleGroup} accessibilityLabel={expanded() ? '收起改动文件' : '展开改动文件'}
              style={{ minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 7 }} hoverStyle={controlHover}>
              <DesktopIcon name={expanded() ? 'chevronDown' : 'chevronRight'} size={12} color={muted()} />
              <Text style={menuLabel()}>{'工作区变化 · ' + filesChanged()!.files.length + ' 个文件'}</Text>
            </Button> : <Text style={{ ...menuLabel(), fontWeight: '600' }}>
              {filesChanged()!.files.length ? '工作区变化 · ' + filesChanged()!.files.length + ' 个文件' : '工作区变化'}
            </Text>}
            {(!foldFiles() || expanded()) && <>
              {filesChanged()!.files.map(file => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text class="line-clamp-2" style={{ ...menuLabel(), flex: 1, minWidth: 0 }}>{file.path}</Text>
                <Text style={{ ...menuLabel(), color: muted(), minWidth: 28, fontSize: 12 }}>{file.summary}</Text>
              </View>)}
              {filesChanged()?.limited && <Text style={{ ...menuLabel(), color: muted() }}>部分改动超出显示范围</Text>}
            </>}
          </View>}
          {managed() && !!r().continuedMessageId &&
            <Button testID="history-message-continue" style={{ ...menuItem, alignSelf: 'flex-start' }}
              disabled={!!messageLoading()} onPress={() => void expandSavedMessage(r().continuedMessageId!)}>
              <Text style={menuLabel()}>{messageLoading() === r().continuedMessageId ? '正在读取…' : '展开更多正文'}</Text>
            </Button>}
        </View>;
      }}
    </List>;
  }
  return (
    <View testID="desktop-root" style={{ flex: 1, flexDirection: 'row', backgroundColor: dark() ? t.dark.canvas : t.canvas, overflow: 'hidden' }}>
      <Wallpaper sidebar={sidebarWidth()} active={active()} details={layout().right} characters={showCharacters()} />
      {navigation() && <View testID="sidebar" onLayout={measured('sidebar')} style={{ width: layout().sidebar, backgroundColor: sidebarStyle().backgroundColor, backgroundImage: sidebarStyle().backgroundImage, boxShadow: t.sidebarShadow, padding: 16, gap: 10, overflow: 'hidden' }}>
        <SidebarCorners />
        <View testID="sidebar-brand" onLayout={measured('sidebar-brand')} style={{ ...sidebarStyle().brand, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Image src={brandIcon} style={{ width: 28, height: 28 }} /><Text style={{ fontSize: 20, color: t.brand, fontFamily: t.fontFamily, fontWeight: '600', textShadow: '0 1px 3px #02071980' }}>沐码</Text></View>
        <View testID="new-session-frame" onLayout={measured('new-session-frame')} style={{ height: tree.newSessionHeight, marginTop: tree.newSessionMarginTop, flexShrink: 0 }}>
          <NineSlice name="new-session" source={[1400,308]} cuts={[0,210,0,210]} edges={[0,layout().compact ? 32 : 40,0,layout().compact ? 32 : 40]} fill style={{ top: 0, left: 0, right: 0, bottom: 0 }} />
          <Button testID="create-session" style={{ height: tree.newSessionHeight, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' }} disabled={!canStartDraft()} disabledStyle={{ opacity: .4 }} onPress={() => void create()}>
            <DesktopIcon name="newChat" size={14} color={newSessionInk} testID="icon-new-chat" />
            <Text style={{ fontFamily: t.fontFamily, fontSize: layout().compact ? 14 : 16, fontWeight: '600', color: newSessionInk }}>新会话</Text>
          </Button>
        </View>
        <View testID="sidebar-navigation" onLayout={measured('sidebar-navigation')} style={{ flexShrink: 0, marginTop: 4 }}>
          {navigationRows.map(({ icon, label }) => {
            const navStyle = { height: tree.navigationRowHeight, paddingLeft: 4, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'transparent' } as const;
            const content = () => <>
              <DesktopIcon name={icon} color={t.sidebarInk} testID={`icon-nav-${icon}`} onLayout={measured(`icon-nav-${icon}`)} />
              <Text onLayout={measured(`nav-label-${icon}`)} style={{ color: t.sidebarInk, fontFamily: t.fontFamily, fontSize: 14, lineHeight: 22 }}>{label}</Text>
            </>;
            return icon === 'plugins' && (skillsAvailable() || computerAvailable()) ? <Button testID="nav-plugins" onLayout={measured('nav-plugins')} accessibilityLabel={label} style={navStyle} hoverStyle={controlHover} onPress={() => pluginsOpen.set(true)}>{content()}</Button> : managed() && icon === 'more' ? <Menu placement="right" margin={8} popupStyle={{ ...popup(), minWidth: 154 }}
              trigger={<Button testID="nav-more" onLayout={measured('nav-more')} accessibilityLabel={label} style={navStyle}
                disabled={snapshot().loading || !snapshot().projectId} hoverStyle={controlHover}>{content()}</Button>}>
              {backgroundAvailable() && <MenuItem testID="export-session-log" style={menuItem}
                hoverStyle={controlHover} onSelect={() => void exportLog()}><Text style={menuLabel()}>导出会话日志</Text></MenuItem>}
              <MenuItem testID="nav-archived-sessions" style={menuItem} hoverStyle={controlHover} onSelect={() => void openArchive()}>
                <Text style={menuLabel()}>已归档会话</Text>
              </MenuItem>
            </Menu> : icon === 'background' && backgroundAvailable() ?
              <Button testID="nav-background" onLayout={measured('nav-background')} accessibilityLabel={label}
                style={navStyle} hoverStyle={controlHover} onPress={() => backgroundOpen.set(true)}>{content()}</Button> :
              <Button testID={`nav-${icon}-unavailable`} onLayout={measured(`nav-${icon}`)} accessibilityLabel={label} disabled style={navStyle}>{content()}</Button>;
          })}
        </View>
        <View testID="workspace-heading" onLayout={measured('workspace-heading')} style={{ height: tree.workspaceHeight, flexShrink: 0, flexDirection: 'row', alignItems: 'center', marginTop: -2, marginRight: -8, paddingLeft: 4 }}>
          <Text class="line-clamp-1" style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: '500', fontFamily: t.fontFamily, color: t.goldSoft }}>工作区</Text>

        </View>
        <List testID="projects" each={projects()} estimatedItemSize={126} style={{ flex: 1, minHeight: 0 }}>
          {p => <View testID={`project-group-${p().id}`} onLayout={measured(`project-group-${p().id}`)} style={{ height: projectTreeHeight(selectedProject() === p().id, sessions().length + visibleImported().length) }}>
            <View style={{ height: tree.projectHeight }}>
              {selectedProject() === p().id && <NineSlice name="workspace-ribbon" source={[1185,240]} cuts={[0,145,0,140]} edges={[0,36,0,35]} fill style={{ top: -3, left: -12, right: 0, bottom: -3 }} />}
              <Button testID={`project-${p().name}`} style={{ ...button, height: tree.projectHeight, paddingVertical: 7, paddingLeft: 0, paddingRight: tree.projectTextRightInset + (workspaceArchiveAvailable() ? 28 : 0), flexDirection: 'row', gap: 4, alignItems: 'center' }} onPress={() => void project(p().id)}>
                {artAvailable ? <View style={{ width: 22, height: 34, flexShrink: 0 }}><Art name="workspace-shield" style={{ top: 0, left: 0, width: 22, height: 34, objectFit: 'contain' }} /></View> : <DesktopIcon name={selectedProject() === p().id ? 'folderOpen' : 'folder'} color={t.goldSoft} testID={`icon-project-${p().id}`} />}
                <Text testID={`project-label-${p().id}`} onLayout={measured(`project-label-${p().id}`)} class="line-clamp-1" style={{ flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, fontWeight: '500', fontFamily: t.fontFamily, color: selectedProject() === p().id ? '#fff8e8' : '#d7c8a8' }}>{p().name}</Text>
              </Button>
              {workspaceArchiveAvailable() && <View style={{ position: 'absolute', right: 4, top: 7 }}>
                <Menu placement="right" margin={8} popupStyle={{ ...popup(), minWidth: 172 }} trigger={<Button testID={`workspace-menu-${p().id}`} accessibilityLabel="工作区操作" style={{ width: 26, height: 26, justifyContent: 'center', alignItems: 'center' }} hoverStyle={controlHover}><DesktopIcon name="ellipsis" size={16} color={t.goldSoft} /></Button>}>
                  <MenuItem testID={`archive-workspace-${p().id}`} disabled={workspaceArchiveBusy() || sessionPending()} onSelect={() => void hideWorkspace(p().id)} style={menuItem} hoverStyle={controlHover}><Text style={menuLabel()}>归档工作区</Text></MenuItem>
                </Menu>
              </View>}
            </View>
            {selectedProject() === p().id && <View testID="sessions" onLayout={measured('sessions')} style={{ height: (sessions().length + visibleImported().length) * tree.sessionHeight }}>
              {sessions().map((item, index) => {
                const activity = () => snapshot().conversations.get(item.id);
                const row = () => sessionTreeState(item, { projectId: selectedProject(), sessionId: selectedSession() }, snapshot().conversations.get(item.id));
                const selected = computed(() => !selectedImported() && row().selected);
                const working = computed(() => row().working);
                const unreadResult = computed(() => unread().get(scopeKey({ projectId: item.projectId, sessionId: item.id })));
                const preview = previews.read(item.projectId, item.id);
                const shownAt = signal(Date.now());
                const taskStatus = computed(() => sessionPreviewStatus(activity(), submitting.has(item.id)) || (managed() ? '空闲' : ''));
                const metadata = () => sessionDetails().find(s => s.id === item.id);
                const toolsVisible = () => managed() && (selected() || sessionHover() === item.id || sessionMenu() === item.id);
                const pinned = () => metadata()?.pinned === true;
                const archiveLabel = '归档会话';
                const pinLabel = () => pinned() ? '取消置顶' : '置顶会话';
                const controls = { width: 24, height: 23, alignItems: 'center', justifyContent: 'center', borderRadius: 5 } as const;
                const previewInk = { fontFamily: t.fontFamily, color: '#d3d3d7', fontSize: 12, lineHeight: 17 };
                const last = index === sessions().length - 1 && visibleImported().length === 0;
                const mid = tree.sessionHeight / 2;
                return <View onMouseEnter={() => sessionHover.set(item.id)} onMouseLeave={() => sessionHover.set('')}
                    style={{ height: tree.sessionHeight }}>
                  <View testID={`branch-stem-${item.id}`} style={{ position: 'absolute', pointerEvents: 'none', left: tree.branchX, top: 0, height: last ? mid : tree.sessionHeight, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: '#dfcc9a99' }} />
                  <View style={{ position: 'absolute', pointerEvents: 'none', left: tree.branchX, top: mid, width: tree.branchWidth, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#dfcc9a99' }} />
                  <Button testID={`session-${item.title}`} onLayout={measured(`session-row-${item.id}`)} selected={selected()} accessibilityLabel={`${item.title}${working() ? '，任务处理中' : ''}${unreadResult() === 'succeeded' ? '，有未读的完成结果' : unreadResult() === 'failed' ? '，有未读的失败结果' : ''}`} style={{ height: tree.sessionHeight - 4, marginTop: 2, marginLeft: tree.branchX + tree.branchWidth, paddingLeft: 10, paddingRight: toolsVisible() ? 80 : 9, justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: selected() ? '#e2be70b8' : 'transparent', backgroundImage: selected() ? 'linear-gradient(90deg, #526fb879, #2b468b55 72%, #142a5e38)' : undefined, backgroundColor: 'transparent' }} hoverStyle={controlHover} onPress={() => session(item.id)}
                    tooltip={<Tooltip testID={`session-preview-${item.id}`} placement="right" align="start" offset={18} margin={8} delay={500}
                      onOpen={() => shownAt.set(Date.now())}
                      style={{ width: 244, padding: 14, gap: 6, borderRadius: 12, backgroundColor: '#29292b', boxShadow: '0 4px 14px #00000030' }}>
                      <Text style={{ ...previewInk, color: '#fff', fontSize: 14, fontWeight: '500', lineHeight: 20, numberOfLines: 3 }}>{item.title}</Text>
                      {preview && <Text style={{ ...previewInk, numberOfLines: 2, textOverflow: 'ellipsis-middle' }}>{metadata()?.preview?.workspacePath ?? preview.workspaceLabel}</Text>}
                      {preview && <Text style={previewInk}>{sessionAge(preview.createdAt, shownAt())}</Text>}
                      {taskStatus() && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                        {managed() && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: working() ? '#e5ca8c' : '#aeb8cd' }} />}
                        <Text style={previewInk}>{taskStatus()}</Text>
                      </View>}
                    </Tooltip>}>
                    <Text testID={`session-label-${item.id}`} class="line-clamp-1" style={{ fontSize: 13, fontFamily: t.fontFamily, color: selected() ? '#fff8e8' : '#d7c8a8' }}>{item.title}</Text>
                  </Button>
                  {toolsVisible() && <View style={{ position: 'absolute', right: 5, top: 5, flexDirection: 'row', gap: 2 }}>
                    <Menu placement="right" margin={8} popupStyle={{ ...popup(), minWidth: 172 }}
                      onOpenChange={e => sessionMenu.set(e.open ? item.id : '')}
                      trigger={<Button style={controls} hoverStyle={controlHover} focusVisibleStyle={controlFocus}
                        testID={`session-menu-${item.id}`} accessibilityLabel="会话操作">
                        <DesktopIcon name="ellipsis" size={14} color={t.sidebarInk} />
                      </Button>}>
                      {([
                        ['pin', pinLabel()], ['rename', '重命名'], ['fork', '分叉会话'],
                        ['copy', '复制 Session ID'], ['reveal', '在 Finder 中显示'], ['archive', archiveLabel],
                      ] as const).map(([action, label]) => <>
                        {(action === 'copy' || action === 'archive') && <MenuSeparator style={{ height: 1, marginVertical: 3, backgroundColor: '#97a5c77f' }} />}
                        <MenuItem testID={`session-action-${action}`} style={menuItem} hoverStyle={controlHover}
                          disabled={sessionPending() || ((action === 'archive' || action === 'fork') && working())}
                          onSelect={() => {
                            if (action === 'rename') {
                              renameTitle.set(item.title); rename.set(item.id);
                              setTimeout(() => { if (rename() === item.id) { renameInput?.focus(); renameInput?.setSelection(0, item.title.length); } }, 0);
                            } else void sessionAction(action, item.id);
                          }}>
                          <Text style={menuLabel()}>{label}</Text>
                        </MenuItem>
                      </>)}
                    </Menu>
                    {([['archive', archiveLabel, 'archive'], ['pin', pinLabel(), 'pin']] as const).map(([action, label, icon]) =>
                      <Button testID={`session-quick-${action}-${item.id}`} accessibilityLabel={label} style={controls}
                        disabled={sessionPending() || (action === 'archive' && working())}
                        hoverStyle={controlHover} focusVisibleStyle={controlFocus}
                        tooltip={<Tooltip placement="bottom" offset={5} delay={450} style={{ backgroundColor: '#29292b', borderRadius: 6, padding: 6 }}>
                          <Text style={{ ...previewInk, color: '#fff' }}>{label}</Text></Tooltip>}
                        onPress={() => void sessionAction(action, item.id)}>
                        <DesktopIcon name={icon} size={13} color={action === 'pin' && pinned() ? t.goldSoft : t.sidebarInk} />
                      </Button>)}
                  </View>}
                  {working() ? <SessionActivity id={item.id} animated={selected()} onLayout={measured(`session-activity-${item.id}`)} /> :
                    unreadResult() && <View testID={`session-result-${item.id}-${unreadResult()}`} style={{
                      position: 'absolute', pointerEvents: 'none', left: tree.branchX, top: mid - 4, width: 8, height: 8,
                      borderRadius: 4, borderWidth: 1, borderColor: '#102147',
                      backgroundColor: unreadResult() === 'succeeded' ? '#48d597' : '#ff636f',
                    }} />}
                </View>;
              })}
              {visibleImported().map((item, index) => {
                const selected = () => selectedImported()?.id === item.id;
                const last = index === visibleImported().length - 1;
                const mid = tree.sessionHeight / 2;
                return <View style={{ height: tree.sessionHeight }}>
                  <View style={{ position: 'absolute', pointerEvents: 'none', left: tree.branchX, top: 0,
                    height: last ? mid : tree.sessionHeight, borderLeftWidth: 1, borderStyle: 'dashed', borderColor: '#dfcc9a99' }} />
                  <View style={{ position: 'absolute', pointerEvents: 'none', left: tree.branchX, top: mid,
                    width: tree.branchWidth, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#dfcc9a99' }} />
                  <Button testID={`imported-session-${item.id}`} accessibilityLabel={item.title} selected={selected()}
                    style={{ height: tree.sessionHeight - 4, marginTop: 2, marginLeft: tree.branchX + tree.branchWidth,
                      paddingHorizontal: 10, justifyContent: 'center', borderRadius: 6, borderWidth: 1,
                      borderColor: selected() ? '#e2be70b8' : 'transparent', backgroundColor: selected() ? '#526fb879' : 'transparent' }}
                    hoverStyle={controlHover} onPress={() => openImported(item)}>
                    <Text class="line-clamp-1" style={{ fontSize: 13, fontFamily: t.fontFamily, color: selected() ? '#fff8e8' : '#d7c8a8' }}>{item.title}</Text>
                  </Button>
                </View>;
              })}
            </View>}
          </View>}
        </List>
        {showCharacters() && footer().mascotVisible && <Art testID="sidebar-mascot" name="chibi" style={{ left: layout().sidebar * .52 - footer().mascotWidth / 2, bottom: footer().mascotBottom, width: footer().mascotWidth, height: Math.min(260, windowSize().height * .38), objectFit: 'contain', objectPosition: 'center bottom', opacity: .22, filter: 'brightness(1.08) contrast(1.04)' }} />}
        <View testID="sidebar-footer" onLayout={measured('sidebar-footer')} style={{ height: footer().height, flexShrink: 0, marginHorizontal: -16, marginBottom: -16, zIndex: managed() ? 5 : undefined }}>
          <Art testID="sidebar-swag" name="sidebar-swag" style={{ top: 0, left: 0, right: 0, height: footer().swagHeight, objectFit: 'fill', filter: 'brightness(1.1) saturate(1.04) contrast(1.04)' }} />
          <Button testID="settings-trigger" onLayout={measured('sidebar-settings')} accessibilityLabel="设置" onPress={() => settingsOpen.set(true)}
            hoverStyle={controlHover} activeStyle={controlPressed} focusVisibleStyle={controlFocus}
            style={{ ...controlSurface, marginTop: footer().settingsTop, marginHorizontal: footer().settingsInset,
              height: footer().settingsHeight, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 20 }}>
            <DesktopIcon name="settings" color={t.sidebarInk} testID="icon-settings" />
            <Text style={{ color: t.sidebarInk, fontSize: 14, fontFamily: t.fontFamily }}>设置</Text>
          </Button>
        </View>
      </View>}
      <View testID="chat-column" onLayout={measured('chat-column')} style={{ flex: 1, minWidth: 0 }}>
        <TopTrim active={active()} />
        <View testID="header-safe-area" onLayout={measured('header-safe-area')} style={{ height: showHeaderInTrim() ? Math.max(titleBarHeight(), 20) : safe().headerTop, flexShrink: 0 }} />
        <View testID="chat-header" onLayout={measured('chat-header')} style={{ zIndex: 2, height: showHeaderInTrim() ? 77 - Math.max(titleBarHeight(), 20) : safe().headerBody,
          flexShrink: 0, paddingHorizontal: managed() ? 26 : layout().inset, paddingTop: showHeaderInTrim() ? 0 : 4, gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text testID="chat-title" onLayout={measured('chat-title')} class="line-clamp-1" style={{ flex: 1, minWidth: 0, color: headerInk(), textShadow: headingShadow(), fontFamily: t.fontFamily, fontSize: showHeaderInTrim() ? 14 : layout().compact ? 16 : 18, lineHeight: 24, fontWeight: '600' }}>{title()}</Text>
            {switchingSession() === 'slow' && <Text testID="session-switch-pending" style={{ fontFamily: t.fontFamily, color: headerInk(), fontSize: 11 }}>正在切换…</Text>}
            {!selectedImported() && <Button testID="toggle-details" style={{ padding: 6, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 4 }} disabled={windowSize().width < 1100} onPress={() => right.set(!right())}>
              <Text style={{ fontFamily: t.fontFamily, fontSize: 12, color: headerInk(), textShadow: headingShadow() }}>{layout().right ? '收起详情' : '任务详情'}</Text>
              <DesktopIcon name="panel" mirror color={headerInk()} size={14} testID="icon-details" />
            </Button>}
          </View>
          {!showHeaderInTrim() && <Text testID="selection" onLayout={measured('selection')} class="line-clamp-1" style={{ maxWidth: '100%', fontFamily: t.fontFamily, fontSize: 11, lineHeight: 16, color: headerInk(), textShadow: headingShadow(), alignSelf: 'flex-start' }}>{`项目 ${snapshot().projects.find(p => p.id === snapshot().projectId)?.name ?? '—'}`}</Text>}
        </View>
        <View testID="chat-body" onLayout={measured('chat-body')} style={{ flex: 1, minHeight: 0, paddingHorizontal: laneInset(), paddingTop: managed() ? 4 : 12, paddingBottom: safe().bottom, gap: 8 }}>
          {selectedImported() ? <DesktopImportedHistory dark={dark()} projectId={selectedProject()} sessionId={selectedImported()!.id}
            load={request => transport('sessions.manage', request)} /> : <>
          {!managed() && <Text testID="status" style={{ fontFamily: t.fontFamily, fontSize: 12, color: muted() }}>{status()}</Text>}
          {!!((!managed() || snapshot().error) && error() || sessionError()) && <View testID="error" style={{ alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 9,
            paddingHorizontal: 10, paddingVertical: 6, backgroundColor: dark() ? t.dark.assistant : t.paper, borderWidth: 1, borderColor: '#ab324868' }}>
            <Text style={{ fontFamily: t.fontFamily, color: dark() ? '#ffc1cb' : t.danger, fontSize: 13 }}>{sessionError() || error()}</Text>
          </View>}
          {props.persistentHistory && (connectionLost() || snapshot().error === 'desktop_unavailable' || snapshot().current?.error === 'desktop_unavailable') &&
            <Button testID="reconnect-workbench" disabled={reconnecting()} onPress={() => void reconnectWorkbench()}
              style={{ alignSelf: 'flex-start', padding: 10, borderRadius: 8, backgroundColor: dark() ? '#25314b' : '#e8edf6' }}>
              <Text style={{ color: ink(), fontSize: 13 }}>{reconnecting() ? '正在重新连接…' : '重新连接'}</Text>
            </Button>}
          {props.persistentHistory && !pendingDraft() && !!snapshot().current && !selectedHistory() && historyState() === 'loading' &&
            <Text testID="history-loading" style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 12 }}>正在读取历史…</Text>}
          {props.persistentHistory && historyState() === 'error' && !!snapshot().current &&
            <Button testID="history-retry" onPress={() => void loadHistory(!!selectedHistory())} style={{ ...button, alignSelf: 'flex-start' }}>
              <Text style={{ fontFamily: t.fontFamily, color: ink(), fontSize: 12 }}>历史读取失败 · 重试</Text>
            </Button>}
          {!!selectedHistory()?.before && <Button testID="history-older" disabled={historyState() === 'loading'}
            onPress={() => void loadHistory(true)} style={{ ...button, alignSelf: 'flex-start' }}>
            <Text style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 12 }}>加载更早消息</Text>
          </Button>}
          {!active() && (!props.persistentHistory || historyState() === 'ready') && !managed() && <View testID="empty-state" style={{ padding: layout().compact ? 14 : 24, gap: 10, flexShrink: 0, backgroundColor: dark() ? t.dark.glass : t.glass, backdropFilter: 'blur(8px)', borderRadius: 14 }}><Text style={{ fontFamily: t.fontFamily, fontSize: layout().compact ? 20 : 27, lineHeight: layout().compact ? 24 : 32, fontWeight: '600', color: ink() }}>从一个真实任务开始</Text><Text style={{ fontFamily: t.fontFamily, fontSize: t.font, lineHeight: t.lineHeight, color: muted() }}>选择项目与会话后发送消息。这里只展示 Host 返回的公开文本、工具动作与任务状态；没有预填任务结果。</Text></View>}
          <View style={{ flex: 1, minHeight: 0, marginHorizontal: transcriptInset() }}>
          {transcript()}
          {awayFromLatest() && <Button testID="jump-to-latest" accessibilityLabel="回到最新消息" onPress={goToLatest}
            hoverStyle={controlHover} activeStyle={controlPressed} focusVisibleStyle={controlFocus}
            tooltip={<Tooltip placement="top"><Text style={menuLabel()}>回到最新消息</Text></Tooltip>}
            style={{ ...popup(), position: 'absolute', right: 10, bottom: 6, zIndex: 2,
              width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }}>
            <DesktopIcon name="chevronDown" size={16} color={ink()} />
          </Button>}
          </View>
          {hasQueuedRows() && <DesktopTurnQueue scope={pickerScope()} rows={queuedRows()} edit={editTurn()} status={queueStatus()} canResume={canResume()}
            dark={dark()} ink={ink()} muted={muted()} font={t.fontFamily} onLayout={measured('turn-queue')}
            onEdit={setEdit} onSave={() => {
              const edit = editTurn(); if (edit && queue.edit(pickerScope(), edit.id, edit.text)) { queueChanged(); setEdit(null); }
            }} onRemove={id => {
              queue.remove(pickerScope(), id); queueChanged(); refresh();
            }} onResume={() => pumpQueue(true)} />}
          <View testID="composer-safe-area" onLayout={measured('composer-safe-area')} style={{ paddingTop: safe().composerTop, paddingBottom: safe().composerBottom, flexShrink: 0 }}>
            {teamGoal() && <View testID="team-goal-status" onLayout={measured('team-goal-status')} style={{ flexShrink: 0, height: 40, marginBottom: 6,
              paddingHorizontal: 10, gap: 8, flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: dark() ? t.dark.glass : t.glass }}>
              <Text testID="goal-bar-state" style={{ fontFamily: t.fontFamily, color: ink(), fontSize: 12, flexShrink: 0, numberOfLines: 1 }}>{snapshot().current?.stopping ? '正在停止' : teamGoalStatuses[teamGoal()!.status]}</Text>
              <Button testID="team-member-details" accessibilityLabel="展开目标详情" onPress={() => goalDetailsOpen.set(true)} hoverStyle={controlHover}
                style={{ flex: 1, minWidth: 0, height: 32, justifyContent: 'center' }}>
                <Text testID="goal-bar-summary" style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 12, numberOfLines: 1 }}>{teamGoal()!.objective}</Text>
              </Button>
              <DesktopGoalTime goal={teamGoal()!} color={muted()} compact />
              {['queued', 'running'].includes(teamGoal()!.status) && <Button testID="goal-bar-pause" accessibilityLabel="暂停目标" onPress={stop} disabled={!canStop()}
                style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }} disabledStyle={{ opacity: .4 }}><Text style={menuLabel()}>Ⅱ</Text></Button>}
              {canResumeGoal() && <Button testID="team-goal-resume" accessibilityLabel="继续目标模式" onPress={resumeGoal} onLayout={measured('team-goal-resume')}
                style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Text style={menuLabel()}>▷</Text></Button>}
              {['paused', 'blocked', 'waiting', 'completed'].includes(teamGoal()!.status) && <Button testID="clear-goal" accessibilityLabel="删除目标，保留聊天和文件" onPress={() => void clearGoal()}
                style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }} hoverStyle={controlHover}><DesktopIcon name="trash" size={14} color={muted()} /></Button>}
              <Button testID="goal-bar-expand" accessibilityLabel="展开目标详情" onPress={() => goalDetailsOpen.set(true)}
                style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Text style={menuLabel()}>↗</Text></Button>
            </View>}
            <View testID="composer" onLayout={measured('composer')}
              onFileDrop={event => void dropAttachments(event.uris)} style={{ flexShrink: 0,
              height: safe().composerHeight + (files().length ? composerAttachmentHeight + 8 : 0),
              paddingHorizontal: safe().composerPaddingX, paddingBottom: safe().composerPaddingBottom,
              paddingTop: safe().composerPaddingTop, gap: 8 }}>
              <View testID="composer-backdrop" onLayout={measured('composer-backdrop')} style={{
                position: 'absolute', pointerEvents: 'none',
                ...(artAvailable ? composerFrame.backing : { top: 0, left: 0, right: 0, bottom: 0, borderRadius: 26 }),
                backgroundColor: t.composerBase, backgroundImage: dark() ? t.darkComposerGradient : t.composerGradient,
                backdropFilter: 'blur(8px) saturate(.88)', boxShadow: t.composerShadow,
              }} />
              {artAvailable && <NineSlice testID="composer-frame" name="composer-frame" source={[1800,588]}
                cuts={[170,120,115,120]} edges={[72,54,52,54]} topCenter={360} onLayout={measured('composer-frame')}
                onCenterLayout={measured('composer-bow')} style={{ top: composerFrame.top, left: composerFrame.left,
                  right: composerFrame.right, bottom: composerFrame.bottom, zIndex: 1 }} />}
              {!!files().length && <Scroll testID="composer-attachments" onLayout={measured('composer-attachments')}
                horizontal scrollbar={{ mode: 'hover' }} style={{ zIndex: 2, height: composerAttachmentHeight, flexShrink: 0 }}
                contentStyle={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {files().map((asset, index) => <View style={{ height: 30, flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                  {asset.image ? <Button testID={`attachment-preview-${index}`} accessibilityLabel={`放大第 ${index + 1} 张图片`}
                    onPress={() => showDraftImage(asset)} focusVisibleStyle={controlFocus}
                    style={{ width: 30, height: 30, borderRadius: 6, alignItems: 'center', justifyContent: 'center' }}>
                    <Image src={asset.url} style={{ width: 30, height: 30, borderRadius: 6, objectFit: 'cover' }} />
                  </Button> : <Text class="line-clamp-1" style={{ color: t.composerInk, maxWidth: 110 }}>{asset.file.name}</Text>}
                  <Button testID={`remove-image-${index}`} accessibilityLabel={`移除第 ${index + 1} 张图片`}
                    disabled={uploading()} onPress={() => removeImages(index)} hoverStyle={controlHover}
                    style={{ width: 19, height: 19, borderRadius: 9.5, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: '#101b35e6' }}>
                    <Text style={{ color: t.composerInk, fontFamily: t.fontFamily, fontSize: 12 }}>×</Text>
                  </Button>
                </View>)}
                <Text style={{ color: t.composerInk, fontFamily: t.fontFamily, fontSize: 12, numberOfLines: 1 }}>
                  {uploading() ? '正在准备附件…' : hasImage() && !modelCanSee() ? '请选择支持图片的模型' : `${files().length} 个附件`}
                </Text>
              </Scroll>}
              <Input testID="prompt" onLayout={measured('prompt')}
                multiline submitBehavior="submit" scrollbar={{ mode: 'hover' }} accessibilityLabel="任务输入"
                style={{ minHeight: 32, flex: 1, zIndex: 2, padding: 0,
                  fontFamily: t.fontFamily, fontSize: t.composerFont, lineHeight: t.lineHeight, backgroundColor: 'transparent',
                  color: t.composerInk, caretColor: t.caret, placeholderColor: t.placeholder }}
                placeholder="发消息或创建任务" autoCapitalize="none" autoCorrect={false} maxLength={4096}
                value={draft()} onChange={e => draft.set(e.value)} onPaste={e => { attachImages(e.files); if (e.uris.length) void dropAttachments(e.uris); }}
                disabled={uploading() || (!!pendingDraft() && busy())} onSubmit={() => void send()} />
              <View testID="composer-actions" onLayout={measured('composer-actions')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 2, height: safe().composerActionHeight, flexShrink: 0 }}>
                {managed() && <Menu testID="composer-add-menu" placement="top" offset={9} margin={12} popupStyle={{ ...popup(), minWidth: 172 }}
                  trigger={<Button testID="composer-add" onLayout={measured('composer-add')} accessibilityLabel="添加或切换模式"
                    style={{ ...controlSurface, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
                      borderWidth: 1, borderColor: '#ddc083', backgroundColor: goalSelected() ? t.accent : '#dde5f5dc' }}
                    hoverStyle={{ backgroundColor: goalSelected() ? '#7491cb' : '#eff4ff' }}
                    activeStyle={{ backgroundColor: '#aabbdf' }} focusVisibleStyle={{ borderColor: '#f3ddb2' }}>
                    <DesktopIcon name="plus" size={16} color={goalSelected() ? '#fffaf0' : '#25395e'} />
                  </Button>}>
                  {backgroundAvailable() && <MenuItem testID="choose-attachments" onSelect={() => void chooseAttachments()}
                    disabled={uploading() || files().length >= 8} style={menuItem} hoverStyle={controlHover}>
                    <Text style={menuLabel()}>添加文件</Text>
                  </MenuItem>}
                  <MenuItem testID="team-goal-toggle" onLayout={measured('team-goal-toggle')} checked={goalSelected()} disabled={!canSelectGoal()}
                    onSelect={toggleGoal} style={menuItem} hoverStyle={controlHover}>
                    <Text style={menuLabel()}>目标模式</Text>
                  </MenuItem>
                  {canResumeGoal() && <MenuItem testID="team-goal-resume-menu" onSelect={resumeGoal} style={menuItem} hoverStyle={controlHover}>
                    <Text style={menuLabel()}>继续目标模式</Text>
                  </MenuItem>}
                </Menu>}
                {goalSelected() && <Text testID="team-goal-selected" style={{ fontFamily: t.fontFamily, color: t.goldSoft, fontSize: 12 }}>目标模式</Text>}
                <View style={{ flex: 1, minWidth: 0 }} />
                {!!retryTask() && <Button testID="retry-task" onPress={resumeTask}
                  style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={{ ...menuLabel(), color: t.composerInk }}>继续上次任务</Text></Button>}
                {stopMode() && queueIntent() && <Button testID="stop-current-task" accessibilityLabel="停止当前任务" onPress={stop} disabled={!canStop()}
                  hoverStyle={controlHover} activeStyle={controlPressed} focusVisibleStyle={controlFocus} disabledStyle={{ opacity: .48 }}
                  style={{ ...controlSurface, flexShrink: 0, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                  <DesktopIcon name="stop" size={14} color={t.composerInk} />
                </Button>}
                <DesktopModelPicker scope={pickerScope()} models={catalog()?.options ?? []} choice={modelChoice(pickerScope())}
                  disabled={pickerDisabled()} locked={busy()} dark={dark()} art={artAvailable} onLayout={measured('model-picker')} onPopupLayout={measured('model-popup')}
                  onChange={chooseModel} />
                <Button testID="primary-action" onLayout={measured('primary-action')} accessibilityLabel={queueIntent() ? '排队发送' : stopMode() ? goalInFlight() ? '停止目标模式' : '停止生成' : '发送'} style={{ width: safe().composerActionHeight, height: safe().composerActionHeight, borderRadius: safe().composerActionHeight / 2, backgroundColor: t.accent, backgroundImage: t.sendGradient, borderWidth: 1, borderColor: '#e1cfaad1', boxShadow: '0 4px 12px #1a326c47', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} disabled={queueIntent() ? !canEnqueue() : stopMode() ? !canStop() : disabled()} disabledStyle={{ opacity: .48 }} onPress={() => queueIntent() ? enqueue() : stopMode() ? stop() : send()}><DesktopIcon name={queueIntent() ? 'queue' : stopMode() ? 'stop' : 'send'} color="#fffaf0" size={16} testID={queueIntent() ? 'icon-queue' : stopMode() ? 'icon-stop' : 'icon-send'} /></Button>
              </View>
            </View>
          </View>
          {badgeFailed() && <Button testID="dock-badge-retry" onPress={() => badge.sync(unread().size, true)} style={{ alignSelf: 'center', padding: 6 }}>
            <Text style={menuLabel()}>应用角标未更新，点此重试</Text>
          </Button>}
          {!!attachmentError() && <Text testID="attachment-error" style={{ alignSelf: 'center', backgroundColor: dark() ? t.dark.glass : t.paper,
            borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4, fontFamily: t.fontFamily, color: ink(), fontSize: 12 }}>{attachmentError()}</Text>}
          {showStatistics() && <DesktopComposerStatistics scope={pickerScope()} data={statistics.read(snapshot().current?.scope)} dark={dark()} art={artAvailable}
            height={safe().previewHeight} onLayout={measured('composer-statistics')} onTriggerLayout={measured('round-statistics')}
            onMetricsLayout={measured('statistics-metrics')} onPopupLayout={measured('statistics-popup')} />}
          </>}
        </View>
        {!active() && <BottomTrim width={windowSize().width - sidebarWidth() - (layout().right ? t.rightWidth : 0)} onLayout={measured('bottom-trim')} />}
      </View>
      {layout().right && <View testID="details-panel" style={{ width: t.rightWidth, padding: 20, paddingTop: Math.max(20, titleBarHeight() + 8), gap: 18, backgroundColor: dark() ? t.dark.details : '#f2f6fdd1', backdropFilter: 'blur(12px)', borderLeftWidth: 1, borderColor: '#c5a46885' }}>
        <Text style={{ fontFamily: t.fontFamily, fontSize: 16, color: ink(), fontWeight: '600' }}>任务详情</Text><Text style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 13 }}>当前会话</Text><Text style={{ fontFamily: t.fontFamily, color: ink() }}>{title()}</Text><Text style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 13 }}>{status()}</Text><Text style={{ fontFamily: t.fontFamily, color: ink(), fontSize: 13 }}>{`任务 ID：${snapshot().current?.task?.id ?? '尚未提交'}`}</Text><Text style={{ fontFamily: t.fontFamily, fontSize: 12, color: muted() }}>停止响应不等于工具已退出。只有终态且事件排空才能确认本次读取结束。工具过程在对话内按真实顺序展示，此面板不生成思考文本或虚构任务。</Text>
        {managed() && backgroundAvailable() && !!snapshot().current?.scope && !pendingDraft() &&
          <DesktopWorkspaceTools scope={{ projectId: selectedProject(), sessionId: selectedSession() }} call={transport} dark={dark()} />}
      </View>}
      {titleBarHeight() > 0 && <View testID="window-drag-region" onLayout={measured('window-drag-region')} desktop={{ windowDrag: true }} style={{ position: 'absolute', top: 0, left: navigationLeft() + 32, right: (titleBar()?.right ?? 0) + 8, height: titleBarHeight(), zIndex: 8 }} />}
      <Button testID="toggle-navigation" onLayout={measured('toggle-navigation')} accessibilityLabel={navigation() ? '收起侧栏' : '展开侧栏'} onPress={() => navigation.set(!navigation())}
        hoverStyle={controlHover} activeStyle={controlPressed} focusVisibleStyle={controlFocus}
        style={{ ...controlSurface, position: 'absolute', top: 0, left: navigationLeft(), width: 32, height: navigationHeight(), zIndex: 9, alignItems: 'center', justifyContent: 'center' }}>
        <DesktopIcon name="panel" color={navigation() ? t.sidebarInk : artAvailable ? t.brand : ink()} testID="icon-navigation" />
      </Button>
      {goalEditor() && <DesktopGoalEditor goal={goalEditor()!} save={text => saveGoalUpdate(text, goalEditor()!)} close={() => goalEditor.set(null)} dark={dark()} />}
      {goalHistory() && <DesktopGoalHistory scope={goalHistory()!} call={transport} close={() => goalHistory.set(null)} dark={dark()} />}
      {goalDetailsOpen() && teamGoal() && <Dialog testID="goal-details-dialog" accessibilityLabel="目标详情" animation="none" onOpenChange={event => { if (!event.open) goalDetailsOpen.set(false); }}
        style={{ position: 'absolute', width: Math.min(680, windowSize().width - 32), height: Math.min(580, windowSize().height - 48), left: Math.max(16, (windowSize().width - 680) / 2), top: Math.max(24, (windowSize().height - 580) / 2), padding: 16, gap: 10, borderRadius: 14, borderWidth: 1, borderColor: t.line, backgroundColor: dark() ? '#111d37fa' : '#f6f8fffa' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ ...menuLabel(), fontSize: 16 }}>目标详情</Text>
          <Button testID="goal-details-close" onPress={() => goalDetailsOpen.set(false)} style={menuItem}><Text style={menuLabel()}>关闭</Text></Button>
        </View>
        <Scroll testID="goal-details-scroll" style={{ flex: 1 }} contentStyle={{ gap: 10 }}>
          <Text style={menuLabel()}>{`目标模式 · ${teamGoalStatuses[teamGoal()!.status]} · 第 ${teamGoal()!.round} 轮`}</Text>
          <Text style={menuLabel()}>{teamGoal()!.objective}</Text>
              {!!teamGoal()!.members?.length && <Scroll style={{ maxHeight: 170 }} contentStyle={{ gap: 8 }}>
                {teamGoal()!.members!.map(member => <View style={{ gap: 3 }}>
                  <Text style={{ ...menuLabel(), color: ink() }}>{`${member.role === 'verifier' ? '独立验收' : '执行'} · ${member.id} · ${teamGoal()!.status === 'paused' && ['queued', 'running'].includes(member.state) ? '已停止' : {
                    queued: '排队中', running: '进行中', completed: '已结束', blocked: '待恢复',
                  }[member.state]}`}</Text>
                  <Text style={{ ...menuLabel(), color: muted(), fontSize: 12 }}>{`${member.requests} 次用量记录 · 输入 ${member.inputTokens.toLocaleString('zh-CN')} · 输出 ${member.outputTokens.toLocaleString('zh-CN')}`}</Text>
                  {member.outcome && <Text style={menuLabel()}>{`工具成功 ${member.outcome.toolsSucceeded} · 失败 ${member.outcome.toolsFailed} · 验收证据 ${member.outcome.evidenceCount}`}
                    {member.outcome.code === 'rejected' ? ' · 独立验收未通过' : member.outcome.code === 'missing_verdict' ? ' · 缺少验收结论' :
                      member.outcome.code === 'tool_failure' ? ' · 验收工具失败' : ''}</Text>}
                  {!!member.files.length && <Text style={menuLabel()}>{member.files.join(' · ')}</Text>}
                </View>)}
              </Scroll>}
              {teamGoal()!.toolPreviewLimited && <Text style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 12 }}>聊天仅显示部分工具事件，完整事件已存入任务记录。</Text>}
              {teamGoal()!.lastGap && <TextView testID="goal-detail-gap" markdown={goalSummaryInChat(messageRows(), teamGoal()!.lastGap!) ? '验收说明已显示在聊天记录中；完整过程可通过下方入口查看。' : teamGoal()!.lastGap!} selectable onLinkPress={event => void openChatLink(event.url, pickerScope())} styles={{ root: { fontFamily: t.fontFamily, color: ink(), fontSize: 13, lineHeight: 20 } }} />}
              {teamGoal()!.checks?.map(check => <Text style={menuLabel()}>{`${check.passed ? '✓' : '○'} ${check.requirement}`}</Text>)}
              {teamGoal()!.status !== 'completed' && <Button testID="goal-edit" onPress={() => { goalDetailsOpen.set(false); goalEditor.set({ ...teamGoal()! }); }} style={menuItem} hoverStyle={controlHover}>
                <Text style={menuLabel()}>修改目标</Text>
              </Button>}
              <Button testID="goal-process-open" onPress={() => { goalDetailsOpen.set(false); goalHistory.set({ projectId: selectedProject(), sessionId: selectedSession(), taskId: teamGoal()!.taskId }); }} style={menuItem} hoverStyle={controlHover}>
                <Text style={menuLabel()}>查看完整执行记录</Text>
              </Button>
              {!!snapshot().current?.droppedRows && <Text style={menuLabel()}>较早过程已从当前视图折叠，可在完整执行记录中查看。</Text>}
        </Scroll>
      </Dialog>}
      {workspaceChoice() && <Dialog testID="new-session-directory" accessibilityLabel="选择新会话的目录" animation="none"
        onOpenChange={e => { if (!e.open) closeWorkspaceChoice(); }}
        style={{ ...popup(), position: 'absolute', left: Math.max(8, (windowSize().width - 460) / 2),
          top: Math.max(8, (windowSize().height - 380) / 2), width: Math.min(460, windowSize().width - 16),
          height: Math.min(380, windowSize().height - 16), padding: 14, gap: 8 }}>
        <Text style={{ ...menuLabel(), fontSize: 17, fontWeight: '600' }}>选择新会话的目录</Text>
        <Text style={{ ...menuLabel(), color: muted() }}>选择已有工作区，或添加一个文件夹。</Text>
        <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 4 }}>
          {projects().map(item => workspacePaths().has(item.id) && <Button testID={`new-session-project-${item.id}`}
            disabled={workspaceBusy()} style={{ ...menuItem, ...controlSurface, minHeight: 46 }} hoverStyle={controlHover} focusVisibleStyle={controlFocus}
            onPress={() => void selectWorkspace(() => ({ ...item, path: workspacePaths().get(item.id) }))}>
            <Text class="line-clamp-1" style={menuLabel()}>{item.name}</Text>
            <Text class="line-clamp-1" style={{ ...menuLabel(), color: muted(), fontSize: 11 }}>{workspacePaths().get(item.id)}</Text>
          </Button>)}
        </Scroll>
        {!!workspaceError() && <Text style={{ ...menuLabel(), color: dark() ? '#ffc1cb' : t.danger }}>{workspaceError()}</Text>}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Button testID="new-session-directory-cancel" disabled={workspaceBusy()} style={menuItem} onPress={closeWorkspaceChoice}><Text style={menuLabel()}>取消</Text></Button>
          <Button testID="new-session-directory-browse" disabled={workspaceBusy()} style={{ ...menuItem, ...controlSurface }} hoverStyle={controlHover}
            onPress={() => void selectWorkspace(props.chooseWorkspaceFolder!)}><Text style={menuLabel()}>选择其他文件夹…</Text></Button>
        </View>
      </Dialog>}
      {backgroundOpen() && <Dialog testID="background-tasks" accessibilityLabel="后台任务" animation="none"
        onOpenChange={event => { if (!event.open) backgroundOpen.set(false); }}
        style={{ ...popup(), position: 'absolute', width: Math.min(520, windowSize().width - 16), height: Math.min(410, windowSize().height - 32),
          left: Math.max(8, (windowSize().width - 520) / 2), top: Math.max(16, (windowSize().height - 410) / 2), padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ ...menuLabel(), fontSize: 17, fontWeight: '600' }}>后台任务</Text>
          <Button testID="background-close" style={menuItem} onPress={() => backgroundOpen.set(false)}><Text style={menuLabel()}>关闭</Text></Button>
        </View>
        {backgroundStatus() === 'loading' && <Text style={menuLabel()}>正在读取任务…</Text>}
        {backgroundStatus() === 'error' && <Text style={menuLabel()}>暂时无法读取任务，正在重试。</Text>}
        {backgroundStatus() === 'ready' && !backgroundRows().length && <Text style={menuLabel()}>没有正在运行或排队的任务</Text>}
        <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 6 }}>
          {backgroundRows().map(task => <Button testID={`background-task-${task.id}`} accessibilityLabel={task.projectName + ' / ' + task.sessionTitle} style={{ ...menuItem, minHeight: 40,
            flexDirection: 'row', gap: 8, alignItems: 'center' }} hoverStyle={controlHover} focusVisibleStyle={controlFocus}
            onPress={() => void openBackgroundTask(task)}>
            <Text class="line-clamp-1" style={{ ...menuLabel(), flex: 1, minWidth: 0 }}>{task.projectName + ' / ' + task.sessionTitle}</Text>
            <Text style={{ ...menuLabel(), color: muted() }}>{task.status === 'running' ? '运行中' : '排队中'}</Text>
          </Button>)}
        </Scroll>
      </Dialog>}
      {!!archiveProject() && <Dialog testID="archived-sessions" accessibilityLabel="已归档会话" animation="none"
        onOpenChange={e => { if (!e.open) closeArchive(); }}
        style={{ ...popup(), position: 'absolute', left: Math.max(8, (windowSize().width - 440) / 2),
          width: Math.min(windowSize().width - 16, 440), top: Math.max(8, (windowSize().height - 390) / 2),
          height: Math.min(windowSize().height - 16, 390), padding: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ ...menuLabel(), flex: 1, fontSize: 17, fontWeight: '600' }}>已归档会话</Text>
          <Button style={menuItem} accessibilityLabel="关闭已归档会话" testID="archived-sessions-close" onPress={closeArchive}>
            <Text style={menuLabel()}>关闭</Text>
          </Button>
        </View>
        <Text style={menuLabel()}>{snapshot().projects.find(p => p.id === archiveProject())?.name}</Text>
        {archiveLoading() && <Text style={menuLabel()}>正在加载…</Text>}
        {!archiveLoading() && !archiveError() && !archivedSessions().length && !archivedImported().length && <Text style={menuLabel()}>这个工作区没有已归档会话</Text>}
        {!!archiveError() && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Text style={{ ...menuLabel(), flex: 1 }}>{archiveError()}</Text>
          {!archivedSessions().length && <Button style={menuItem} onPress={() => void openArchive()}><Text style={menuLabel()}>重试</Text></Button>}
        </View>}
        <Scroll testID="archived-session-list" style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 5 }}>
          {archivedImported().map(item => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6,
            borderBottomWidth: 1, borderColor: '#97a5c77f' }}>
            <Text class="line-clamp-2" style={{ ...menuLabel(), flex: 1, minWidth: 0 }}>{item.title}</Text>
            <Button testID={`view-archived-${item.id}`} accessibilityLabel={`查看 ${item.title}`}
              style={{ ...controlSurface, ...menuItem }} hoverStyle={controlHover} focusVisibleStyle={controlFocus} onPress={() => openImported(item)}>
              <Text style={menuLabel()}>查看</Text>
            </Button>
          </View>)}
          {archivedSessions().map(item => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6,
            borderBottomWidth: 1, borderColor: '#97a5c77f' }}>
            <Text class="line-clamp-2" style={{ ...menuLabel(), flex: 1, minWidth: 0 }}>{item.title}</Text>
            <Button testID={`restore-session-${item.id}`} accessibilityLabel={`恢复并打开 ${item.title}`}
              disabled={sessionPending()} onPress={() => void sessionAction('restore', item.id)}
              style={{ ...controlSurface, ...menuItem }} hoverStyle={controlHover} focusVisibleStyle={controlFocus}>
              <Text style={menuLabel()}>恢复并打开</Text>
            </Button>
          </View>)}
        </Scroll>
      </Dialog>}
      {rename() && <Dialog testID="rename-session-dialog" accessibilityLabel="重命名会话" animation="none"
        onOpenChange={e => { if (!e.open) rename.set(null); }}
        style={{ ...popup(), position: 'absolute', left: Math.max(8, (windowSize().width - 360) / 2),
          width: Math.min(windowSize().width - 16, 360), top: Math.max(8, (windowSize().height - 140) / 2), padding: 14, gap: 10 }}>
        <Text style={menuLabel()}>重命名会话</Text>
        <Input ref={value => { renameInput = value; }} autoFocus testID="rename-session-input"  accessibilityLabel="会话名称" value={renameTitle()} maxLength={100}
          style={{ ...controlSurface, ...menuLabel(), height: 34, paddingHorizontal: 8 }}
          onChange={e => renameTitle.set(e.value)}
          onSubmit={() => { const active = rename(); if (active && renameTitle().trim()) void sessionAction('rename', active, renameTitle()); }} />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Button style={menuItem} onPress={() => rename.set(null)}><Text style={menuLabel()}>取消</Text></Button>
          <Button testID="rename-session-save" style={{ ...controlSurface, ...menuItem }}
            disabled={sessionPending() || !renameTitle().trim()} onPress={() => void sessionAction('rename', rename()!, renameTitle())}>
            <Text style={menuLabel()}>保存</Text>
          </Button>
        </View>
      </Dialog>}
      {imagePreview() && <Dialog testID="history-asset-preview" accessibilityLabel="图片预览" animation="none"
        onOpenChange={event => { if (!event.open) closeImagePreview(); }}
        style={{ ...popup(), position: 'absolute', left: '12%', top: '10%', width: '76%', height: '80%', gap: 8, padding: 12 }}>
        <Button testID="history-asset-close" style={menuItem} hoverStyle={controlHover} onPress={closeImagePreview}>
          <Text style={menuLabel()}>关闭图片</Text>
        </Button>
        <Button testID="copy-preview-image" style={menuItem} disabled={imageCopy() === 'copying'} onPress={() => {
          const preview = imagePreview();
          if (!preview) return;
          imageCopy.set('copying');
          void preview.copy().then(() => { if (imagePreview() === preview) imageCopy.set('copied'); })
            .catch(() => { if (imagePreview() === preview) imageCopy.set('error'); });
        }}><Text style={menuLabel()}>{imageCopy() === 'copied' ? '已复制图片' :
          imageCopy() === 'copying' ? '正在复制…' : imageCopy() === 'error' ? '复制失败，点击重试' : '复制图片'}</Text></Button>
        <Image testID="expanded-image" src={imagePreview()!.url} style={{ width: '100%', flex: 1, objectFit: 'contain' }} />
      </Dialog>}
      {pluginsOpen() && <DesktopPlugins dark={dark()} scope={pickerScope()} close={() => pluginsOpen.set(false)} onComputer={computerAvailable() ? computerSettings : undefined} onSkills={skillsAvailable() && selectedProject() ? skillSettings : undefined} />}
      {settingsOpen() && <DesktopSettings onWorkspaces={workspaceArchiveAvailable() ? workspaceManagement : undefined} onClose={() => settingsOpen.set(false)} dark={dark()} art={artAvailable}
        appearance={appearance()} onAppearance={changeAppearance} characters={showCharacters()} onCharacters={showCharacters.set}
        statistics={showStatistics()} onStatistics={showStatistics.set} skillScope={pickerScope()} onSkills={skillsAvailable() && selectedProject() ? skillSettings : undefined} onComputer={computerAvailable() ? computerSettings : undefined} defaultModel={defaultModelLabel()} onModels={managed() ? modelSettings : undefined}
        onUsage={managed() ? readUsage : undefined} onExecution={backgroundAvailable() ? executionSettings : undefined}
        onDesktopPermissions={backgroundAvailable() ? desktopPermissions : undefined}
        shortcuts={shortcuts()} shortcutStatus={shortcutStatus()} onShortcuts={backgroundAvailable() ? saveShortcuts : undefined} onImage={managed() ? imageSettings : undefined} onLayout={measured('settings-content')} />}
    </View>
  );
}
