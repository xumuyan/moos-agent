/** N01-D1 wire v1. Native retains private child pipe; TSX receives only these calls.
 * Selection is explicit projectId/sessionId on each call (no ambient mutable selection).
 */
export type Scope = { projectId: string; sessionId: string };
export type TaskRef = Scope & { taskId: string };
export type TaskStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';
export type Task = Scope & { id: string; status: TaskStatus; errorCode: string | null };
export type BackgroundTask = Task & { projectName: string; sessionTitle: string; createdAt: string };
export type WorkspaceDirectory = { path: string; entries: { name: string; directory: boolean }[]; next: number | null };
export type WorkspaceFile = { path: string; text: string | null; bytes: number; truncated: boolean };
export type TrajectoryTask = Pick<Task, 'id' | 'status' | 'errorCode'> & { createdAt: string; updatedAt: string };
export type TrajectoryPage = { events: { id: string; phase: 'start' | 'end'; label: string; error: boolean; time: string }[];
  next: number; more: boolean; limited: boolean };
export type TeamGoalMember = { id: string; role: 'implementer' | 'verifier'; state: 'queued' | 'running' | 'completed' | 'blocked';
  inputTokens: number; outputTokens: number; requests: number; files: string[];
  outcome?: { code: string; toolsSucceeded: number; toolsFailed: number; evidenceCount: number } };
export type TeamGoal = Scope & {
  timing?: { elapsedMs: number; runningSince?: number; partial?: true };
  id: string; taskId: string; objective: string; revision?: number; round: number;
  status: 'queued' | 'running' | 'paused' | 'blocked' | 'waiting' | 'completed';
  phase: 'planning' | 'working' | 'checking' | 'continuing' | 'verified' | 'recovering' | 'waiting';
  lastGap?: string | null; checks?: { requirement: string; passed: boolean; evidence: string[] }[];
  usage?: { inputTokens: number; outputTokens: number; requests: number };
  verifiedMembers: number; members?: TeamGoalMember[]; detailVersion?: number; toolPreviewLimited: boolean; errorCode: string | null;
};
export type TeamGoalAction = 'start' | 'resume';
export type WorkspaceArchiveRequest = { action: 'listArchivedProjects'; offset: number } | { action: 'archiveProject' | 'restoreProject'; projectId: string };
export type Project = { id: string; name: string; path?: string };
type LabeledId = { id: string; label: string };
export type DesktopModel = LabeledId & { imageInput?: true; group?: LabeledId; reasoning?: { defaultId: string; levels: LabeledId[] } };
export type DesktopModelCatalog = { options: DesktopModel[]; defaultId: string };
// Optional read-only hover metadata. workspaceLabel is relative to the isolated
// Host root, not a full filesystem path or a value accepted by any request.
export type Session = { id: string; projectId: string; title: string; pinned?: true; preview?: { workspaceLabel: string; workspacePath?: string; createdAt: string } };
export type PublicEvent = { sequence: number } & (
  { type: 'goal_notice'; payload: { message: string; errorCode: string; phase?: string; round?: number } } |
  { type: 'text_delta'; payload: { delta: string; truncated: boolean } } |
  { type: 'task_state'; payload: { status: TaskStatus; errorCode: string | null } } |
  { type: 'tool_start'; payload: { toolCallId: string; toolName: string; commandPreview?: string } } |
  { type: 'tool_end'; payload: { toolCallId: string; toolName: string; isError: boolean } }
);
// Optional task-local observations; never accumulated from chat/history text.
export type DesktopTaskStatistics = {
  toolSteps: number | null; elapsedMs: number | null; toolMs: number | null;
  cacheHitRate: number | null; context: { tokens: number; window: number } | null;
};
export type SessionAction = 'pin' | 'archive' | 'fork' | 'reveal' | 'rename' | 'restore';
export type ModelConfig = { id: string | null; label: string; model: string; contextWindow: number;
  maxTokens: number; imageInput: boolean; efforts: string[]; defaultEffort: string };
