import { cleanup, effect, signal, Scroll, Text, View } from 'nsh';
import { Button, Input, Radio, RadioGroup } from 'nsh/base';
import type { ManagedSkill, SkillsRequest } from './desktop-contract';
import { desktopTheme as t } from './desktop-theme';
import { controlFocus, controlHover, controlSurface } from './desktop-control-style';

export function DesktopSkills(props: { scope: string; dark: boolean; request: (p: SkillsRequest) => Promise<ManagedSkill[]> }) {
  const rows = signal<ManagedSkill[]>([]), source = signal(''), ref = signal(''), subdirectory = signal('');
  const scope = signal<'global' | 'project'>('project'), busy = signal(false), status = signal('');
  let generation = 0;
  const ink = () => props.dark ? '#e5eaf6' : t.ink;
  const label = () => ({ color: ink(), fontFamily: t.fontFamily, fontSize: 13 });
  const field = () => ({ ...controlSurface, height: 34, paddingHorizontal: 9, color: ink(), fontFamily: t.fontFamily, fontSize: 13 });
  async function request(p: SkillsRequest, done = '') {
    const turn = ++generation; busy.set(true); status.set('');
    try { const value = await props.request(p); if (turn !== generation) return; rows.set(value); status.set(done); }
    catch (error) { if (turn === generation) status.set(error instanceof Error ? error.message : '技能操作失败，请重试。'); }
    finally { if (turn === generation) busy.set(false); }
  }
  effect(() => { const selected = props.scope; if (selected) void request({ action: 'skills-list' }); });
  cleanup(() => { generation++; });
  return <Scroll testID="skills-page" style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 18, gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={{ ...label(), flex: 1, fontSize: 17, fontWeight: '600' }}>Skills 技能</Text>
      <Button testID="skills-refresh" disabled={busy()} onPress={() => void request({ action: 'skills-list' })} style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={label()}>刷新状态</Text></Button>
    </View>
    <Text style={{ ...label(), fontSize: 12 }}>安装后普通聊天和目标模式共用。当前项目的同名技能优先；启停在下一次模型调用生效。可用 /skill:名称 显式调用。</Text>
    <View style={{ ...controlSurface, padding: 12, gap: 9 }}>
      <Text style={label()}>本地目录或公开 GitHub 仓库地址</Text>
      <Input testID="skills-source" value={source()} onChange={e => source.set(e.value)} placeholder="/绝对路径/技能目录 或 https://github.com/作者/仓库" style={field()} focusVisibleStyle={controlFocus} />
      {source().startsWith('https://') && <View style={{ gap: 7 }}>
        <Text style={label()}>分支或标签（可留空）</Text><Input testID="skills-ref" value={ref()} onChange={e => ref.set(e.value)} style={field()} />
        <Text style={label()}>仓库子目录（可留空，例如 skills/pdf）</Text><Input testID="skills-subdirectory" value={subdirectory()} onChange={e => subdirectory.set(e.value)} style={field()} />
      </View>}
      <RadioGroup style={{ flexDirection: 'row', gap: 8 }}>
        {([['project', '当前项目'], ['global', '所有项目']] as const).map(([id, text]) => <Radio testID={`skills-scope-${id}`} checked={scope() === id} onChange={() => scope.set(id)} style={{ ...controlSurface, padding: 7 }}><Text style={label()}>{text}</Text></Radio>)}
      </RadioGroup>
      <Button testID="skills-install" disabled={busy() || !source().trim() || !props.scope} onPress={() => void request({ action: 'skills-install', source: source().trim(), scope: scope(), ref: source().startsWith('https://') ? ref().trim() : '', subdirectory: source().startsWith('https://') ? subdirectory().trim() : '' }, '安装完成，下一次模型调用将读取已启用技能。')}
        style={{ ...controlSurface, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 }} hoverStyle={controlHover}><Text style={label()}>{busy() ? '处理中…' : '安装技能'}</Text></Button>
      <Text style={{ ...label(), fontSize: 11 }}>复制到沐码管理目录，保留原文件；安装时不执行脚本、Git 钩子或子模块。</Text>
    </View>
    {!!status() && <Text testID="skills-status" style={label()}>{status()}</Text>}
    {!busy() && !rows().length && <Text style={label()}>尚未安装技能。</Text>}
    {rows().map(item => <View testID={`skill-${item.id}`} style={{ ...controlSurface, padding: 12, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ ...label(), flex: 1, fontWeight: '600' }}>{item.name}</Text>
        <Text style={{ ...label(), fontSize: 11 }}>{item.scope === 'project' ? '当前项目' : '全局'}</Text>
      </View>
      <Text style={label()}>{item.description}</Text>
      <Text testID={`skill-load-${item.id}`} style={{ ...label(), fontSize: 12 }}>{item.inUse ? '本轮已加载，正在使用' : item.message}</Text>
      <Text class="line-clamp-2" style={{ ...label(), fontSize: 11 }}>{item.origin}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button testID={`skill-toggle-${item.id}`} disabled={busy()} onPress={() => void request({ action: 'skills-toggle', id: item.id, enabled: !item.enabled }, '已更新，下一次调用生效。')} style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={label()}>{item.enabled ? '停用' : '启用'}</Text></Button>
        <Button testID={`skill-remove-${item.id}`} disabled={busy() || item.inUse} onPress={() => void request({ action: 'skills-remove', id: item.id }, '已卸载；原来源目录保留。')} style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover}><Text style={label()}>{item.inUse ? '使用中，暂不能卸载' : '卸载'}</Text></Button>
      </View>
    </View>)}
  </Scroll>;
}
