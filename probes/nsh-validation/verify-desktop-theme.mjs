// View-only runner. No Host/PI or production data. Uses native NSH macOS development host, never web.
import { mkdtemp, mkdir, cp, writeFile , readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { parseArtRoot, prepareArtwork } from './desktop-theme-assets.mjs';
process.umask(0o077);
assert.ok(tmpdir().startsWith('/private/tmp/n01-'), 'Set TMPDIR to a dedicated 0700 /private/tmp/n01-* directory');
const nsh = resolve('artifacts/nsh-validation/toolchain/nsh/bin/nsh');
assert.equal(execFileSync(nsh, ['--version'], { encoding: 'utf8' }).trim(), 'nsh 0.5.0 (f4d68f7)');
const base = resolve('artifacts/nsh-validation/desktop-theme'); await mkdir(base, { recursive: true });
const dir = await mkdtemp(join(base, 'run-')); const source = join(dir, 'source'); await mkdir(source);
const evidence = process.argv.includes('--evidence');
const rich = process.argv.includes('--rich');
const live = process.argv.includes('--live-sidebar');
const typography = process.argv.includes('--typography');
const activity = process.argv.includes('--sidebar-activity');
const chrome = process.argv.includes('--window-chrome');
const cards = process.argv.includes('--chat-cards');
const icons = process.argv.includes('--icons');
const sessionPreview = process.argv.includes('--session-preview');
const management = process.argv.includes('--management');
const settings = process.argv.includes('--settings');
const statistics = process.argv.includes('--statistics');
const turnQueue = process.argv.includes('--turn-queue');
const controlHover = process.argv.includes('--control-hover');
const composer = process.argv.includes('--composer');
const capture = management || process.argv.includes('--capture') || evidence || typography || chrome || activity || cards || icons || composer || controlHover || sessionPreview || turnQueue || statistics || settings, native = process.argv.includes('--native') || capture || rich || live;
const nativeCheck = settings ? 'desktop-settings-check.tsx' : statistics ? 'desktop-composer-statistics-check.tsx' : turnQueue ? 'desktop-turn-queue-check.tsx' : sessionPreview ? 'desktop-session-preview-check.tsx' : controlHover ? 'desktop-control-hover-check.tsx' : composer ? 'desktop-composer-check.tsx' : icons ? 'desktop-icons-check.tsx' : cards ? 'desktop-chat-cards-check.tsx' : activity ? 'desktop-sidebar-activity-check.tsx' : chrome ? 'desktop-window-chrome-check.tsx' : typography ? 'desktop-typography-check.tsx' : live ? 'desktop-live-sidebar-check.tsx' : rich ? 'desktop-theme-rich-check.tsx' : evidence ? 'desktop-style-capture.tsx' : capture ? 'desktop-theme-capture.tsx' : 'desktop-theme-native-check.tsx';
const files = ['DesktopView.tsx', 'desktop-goal-chat.ts', 'DesktopGoalTime.tsx', 'desktop-goal-time.ts', 'DesktopSkills.tsx', 'DesktopPlugins.tsx', 'DesktopGoalHistory.tsx', 'DesktopGoalEditor.tsx', 'desktop-view-refresh.ts', 'DesktopImportedHistory.tsx', 'DesktopSettings.tsx', 'DesktopWorkspaceTools.tsx', 'DesktopComposerStatistics.tsx', 'desktop-composer-statistics.ts', 'desktop-turn-queue.ts', 'desktop-editor-drafts.ts', 'desktop-dock-badge.ts', 'DesktopTurnQueue.tsx', 'desktop-session-preview.ts', 'DesktopModelPicker.tsx', 'desktop-model-picker.ts', 'DesktopIcon.tsx', 'desktop-control-style.ts', 'desktop-icon-paths.ts', 'DSH-ICONS-LICENSE.txt', 'desktop-sidebar-footer.ts', 'desktop-sidebar-tree.ts', 'desktop-live-sidebar.ts', 'desktop-theme.ts', 'desktop-theme-layers.tsx', 'desktop-theme-art.ts', 'desktop-theme-fixture.ts', 'desktop-style-assert.ts', 'desktop-ui-controller.ts', 'desktop-session-controller.ts', 'desktop-ui-transport.ts', 'desktop-contract.ts',
  ...(management ? ['desktop-management-check.tsx', 'desktop-management-fixture.ts', 'desktop-picker-hit-fixture.tsx', 'desktop-image-copy-fixture.tsx'] : !native ? ['desktop-theme.test.tsx', 'DesktopApp.test.tsx'] : []), ...(turnQueue ? ['ThemeTurnQueue.tsx', 'ThemeGoalQueue.tsx'] : []), ...(statistics || settings ? ['ThemeStatistics.tsx'] : [])];
for (const file of files) await cp(resolve('probes/nsh-validation', file), join(source, file));
await cp(resolve('probes/nsh-validation/assets/desktop'), join(source, 'assets/desktop'), { recursive: true });
// Explicit local-only artwork opt-in. No default production HOME or downloads.
const artRoot = parseArtRoot(process.argv.slice(2));
const artwork = artRoot !== null;
if (artwork) await prepareArtwork(artRoot, source, JSON.parse(await readFile(resolve('probes/nsh-validation/skin-source.json'), 'utf8')));
// Self-contained mount entry: do not adopt pre-existing untracked DesktopApp/Host/UI integration.
await writeFile(join(source, 'DesktopApp.tsx'), "import { mount } from 'nsh';\nimport { DesktopView } from './DesktopView';\nmount(DesktopView);\n");
if (management) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGNIn3qAJMQwqmFUw/DVAACx2bwQBikQCwAAAABJRU5ErkJggg==', 'base64');
  await writeFile(join(source, 'fixture-paste.png'), png);
  await cp(join(source, 'desktop-management-check.tsx'), join(source, 'management.test.tsx'));
}
if (native && !management) await cp(resolve('probes/nsh-validation', nativeCheck), join(source, 'native.test.tsx'));
await writeFile(join(source, 'nsh.json'), JSON.stringify({ name: '沐码主题视图测试夹具', id: 'dev.muma.probe.nsh.theme', capabilities: { statusBar: true, ...(management && { notifications: true, clipboard: true }), host: ['projects.list','sessions.list','sessions.create','tasks.submit','tasks.events','tasks.cancel', ...(management ? ['sessions.history', 'sessions.manage', 'models.manage', 'images.stage'] : [])] }, window: { title: 'NSH 原生主题验证 · 合成响应 · 非实际任务', defaultSize: { width: 1240, height: 820 } } }));
const managementEntry = (switching = false, maintenance = false, directories = false, activeGoal = false, conversationFlow = false, plugins = false) => `import { mount, signal, Text, View, type Bounds } from 'nsh';
import { DesktopView } from './DesktopView';
import { managementFixture } from './desktop-management-fixture';
const { handlers } = managementFixture(${switching}, ${maintenance}, ${directories}, ${activeGoal}, ${conversationFlow}, ${plugins});
let browses = 0;
const calls = signal<{ name: string; data: unknown }[]>([]);
const recorded: { name: string; data: unknown }[] = [];
const record = (name: string, data: unknown) => {
  recorded.push({ name, data });
  calls.set([...recorded]);
};
const geometry = signal<Record<string, Bounds>>({});
mount(() => <View style={{ flex: 1 }}>
  <DesktopView persistentHistory ${directories ? `chooseWorkspaceFolder={async () => {
    record('projects.choose', {});
    const n = ++browses;
    await new Promise(resolve => setTimeout(resolve, 600));
    if (n === 1) return null;
    if (n === 2) throw Error('not_found');
    return { id: 'picked', name: '新目录', path: '/private/tmp/测试 新目录' };
  }}` : ''} onGeometry={(name, bounds) => {
    if (!['prompt','composer-attachments','composer-actions','team-goal-status','composer','messages'].includes(name)) return;
    if (JSON.stringify(geometry()[name]) !== JSON.stringify(bounds)) geometry.set({ ...geometry(), [name]: bounds });
  }} onDockBadge={data => record('dockBadge', data)} call={async (name, data) => {
    const handle = (handlers as Record<string, (data: unknown) => { result: any } | Promise<{ result: any }>>)[name];
    if (['sessions.history', 'sessions.manage', 'models.manage', 'images.stage', 'tasks.submit', 'tasks.cancel', ...(${directories} ? ['sessions.create', 'sessions.list'] : [])].includes(name)) {
      const { service, apiKey: _, ...rest } = data as { service?: { api: string }; apiKey?: string };
      const observed = name === 'images.stage' ? { ...rest, data: undefined } : { ...rest, ...(service && { service: { api: service.api } }) };
      record(name, observed);
    }
    return (await handle(data)).result;
  }} />
  <Text style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', fontSize: 1 }}>{'N01_MANAGEMENT_TEST ' + JSON.stringify(calls())}</Text>
  <Text style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', fontSize: 1 }}>{'ATTACHMENT_GEOMETRY ' + JSON.stringify(geometry())}</Text>
</View>);
`;
await writeFile(join(source, 'App.tsx'), management ? managementEntry() : "import './DesktopApp';\n");
if (management) {
  await cp(join(source, 'desktop-picker-hit-fixture.tsx'), join(source, 'PickerHit.tsx'));
  const badgeFailure = managementEntry().replace('let browses = 0;', 'let browses = 0; let badgeRejected = false;').replace('const handle = (handlers', "if (name === 'app.badge' && (data as { count: number }).count > 0 && !badgeRejected) { badgeRejected = true; throw Error('internal'); }\n    const handle = (handlers");
  await writeFile(join(source, 'BadgeFailure.tsx'), badgeFailure);
  await writeFile(join(source, 'Plugins.tsx'), managementEntry(false, false, false, false, false, true));
  await writeFile(join(source, 'ConversationFlow.tsx'), managementEntry(false, false, false, false, true));
  await writeFile(join(source, 'GoalActive.tsx'), managementEntry(false, false, false, true));
  await writeFile(join(source, 'StoppedGoalOrdinary.tsx'), managementEntry(false, false, false, true).replace('let browses = 0;', 'let browses = 0; let priorGoal: any; let cleared = false;').replace('return (await handle(data)).result;', `
    const result = (await handle(data)).result;
    if (result.teamGoal) { result.teamGoal = { ...result.teamGoal, taskId: 'previous-goal', status: 'paused', timing: { elapsedMs: 74000 } }; priorGoal = result.teamGoal; }
    if (name === 'sessions.manage' && (data as any).action === 'clearGoal') cleared = true;
    if (cleared && name === 'sessions.history') result.teamGoal = { ...priorGoal, status: 'running' };
    if (name === 'tasks.events') record('goal-clear-poll', data);
    if (name === 'tasks.events') Object.assign(result, { task: { ...result.task, status: 'running' }, terminal: false, hasMore: false, events: [] });
    return result;`));

  const waiting = managementEntry(false, false, false, true).replace('return (await handle(data)).result;', `
    const result = (await handle(data)).result;
    const audit = '# 审核结论\\n\\n**当前目标尚未完成**。已核对现有成果，仍有待验收项目。\\n\\n' + '公开验收记录，按正常聊天阅读。'.repeat(160);
    if (result.teamGoal) result.teamGoal = { ...result.teamGoal, objective: '整理文档并核对全部验收结果'.repeat(60), status: 'waiting', phase: 'waiting', lastGap: audit, timing: { elapsedMs: 3723000 } };
    if (name === 'sessions.history') result.messages = [{ id: 'audit', role: 'assistant', text: audit, truncated: false }];
    if (result.task) result.task = { ...result.task, status: 'failed', errorCode: 'network' };
    if (name === 'tasks.events') Object.assign(result, { terminal: true, hasMore: false, events: [] });
    return result;`);
  await writeFile(join(source, 'CompactWaiting.tsx'), waiting);

  await writeFile(join(source, 'SessionSwitch.tsx'), managementEntry(true));
  const reconnectEntry = managementEntry(true).replace('let browses = 0;', 'let browses = 0; let first = true;')
    .replace("const handle = (handlers", "if (name === 'projects.list' && first) { first = false; throw Error('desktop_unavailable'); }\n    const handle = (handlers");
  await writeFile(join(source, 'Reconnect.tsx'), reconnectEntry);
  const providerFailure = managementEntry().replace("return (await handle(data)).result;", `const response = (await handle(data)).result;
    if (name === 'tasks.events') {
      response.task.status = 'failed'; response.task.errorCode = 'rate_limit';
      response.task.errorMessage = '模型服务限流，请稍后重试。\\n本次请求触发了每分钟 Token 用量限制。\\n服务端原文：HTTP 429: Rate limit reached: tokens per minute';
      response.events = response.events.map((event: any) => event.type === 'task_state'
        ? { ...event, payload: { status: 'failed', errorCode: 'rate_limit' } } : event);
    }
    return response;`);
  await writeFile(join(source, 'ProviderFailure.tsx'), providerFailure);

  const workspaceReconnect = managementEntry(true).replace('let browses = 0;', 'let browses = 0; let failed = false;')
    .replace("const handle = (handlers", "if (name === 'sessions.list' && (data as { projectId?: string }).projectId === 'other' && !failed) { failed = true; throw Error('desktop unavailable'); }\n    const handle = (handlers");
  await writeFile(join(source, 'ReconnectWorkspace.tsx'), workspaceReconnect);


  await writeFile(join(source, 'Maintenance.tsx'), managementEntry(false, true));
  await writeFile(join(source, 'DirectoryChoice.tsx'), managementEntry(false, true, true));
}
await cp(resolve('probes/nsh-validation/tsconfig.json'), join(source, 'tsconfig.json'));
if (management) await writeFile(join(source, 'ManagementSettings.tsx'), `import { mount, signal, Text, View } from 'nsh';
import { DesktopSettings } from './DesktopSettings';
import { managementFixture } from './desktop-management-fixture';
import type { ModelSettingsRequest, ModelSettingsResult } from './desktop-contract';
const { handlers } = managementFixture();
const calls = signal<object[]>([]);
async function manage(data: ModelSettingsRequest) {
  if (data.action === 'save') calls.set([...calls(), { name: 'models.manage', data: { model: data.model, service: { api: data.service.api, name: data.service.name, baseUrl: data.service.baseUrl } } }]);
  return handlers['models.manage'](data).result as ModelSettingsResult;
}
mount(() => <View style={{ flex: 1, backgroundColor: '#dce6f5' }}>
  <DesktopSettings onClose={() => {}} dark={false} art appearance="system" onAppearance={() => {}} characters
    onCharacters={() => {}} statistics onStatistics={() => {}} defaultModel="测试配置" onModels={manage} />
  <Text style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', fontSize: 1 }}>{'N01_MANAGEMENT_TEST ' + JSON.stringify(calls())}</Text>
</View>);
`);

