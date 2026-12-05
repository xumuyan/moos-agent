import { expect, open, test } from 'nsh/test';
import type { Calls } from './desktop-contract';

const records = (app: { texts: () => string[] }) =>
  JSON.parse(app.texts().find(text => text.startsWith('N01_MANAGEMENT_TEST '))?.slice('N01_MANAGEMENT_TEST '.length) ?? '[]') as
    { name: string; data: unknown }[];

test('default theme session menu renames and pins a real sidebar row', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:session-menu-one');
  await app.press('id:session-menu-one');
  await app.waitFor('id:session-action-rename');
  expect(app.shows('id:session-action-fork')).toBe(true);
  await app.screenshot('session-menu.png');
  await app.press('id:session-action-rename');
  await app.waitFor('id:rename-session-dialog');
  await app.paste('id:rename-session-input', { text: '已改名会话' });
  await app.press('id:rename-session-save');
  await app.waitFor('id:session-已改名会话');
  await app.press('id:session-quick-pin-one');
  await app.waitUntil(() => records(app).filter(call => call.name === 'sessions.manage').length === 2);
});

test('archives can be restored and opened from the workspace menu', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:session-quick-archive-one');
  await app.press('id:session-quick-archive-one');
  await app.waitUntil(() => !app.shows('id:session-设计会话'));
  await app.press('id:nav-more');
  await app.press('id:nav-archived-sessions');
  await app.waitFor('id:restore-session-one');
  await app.screenshot('archived-sessions.png');
  await app.press('id:restore-session-one');
  await app.waitFor('id:session-设计会话');
  expect(app.shows('id:archived-sessions')).toBe(false);
  expect(records(app).filter(call => call.name === 'sessions.manage').map(call => call.data)).toEqual([
    { projectId: 'demo', sessionId: 'one', action: 'archive' },
    { projectId: 'demo', action: 'listArchived' },
    { projectId: 'demo', sessionId: 'one', action: 'restore' },
  ]);
  await app.press('id:nav-more');
  await app.press('id:nav-archived-sessions');
  await app.waitFor('text:这个工作区没有已归档会话');
});

test('shows imported history and attachments without submitting a task', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:imported-session-dsh-old');
  await app.press('id:imported-session-dsh-old');
  await app.waitFor('text:原始回复');
  expect(app.shows('id:composer')).toBe(false);
  await app.waitFor('id:imported-asset-1-inline');
  await app.rightClick('id:imported-asset-1');
  await app.press('id:imported-asset-1-copy');
  await app.waitFor('text:已复制图片');
  expect(app.shows('id:imported-close-image')).toBe(false);
  await app.press('id:imported-asset-1');
  await app.waitFor('id:imported-close-image');
  await app.press('id:imported-close-image');
  await app.press('id:imported-older');
  await app.waitFor('text:原始提问');
  await app.press('id:imported-newer');
  await app.waitFor('text:原始回复');
  expect(records(app).some(call => call.name === 'tasks.submit')).toBe(false);
  expect(records(app).filter(call => call.name === 'sessions.manage').every(call =>
    (call.data as { projectId: string }).projectId === 'demo')).toBe(true);
  await app.press('id:project-隔离验收');
  await app.waitUntil(() => !app.shows('id:imported-session-dsh-old'));
  expect(app.shows('id:imported-history')).toBe(false);
  await app.press('id:project-候选验收');
  await app.waitFor('id:imported-session-dsh-old');
});

test('the bottom-left plus contains the single goal mode and opens a scoped submission', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:composer-add');
  expect(app.shows('id:team-goal-toggle')).toBe(false);
  await app.press('id:composer-add');
  await app.waitFor('id:team-goal-toggle');
  await app.screenshot('goal-menu.png');
  await app.press('id:team-goal-toggle');
  await app.waitFor('id:team-goal-selected');
  await app.type('id:prompt', '验收这个目标');
  await app.press('id:primary-action');
  await app.waitFor('text:思考中…');
  await app.waitFor('id:turn-process');
  expect((records(app).find(call => call.name === 'tasks.submit')?.data as { teamGoal: string }).teamGoal).toBe('start');
  await app.waitFor('text:编辑文件、运行命令 · 2 项操作 · 已完成');
  await app.waitFor('text:已完成合成验收');
  expect(app.shows('text:编辑 · 完成')).toBe(false);
  expect(app.shows('text:命令 · 开始 · git status --short')).toBe(false);
  expect(app.shows('text:先读取再修改')).toBe(true);
  await app.waitFor('id:turn-final-answer');
  await app.waitFor('text:1分16秒');
  expect(app.shows('id:turn-loading-static')).toBe(false);
  await app.waitFor('text:工作区变化 · 11 个文件');
  expect(app.shows('text:test-file.txt')).toBe(false);
  await app.screenshot('chat-folded.png');
  await app.press('id:turn-process');
  await app.waitFor('text:先读取再修改');
  await app.waitFor('text:编辑 · 完成');
  await app.waitFor('text:命令 · 完成');
  await app.waitFor('text:git status --short');
  await app.press('id:workspace-changes-more');
  await app.waitFor('text:test-file.txt');
  await app.scroll('id:messages', 600);
  await app.waitFor('text:last.txt');
  await app.screenshot('chat-disclosures.png');
  await app.press('id:goal-bar-expand');
  await app.waitFor('id:goal-details-dialog');
  await app.press('id:goal-process-open');
  await app.waitFor('id:goal-process-history');
  await app.waitFor('id:goal-history-command');
  await app.waitFor('text:git status: working tree clean');
  await app.screenshot('goal-full-process.png');
  await app.press('id:goal-process-close');
  await app.waitFor('id:clear-goal');
  await app.press('id:clear-goal');
  await app.waitUntil(() => !app.shows('id:team-goal-status'));
  expect(records(app).some(call => call.name === 'sessions.manage' && (call.data as { action?: string }).action === 'clearGoal')).toBe(true);
});