export type ServiceConfig = { id: string | null; name: string; baseUrl: string; api: 'openai-completions' | 'openai-responses';
  service: 'openai' | 'glm' };
export type SavedService = Omit<ServiceConfig, 'id'> & { id: string; hasKey: boolean; models: ModelConfig[] };
export type ModelSettingsRequest = { action: 'list' } |
  { action: 'setDefault'; modelId: string; reasoningEffort: string } |
  { action: 'save'; service: ServiceConfig & { apiKey: string }; model: ModelConfig };
export type ModelSettingsResult = { services: SavedService[]; models: DesktopModelCatalog };
export type DesktopImageSettings = { enabled: boolean; baseUrl: string; model: string; keyConfigured: boolean };
export type ExecutionSettings = { mode: 'workspace-write' | 'danger-full-access'; desktopEnabled: boolean; desktopAvailable: boolean };
export type DesktopPermissionStatus =
  { status: 'ready'; screenCaptureGranted: boolean; accessibilityGranted: boolean } |
  { status: 'unavailable' | 'unknown' };
export type ExecutionSettingsRequest = { action: 'execution-status' } |
  { action: 'execution-save'; mode: ExecutionSettings['mode']; desktopEnabled: boolean };
export type ImageSettingsRequest = { action: 'image-status' } |
  { action: 'image-save'; enabled: boolean; baseUrl: string; model: string; apiKey: string } |
  { action: 'image-test'; baseUrl: string; apiKey: string };
export type ImageSettingsResult = { imageSettings: DesktopImageSettings } |
  { imageProbe: { ok: boolean; status: number | null } };
export type DesktopUsageCounts = {
  requests: number; pricedRequests: number; totalTokens: number; inputTokens: number; outputTokens: number;
  cacheReadTokens: number | null; cacheWriteTokens: number | null; estimatedCny: number | null;
};
export type DesktopUsageSummary = {
  totals: DesktopUsageCounts; models: (DesktopUsageCounts & { model: string | null })[];
  invalidRecords: number; rateDate: string; exchangeDate: string; usdToCny: number;
};
export type WorkspaceChanges = { files: { path: string; summary: '新增' | '删除' | '修改' }[]; limited: boolean };
export type ImportedSession = { id: string; origin: 'DSH' | 'PI'; title: string; workspace: string; updated: string;
  archived: number; linked: string | null; messages?: number };
export type LocalAsset = { id: number; taskId: string; name: string; mime: string; bytes: number };
export type ImportedAsset = { id: number; name: string; mime: string; bytes: number };
export type ImportedPage = { session: ImportedSession; before: number | null;
  items: { id: number; role: string; date: string; body: string; continuation: number; assets: ImportedAsset[] }[] };
export type ImportedRequest = { projectId: string } & (
  { action: 'importedPage'; sessionId: string; before: number | null } |
  { action: 'importedAsset'; sessionId: string; assetId: number; offset: number; reveal: boolean });
