import type { Calls, SavedService, Session, TeamGoal, DesktopModelCatalog } from './desktop-contract';

const baseModels = { defaultId: 'vision', options: [{ id: 'vision', label: '测试视觉模型', imageInput: true as const }] };
const session = { id: 'one', projectId: 'demo', title: '设计会话',
  preview: { workspaceLabel: 'test-workspace', workspacePath: '/private/tmp/test-workspace', createdAt: '2026-11-21T02:00:00.000Z' } };
export function managementFixture(switching = false, maintenance = false, directories = false, activeGoal = false, conversationFlow = false, plugins = false) {
  let models: DesktopModelCatalog = { defaultId: baseModels.defaultId, options: [...baseModels.options] };
  let sessions: Session[] = switching ? [session,
    { ...session, id: 'slow', title: '慢会话' }, { ...session, id: 'fast', title: '快会话' }] : [session];
  const other = { ...session, id: 'other-history', projectId: 'other', title: '隔离会话' };
  let archived: Session[] = [];
  const archivedWorkspaces = new Set<string>();
  const workspaceRegistry = [{ id: 'demo', name: '候选验收', ...(directories && { path: '/private/tmp/现有工作区' }) }, { id: 'other', name: '隔离验收', ...(directories && { path: '/private/tmp/不可用目录' }) }, ...(directories ? Array.from({ length: 7 }, (_, i) => ({ id: `extra-${i}`, name: `已有目录 ${i + 3}`, path: `/private/tmp/extra-${i}` })) : [])];
  const imported = { id: 'dsh-old', origin: 'DSH', title: '导入的会话', workspace: '旧工作区',
    updated: '2026-10-01T12:00:00Z', archived: 0, linked: null, messages: 2 };
  const image = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGNIn3qAJMQwqmFUw/DVAACx2bwQBikQCwAAAABJRU5ErkJggg==';
  let services: SavedService[] = [];
  let imageSettings = { enabled: false, baseUrl: '', model: 'gpt-image-2.5-flare', keyConfigured: false };
  const ok = (result: unknown) => ({ version: 1, id: 'test', ok: true, result });
  let execution = { mode: 'workspace-write', desktopEnabled: false, desktopAvailable: true };
  const task = { id: 'task', projectId: 'demo', sessionId: 'one', status: 'succeeded', errorCode: null };
  let permissionChecks = 0;
  let flowPage = 0;
  let fixtureSkills: import('./desktop-contract').ManagedSkill[] = [];
  let computerEnabled = false;
  let goalSubmission = activeGoal, cancelledGoal = false;
  let goal: TeamGoal | undefined = activeGoal ? { id: 'goal', taskId: task.id, projectId: 'demo', sessionId: 'one',
    objective: '原目标', timing: { elapsedMs: 74000, runningSince: Date.now() }, revision: 0, round: 1, status: 'running', phase: 'working', verifiedMembers: 0, members: [], toolPreviewLimited: false, errorCode: null } : undefined;
  return { handlers: {
    'app.badge': (p: { count: number }) => ok({ count: p.count }),
    'projects.list': (p: { offset?: number }) => {
      const visible = workspaceRegistry.filter(item => !archivedWorkspaces.has(item.id)), offset = p.offset ?? 0;
      const projects = visible.slice(offset, directories && !p.offset ? offset + 2 : visible.length);
      return ok({ projects, ...(directories && { workspaceFolders: true }), ...(offset + projects.length < visible.length && { nextOffset: offset + projects.length }), models, workspaceArchive: true, ...(plugins && { desktopSkills: true, computerUsePlugin: true }), desktopManagement: true, teamGoals: true, ...(maintenance && { backgroundTasks: true }) });
    },
    'sessions.list': async (p: Calls['sessions.list']['params']) => {
      if (directories && p.forDraft && p.projectId === 'other') throw Error('not_found');
      if (p.projectId === 'demo') return ok({ sessions: sessions.filter(s => s.projectId === p.projectId), imported: [imported] });
      if (switching) await new Promise(resolve => setTimeout(resolve, 350));
      return ok({ sessions: switching ? [other] : sessions.filter(s => s.projectId === p.projectId) });
    },
    'sessions.history': async (p: Calls['sessions.history']['params']) => {
      if (conversationFlow) return ok({ ...p, before: null, messages: [{ id: 'prior', role: 'assistant', text: '上轮已完成', taskId: 'previous', truncated: false }] });
      if (switching && p.sessionId === 'slow') await new Promise(resolve => setTimeout(resolve, 900));
      const text = ({ one: '首个会话的内容', slow: '慢会话的内容', fast: '快会话的内容' } as Record<string, string>)[p.sessionId];
      if (switching && p.sessionId === other.id) {
        await new Promise(resolve => setTimeout(resolve, 450));
        return ok({ ...p, before: null, messages: Array.from({ length: 12 }, (_, index) => ({
          id: 'other-' + index, role: 'assistant', truncated: false,
          text: index === 11 ? '隔离会话最新消息' : Array(9).fill('隔离会话的长历史 ' + index).join('\n\n'),
        })) });
      }
      if (maintenance) return ok({ projectId: p.projectId, sessionId: p.sessionId, before: null, retryTaskId: 'previous', lastFailure: '任务已达到 10 分钟时限。',
        messages: [{ id: 'long', role: 'assistant', text: '历史消息片段', truncated: true },
          { id: 'links', role: 'assistant', truncated: false, text: '[中文报告](./资料/报告%20一.md#L3) / [缺失文件](missing.md)' }] });
      return ok({ projectId: p.projectId, sessionId: p.sessionId,
        ...(goal?.projectId === p.projectId && goal.sessionId === p.sessionId && { teamGoal: goal }),
        messages: switching && text ? [{ id: p.sessionId + '-message', text, role: 'assistant', truncated: false }] : [], before: null });
    },
    'sessions.manage': (p: Calls['sessions.manage']['params']) => {
      if (p.action === 'workspaceAttachment' && maintenance && p.path === 'fixture-document.txt' && p.offset === 0) return new Promise(resolve => setTimeout(() => resolve(ok({ sessions, attachment: { name: 'fixture-document.txt', mime: 'text/plain', bytes: 7, data: 'Zml4dHVyZQ==', end: true } })), 1200));
      if (p.action === 'listArchivedProjects') return ok({ sessions: [], archivedProjects: workspaceRegistry.filter(item => archivedWorkspaces.has(item.id)) });
      if (p.action === 'archiveProject' || p.action === 'restoreProject') {
        if (p.action === 'archiveProject') archivedWorkspaces.add(p.projectId); else archivedWorkspaces.delete(p.projectId);
        return ok({ sessions: [] });
      }

      if (p.action === 'updateGoal') {
        if (!goal || goal.id !== p.goalId || (goal.revision ?? 0) !== p.revision) throw Error('conflict');
        goal = { ...goal, objective: p.text, revision: p.revision + 1, checks: [], detailVersion: (goal.detailVersion ?? 0) + 1 };
        return ok({ sessions, teamGoal: goal, goalUpdated: true });
      }
      if (p.action === 'clearGoal') { goal = undefined; return ok({ sessions }); }
      if (p.action === 'backgroundTasks') return ok({ sessions: [], background: [{
        ...task, status: 'running', projectName: '候选验收', sessionTitle: session.title, createdAt: '2026-11-22T00:00:00Z',
      }] });
      if (p.action === 'workspaceLink') {
        if (p.href === 'missing.md') throw Error('not_found');
        return ok({ sessions: [] });
      }
      if (p.action === 'workspaceDirectory') return ok({ sessions: [], directory: { path: '', entries: [{ name: 'README.md', directory: false }], next: null } });
      if (p.action === 'workspacePreview') return ok({ sessions: [], file: { path: p.path, text: '原生文件预览夹具', bytes: 21, truncated: false } });
      if (p.action === 'trajectoryTasks') return ok({ sessions: [], trajectoryTasks: [{ ...task, createdAt: '2026-11-22T00:00:00Z' }] });
      if (p.action === 'trajectoryEvents') return ok({ sessions: [], trajectory: {
        events: [{ id: '1', label: 'git status', phase: 'start', error: false }], next: 1, more: false, limited: false,
      } });
      if (p.action === 'messageText') return ok({ sessions: [], messageText: { text: '，这是长消息结尾。', next: p.offset + [...'，这是长消息结尾。'].length, end: true } });
      if (p.action === 'exportLog') return ok({ sessions: [], logFile: '.moos-logs/session-one.log' });
      if (p.action === 'importedPage' && p.projectId === 'demo') return ok({ sessions: [], importedPage: {
        session: imported, before: p.before ? null : 2,
        items: p.before ? [{ id: 1, role: 'user', date: imported.updated, body: '原始提问', continuation: 0, assets: [] }]
          : [{ id: 2, role: 'assistant', date: imported.updated, body: '原始回复', continuation: 0,
            assets: [{ id: 1, name: '附件截图.png', mime: 'image/png', bytes: atob(image).length }] }],
      } });
      if (p.action === 'importedAsset' && p.projectId === 'demo') return ok({ sessions: [], asset: { data: image, end: true } });
      if (p.action === 'listArchived') return ok({ sessions: archived });
      if (p.action === 'archive') {
        archived = sessions.filter(item => item.id === p.sessionId);
        sessions = sessions.filter(item => item.id !== p.sessionId);
      }
      if (p.action === 'restore') {
        sessions = [...sessions, ...archived.filter(item => item.id === p.sessionId)];
        archived = archived.filter(item => item.id !== p.sessionId);
        return ok({ sessions, selectedId: p.sessionId });
      }
      if (p.action === 'rename') sessions = [{ ...sessions[0], title: p.title }];
      if (p.action === 'pin') sessions = [{ ...sessions[0], pinned: true }];
      return ok({ sessions });
    },
    'models.manage': (p: Calls['models.manage']['params']) => {
      if (plugins && p.action.startsWith('computer-')) {
        if (p.action === 'computer-enable') computerEnabled = p.enabled;
        return ok({ computer: { enabled: computerEnabled, available: true, backgroundOnly: true as const, helperPath: '/isolated/MuMa Computer Use.app/Contents/MacOS/muma-computer-use', appPath: '/isolated/MuMa Computer Use.app', permissions: { screenCaptureGranted: false, accessibilityGranted: true }, diagnostic: '' } });
      }
      if (plugins && p.action.startsWith('skills-')) {
        if (p.action === 'skills-install') fixtureSkills = [{ id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', name: 'fixture-skill', description: '合成技能说明', scope: p.scope, origin: p.source, enabled: true, status: 'loaded', message: '将在下一次模型调用中加载', inUse: false }];
        if (p.action === 'skills-toggle') fixtureSkills = fixtureSkills.map(item => item.id === p.id ? { ...item, enabled: p.enabled, status: p.enabled ? 'loaded' as const : 'disabled' as const, message: p.enabled ? '将在下一次模型调用中加载' : '已停用' } : item);
        if (p.action === 'skills-remove') fixtureSkills = fixtureSkills.filter(item => item.id !== p.id);
        return ok({ skills: fixtureSkills });
      }

      if (p.action === 'execution-status') return ok({ execution });
      if (p.action === 'execution-permissions') {
        const checks = ++permissionChecks;
        return ok({ desktopPermissions: checks === 3 ? { status: 'unknown' } : {
          status: 'ready', screenCaptureGranted: checks === 1, accessibilityGranted: checks !== 1,
        } });
      }
      if (p.action === 'execution-save') {
        execution = { mode: p.mode, desktopEnabled: p.desktopEnabled, desktopAvailable: true };
        return ok({ execution });
      }
      if (p.action === 'image-status') return ok({ imageSettings });
      if (p.action === 'image-test') return ok({ imageProbe: { ok: true, status: 200 } });
      if (p.action === 'image-save') {
        imageSettings = p.enabled ? { enabled: p.enabled, baseUrl: p.baseUrl, model: p.model,
          keyConfigured: !!p.apiKey || imageSettings.keyConfigured } : { ...imageSettings, enabled: false };
        return ok({ imageSettings });
      }
      if (p.action === 'usage') {
        const openai = { model: 'gpt-6.2-sol', requests: 1, pricedRequests: 1, totalTokens: 3000,
          inputTokens: 1000, outputTokens: 1000, cacheReadTokens: 1000, cacheWriteTokens: 0, estimatedCny: .08122851 };
        const glm = { model: 'glm-5', requests: 1, pricedRequests: 0, totalTokens: 2200,
          inputTokens: 1000, outputTokens: 1000, cacheReadTokens: null, cacheWriteTokens: 0, estimatedCny: null };
        return ok({ usage: { totals: { requests: 2, pricedRequests: 1, totalTokens: 5200, inputTokens: 2000,
          outputTokens: 2000, cacheReadTokens: null, cacheWriteTokens: 0, estimatedCny: .08122851 },
          models: [openai, glm], invalidRecords: 0, rateDate: '2026-11-22', exchangeDate: '2026-11-20', usdToCny: 6.7131 } });
      }
      if (p.action === 'save') {
        const { apiKey, ...metadata } = p.service;
        services = [{ ...metadata, id: 'new-relay', hasKey: !!apiKey, models: [{ ...p.model, id: 'new-model' }] }];
      }
      if (p.action === 'setDefault') {
        services = services.map(g => ({ ...g, models: g.models.map(m => m.id === p.modelId ? { ...m, defaultEffort: p.reasoningEffort } : m) }));
      }
      if (p.action === 'save' || p.action === 'setDefault') {
        models = { defaultId: p.action === 'setDefault' ? p.modelId : models.defaultId, options: [...baseModels.options,
          ...services.flatMap(g => g.models.map(m => ({ id: m.id!, label: m.label, group: { id: g.id, label: g.name },
            ...(m.efforts.some(e => e !== 'off') && { reasoning: { defaultId: m.defaultEffort, levels: m.efforts.map(id => ({ id, label: id === 'high' ? '高' : id === 'off' ? '关闭' : id })) } }) }))) ] };
      }
      return ok({ services, models });
    },
    'images.stage': () => ok({}),
    'tasks.submit': (p: Calls['tasks.submit']['params']) => {
      goalSubmission = p.teamGoal === 'start';
      if (goalSubmission) goal = { id: 'goal', taskId: task.id, projectId: p.projectId, sessionId: p.sessionId,
        objective: p.text, round: 1, status: 'running', phase: 'working', verifiedMembers: 0,
        members: [], toolPreviewLimited: false, errorCode: null, timing: { elapsedMs: 74000, runningSince: Date.now() } };
      const first = p.draft ? { id: p.sessionId, projectId: p.projectId, title: `新会话 ${sessions.length + 1}` } : undefined;
      if (first) sessions = [...sessions, first];
      return ok({ task: { ...task, projectId: p.projectId, sessionId: p.sessionId, status: 'running' }, ...(goal && { teamGoal: goal }), replayed: false, ...(first && { session: first }) });
    },
    'tasks.cancel': (p: Calls['tasks.cancel']['params']) => {
      cancelledGoal = true;
      return ok({ task: { ...task, projectId: p.projectId, sessionId: p.sessionId, status: 'running' } });
    },
    'tasks.events': async (p: Calls['tasks.events']['params']) => {
      if (conversationFlow) {
        if (p.taskId === 'previous') {
          const fragments = Array.from('尚未提交、推送或安装。').map((delta, index) => ({ sequence: index + 1, type: 'text_delta', payload: { delta, truncated: false, round: 2, phase: 'working' } }));
          const sequence = fragments.length + 1;
          return ok({ task: { ...task, ...p, id: 'previous', status: 'succeeded' }, terminal: true, hasMore: false, cursor: 'previous:' + sequence, events: [...fragments, { sequence, type: 'tool_end', payload: { toolCallId: 'old', toolName: 'bash', isError: false, outputPreview: 'historical command output' } }] });
        }
        const page=++flowPage;await new Promise(resolve=>setTimeout(resolve,1600));
        const pages = [[],
          [{sequence:1,type:'text_delta',payload:{delta:'先检查实际文件，再修改。',truncated:false}},{sequence:2,type:'tool_start',payload:{toolCallId:'check',toolName:'bash',commandPreview:'npm test'}}],
          [{sequence:3,type:'tool_end',payload:{toolCallId:'check',toolName:'bash',isError:false,outputPreview:'PASS actual check'}},{sequence:4,type:'text_delta',payload:{delta:'检查找到问题，开始修复。',truncated:false}},{sequence:5,type:'tool_start',payload:{toolCallId:'fix',toolName:'edit'}}],
          [{sequence:6,type:'tool_end',payload:{toolCallId:'fix',toolName:'edit',isError:false}},{sequence:7,type:'text_delta',payload:{delta:'修复完成，实际检查通过。',truncated:false}},{sequence:8,type:'task_state',payload:{status:'succeeded',errorCode:null}}]];
        const events=pages[Math.min(page-1,3)];const terminal=page>=4;const sequence=events.at(-1)?.sequence??0;
        return ok({task:{...task,projectId:p.projectId,sessionId:p.sessionId,status:terminal?'succeeded':'running'},terminal,hasMore:false,cursor:'task:'+sequence,events});
      }

      if (activeGoal) {
        await new Promise(resolve => setTimeout(resolve, 20));
        if (goal && cancelledGoal) goal = { ...goal, status: 'paused', timing: { elapsedMs: 74000 } };
        return ok({ task: { ...task, projectId: p.projectId, sessionId: p.sessionId, status: cancelledGoal ? 'cancelled' : 'running' },
          ...(goal && { teamGoal: goal }), events: [], hasMore: false, terminal: cancelledGoal, cursor: 'task:0', eventProtocol: 'durable-v1' });
      }
      if (goalSubmission) await new Promise(resolve => setTimeout(resolve, 1500));
      if (goalSubmission && goal) goal = { ...goal, status: 'completed', phase: 'verified', verifiedMembers: 1, timing: { elapsedMs: 76000 } };
      const failed = p.sessionId === 'fast';
      const result = { status: failed ? 'failed' : 'succeeded', errorCode: failed ? 'fixture_failure' : null };
      return ok({
      ...(goal && { teamGoal: goal }),
      task: { ...task, projectId: p.projectId, sessionId: p.sessionId, ...result }, terminal: true, hasMore: false, cursor: 'task:7',
      events: [
        { sequence: 1, type: 'text_delta', payload: { delta: '先读取再修改', truncated: false } },
        { sequence: 2, type: 'tool_start', payload: { toolCallId: 'edit', toolName: 'edit' } },
        { sequence: 3, type: 'tool_end', payload: { toolCallId: 'edit', toolName: 'edit', isError: false } },
        { sequence: 4, type: 'tool_start', payload: { toolCallId: 'status', toolName: 'bash', commandPreview: 'git status --short' } },
        { sequence: 5, type: 'tool_end', payload: { toolCallId: 'status', toolName: 'bash', isError: false, ...(goalSubmission && { outputPreview: 'git status: working tree clean' }) } },
        { sequence: 6, type: 'text_delta', payload: { delta: '已完成合成验收', truncated: false } },
        { sequence: 7, type: 'task_state', payload: result },
      ], workspaceChanges: { files: [
        { path: 'test-file.txt', summary: '修改' }, { path: 'added.txt', summary: '新增' },
        { path: 'removed.txt', summary: '删除' },
        ...Array.from({ length: 7 }, (_, index) => ({ path: 'fixture-' + index + '.txt', summary: '新增' })),
        { path: 'last.txt', summary: '修改' },
      ], limited: false } });
    },
  } };
}
