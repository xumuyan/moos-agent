import { cleanup, signal, Text, View, windowSize } from 'nsh';
import { Button, Dialog, Input } from 'nsh/base';
import type { TeamGoal } from './desktop-contract';
import { validTurnText } from './desktop-turn-queue';
import { desktopTheme as t } from './desktop-theme';
import { controlHover, controlSurface } from './desktop-control-style';

export function DesktopGoalEditor(props: { goal: TeamGoal; save: (text: string) => Promise<boolean>; close: () => void; dark: boolean }) {
  const text = signal(props.goal.objective), busy = signal(false), error = signal('');
  let live = true;
  cleanup(() => { live = false; });
  const ink = () => props.dark ? '#e5eaf6' : t.ink;
  const label = () => ({ color: ink(), fontFamily: t.fontFamily, fontSize: 13 });
  async function save() {
    if (busy() || !validTurnText(text())) return;
    busy.set(true); error.set('');
    try {
      const saved = await props.save(text());
      if (live) { if (saved) props.close(); else error.set('无法保存，目标可能已更新或结束。请保留文字，重新打开后合并最新要求。'); }
    } finally { if (live) busy.set(false); }
  }
  const width = () => Math.min(620, windowSize().width - 32), height = () => Math.min(360, windowSize().height - 32);
  return <Dialog testID="goal-editor" accessibilityLabel="修改完整目标" animation="none"
    onOpenChange={event => { if (!event.open) props.close(); }} style={{ position: 'absolute', width: width(), height: height(),
      left: Math.max(8, (windowSize().width - width()) / 2), top: Math.max(8, (windowSize().height - height()) / 2),
      padding: 14, gap: 10, borderRadius: 14, borderWidth: 1, borderColor: t.line,
      backgroundColor: props.dark ? '#111d37f5' : '#f6f8fff5' }}>
    <Text style={{ ...label(), fontSize: 16, fontWeight: '600' }}>修改完整目标</Text>
    <Text style={label()}>可补充或调整要求。当前轮次收尾后生效，旧验收结论会失效，随后按最新目标继续。</Text>
    <Input testID="goal-objective" accessibilityLabel="完整目标" multiline value={text()} maxLength={4096}
      autoFocus autoCorrect={false} autoCapitalize="none" onChange={event => text.set(event.value)}
      style={{ ...controlSurface, ...label(), flex: 1, minHeight: 70, padding: 8 }} />
    {!!error() && <Text style={{ ...label(), color: t.danger }}>{error()}</Text>}
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
      <Button testID="goal-editor-close" onPress={props.close} style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={label()}>关闭</Text></Button>
      <Button testID="goal-editor-save" onPress={() => void save()} disabled={busy() || !validTurnText(text())}
        style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={label()}>{busy() ? '正在保存…' : '更新目标'}</Text></Button>
    </View>
  </Dialog>;
}