export type ManagedSkill = { id: string; name: string; description: string; scope: 'global' | 'project'; origin: string; enabled: boolean; status: 'loaded' | 'disabled' | 'shadowed' | 'invalid'; message: string; inUse: boolean };
export type SkillsRequest = { action: 'skills-list' } | { action: 'skills-install'; scope: 'global' | 'project'; source: string; ref: string; subdirectory: string } | { action: 'skills-toggle'; id: string; enabled: boolean } | { action: 'skills-remove'; id: string };
export type ComputerRequest = { action: 'computer-status' } | { action: 'computer-enable'; enabled: boolean } | { action: 'computer-permission' | 'computer-permission-page'; kind: 'screen' | 'accessibility' };
export type ComputerPluginStatus = { available: boolean; enabled: boolean; backgroundOnly: true; helperPath: string; appPath: string; permissions: { screenCaptureGranted: boolean; accessibilityGranted: boolean } | null; diagnostic: string };
export type ExtensionRequest = (SkillsRequest & { projectId: string }) | ComputerRequest;
export type ExtensionResult = { skills?: ManagedSkill[]; computer?: ComputerPluginStatus; extensionError?: string };
export type Calls = {
  'app.badge': { params: { count: number }; result: { count: number } };
  'projects.list': { params: { offset?: number }; result: { projects: Project[]; nextOffset?: number; workspaceFolders?: true; workspaceArchive?: true; models?: DesktopModelCatalog; teamGoals?: true; desktopManagement?: true; backgroundTasks?: true; workspaceMigration?: true; desktopSkills?: true; computerUsePlugin?: true } };
  'projects.choose': { params: Record<string, never>; result: { project: Project | null } };
  'sessions.list': { params: { projectId: string; forDraft?: true }; result: { sessions: Session[]; imported?: ImportedSession[] } };
  'sessions.create': { params: { projectId: string; title: string }; result: { session: Session } };
  'sessions.manage': { params: WorkspaceArchiveRequest | { projectId: string; action: 'listArchived' } | { action: 'backgroundTasks' } |
    (Scope & ({ action: 'workspaceDirectory'; path: string; offset: number } |
      { action: 'workspaceAttachment'; path: string; offset: number; draft?: true } |
      { action: 'workspacePreview' | 'workspaceReveal'; path: string } | { action: 'workspaceLink'; href: string } |
      { action: 'exportLog' } | { action: 'trajectoryTasks' } | { action: 'trajectoryEvents'; taskId: string; after: number })) |
    (TaskRef & { action: 'taskAsset'; assetId: number; offset: number; reveal: boolean }) |
    (Scope & { action: 'messageText'; messageId: string; offset: number }) |
    (Scope & { action: 'clearGoal' }) |
    (Scope & { action: 'updateGoal'; goalId: string; revision: number; text: string }) |
    (Scope & ({ action: Exclude<SessionAction, 'rename'> } | { action: 'rename'; title: string })) | ImportedRequest;
    result: { sessions: Session[]; archivedProjects?: Project[]; nextOffset?: number; teamGoal?: TeamGoal; goalUpdated?: boolean; directory?: WorkspaceDirectory; file?: WorkspaceFile; attachment?: { name: string; mime: string; bytes: number; data: string; end: boolean }; logFile?: string; trajectoryTasks?: TrajectoryTask[]; trajectory?: TrajectoryPage; background?: BackgroundTask[]; messageText?: { text: string; next: number; end: boolean }; selectedId?: string; imported?: ImportedSession[]; importedPage?: ImportedPage; asset?: { data?: string; end?: boolean } } };
  'models.manage': { params: ExtensionRequest | ModelSettingsRequest | { action: 'usage' } | ImageSettingsRequest | ExecutionSettingsRequest | { action: 'execution-permissions' };
    result: ExtensionResult | ModelSettingsResult | { usage: DesktopUsageSummary } | ImageSettingsResult | { execution: ExecutionSettings } | { desktopPermissions: DesktopPermissionStatus } };
  'images.stage': { params: Scope & { batchId: string; draft?: true; index: number; offset: number; data: string; mime: string; name?: string };
    result: Record<string, never> };
  // Only the trusted persistent fixture enables this historical (not live) view.
  'sessions.history': { params: Scope & { before: string | null }; result: Scope & {
    messages: { id: string; taskId?: string; role: 'user' | 'assistant'; text: string; truncated: boolean; assets?: ImportedAsset[]; localAssets?: LocalAsset[]; workspaceChanges?: WorkspaceChanges }[]; before: string | null; teamGoal?: TeamGoal; retryTaskId?: string; lastFailure?: string;
  } };
  'tasks.submit': { params: Scope & { requestId: string; text: string; draft?: true; modelId?: string; reasoningEffort?: string; teamGoal?: TeamGoalAction; imageBatch?: string; retryOf?: string }; result: { task: Task; replayed: boolean; session?: Session; teamGoal?: TeamGoal; assets?: LocalAsset[] } };
  'tasks.cancel': { params: TaskRef; result: { task: Task } };
  'tasks.events': { params: TaskRef & { cursor: string | null; limit: number }; result: {
    task: Task; eventProtocol?: 'durable-v1'; terminal: boolean; events: PublicEvent[]; cursor: string; hasMore: boolean; statistics?: DesktopTaskStatistics; teamGoal?: TeamGoal; workspaceChanges?: WorkspaceChanges;
  } };
};
export type Method = keyof Calls;
export type Request<M extends Method> = { version: 1; id: string; method: M; params: Calls[M]['params'] };
export type ErrorCode = 'invalid_request' | 'unsupported_method' | 'not_found' | 'conflict' | 'limit' |
  'invalid_cursor' | 'cursor_expired' | 'closed' | 'internal';
