import { cleanup, effect, signal, Scroll, Text, View, windowSize } from 'nsh';
import { Button, Dialog } from 'nsh/base';
import type { ComputerRequest, ComputerPluginStatus, ManagedSkill, SkillsRequest } from './desktop-contract';
import { DesktopSkills } from './DesktopSkills';
import { desktopTheme as t } from './desktop-theme';
import { controlHover, controlSurface } from './desktop-control-style';

export function ComputerPreferences(props: { dark: boolean; request: (p: ComputerRequest) => Promise<ComputerPluginStatus> }) {
  const value = signal<ComputerPluginStatus | null>(null), busy = signal(false), error = signal(''); let generation = 0;
  const text = () => ({ color: props.dark ? '#e5eaf6' : t.ink, fontFamily: t.fontFamily, fontSize: 13 });
  async function call(p: ComputerRequest) {
    const turn = ++generation; busy.set(true); error.set('');
    try { const result = await props.request(p); if (turn === generation) value.set(result); }
    catch (e) { if (turn === generation) error.set(e instanceof Error ? e.message : '插件操作未完成。'); }
    finally { if (turn === generation) busy.set(false); }
  }
  effect(() => { void call({ action: 'computer-status' }); }); cleanup(() => { generation++; });
  const permission = (key: 'screenCaptureGranted' | 'accessibilityGranted') => value()?.permissions ? value()!.permissions![key] ? '已授权' : '未授权' : '尚未确认';
  return <Scroll testID="computer-plugin-page" style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 18, gap: 12 }}>
    <Text style={{ ...text(), fontSize: 17, fontWeight: '600' }}>沐码 Computer Use</Text>
    <Text style={text()}>通过辅助功能控件与窗口截图后台操作，尽量不影响你使用其他应用。不支持的控件会说明原因，不自动切换前台或使用全局鼠标、键盘。</Text>
    <View style={{ ...controlSurface, padding: 12, gap: 9 }}>
      <Text testID="computer-enabled-state" style={text()}>{value()?.enabled ? '插件已启用' : '插件未启用'}</Text>
      <Button testID="computer-plugin-toggle" disabled={busy() || !value() || !value()!.available} onPress={() => void call({ action: 'computer-enable', enabled: !value()!.enabled })} style={{ ...controlSurface, padding: 8, alignSelf: 'flex-start' }} hoverStyle={controlHover}><Text style={text()}>{value()?.enabled ? '停用并停止后台电脑操作' : '启用插件'}</Text></Button>
      {value()?.diagnostic && <Text testID="computer-plugin-diagnostic" style={text()}>{value()!.diagnostic}</Text>}
      {([['screen', 'screenCaptureGranted', '屏幕录制'], ['accessibility', 'accessibilityGranted', '辅助功能']] as const).map(([kind, key, label]) => <View style={{ gap: 7, paddingVertical: 5 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}><Text style={{ ...text(), flex: 1 }}>{label}</Text><Text testID={`computer-permission-${kind}`} style={text()}>{permission(key)}</Text></View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button testID={`computer-request-${kind}`} disabled={busy() || !value()?.available} onPress={() => void call({ action: 'computer-permission', kind })} style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={text()}>申请授权</Text></Button>
          <Button testID={`computer-open-${kind}`} disabled={busy()} onPress={() => void call({ action: 'computer-permission-page', kind })} style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={text()}>打开系统设置</Text></Button>
        </View>
      </View>)}
      <Text style={{ ...text(), fontSize: 12 }}>在系统授权列表中选择「沐码 Computer Use」。授权后刷新状态；系统身份验证由你手动完成。</Text>
      {!!value()?.appPath && <Text style={{ ...text(), fontSize: 11 }}>{value()!.appPath}</Text>}
      <Button testID="computer-refresh" disabled={busy()} onPress={() => void call({ action: 'computer-status' })} style={{ ...controlSurface, alignSelf: 'flex-start', padding: 8 }} hoverStyle={controlHover}><Text style={text()}>{busy() ? '处理中…' : '刷新状态'}</Text></Button>
    </View>
    {!!error() && <Text testID="computer-error" style={text()}>{error()}</Text>}
  </Scroll>;
}
export function DesktopPlugins(props: { dark: boolean; scope: string; close: () => void;
  onComputer?: (p: ComputerRequest) => Promise<ComputerPluginStatus>; onSkills?: (p: SkillsRequest) => Promise<ManagedSkill[]> }) {
  const tab = signal<'computer' | 'skills'>('computer');
  const text = () => ({ color: props.dark ? '#e5eaf6' : t.ink, fontFamily: t.fontFamily, fontSize: 13 });
  const width = () => Math.min(820, windowSize().width - 32), height = () => Math.min(680, windowSize().height - 40);
  return <Dialog testID="plugins-dialog" accessibilityLabel="插件" animation="none" onOpenChange={e => { if (!e.open) props.close(); }}
    style={{ position: 'absolute', width: width(), height: height(), left: (windowSize().width - width()) / 2, top: (windowSize().height - height()) / 2,
      backgroundColor: props.dark ? '#162541' : '#eef3fc', borderRadius: 14, borderWidth: 1, borderColor: t.line, padding: 10, gap: 8 }}>
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Text style={{ ...text(), flex: 1, fontSize: 18, fontWeight: '600' }}>插件</Text>
      <Button testID="plugins-close" onPress={props.close} style={{ ...controlSurface, padding: 8 }}><Text style={text()}>关闭</Text></Button>
    </View>
    <View style={{ flexDirection: 'row', flex: 1, minHeight: 0 }}>
      <View style={{ width: 148, gap: 8, padding: 6 }}>
        {([['computer', 'Computer Use'], ['skills', 'Skills 技能']] as const).map(([id, label]) => <Button testID={`plugins-tab-${id}`} selected={tab() === id} onPress={() => tab.set(id)} style={{ ...controlSurface, padding: 9 }} hoverStyle={controlHover}><Text style={text()}>{label}</Text></Button>)}
      </View>
      <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
        {tab() === 'computer' && props.onComputer ? <ComputerPreferences dark={props.dark} request={props.onComputer} /> : tab() === 'skills' && props.onSkills ? <DesktopSkills dark={props.dark} scope={props.scope} request={props.onSkills} /> : <Text style={text()}>请选择项目，或检查当前构建是否提供此功能。</Text>}
      </View>
    </View>
  </Dialog>;
}