test('slow session switching keeps the current conversation visible and ignores superseded loads', async () => {
  const app = await open('./SessionSwitch.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('text:首个会话的内容');
  await app.press('id:session-慢会话');
  await app.waitFor('id:session-switch-pending');
  expect(app.shows('text:首个会话的内容')).toBe(true);
  expect(app.shows('id:history-loading')).toBe(false);
  expect(app.shows('id:bottom-trim')).toBe(false);
  await app.screenshot('session-switch-pending.png');
  await app.press('id:session-快会话');
  await app.waitFor('text:快会话的内容');
  await app.wait(1000);
  expect(app.shows('text:快会话的内容')).toBe(true);
  expect(app.shows('text:慢会话的内容')).toBe(false);
  const historyCalls = () => records(app).filter(call => call.name === 'sessions.history').length;
  const count = historyCalls();
  await app.press('id:session-设计会话');
  await app.waitFor('text:首个会话的内容');
  expect(historyCalls()).toBe(count);
  expect(app.shows('id:session-switch-pending')).toBe(false);
  await app.screenshot('session-switch-ready.png');
});

test('workspace switching holds the previous history until the new one opens at its latest message', async () => {
  const app = await open('./SessionSwitch.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('text:首个会话的内容');
  await app.press('id:project-隔离验收');
  await app.waitFor('id:session-switch-pending', { timeout: 2000 });
  expect(app.shows('text:首个会话的内容')).toBe(true);
  expect(app.shows('id:history-loading')).toBe(false);
  await app.waitFor('text:隔离会话最新消息');
  await app.waitUntil(() => !app.shows('id:jump-to-latest'));
  await app.scroll('id:messages', -1100);
  await app.waitFor('id:jump-to-latest');

  await app.press('id:project-候选验收');
  await app.waitFor('text:首个会话的内容');
  await app.press('id:project-隔离验收');
  await app.waitFor('text:隔离会话最新消息');
  await app.waitUntil(() => !app.shows('id:jump-to-latest'));
});

test('new conversation stays a draft until its first message is accepted', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:session-设计会话');
  await app.press('id:create-session');
  await app.type('id:prompt', '没有发出的草稿');
  expect(app.shows('id:session-新会话 2')).toBe(false);
  expect(records(app).some(call => call.name === 'tasks.submit')).toBe(false);
  await app.press('id:session-设计会话');
  expect(app.value('id:prompt')).toBe('');
  await app.press('id:create-session');
  await app.type('id:prompt', '首条已发送');
  await app.press('id:primary-action');
  await app.waitFor('id:session-新会话 2');
  await app.waitFor('text:已完成合成验收');
  const posts = records(app).filter(call => call.name === 'tasks.submit');
  expect(posts).toHaveLength(1);
  expect((posts[0].data as Calls['tasks.submit']['params']).draft).toBe(true);
  expect(app.value('id:prompt')).toBe('');
});

test('draft images open above the editor and remain attached until removed or sent', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820 });
  await app.waitFor('id:composer-add');
  await app.press('id:create-session');
  const geometry = () => JSON.parse(app.texts().find(text => text.startsWith('ATTACHMENT_GEOMETRY '))!.slice('ATTACHMENT_GEOMETRY '.length));
  const draftHeight = geometry().prompt.size.height;
  await app.paste('id:prompt', { files: ['source/fixture-paste.png'] });
  await app.waitFor('id:attachment-preview-0');
  await app.waitUntil(() => {
    const bounds = geometry();
    const row = bounds['composer-attachments'];
    return row && bounds.prompt && row.origin.y + row.size.height < bounds.prompt.origin.y;
  });
  const bounds = geometry();
  expect(bounds.prompt.size.height).toBe(draftHeight);
  expect(bounds['composer-attachments'].size.height).toBe(30);
  expect(bounds.prompt.origin.y + bounds.prompt.size.height).toBeLessThan(bounds['composer-actions'].origin.y);
  await app.screenshot('composer-image-above-editor.png');
  await app.press('id:attachment-preview-0');
  await app.waitFor('id:expanded-image');
  await app.screenshot('composer-image-expanded.png');
  await app.press('id:history-asset-close');
  await app.waitUntil(() => !app.shows('id:history-asset-preview'));
  expect(app.shows('id:attachment-preview-0')).toBe(true);
  expect(records(app).some(call => call.name === 'images.stage')).toBe(false);
  await app.press('id:attachment-preview-0');
  await app.waitFor('id:expanded-image');
  await app.press('id:history-asset-close');
  await app.waitUntil(() => !app.shows('id:history-asset-preview'));
  await app.press('id:remove-image-0');
  await app.waitUntil(() => !app.shows('id:composer-attachments'));
  await app.paste('id:prompt', { files: ['source/fixture-paste.png'] });
  await app.waitFor('id:attachment-preview-0');
  await app.press('id:primary-action');
  await app.waitFor('id:turn-process');
  const staged = records(app).find(call => call.name === 'images.stage')?.data as Calls['images.stage']['params'];
  const task = records(app).find(call => call.name === 'tasks.submit')?.data as Calls['tasks.submit']['params'];
  expect(staged.mime).toBe('image/png');
  expect(staged.draft).toBe(true);
  expect(task.draft).toBe(true);
  expect(task.imageBatch).toBe(staged.batchId);
  expect(task.sessionId).toBe(staged.sessionId);
});