export type Response<M extends Method> = { version: 1; id: string | null } & (
  { ok: true; result: Calls[M]['result'] } | { ok: false; error: { code: ErrorCode } }
);

/** Transport contract for the native bridge:
 * - Spawn fixed desktop-host-stdio.mjs using an absolute trusted Node executable/script path,
 *   private pipes and a minimal environment (PATH/TMPDIR/LANG); no shell or renderer args.
 * - UTF-8 NDJSON; request <=16384 bytes excluding LF, response <=524288 bytes including LF.
 *   One write at a time, 5s blocked-write deadline. Malformed JSON/UTF-8 yields invalid_request.
 *   Oversize/truncated frames, broken output, signals and EOF close the isolated Host.
 * - IDs are per-call correlation only, not capabilities. Validate both project/session and task
 *   on EVERY scoped call. Scope IDs originate from this Host; paths/commands/credentials are not
 *   fields in this interface. The optional modelId must match the Host's public catalog; absence
 *   uses its default. The optional reasoningEffort must belong to the effective model; omission
 *   uses that model’s default (or no effort if unsupported). User text is a PI prompt, not an OS sandbox guarantee.
 * - requestId is scoped to session. The persistent Host stores a receipt without re-executing replayed requests.
 *   At most 32 tasks may be active. The standalone temporary probe retains its existing lifetime budget.
 *   A live cursor may expire once recent terminal task journals are released; durable tool actions are in trajectory.
 * - <=16 sessions/project; submit text <=4096 UTF-8 bytes. Events limit 1..100 and <=64KiB/page;
 *   retention <=4096 events and <=1MiB/task. cursor_expired is a gap, never silently skip it.
 * - text_delta is public model output (not reasoning), <=4096 UTF-16 units with truncated flag;
 *   tool events omit arguments/results/paths, tool IDs <=200 units and names use an allowlist.
 * - Cancel acknowledges a request; running may remain running while PI/registered tools drain.
 *   Poll until terminal && !hasMore, not terminal alone. Then stop polling. Empty nonterminal
 *   pages are not completion. Bridge must invalidate outstanding calls on child exit and use
 *   bounded pending calls/response parsing. Native/UI integration is separately unverified.
 * - Terminal drained pages may include numeric task statistics. No raw usage, provider identity,
 *   tool arguments, response payloads, or history are exposed by these observations.
 * - Persistent history passes scoped message ID cursors, returns up to 12 pre-start user/assistant previews
 *   and provides bounded messageText continuations. Workspace file requests accept only relative paths
 *   resolved under the selected project's canonical root.
 * - Temporary projects/sessions disappear on clean shutdown. Failed drain retains state and
 *   exits nonzero. SDK is in-process; no separate PI child is implied. Only registered tool
 *   cleanup is tested, not arbitrary detached descendants or SIGKILL/crash recovery.
 */