for (const [entry, options] of [['ThemeNative', {}], ['ThemeError', { error: true }], ['ThemeLong', { long: true }], ['ThemeNames', { longNames: true }], ['ThemeDense', { dense: true }]]) {
  await writeFile(join(source, `${entry}.tsx`), `import { mount } from 'nsh';\nimport { DesktopView } from './DesktopView';\nimport { fixture } from './desktop-theme-fixture';\nconst h = fixture(${JSON.stringify(options)});\nmount(() => <DesktopView call={async (method, params) => (h as any)[method](params).result} />);\n`);
}
// Isolated layout diagnostic only: no Host bridge, filesystem or production data.
await writeFile(join(source, 'ThemeGeometry.tsx'), `import { mount, signal, View, Text${settings ? ', colorScheme' : ''} } from 'nsh';
${chrome ? "import { currentWindow } from 'nsh/desktop';" : ''}
import { DesktopView } from './DesktopView';
import { fixture } from './desktop-theme-fixture';
const h = fixture(${composer || controlHover ? '{ composer: true }' : cards || icons ? '{ chatCards: true }' : ''}); const measured = signal<Record<string, any>>({});
mount(() => {
${composer ? '  const calls = signal(h.diagnostics());' : ''}
${chrome ? `  const window = currentWindow();
  const closeReason = signal('');
  // Keep the test driver alive after the last-window close request. Never set this in DesktopView.
  window.set({closeOnPress: false});
  window.on('closePress', e => closeReason.set(e.reason));` : ''}
  return <View style={{flex:1}}><DesktopView call={async (method, params) => {
    ${composer ? `if (method === 'tasks.submit' || method === 'tasks.cancel' ||
      (method === 'tasks.events' && (params as { cursor?: string }).cursor?.endsWith(':4'))) await new Promise(r => setTimeout(r, 700));` : ''}
    const result = (h as any)[method](params).result;
    ${sessionPreview ? `
    const withPreview = (s: any) => ({ ...s, preview: { workspaceLabel: s.projectId === 'a'
      ? '示例工作区/很长的目录用于验证换行/NSH候选版' : '示例工作区/项目B',
      createdAt: new Date(Date.now() - (s.id.startsWith('other-') ? 7200000 : 60000)).toISOString() } });
    if (method === 'sessions.list') result.sessions = result.sessions.map(withPreview);
    if (method === 'sessions.create') result.session = withPreview(result.session);` : ''}
    ${composer ? `calls.set(h.diagnostics());` : ''}
    return result;
   }}
   onGeometry={(name, bounds) => { if (JSON.stringify(measured()[name]) !== JSON.stringify(bounds)) measured.set({...measured(), [name]: bounds}); }} />
  <Text testID="geometry-readout" style={{position:'absolute',top:0,left:0,opacity:0,pointerEvents:'none',fontSize:1}}>{'STYLE_GEOMETRY ' + JSON.stringify(measured())}</Text>
  ${settings ? `<Text style={{position:'absolute',opacity:0,pointerEvents:'none',fontSize:1}}>{'SETTINGS_SCHEME ' + colorScheme()}</Text>` : ''}
  ${composer ? `<Text style={{position:'absolute',top:0,left:0,opacity:0,pointerEvents:'none',fontSize:1}}>{'COMPOSER_CALLS ' + JSON.stringify(calls())}</Text>` : ''}
  ${chrome ? `<Text style={{position:'absolute',top:0,left:0,opacity:0,pointerEvents:'none',fontSize:1}}>{'WINDOW_CHROME ' + JSON.stringify(window.titleBar())}</Text>
  <Text style={{position:'absolute',top:0,left:0,opacity:0,pointerEvents:'none',fontSize:1}}>{'CHROME_CLOSE ' + closeReason()}</Text>` : ''}</View>;
});
`);
await writeFile(join(source, 'ThemeRich.tsx'), `import { mount, signal, View, Text } from 'nsh';
import { DesktopView } from './DesktopView';
import { fixture } from './desktop-theme-fixture';
const h = fixture();
const metrics = signal<any>({});
mount(() => <View style={{flex:1}}><DesktopView onMessageScroll={e => metrics.set({...metrics(), scroll:e})} onGeometry={(name, bounds) => { if (JSON.stringify(metrics()[name]) !== JSON.stringify(bounds)) metrics.set({...metrics(), [name]:bounds}); }} call={async (method, params) => {
 const result = (h as any)[method](params).result;
 if (method === 'tasks.events') for (const e of result.events) if (e.type === 'text_delta') e.payload.delta = ${JSON.stringify('## 合成 Markdown 长文\n\n' + '长中文边界验证，不是实际用户任务。'.repeat(35) + '\n\n`/isolated/' + 'very-long-segment/'.repeat(30) + 'fixture.txt`\n\n```ts\nconst example = "synthetic";\n```')};
 return result;
}} /><Text style={{position:'absolute',opacity:0,pointerEvents:'none',fontSize:1}}>{'RICH_METRICS ' + JSON.stringify(metrics())}</Text></View>);
`);
if (typography) await writeFile(join(source, 'ThemeTypography.tsx'), `import { mount, signal, View, Text } from 'nsh';
import { DesktopView } from './DesktopView';
import { fixture } from './desktop-theme-fixture';
const h = fixture();
const measured = signal<Record<string, any>>({});
mount(() => <View style={{flex:1}}><DesktopView onGeometry={(name, bounds) => {
  if (JSON.stringify(measured()[name]) !== JSON.stringify(bounds)) measured.set({...measured(), [name]: bounds});
}} call={async (method, params) => {
  const result = (h as any)[method](params).result;
  if (method === 'sessions.list') {
    result.sessions[0].title = 'Maid Atelier · 合成会话';
    result.sessions[1].title = '很长的会话标题用于验证截断'.repeat(6) + ' · Maid Atelier';
  }
  if (method === 'tasks.events') for (const e of result.events) if (e.type === 'text_delta') e.payload.delta = ${JSON.stringify('## 排版验证 Typography\n\n中文正文、英文 Body、数字 012345 与 `file_01.ts`。\n\n```ts\nconst WMWM = "路径";\nconst iiii = "样例";\n```')};
  return result;
}} /><Text style={{position:'absolute',opacity:0,pointerEvents:'none',fontSize:1}}>{'TYPE_GEOMETRY ' + JSON.stringify(measured())}</Text></View>);
`);
if (typography) await writeFile(join(source, 'ThemeFontSamples.tsx'), `import { mount, Text, View } from 'nsh';
import { Input, TextView } from 'nsh/base';
import { desktopTheme as t } from './desktop-theme';
const sample = '霞鹜文楷 · WMi 123';
const exact = 'LXGW WenKai';
const fallback = t.fontFamily.slice(t.fontFamily.indexOf(',') + 2);
mount(() => <View style={{ flex: 1, backgroundColor: '#ffffff', flexDirection: 'row' }}>
  {[t.fontFamily, exact, '"Unavailable Moos Font", ' + fallback, fallback].map((fontFamily, i) => {
    const style = {fontFamily, fontSize: 18, color: '#111111'};
    return <View testID={'font-sample-' + i} style={{width: 244, height: 180, padding: 10, gap: 4}}>
      <Text style={{...style, height: 28}}>{sample}</Text>
      <Text style={{...style, height: 28, fontWeight: '600'}}>{sample}</Text>
      <Input testID={'font-input-' + i} value={sample} style={{...style, height: 28, backgroundColor: 'transparent'}} />
      <TextView styles={{root: style}} markdown={sample} />
    </View>;
  })}
</View>);
`);
// Hash the exact copied/generated pre-build inputs; do not rely on HEAD alone.
async function hashTree(root, prefix = '') {
  const records = {};
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const name = join(prefix, entry.name);
    if (entry.isDirectory()) Object.assign(records, await hashTree(root, name));
    else if (entry.isFile()) {
      const bytes = await readFile(join(root, name));
      records[name] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    } else throw Error('Unexpected non-file capture input: ' + name);
  }
  return records;
}
const workspaceInputs = [...files, 'verify-desktop-theme.mjs', 'desktop-theme-assets.mjs', 'skin-source.json', 'tsconfig.json', ...(native && !management ? [nativeCheck] : [])];
const workspaceHashes = {};
for (const name of workspaceInputs) {
  const bytes = await readFile(resolve('probes/nsh-validation', name));
  workspaceHashes[name] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}