test('settings adds a model with site-specific protocol and selectable reasoning', async () => {
  const app = await open('./ManagementSettings.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:settings-content');
  await app.waitFor('id:settings-add-model');
  await app.waitFor('id:settings-model-list');
  await app.press('id:settings-section-appearance');
  await app.waitFor('id:settings-statistics');
  await app.press('id:settings-section-models');
  await app.waitFor('id:settings-model-list');
  await app.press('id:settings-add-model');
  await app.waitFor('id:model-form');
  await app.type('id:model-service-name', '隔离中转');
  await app.type('id:model-service-url', 'https://example.invalid/v1');
  await app.type('id:model-api-key', 'n01-synthetic-test');
  await app.type('id:model-id', 'synthetic-sol');
  await app.scroll('id:settings-model-details-scroll', 1100);
  expect(app.shows('text:高')).toBe(true);
  expect(app.shows('text:最高')).toBe(true);
  await app.press('id:model-effort-high');
  await app.press('id:settings-save-model');
  await app.waitFor('id:settings-add-model-new-relay');
  await app.waitFor('id:settings-model-new-model');
  const save = records(app).filter(call => call.name === 'models.manage').at(-1)?.data as Extract<Calls['models.manage']['params'], { action: 'save' }>;
  expect(save.model.model).toBe('synthetic-sol');
  expect(save.service.name).toBe('隔离中转');
  expect(save.service.baseUrl).toBe('https://example.invalid/v1');
  expect(save.model.efforts).toEqual(['off', 'high']);
  expect(save.service.api).toBe('openai-responses');
  await app.press('id:settings-model-new-model');
  await app.waitFor('id:settings-model-detail');
  expect(app.shows('id:model-form')).toBe(false);
  await app.screenshot('model-services.png');
  if (!app.shows('id:settings-edit-model')) await app.scroll('id:settings-model-details-scroll', 800);
  await app.press('id:settings-edit-model');
  await app.waitFor('id:model-form');
  expect(app.shows('id:settings-model-new-model')).toBe(true);
});


test('session results show success and failure dots and clear their Dock counts when opened', async () => {
  const app = await open('./SessionSwitch.tsx', { width: 1240, height: 820, reducedMotion: true });
  const badgeCounts = () => records(app).filter(call => call.name === 'dockBadge').map(call => call.data);
  await app.waitFor('text:首个会话的内容');
  await app.type('id:prompt', '成功任务');
  await app.press('id:primary-action');
  await app.waitFor('id:session-result-one-succeeded');
  await app.waitUntil(() => badgeCounts().length === 1);
  await app.press('id:session-快会话');
  await app.waitFor('text:快会话的内容');
  await app.type('id:prompt', '失败任务');
  await app.press('id:primary-action');
  await app.waitFor('id:session-result-fast-failed');
  expect(app.shows('id:session-result-one-succeeded')).toBe(true);
  await app.waitUntil(() => badgeCounts().length === 2);
  await app.screenshot('session-result-indicators.png');
  await app.press('id:session-快会话');
  await app.waitUntil(() => !app.shows('id:session-result-fast-failed') && badgeCounts().length === 3);
  expect(app.shows('id:session-result-one-succeeded')).toBe(true);
  await app.press('id:session-设计会话');
  await app.waitUntil(() => !app.shows('id:session-result-one-succeeded') && badgeCounts().length === 4);
  expect(badgeCounts()).toEqual([1, 2, 1, 0]);
});


test('settings Token usage shows local counters, partial estimates in CNY and refresh', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('text:导入的会话');
  await app.press('id:settings-trigger');
  await app.waitFor('id:settings-section-usage');
  await app.press('id:settings-section-usage');
  await app.waitFor('id:settings-usage-cost');
  expect(app.shows('text:5,200')).toBe(true);
  expect(app.shows('text:¥0.0812')).toBe(true);
  expect(app.shows('text:已计价 1 / 2 条')).toBe(true);
  expect(app.shows('text:非缓存输入')).toBe(true);
  expect(app.shows('text:glm-5')).toBe(true);
  await app.screenshot('settings-token-usage-cny.png');
  await app.press('id:settings-usage-refresh');
  await app.waitFor('id:settings-usage-cost');
  const queries = records(app).filter(call => call.name === 'models.manage' && (call.data as { action: string }).action === 'usage');
  expect(queries).toHaveLength(2);
  expect(queries.every(query => Object.keys(query.data as object).length === 1)).toBe(true);
});

test('image generation settings can test, save and reopen from the workbench', async () => {
  const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('text:导入的会话');
  await app.press('id:settings-trigger');
  await app.press('id:settings-section-image');
  await app.waitFor('id:image-generation-enabled');
  await app.type('id:image-generation-url', 'https://images.example.invalid/v1');
  await app.type('id:image-generation-key', 'synthetic-image-fixture');
  await app.press('id:image-generation-test');
  await app.waitFor('text:连接成功。');
  await app.press('id:image-generation-enabled');
  await app.press('id:image-generation-save');
  await app.waitFor('text:已保存。可以在聊天中请求生成图片。');
  await app.screenshot('settings-image-generation.png');
  await app.press('id:settings-section-models');
  await app.press('id:settings-section-image');
  await app.waitFor('id:image-generation-test');
  await app.press('id:image-generation-test');
  await app.waitFor('text:连接成功。');
  await app.press('id:image-generation-enabled');
  await app.press('id:image-generation-save');
  await app.waitFor('text:图片生成已关闭。');
  expect(JSON.stringify(records(app)).includes('synthetic-image-fixture')).toBe(false);
});

test('desktop maintenance opens running tasks, workspace files and persisted trajectory', async () => {
  const app = await open('./Maintenance.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:nav-background');
  await app.press('id:nav-background');
  await app.waitFor('text:候选验收 / 设计会话');
  await app.screenshot('background-tasks.png');
  await app.press('候选验收 / 设计会话');
  await app.waitFor('id:toggle-details');
  await app.press('id:toggle-details');
  await app.waitFor('id:workspace-file-README.md');
  await app.press('id:workspace-file-README.md');
  await app.waitFor('text:原生文件预览夹具');
  await app.screenshot('workspace-file-preview.png');
  await app.press('id:workspace-tab-trajectory');
  await app.waitFor('id:trajectory-task-task');
  await app.press('id:trajectory-task-task');
  await app.waitFor('text:git status · 开始');
  await app.screenshot('workspace-task-trajectory.png');
});

