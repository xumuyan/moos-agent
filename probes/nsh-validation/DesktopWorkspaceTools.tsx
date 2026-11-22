import { Clipboard, effect, Scroll, signal, Text, View } from 'nsh';
import { Button, Input } from 'nsh/base';
import type { Scope, TrajectoryPage, TrajectoryTask, WorkspaceDirectory, WorkspaceFile } from './desktop-contract';
import type { DesktopCall } from './desktop-ui-controller';
import { controlFocus, controlHover, controlSurface } from './desktop-control-style';
import { desktopTheme as t } from './desktop-theme';

const labels = { queued: '排队中', running: '运行中', succeeded: '已完成',
  failed: '失败', cancelled: '已停止', interrupted: '已中断' };

export function DesktopWorkspaceTools(props: { scope: Scope; call: DesktopCall; dark: boolean }) {
  const mode = signal<'files' | 'trajectory'>('files');
  const directory = signal<WorkspaceDirectory | null>(null), file = signal<WorkspaceFile | null>(null);
  const tasks = signal<TrajectoryTask[]>([]), selected = signal('');
  const events = signal<TrajectoryPage | null>(null), search = signal('');
  const busy = signal(false), message = signal('');
  let revision = 0;
  const ink = () => ({ fontFamily: t.fontFamily, fontSize: 13, color: props.dark ? '#e5ecfa' : '#21375d' });
  const button = (label: string, press: () => void, id?: string) => <Button testID={id} accessibilityLabel={label} onPress={press}
    hoverStyle={controlHover} focusVisibleStyle={controlFocus} style={{ ...controlSurface, padding: 7, minHeight: 30 }}>
    <Text style={ink()}>{label}</Text>
  </Button>;
  async function request<T>(load: () => Promise<T>, show: (response: T) => void) {
    const version = ++revision;
    busy.set(true); message.set('');
    try {
      const value = await load();
      if (revision === version) show(value);
    } catch { if (revision === version) message.set('无法读取数据，请刷新。'); }
    finally { if (revision === version) busy.set(false); }
  }
  function list(path: string, offset = 0) {
    file.set(null);
    return request(() => props.call('sessions.manage', { ...props.scope, action: 'workspaceDirectory', path, offset }), value => {
      if (!value.directory || value.directory.path !== path) throw Error('invalid_response');
      const prior = directory();
      directory.set(offset && prior?.path === path ?
        { ...value.directory, entries: [...prior.entries, ...value.directory.entries] } : value.directory);
    });
  }
  function preview(path: string) {
    return request(() => props.call('sessions.manage', { ...props.scope, action: 'workspacePreview', path }), value => {
      if (!value.file || value.file.path !== path) throw Error('invalid_response');
      file.set(value.file);
    });
  }
  function timeline() {
    return request(() => props.call('sessions.manage', { ...props.scope, action: 'trajectoryTasks' }), value => {
      if (!value.trajectoryTasks) throw Error('invalid_response');
      tasks.set(value.trajectoryTasks);
    });
  }
  function page(taskId: string, after = 0) {
    selected.set(taskId);
    if (!after) events.set(null);
    return request(() => props.call('sessions.manage', { ...props.scope, action: 'trajectoryEvents', taskId, after }), value => {
      if (!value.trajectory || (value.trajectory.more && value.trajectory.next <= after)) throw Error('invalid_response');
      events.set({ ...value.trajectory, events: [...(after ? events()?.events ?? [] : []), ...value.trajectory.events] });
    });
  }
  effect(() => {
    props.scope.sessionId;
    const current = mode();
    directory.set(null); file.set(null); selected.set(''); events.set(null); tasks.set([]);
    if (current === 'files') void list('');
    else void timeline();
    return () => { revision++; };
  });
  function fileAction(path: string, action: 'copy' | 'reveal') {
    const pending = action === 'copy' ? Clipboard.writeText(path) :
      props.call('sessions.manage', { ...props.scope, action: 'workspaceReveal', path });
    void pending.catch(() => message.set('文件操作失败。'));
  }
  const parent = () => directory()?.path.split('/').slice(0, -1).join('/') ?? '';
  const filePath = (name: string) => [directory()?.path, name].filter(Boolean).join('/');
  return <View style={{ flex: 1, minHeight: 0, gap: 6 }}>
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {button('文件', () => mode.set('files'), 'workspace-tab-files')}
      {button('轨迹', () => mode.set('trajectory'), 'workspace-tab-trajectory')}
      {button('刷新', () => mode() === 'files' ? void list(directory()?.path ?? '') :
        selected() ? void page(selected()) : void timeline())}
    </View>
    {busy() && <Text style={ink()}>正在读取…</Text>}
    {!!message() && <Text style={ink()}>{message()}</Text>}
    {mode() === 'files' && <>
      {file() ? <View style={{ flex: 1, minHeight: 0, gap: 5 }}>
        {button('返回目录', () => file.set(null))}
        <Text style={ink()}>{file()!.path}</Text>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {button('复制路径', () => fileAction(file()!.path, 'copy'))}
          {button('Finder 中显示', () => fileAction(file()!.path, 'reveal'))}
        </View>
        <Scroll style={{ flex: 1, minHeight: 0 }}><Text style={{ ...ink(), fontFamily: 'Menlo' }}>
          {file()!.text === null ? '二进制文件' : file()!.text}
        </Text></Scroll>
        {file()!.truncated && <Text style={ink()}>当前显示文件前 32 KiB</Text>}
      </View> : <Scroll style={{ flex: 1, minHeight: 0 }}>
        {!!directory()?.path && button('上一级', () => void list(parent()))}
        <Text style={ink()}>{directory()?.path || '工作区根目录'}</Text>
        {directory()?.entries.map(item => button((item.directory ? '▸ ' : '') + item.name,
          () => item.directory ? void list(filePath(item.name)) : void preview(filePath(item.name)), `workspace-file-${item.name}`))}
        {directory() && !directory()!.entries.length && <Text style={ink()}>空目录</Text>}
        {directory()?.next != null && button('加载更多文件', () => void list(directory()!.path, directory()!.next!))}
      </Scroll>}
    </>}
    {mode() === 'trajectory' && <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 5 }}>
      {!selected() && !tasks().length && !busy() && <Text style={ink()}>这个会话没有轨迹记录</Text>}
      {!selected() ? tasks().map(task => button(`${labels[task.status]} · ${new Date(task.createdAt).toLocaleString('zh-CN')}`,
        () => void page(task.id), `trajectory-task-${task.id}`)) : <>
        {button('返回任务列表', () => { ++revision; busy.set(false); selected.set(''); })}
        <Input placeholder="搜索已加载的轨迹" value={search()} onChange={event => search.set(event.value)} style={{ ...controlSurface, minHeight: 32 }} />
        {events()?.events.filter(event => event.label.toLowerCase().includes(search().trim().toLowerCase())).map(event =>
          <Text style={ink()}>{event.label + ' · ' + (event.error ? '失败' : event.phase === 'start' ? '开始' : '结束')}</Text>)}
        {events() && !events()!.events.length && !busy() && <Text style={ink()}>这批记录没有工具动作</Text>}
        {events()?.limited && <Text style={ink()}>有部分记录超出显示范围</Text>}
        {events()?.more && button('加载后续动作', () => void page(selected(), events()!.next))}
      </>}
    </Scroll>}
  </View>;
}