const provenance = { head: execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim(),
  status: execFileSync('git', ['status', '--short'], {encoding:'utf8'}), capturedAt: new Date().toISOString(),
  nsh: execFileSync(nsh, ['--version'], {encoding:'utf8'}).trim(), node: process.version,
  system: execFileSync('/usr/bin/sw_vers', [], {encoding:'utf8'}), arch: process.arch,
  synthetic: true, piExecuted: false, workspaceHashes, sourceHashes: await hashTree(source) };
await writeFile(join(dir, 'capture-inputs.json'), JSON.stringify(provenance, null, 2) + '\n');
console.log(dir);
try {
  for (const args of [['check', source], ['test', source, ...(native ? ['--target', 'macos', '--display', '1'] : [])]]) {
    const child = spawnSync(nsh, args, { cwd: dir, timeout: management ? 600000 : 120000, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    const out = (child.stdout ?? '') + (child.stderr ?? '');
    await writeFile(join(dir, `${args[0]}.log`), out); console.log(out);
    assert.equal(child.error, undefined); assert.equal(child.status, 0, `${args[0]} failed: see ${dir}/${args[0]}.log`);
  }
  for (const [name, expected] of Object.entries(provenance.sourceHashes)) {
    const bytes = await readFile(join(source, name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected.sha256, 'Capture input mutated: ' + name);
  }
  for (const [name, expected] of Object.entries(workspaceHashes)) {
    const bytes = await readFile(resolve('probes/nsh-validation', name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected.sha256, 'Workspace input changed during capture: ' + name);
  }
  await writeFile(join(dir, 'result.json'), JSON.stringify({ passed: true, platform: native ? 'NSH 0.5.0 macOS development host' : 'headless', fixture: 'synthetic bridge responses; no PI task executed', capture, evidence, artwork, installed: false, files, generatedEntry: true, outerFrame: 'logged by STYLE_FRAME for --evidence and CHROME_FRAME for --window-chrome; PNG is content only', display: native ? 1 : null }, null, 2));
} catch (e) {
  await writeFile(join(dir, 'failure.log'), `${e}\n${e.stdout ?? ''}\n${e.stderr ?? ''}`); throw e;
}