test('desktop maintenance expands long history, retries and edits command and keyboard settings', async () => {
  const app = await open('./Maintenance.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:history-message-continue');
  await app.press('id:history-message-continue');
  await app.waitUntil(() => app.texts().some(text => text.includes('长消息结尾')));
  await app.waitFor('text:任务已达到 10 分钟时限。');
  await app.press('id:retry-task');
  await app.waitUntil(() => records(app).some(call => call.name === 'tasks.submit' && (call.data as { retryOf?: string }).retryOf === 'previous'));
  await app.press('id:settings-trigger');
  await app.waitFor('id:settings-section-execution');
  await app.press('id:settings-section-execution');
  await app.waitFor('id:execution-danger-full-access');
  await app.press('id:execution-danger-full-access');
  await app.press('id:execution-desktop');
  await app.press('id:execution-save');
  await app.waitFor('text:已保存，对之后提交的任务生效。');
  await app.screenshot('settings-execution.png');
  await app.press('id:settings-section-shortcuts');
  await app.waitFor('id:shortcuts-save');
  await app.press('id:shortcuts-save');
  await app.waitFor('text:已保存');
});

test('execution settings report macOS grants independently of the desktop switch and refresh them', async () => {
  const app = await open('./Maintenance.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.press('id:settings-trigger');
  await app.press('id:settings-section-execution');
  const screen = 'id:execution-permission-screenCaptureGranted';
  const accessibility = 'id:execution-permission-accessibilityGranted';
  await app.waitFor(screen + ' >> text:已授权');
  await app.waitFor(accessibility + ' >> text:未授权');

  await app.press('id:execution-desktop');
  await app.press('id:execution-permissions-refresh');
  await app.waitFor(screen + ' >> text:未授权');
  await app.waitFor(accessibility + ' >> text:已授权');
  expect(records(app).some(call => (call.data as { action?: string }).action === 'execution-save')).toBe(false);
  await app.screenshot('settings-permission-status.png');

  await app.press('id:execution-permissions-refresh');
  await app.waitFor(screen + ' >> text:无法读取');
  await app.waitFor(accessibility + ' >> text:无法读取');
  await app.press('id:execution-save');
  const saved = records(app).find(call => (call.data as { action?: string }).action === 'execution-save');
  expect((saved?.data as { desktopEnabled: boolean }).desktopEnabled).toBe(true);
});

test('chat copies local and migrated images from the transcript and keeps enlargement', async () => {
  const app = await open('./desktop-image-copy-fixture.tsx', { width: 1240, height: 820, reducedMotion: true });
  for (const [asset, label] of [
    ['task-asset-sample-task-0', 'local'],
    ['history-asset-1', 'migrated'],
  ]) {
    await app.waitFor('id:' + asset + '-inline');
    expect(app.shows('id:history-asset-preview')).toBe(false);
    await app.rightClick('id:' + asset);
    await app.waitFor('id:' + asset + '-copy');
    await app.screenshot('chat-context-copy-' + label + '.png');
    await app.press('id:' + asset + '-copy');
    await app.waitFor('id:' + asset + '-copy-feedback');
    expect(app.shows('id:history-asset-preview')).toBe(false);
    await app.screenshot('chat-inline-' + label + '.png');
    await app.press('id:' + asset);
    await app.waitFor('id:expanded-image');
    await app.screenshot('chat-image-' + label + '.png');
    await app.press('id:copy-preview-image');
    await app.waitFor('text:已复制图片');
    await app.press('id:history-asset-close');
    await app.waitUntil(() => !app.shows('id:history-asset-preview'));
  }
});


test('a newly sent image is displayed in the transcript without an attachment click', async () => {
  const app = await open('./desktop-image-copy-fixture.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:create-session');
  await app.press('id:create-session');
  await app.paste('id:prompt', { files: ['source/fixture-paste.png'] });
  await app.waitFor('id:attachment-preview-0');
  await app.press('id:primary-action');
  await app.waitFor('id:task-asset-task-0-inline');
  expect(app.shows('id:history-asset-preview')).toBe(false);
  await app.screenshot('chat-inline-newly-sent.png');
});


test('native chat Markdown links forward a scoped local href and report a missing file', async () => {
  const app = await open('./Maintenance.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('text:中文报告');
  await app.press('text:中文报告');
  const links = () => records(app).filter(call => call.name === 'sessions.manage' &&
    (call.data as { action: string }).action === 'workspaceLink').map(call => call.data);
  await app.waitUntil(() => links().length === 1);
  await app.press('text:缺失文件');
  await app.waitFor('text:文件或目录不存在，或不在当前工作区。');
  expect(links()).toEqual([
    { projectId: 'demo', sessionId: 'one', action: 'workspaceLink', href: './资料/报告%20一.md#L3' },
    { projectId: 'demo', sessionId: 'one', action: 'workspaceLink', href: 'missing.md' },
  ]);
  expect(records(app).some(call => call.name === 'tasks.submit')).toBe(false);
});

test('New Session asks for a directory and preserves the conversation on cancel or failure', async () => {
  const app = await open('./DirectoryChoice.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('text:历史消息片段');
  await app.paste('id:prompt', { files: ['source/fixture-paste.png'] });
  await app.waitFor('id:attachment-preview-0');
  await app.type('id:prompt', '保留未发送内容');
  await app.keyboard.press('cmd+n');
  await app.waitFor('id:new-session-directory');
  expect(app.shows('id:new-session-project-extra-6')).toBe(true);
  await app.screenshot('new-session-directory.png');
  await app.press('id:new-session-directory-cancel');
  await app.waitUntil(() => !app.shows('id:new-session-directory'));
  expect(app.value('id:prompt')).toBe('保留未发送内容');
  await app.press('id:create-session');
  await app.press('id:new-session-project-other');
  await app.waitFor('text:无法使用该目录，请检查目录是否存在后重试。');
  await app.press('id:new-session-directory-browse');
  expect(app.enabled('id:new-session-directory-browse')).toBe(false);
  await app.waitUntil(() => app.enabled('id:new-session-directory-browse'));
  expect(app.shows('id:new-session-directory')).toBe(true);
  expect(records(app).filter(call => call.name === 'projects.choose')).toHaveLength(1);
  await app.press('id:new-session-directory-browse');
  await app.waitFor('text:无法使用该目录，请检查目录是否存在后重试。');
  expect(records(app).filter(call => call.name === 'projects.choose')).toHaveLength(2);
  await app.press('id:new-session-directory-cancel');
  await app.waitFor('text:历史消息片段');
  expect(app.value('id:prompt')).toBe('保留未发送内容');
  expect(app.shows('id:attachment-preview-0')).toBe(true);
  await app.press('id:create-session');
  await app.press('id:new-session-directory-browse');
  await app.waitUntil(() => !app.shows('id:new-session-directory'));
  await app.waitFor('text:项目 新目录');
  expect(app.value('id:prompt')).toBe('');
  expect(app.shows('id:attachment-preview-0')).toBe(false);
  expect(records(app).some(call => ['sessions.create', 'tasks.submit'].includes(call.name))).toBe(false);
  await app.type('id:prompt', '在所选目录发送');
  await app.press('id:primary-action');
  await app.waitUntil(() => records(app).some(call => call.name === 'tasks.submit'));
  const sent = records(app).find(call => call.name === 'tasks.submit')!.data as Calls['tasks.submit']['params'];
  expect({ projectId: sent.projectId, draft: sent.draft }).toEqual({ projectId: 'picked', draft: true });
  await app.press('id:create-session');
  await app.press('id:new-session-project-demo');
  await app.waitUntil(() => !app.shows('id:new-session-directory'));
  await app.waitFor('text:项目 候选验收');
  expect(app.shows('text:历史消息片段')).toBe(false);
  expect(records(app).filter(call => call.name === 'sessions.list' && (call.data as Calls['sessions.list']['params']).forDraft)
    .map(call => (call.data as Calls['sessions.list']['params']).projectId)).toEqual(['other', 'picked', 'demo']);
});

test('explicit reconnect recovers history without submitting a task', async () => {
  const app = await open('./Reconnect.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:reconnect-workbench');
  await app.press('id:reconnect-workbench');
  await app.waitFor('text:首个会话的内容');
  expect(app.shows('id:reconnect-workbench')).toBe(false);
  expect(records(app).filter(call => call.name === 'tasks.submit')).toHaveLength(0);
});

test('workspace transport failure exposes reconnect and retains the original history', async () => {
  const app = await open('./ReconnectWorkspace.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('text:首个会话的内容');
  await app.press('id:project-隔离验收');
  await app.waitFor('id:reconnect-workbench');
  await app.press('id:reconnect-workbench');
  await app.waitFor('text:首个会话的内容');
  expect(app.shows('id:reconnect-workbench')).toBe(false);
  expect(records(app).filter(call => call.name === 'tasks.submit')).toHaveLength(0);
});

test('provider errors show the original message directly without a translated summary', async () => {
  const app = await open('./ProviderFailure.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:prompt');
  await app.type('id:prompt', '查看合成图片');
  await app.press('id:primary-action');
  await app.waitUntil(() => app.texts().some(text => text.includes('HTTP 429')));
  expect(app.texts().some(text => text.includes('每分钟 Token 用量限制'))).toBe(false);
  expect(app.shows('id:turn-status-toggle')).toBe(false);
  await app.waitUntil(() => app.texts().some(text => text.includes('HTTP 429: Rate limit reached')));
});

test('reattached active goal edits the full objective, stops and deletes without a second task submission', async () => {
  const app = await open('./GoalActive.tsx', { width: 1240, height: 820, reducedMotion: true });
  await app.waitFor('id:team-goal-status');
  await app.waitFor('id:icon-stop');
  expect(records(app).some(call => call.name === 'tasks.submit')).toBe(false);
  await app.press('id:goal-bar-expand');
  await app.waitFor('id:goal-details-dialog');
  await app.press('id:goal-edit');
  await app.waitFor('id:goal-editor');
  await app.type('id:goal-objective', '；新增要求');
  await app.press('id:goal-editor-save');
  await app.waitUntil(() => !app.shows('id:goal-editor'));
  expect(records(app).some(call => call.name === 'sessions.manage' && (call.data as { action?: string; text?: string }).action === 'updateGoal' &&
    (call.data as { text: string }).text.includes('新增要求'))).toBe(true);
  await app.screenshot('goal-updated-running.png');
  await app.press('id:primary-action');
  await app.waitFor('id:clear-goal');
  expect(records(app).filter(call => call.name === 'tasks.cancel').length).toBe(1);
  await app.press('id:clear-goal');
  await app.waitUntil(() => !app.shows('id:team-goal-status'));
  expect(records(app).some(call => call.name === 'tasks.submit')).toBe(false);
});


test('Codex flow shows thinking, current command, inline updates, paired tools and completed reply', async () => {
 const app=await open('./ConversationFlow.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:prompt');await app.type('id:prompt','按顺序修复并测试');await app.press('id:primary-action');
 await app.waitFor('text:思考中…');await app.waitFor('id:turn-loading-static');expect(app.shows('id:turn-status-success')).toBe(false);await app.screenshot('conversation-thinking.png');
 await app.waitFor('text:先检查实际文件，再修改。');await app.waitFor('text:正在运行命令');await app.waitFor('text:npm test');
 expect(app.shows('id:turn-final-answer')).toBe(false);await app.screenshot('conversation-command.png');
 await app.waitFor('text:检查找到问题，开始修复。');await app.waitFor('text:正在编辑文件');await app.screenshot('conversation-progress.png');
 await app.waitFor('id:turn-final-answer');await app.waitFor('text:修复完成，实际检查通过。');await app.waitFor('text:已完成');await app.waitFor('id:turn-status-success');
 expect(app.shows('id:turn-loading-static')).toBe(false);expect(app.shows('text:先检查实际文件，再修改。')).toBe(true);
 await app.press('id:turn-process >> nth=0');await app.waitFor('text:命令 · 完成');await app.waitFor('text:PASS actual check');
 expect(app.shows('text:命令 · 开始')).toBe(false);await app.screenshot('conversation-complete.png');
});

test('historical task process opens as a paged read without submitting a new task', async () => {
 const app=await open('./ConversationFlow.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:history-process-open');await app.press('id:history-process-open');await app.waitFor('id:goal-process-history');
 await app.waitFor('text:尚未提交、推送或安装。');
 await app.waitFor('text:第 2 轮 · 执行目标 · 记录 1–' + Array.from('尚未提交、推送或安装。').length);
 await app.waitFor('text:historical command output');expect(records(app).filter(r=>r.name==='tasks.submit')).toHaveLength(0);
 await app.screenshot('conversation-history.png');
});


test('only an active turn animates and terminal state unmounts its motion', async () => {
 const app=await open('./ConversationFlow.tsx',{width:1240,height:820,reducedMotion:false});
 await app.waitFor('id:prompt');await app.type('id:prompt','验证加载反馈');await app.press('id:primary-action');
 await app.waitFor('id:turn-loading-animated');await app.screenshot('conversation-animation.png');
 await app.waitFor('id:turn-final-answer', { timeout: 12000 });expect(app.shows('id:turn-loading-animated')).toBe(false);
});


// New D5/D6 cases are authored but deferred with the rest of the suite.
test('plugins expose independent Computer Use grants and managed skills without executing a task', async () => {
 const app=await open('./Plugins.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:nav-plugins');await app.press('id:nav-plugins');await app.waitFor('id:plugins-dialog');
 await app.waitFor('id:computer-plugin-toggle');await app.waitFor('text:未授权');await app.waitFor('text:已授权');
 await app.press('id:computer-plugin-toggle');await app.waitFor('text:插件已启用');
 await app.press('id:plugins-tab-skills');await app.waitFor('id:skills-source');await app.type('id:skills-source','/isolated/skill-source');
 await app.press('id:skills-install');await app.waitFor('text:fixture-skill');await app.waitFor('text:当前项目');
 await app.press('id:skill-toggle-aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');await app.waitFor('text:已停用');
 await app.press('id:skill-remove-aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');await app.waitFor('text:尚未安装技能。');
 expect(records(app).filter(r=>r.name==='tasks.submit')).toHaveLength(0);await app.screenshot('plugins-and-skills.png');
});


test('workspace menu archives a whole workspace and settings restores it without per-session archives or task calls', async () => {
 const app=await open('./ConversationFlow.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:workspace-menu-demo');
 for (const id of ['search', 'workspace-options', 'add-project']) expect(app.shows('id:' + id + '-unavailable')).toBe(false);
 await app.press('id:workspace-menu-demo');await app.press('id:archive-workspace-demo');
 await app.waitFor('id:project-隔离验收');expect(app.shows('id:project-候选验收')).toBe(false);
 await app.press('id:settings-trigger');await app.waitFor('id:settings-section-workspaces');await app.press('id:settings-section-workspaces');
 await app.waitFor('id:restore-workspace-demo');await app.press('id:restore-workspace-demo');await app.waitFor('text:暂无已归档工作区');
 await app.press('id:settings-close');await app.waitFor('id:project-候选验收');await app.press('id:project-候选验收');await app.waitFor('id:session-设计会话');
 expect(records(app).filter(r=>r.name==='tasks.submit'||r.name==='tasks.cancel')).toHaveLength(0);
 expect(records(app).filter(r=>r.name==='sessions.manage'&&(r.data as {action?:string}).action==='archive')).toHaveLength(0);
 await app.screenshot('workspace-restored.png');
});

test('workspace menu archives all workspaces while a goal stays running and settings can recover the empty sidebar', async () => {
 const app=await open('./GoalActive.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:workspace-menu-demo');
 for (const id of ['search', 'workspace-options', 'add-project']) expect(app.shows('id:' + id + '-unavailable')).toBe(false);
 await app.press('id:workspace-menu-demo');await app.press('id:archive-workspace-demo');
 await app.waitFor('id:workspace-menu-other');await app.press('id:workspace-menu-other');await app.press('id:archive-workspace-other');
 await app.press('id:settings-trigger');await app.waitFor('id:settings-section-workspaces');await app.press('id:settings-section-workspaces');
 await app.waitFor('id:restore-workspace-demo');await app.waitFor('id:restore-workspace-other');await app.press('id:restore-workspace-demo');
 await app.press('id:settings-close');await app.waitFor('id:session-设计会话');
 expect(app.shows('id:project-隔离验收')).toBe(false);
 expect(records(app).filter(r=>r.name==='tasks.cancel'||r.name==='tasks.submit')).toHaveLength(0);
 await app.screenshot('workspace-all-archived-recovered.png');
});

test('model picker child labels respond on one press and locked tasks explain why selection cannot change',async()=>{
 const app=await open('./PickerHit.tsx',{width:680,height:500,reducedMotion:true});
 await app.waitFor('id:model-trigger');
 for(let i=0;i<12;i++){
  await app.type('id:focus-input','a');await app.press(i%2?'id:selected-model':'id:selected-effort');await app.waitFor('id:model-pane-root');await app.press('id:model-trigger');await app.waitUntil(()=>!app.shows('id:model-pane-root'));
 }
 await app.press('id:lock-picker');await app.press('id:model-trigger');await app.waitFor('id:model-picker-locked');await app.press('id:model-menu-models');expect(app.enabled('id:model-two')).toBe(false);expect(app.shows('text:选择次数 0')).toBe(true);
 await app.keyboard.press('escape');await app.keyboard.press('escape');await app.press('id:lock-picker');await app.press('id:model-trigger');await app.press('id:model-menu-models');await app.press('id:model-two');await app.waitFor('text:选择次数 1');await app.waitUntil(()=>!app.shows('id:model-pane-models'));
});


test('running goal exposes the model menu with a lock explanation without submitting or cancelling work',async()=>{
 const app=await open('./GoalActive.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:model-trigger');expect(app.enabled('id:model-trigger')).toBe(true);
 await app.press('id:model-trigger');await app.waitFor('id:model-picker-locked');await app.press('id:model-menu-models');expect(app.enabled('id:model-vision')).toBe(false);
 expect(records(app).filter(r=>r.name==='tasks.submit'||r.name==='tasks.cancel')).toHaveLength(0);
});


test('settings set an exact model and effort as the new conversation default while preserving the existing selection',async()=>{
 const app=await open('./App.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:settings-trigger');await app.press('id:settings-trigger');await app.waitFor('id:settings-add-model');await app.press('id:settings-add-model');
 await app.type('id:model-service-name','默认组合站点');await app.type('id:model-service-url','https://example.invalid/v1');await app.type('id:model-api-key','public-fixture-only');await app.type('id:model-id','default-pair-sol');
 await app.scroll('id:settings-model-details-scroll',1100);await app.press('id:model-effort-high');await app.press('id:settings-save-model');await app.waitFor('id:settings-model-new-model');
 await app.press('id:settings-model-new-model');if(!app.shows('id:settings-default-effort-high'))await app.scroll('id:settings-model-details-scroll',700);await app.waitFor('id:settings-default-effort-high');await app.press('id:settings-default-effort-high');await app.press('id:settings-set-default-combination');
 await app.waitFor('text:已是新会话默认');expect(app.enabled('id:settings-set-default-combination')).toBe(false);
 const request=records(app).filter(r=>r.name==='models.manage'&&(r.data as {action?:string}).action==='setDefault').at(-1)!.data;
 expect(request).toEqual({action:'setDefault',modelId:'new-model',reasoningEffort:'high'});
 await app.press('id:settings-close');await app.waitFor('text:测试视觉模型');
 await app.press('id:create-session');await app.waitFor('text:default-pair-sol');await app.waitFor('text:· 高');
 expect(records(app).filter(r=>r.name==='tasks.submit'||r.name==='tasks.cancel')).toHaveLength(0);
 await app.screenshot('model-default-combination.png');
});

test('pasted image and text drafts survive chat and workspace switching without crossing scopes', async () => {
 const app = await open('./SessionSwitch.tsx', { width: 1240, height: 820, reducedMotion: true });
 await app.waitFor('text:首个会话的内容');
 await app.type('id:prompt', '原会话未发送');
 await app.paste('id:prompt', { files: ['source/fixture-paste.png'] });
 await app.waitFor('id:attachment-preview-0');
 await app.press('id:session-快会话'); await app.waitFor('text:快会话的内容');
 expect(app.value('id:prompt')).toBe(''); expect(app.shows('id:attachment-preview-0')).toBe(false);
 await app.type('id:prompt', '另一会话草稿');
 await app.press('id:session-设计会话'); await app.waitFor('text:首个会话的内容');
 expect(app.value('id:prompt')).toBe('原会话未发送'); await app.waitFor('id:attachment-preview-0');
 await app.press('id:attachment-preview-0'); await app.waitFor('id:expanded-image');
 await app.screenshot('restored-draft-image.png'); await app.press('id:history-asset-close');
 await app.press('id:project-隔离验收'); await app.waitFor('text:隔离会话最新消息');
 expect(app.value('id:prompt')).toBe(''); expect(app.shows('id:attachment-preview-0')).toBe(false);
 await app.press('id:project-候选验收'); await app.waitFor('text:首个会话的内容');
 expect(app.value('id:prompt')).toBe('原会话未发送'); await app.waitFor('id:attachment-preview-0');
 await app.press('id:remove-image-0');
 await app.press('id:session-快会话'); await app.waitFor('text:快会话的内容'); expect(app.value('id:prompt')).toBe('另一会话草稿');
 await app.press('id:session-设计会话'); await app.waitFor('text:首个会话的内容'); expect(app.shows('id:attachment-preview-0')).toBe(false);
 expect(records(app).some(call => ['tasks.submit', 'tasks.cancel', 'images.stage', 'sessions.create'].includes(call.name))).toBe(false);
});

test('new conversation keeps its unsent image draft without storing an empty session', async () => {
 const app = await open('./App.tsx', { width: 1240, height: 820, reducedMotion: true });
 await app.waitFor('id:create-session'); await app.press('id:create-session');
 await app.type('id:prompt', '新会话草稿'); await app.paste('id:prompt', { files: ['source/fixture-paste.png'] });
 await app.waitFor('id:attachment-preview-0'); await app.press('id:session-设计会话');
 expect(app.value('id:prompt')).toBe(''); expect(app.shows('id:attachment-preview-0')).toBe(false);
 await app.press('id:create-session'); expect(app.value('id:prompt')).toBe('新会话草稿'); await app.waitFor('id:attachment-preview-0');
 expect(records(app).some(call => ['tasks.submit', 'sessions.create'].includes(call.name))).toBe(false);
 await app.press('id:primary-action'); await app.waitFor('text:已完成合成验收');
 await app.press('id:session-设计会话'); await app.press('id:create-session');
 expect(app.value('id:prompt')).toBe(''); expect(app.shows('id:attachment-preview-0')).toBe(false);
 expect(records(app).filter(call => call.name === 'tasks.submit')).toHaveLength(1);
});

test('pasted file drafts survive workspace switching and removal without submitting', async () => {
 const app = await open('./Maintenance.tsx', { width: 1240, height: 820, reducedMotion: true });
 await app.waitFor('text:历史消息片段');
 await app.paste('id:prompt', { uris: ['file:///private/tmp/test-workspace/fixture-document.txt'] });
 expect(app.enabled('id:prompt')).toBe(false);
 await app.press('id:project-隔离验收');
 await app.waitFor('text:附件正在准备或消息正在提交，请稍后切换。');
 await app.waitFor('id:remove-image-0');
 await app.press('id:project-隔离验收'); expect(app.shows('id:remove-image-0')).toBe(false);
 await app.press('id:project-候选验收'); await app.waitFor('id:remove-image-0');
 await app.screenshot('restored-draft-file.png'); await app.press('id:remove-image-0');
 await app.press('id:project-隔离验收'); await app.press('id:project-候选验收');
 expect(app.shows('id:remove-image-0')).toBe(false);
 expect(records(app).some(call => ['tasks.submit', 'tasks.cancel', 'images.stage'].includes(call.name))).toBe(false);
});

test('native badge failure keeps the unread result and retries the same count without submitting another task',async()=>{
 const app=await open('./BadgeFailure.tsx',{width:1240,height:820,reducedMotion:true});
 await app.waitFor('id:prompt');await app.type('id:prompt','完成后测试角标失败');await app.press('id:primary-action');
 await app.waitFor('id:session-result-one-succeeded');await app.waitFor('id:dock-badge-retry');
 expect(app.shows('id:reconnect-workbench')).toBe(false);
 await app.press('id:dock-badge-retry');await app.waitUntil(()=>!app.shows('id:dock-badge-retry'));
 await app.waitUntil(()=>records(app).filter(c=>c.name==='dockBadge').length===1);
 await app.press('id:session-设计会话');await app.waitUntil(()=>records(app).filter(c=>c.name==='dockBadge').length===2);
 expect(records(app).filter(c=>c.name==='dockBadge').map(c=>c.data)).toEqual([1,0]);
 expect(records(app).filter(c=>c.name==='tasks.submit')).toHaveLength(1);
});


test('goal elapsed time advances locally, freezes when stopped and survives switching without extra submission', async () => {
 const app = await open('./GoalActive.tsx', { width: 1240, height: 820, reducedMotion: true });
 await app.waitFor('id:team-goal-elapsed');
 const label = () => app.texts().find(text => /^1分[0-9]+秒$/.test(text));
 const first = label();
 await app.waitUntil(() => label() !== first);
 await app.screenshot('goal-elapsed-running.png');
 await app.press('id:primary-action');await app.waitFor('id:clear-goal');
 await app.waitFor('text:1分14秒');
 const stoppedAt = Date.now();await app.waitUntil(() => Date.now() - stoppedAt >= 1300);
 expect(app.shows('text:1分14秒')).toBe(true);
 await app.press('id:project-隔离验收');await app.waitUntil(() => !app.shows('id:team-goal-elapsed'));
 await app.press('id:project-候选验收');await app.waitFor('text:1分14秒');
 expect(records(app).filter(call => call.name === 'tasks.submit')).toHaveLength(0);
 await app.screenshot('goal-elapsed-stopped.png');
});


for (const width of [680, 1240]) test(`compact waiting goal keeps the chat normal and long audit out of the composer (${width})`, async () => {
 const app = await open('./CompactWaiting.tsx', { width, height: 820, reducedMotion: true });
 await app.waitFor('id:team-goal-status');await app.waitFor('text:等待恢复');
 const geometry = () => JSON.parse(app.texts().find(text => text.startsWith('ATTACHMENT_GEOMETRY '))!.slice('ATTACHMENT_GEOMETRY '.length));
 await app.waitUntil(() => !!geometry()['team-goal-status'] && !!geometry().composer);
 const bar = geometry()['team-goal-status'];
 expect(bar.size.height).toBe(40);expect(bar.origin.y + bar.size.height <= geometry().composer.origin.y).toBe(true);
 expect(app.shows('id:goal-details-dialog')).toBe(false);expect(app.shows('id:goal-edit')).toBe(false);
 expect(app.texts().some(text => text.includes('审核结论'))).toBe(true);
 expect(app.texts().some(text => text.startsWith('# 审核结论'))).toBe(false);
 expect(app.shows('id:team-goal-resume')).toBe(true);
 await app.screenshot(`compact-goal-${width}.png`);
 await app.press('id:goal-bar-expand');await app.waitFor('id:goal-details-dialog');
 await app.waitFor('id:goal-detail-gap');await app.screenshot(`compact-goal-details-${width}.png`);
 await app.press('id:goal-details-close');await app.waitUntil(() => !app.shows('id:goal-details-dialog'));
 expect(geometry()['team-goal-status'].size.height).toBe(40);
 expect(records(app).some(call => call.name === 'tasks.submit' || call.name === 'tasks.cancel')).toBe(false);
});


test('a stopped goal can be removed while an unrelated ordinary turn runs, without cancellation or cached resurrection', async () => {
 const app = await open('./StoppedGoalOrdinary.tsx', { width: 1240, height: 820, reducedMotion: true });
 await app.waitFor('id:clear-goal');
 await app.type('id:prompt', '继续普通聊天');await app.press('id:primary-action');
 await app.waitFor('id:icon-stop');await app.waitFor('id:clear-goal');
 await app.press('id:clear-goal');await app.waitUntil(() => !app.shows('id:team-goal-status'));
 expect(app.shows('id:icon-stop')).toBe(true);
 expect(records(app).filter(call => call.name === 'tasks.cancel')).toHaveLength(0);
 expect(records(app).filter(call => call.name === 'sessions.manage' && (call.data as {action?:string}).action === 'clearGoal')).toHaveLength(1);
 await app.press('id:project-隔离验收');await app.waitUntil(() => !app.shows('id:session-设计会话'));
 await app.press('id:project-候选验收');await app.waitFor('id:session-设计会话');
 expect(app.shows('id:team-goal-status')).toBe(false);
 expect(records(app).filter(call => call.name === 'tasks.submit')).toHaveLength(1);
 expect(records(app).filter(call => call.name === 'goal-clear-poll').every(call => (call.data as {taskId:string}).taskId !== 'previous-goal')).toBe(true);
 await app.screenshot('stopped-goal-cleared-during-ordinary.png');
});
