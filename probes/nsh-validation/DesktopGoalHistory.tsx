import { cleanup, Clipboard, Scroll, signal, Text, View, windowSize } from 'nsh';
import { Button, Dialog } from 'nsh/base';
import type { TaskRef } from './desktop-contract';
import { eventRows, historyParagraphs, type DesktopCall, type HistoryParagraph } from './desktop-session-controller';
import { desktopTheme as t, toolCard } from './desktop-theme';
import { controlHover, controlSurface } from './desktop-control-style';

/** An explicit, paged read surface; no hidden polling or accumulation of the full task. */
export function DesktopGoalHistory(props: { scope: TaskRef; call: DesktopCall; close: () => void; dark: boolean }) {
  const rows = signal<HistoryParagraph[]>([]), busy = signal(false), error = signal(''), cursor = signal<string | null>(null), more = signal(false);
  let revision = 0;
  const ink = () => props.dark ? '#e5eaf6' : t.ink;
  const textStyle = () => ({ color: ink(), fontFamily: t.fontFamily, fontSize: 13 });
  async function read(next: string | null) {
    const version = ++revision; busy.set(true); error.set('');
    try {
      const page = await props.call('tasks.events', { ...props.scope, cursor: next, limit: 100 });
      if (version !== revision) return;
      if (page.task.id !== props.scope.taskId || page.task.projectId !== props.scope.projectId || page.task.sessionId !== props.scope.sessionId
          || !Array.isArray(page.events) || page.events.length > 100 || typeof page.hasMore !== 'boolean') throw Error();
      const after = next ? Number(next.slice(next.lastIndexOf(':') + 1)) : 0;
      const parsed = eventRows(page.events, after, page.eventProtocol === 'durable-v1');
      if (page.cursor !== `${props.scope.taskId}:${parsed.sequence}`) throw Error();
      rows.set(historyParagraphs(parsed.rows)); cursor.set(page.cursor); more.set(page.hasMore);
    } catch { if (version === revision) error.set('读取执行记录失败，请刷新重试。'); }
    finally { if (version === revision) busy.set(false); }
  }
  void read(null);
  cleanup(() => { revision++; });
  const height = () => Math.min(580, windowSize().height - 32), width = () => Math.min(760, windowSize().width - 32);
  return <Dialog testID="goal-process-history" accessibilityLabel="完整执行记录" animation="none"
    onOpenChange={event => { if (!event.open) props.close(); }} style={{ position: 'absolute',
      top: Math.max(8, (windowSize().height - height()) / 2), left: Math.max(8, (windowSize().width - width()) / 2),
      height: height(), width: width(), padding: 14, gap: 8, borderRadius: 14, borderWidth: 1, borderColor: t.line,
      backgroundColor: props.dark ? '#111d37f5' : '#f6f8fff5' }}>
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Text style={{ ...textStyle(), flex: 1, fontSize: 16, fontWeight: '600' }}>完整执行记录</Text>
      <Button testID="goal-process-copy" disabled={!rows().length} onPress={() => void Clipboard.writeText(rows().map(row =>
        [row.body, row.commandPreview, row.outputPreview].filter(Boolean).join('\n')).join('\n\n'))} style={controlSurface} hoverStyle={controlHover}><Text style={textStyle()}>复制当前页</Text></Button>
      <Button testID="goal-process-close" onPress={props.close} style={controlSurface} hoverStyle={controlHover}><Text style={textStyle()}>关闭</Text></Button>
    </View>
    {!!error() && <Text style={{ ...textStyle(), color: t.danger }}>{error()}</Text>}
    <Scroll testID="goal-process-page" style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 10 }}>
      {!rows().length && <Text style={textStyle()}>{busy() ? '正在读取…' : '尚无过程记录'}</Text>}
      {rows().map(row => <View style={{ gap: 4, paddingBottom: 8, borderBottomWidth: 1, borderColor: t.line }}>
        <Text style={{ ...textStyle(), fontSize: 11 }}>{[row.round ? `第 ${row.round} 轮` : '',
          row.phase === 'checking' ? '独立验收' : row.phase === 'working' ? '执行目标' : row.phase === 'recovering' ? '恢复中' : row.phase === 'waiting' ? '等待恢复' : '', row.firstSequence !== row.sequence ? `记录 ${row.firstSequence}–${row.sequence}` : `记录 ${row.sequence}`].filter(Boolean).join(' · ')}</Text>
        <Text style={textStyle()}>{row.role === '工具' ? toolCard('工具', row.body, props.dark)?.label ?? row.body : row.role === '状态' ? ({ queued: '排队中', running: '进行中', succeeded: '已完成', cancelled: '已停止', failed: '执行失败', interrupted: '已中断' } as Record<string, string>)[row.body] ?? row.body : row.body}</Text>
        {!!row.commandPreview && <Text testID="goal-history-command" style={{ ...textStyle(), fontFamily: 'monospace' }}>{row.commandPreview}</Text>}
        {!!row.outputPreview && <Text testID="goal-history-output" style={{ ...textStyle(), fontFamily: 'monospace' }}>{row.outputPreview}</Text>}
      </View>)}
    </Scroll>
    <Text style={{ ...textStyle(), fontSize: 11 }}>连续文字已合并；跨页内容可继续下一页查看。</Text>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button testID="goal-process-first" disabled={busy()} onPress={() => void read(null)} style={controlSurface} hoverStyle={controlHover}><Text style={textStyle()}>从头查看</Text></Button>
      <Button testID="goal-process-next" disabled={busy()} onPress={() => void read(cursor())} style={controlSurface} hoverStyle={controlHover}><Text style={textStyle()}>{busy() ? '正在读取…' : more() ? '下一页' : '读取最新记录'}</Text></Button>
    </View>
  </Dialog>;
}
