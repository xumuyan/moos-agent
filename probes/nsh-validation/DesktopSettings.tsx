import { cleanup, effect, keymap, signal, Scroll, Text, View, windowSize, type Bounds, type ViewStyle } from 'nsh';
import { Button, Dialog, Input, Menu, MenuItem, Radio, RadioGroup, Toggle } from 'nsh/base';
import type { Project, WorkspaceArchiveRequest, DesktopImageSettings, DesktopPermissionStatus, DesktopUsageSummary, ExecutionSettings, ExecutionSettingsRequest, ImageSettingsRequest, ImageSettingsResult, ModelConfig, ModelSettingsRequest, ModelSettingsResult, SavedService, ServiceConfig } from './desktop-contract';
import { DesktopSkills } from './DesktopSkills';
import { ComputerPreferences } from './DesktopPlugins';
import type { ManagedSkill, SkillsRequest, ComputerRequest, ComputerPluginStatus } from './desktop-contract';
import { DesktopIcon } from './DesktopIcon';
import { desktopTheme as t } from './desktop-theme';
import { reasoningEfforts as efforts } from './desktop-model-picker';
import { controlFocus, controlHover, controlPressed, controlSurface } from './desktop-control-style';

const appearances = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
] as const;
export type DesktopAppearance = typeof appearances[number]['id'];

export const shortcutDefinitions = [
  ['newSession', '新会话', 'mod+n'],
  ['settings', '打开设置', 'mod+shift+s'],
  ['background', '后台任务', 'mod+shift+b'],
  ['latest', '回到最新消息', 'mod+shift+end'],
  ['rename', '重命名会话', 'mod+alt+g'],
  ['log', '导出会话日志', 'mod+shift+l'],
] as const;
export type DesktopShortcuts = Record<typeof shortcutDefinitions[number][0], string>;
export const defaultShortcuts = Object.fromEntries(shortcutDefinitions.map(([id, , value]) => [id, value])) as DesktopShortcuts;
export function validShortcuts(value: DesktopShortcuts) {
  if (!value || typeof value !== 'object') return false;
  const keys = shortcutDefinitions.map(([id]) => value[id]);
  return new Set(keys).size === keys.length && keys.every(key => typeof key === 'string' &&
    /^mod\+(?:shift\+alt|alt\+shift|shift|alt)\+(?:[a-z0-9]|end|home)$|^mod\+n$/.test(key));
}

function ShortcutPreferences(props: { value: DesktopShortcuts; save: (value: DesktopShortcuts) => void; dark: boolean; status?: string }) {
  const draft = signal({ ...props.value }), error = signal('');
  const text = () => ({ fontFamily: t.fontFamily, fontSize: 13, color: props.dark ? '#e7edfa' : '#172b50' });
  return <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 20, gap: 10 }}>
    <Text style={{ ...text(), fontSize: 16, fontWeight: '600' }}>快捷键</Text>
    {shortcutDefinitions.map(([id, name]) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ ...text(), flex: 1 }}>{name}</Text>
      <Input testID={`shortcut-${id}`} accessibilityLabel={name} value={draft()[id]}
        autoCapitalize="none" autoCorrect={false} onChange={event => draft.set({ ...draft(), [id]: event.value.toLowerCase() })}
        style={{ ...controlSurface, ...text(), width: 150, minHeight: 32, paddingHorizontal: 8 }} />
    </View>)}
    <Text style={text()}>mod 为 Command。组合示例 mod+shift+b。</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button testID="shortcuts-save" style={{ ...controlSurface, padding: 8 }} onPress={() => {
        if (!validShortcuts(draft())) { error.set('请输入不重复的键位，例如 mod+shift+b。'); return; }
        error.set(''); props.save(draft());
      }}><Text style={text()}>保存</Text></Button>
      <Button style={{ ...controlSurface, padding: 8 }} onPress={() => draft.set({ ...defaultShortcuts })}>
        <Text style={text()}>恢复默认值</Text>
      </Button>
    </View>
    {!!(error() || props.status) && <Text style={text()}>{error() || props.status}</Text>}
  </Scroll>;
}

type SettingsProps = {
  onWorkspaces?: (request: WorkspaceArchiveRequest) => Promise<Project[]>;
  onClose: () => void;
  dark: boolean;
  art: boolean;
  appearance: DesktopAppearance;
  onAppearance: (appearance: DesktopAppearance) => void;
  characters: boolean;
  onCharacters: (show: boolean) => void;
  statistics: boolean;
  onStatistics: (show: boolean) => void;
  defaultModel?: string;
  skillScope?: string;
  onSkills?: (params: SkillsRequest) => Promise<ManagedSkill[]>;
  onComputer?: (params: ComputerRequest) => Promise<ComputerPluginStatus>;
  onModels?: (params: ModelSettingsRequest) => Promise<ModelSettingsResult>;
  onUsage?: () => Promise<DesktopUsageSummary>;
  shortcuts?: DesktopShortcuts;
  shortcutStatus?: string;
  onShortcuts?: (value: DesktopShortcuts) => void;
  onExecution?: (params: ExecutionSettingsRequest) => Promise<ExecutionSettings>;
  onDesktopPermissions?: () => Promise<DesktopPermissionStatus>;
  onImage?: (params: ImageSettingsRequest) => Promise<ImageSettingsResult>;
  onLayout?: (event: { bounds: Bounds }) => void;
};

function ArchivedWorkspaces(props: { dark: boolean; request: (request: WorkspaceArchiveRequest) => Promise<Project[]> }) {
  const rows = signal<Project[]>([]), busy = signal(false), error = signal(''); let revision = 0;
  const ink = () => ({ color: props.dark ? '#e7edfa' : '#172b50', fontFamily: t.fontFamily, fontSize: 13 });
  async function read(request: WorkspaceArchiveRequest) {
    const version = ++revision; busy.set(true); error.set('');
    try { const projects = await props.request(request); if (version === revision) rows.set(projects); }
    catch { if (version === revision) error.set('无法更新归档列表，请刷新重试。'); }
    finally { if (version === revision) busy.set(false); }
  }
  void read({ action: 'listArchivedProjects', offset: 0 });
  cleanup(() => { revision++; });
  return <Scroll testID="settings-archived-workspaces" style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 20, gap: 12 }}>
    <Text style={{ ...ink(), fontSize: 17, fontWeight: '600' }}>已归档工作区</Text>
    <Text style={ink()}>恢复后工作区和原会话重新出现在左侧。归档不停止任务，不改变会话各自的归档状态。</Text>
    <Button testID="workspace-archives-refresh" disabled={busy()} onPress={() => void read({ action: 'listArchivedProjects', offset: 0 })} style={{ ...controlSurface, padding: 8, alignSelf: 'flex-start' }}><Text style={ink()}>{busy() ? '正在读取…' : '刷新列表'}</Text></Button>
    {rows().map(item => <View style={{ ...controlSurface, padding: 12, gap: 6 }}>
      <Text style={{ ...ink(), fontWeight: '600' }}>{item.name}</Text>
      {!!item.path && <Text class="line-clamp-2" style={ink()}>{item.path}</Text>}
      <Button testID={`restore-workspace-${item.id}`} disabled={busy()} onPress={() => void read({ action: 'restoreProject', projectId: item.id })} style={{ ...controlSurface, padding: 8, alignSelf: 'flex-start' }} hoverStyle={controlHover}><Text style={ink()}>恢复工作区</Text></Button>
    </View>)}
    {!busy() && !rows().length && <Text style={ink()}>暂无已归档工作区</Text>}
    {!!error() && <Text style={{ ...ink(), color: t.danger }}>{error()}</Text>}
  </Scroll>;
}

function Preference(props: { id: string; label: string; description: string; checked: boolean; disabled?: boolean;
  color: string; muted: string; onChange: (checked: boolean) => void }) {
  return <Toggle testID={props.id} pressed={props.checked} disabled={props.disabled}
    accessibilityLabel={props.label} onChange={event => props.onChange(event.pressed)}
    hoverStyle={controlHover} focusVisibleStyle={controlFocus}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 9 }}>
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <Text style={{ fontFamily: t.fontFamily, fontSize: 13, color: props.color }}>{props.label}</Text>
      <Text style={{ fontFamily: t.fontFamily, fontSize: 12, lineHeight: 17, color: props.muted }}>{props.description}</Text>
    </View>
    <View style={{ width: 42, height: 23, borderRadius: 12, padding: 3, justifyContent: 'center', flexShrink: 0,
      alignItems: props.checked ? 'flex-end' : 'flex-start', backgroundColor: props.checked ? '#365891' : '#63759488',
      borderWidth: 1, borderColor: props.checked ? '#c8ab72' : '#8094b580' }}>
      <View style={{ width: 15, height: 15, borderRadius: 8, backgroundColor: props.checked ? '#f2ddb1' : '#e0e8f6' }} />
    </View>
  </Toggle>;
}

const types = [['openai', 'OpenAI 兼容'], ['glm', 'GLM Coding Plan']] as const;
const apis = [['openai-responses', 'Responses'], ['openai-completions', 'Chat Completions']] as const;
const newService = (): ServiceConfig => ({ id: null, name: '', baseUrl: '', service: 'openai', api: 'openai-responses' });
const newModel = (): ModelConfig => ({ id: null, label: '', model: '', contextWindow: 128000,
  maxTokens: 8192, imageInput: false, efforts: ['off'], defaultEffort: 'off' });

function ModelServices(props: { dark: boolean; defaultModel?: string; onModels: NonNullable<SettingsProps['onModels']> }) {
  const services = signal<SavedService[]>([]);
  const globalDefault = signal('');
  const selectedId = signal<string | null>(null), loading = signal(true), editing = signal(false);
  const detail = () => {
    const group = services().find(service => service.models.some(model => model.id === selectedId()));
    const model = group?.models.find(item => item.id === selectedId());
    return group && model ? { service: group, model } : null;
  };
  const form = signal({ service: newService(), model: newModel() });
  const key = signal(''), saving = signal(false), message = signal(''), defaultLevel = signal('off');
  effect(() => { defaultLevel.set(detail()?.model.defaultEffort ?? 'off'); });
  const textColor = () => props.dark ? '#e7edfa' : '#172b50';
  const surface = () => props.dark ? '#122144' : '#edf2fc';
  const text = () => ({ fontFamily: t.fontFamily, fontSize: 13, color: textColor() });
  const control = () => ({ ...controlSurface, backgroundColor: surface(), borderWidth: 1, borderColor: '#8a9dc76b', borderRadius: 8 });
  const changeService = (value: Partial<ServiceConfig>) => {
    const current = form();
    form.set({ ...current, service: { ...current.service, ...value } });
  };
  const changeModel = (value: Partial<ModelConfig>) => {
    const current = form();
    form.set({ ...current, model: { ...current.model, ...value } });
  };
  const edit = (service?: ServiceConfig, model?: ModelConfig) => {
    const setup = service ?? newService();
    form.set({ service: { id: setup.id, name: setup.name, baseUrl: setup.baseUrl, api: setup.api, service: setup.service },
      model: model ?? newModel() });
    key.set(''); message.set(''); editing.set(true);
  };
  const finish = () => { editing.set(false); key.set(''); };
  effect(() => {
    void props.onModels({ action: 'list' }).then(value => {
      const models = value.services.flatMap(service => service.models);
      selectedId.set(models.find(model => model.id === value.models.defaultId)?.id ?? models[0]?.id ?? null);
      services.set(value.services); globalDefault.set(value.models.defaultId);
    }).catch(() => message.set('读取模型服务失败')).finally(() => loading.set(false));
  });
  async function save() {
    const value = form();
    if (!editing() || saving()) return;
    const { service, model } = value;
    if (!service.name.trim() || !service.baseUrl.trim() || !model.model.trim() || (!service.id && !key().trim())) {
      message.set('请填写服务名称、地址、模型 ID 和 API 密钥。');
      return;
    }
    saving.set(true);
    try {
      const result = await props.onModels({ action: 'save', service: { ...service, apiKey: key().trim() },
        model: { ...model, model: model.model.trim(), label: model.label.trim() || model.model.trim() } });
      const savedService = result.services.find(item => service.id ? item.id === service.id :
        !services().some(previous => previous.id === item.id));
      const savedModel = savedService?.models.find(item => model.id ? item.id === model.id : item.model === model.model.trim());
      services.set(result.services); globalDefault.set(result.models.defaultId);
      selectedId.set(savedModel?.id ?? selectedId());
      finish(); message.set('模型已保存，可以在输入框中选择。');
    } catch { message.set('保存失败。请检查 HTTPS 地址、模型参数和服务支持的推理档位。'); }
    finally { saving.set(false); }
  }
  async function setDefault() {
    const selected = detail(), level = defaultLevel();
    if (!selected?.model.id || saving() || !selected.model.efforts.includes(level)) return;
    saving.set(true); message.set('');
    try {
      const result = await props.onModels({ action: 'setDefault', modelId: selected.model.id, reasoningEffort: level });
      services.set(result.services); globalDefault.set(result.models.defaultId);
      message.set(`已设为新会话默认：${selected.model.label} · ${effortName(level)}。`);
    } catch { message.set('默认组合保存失败，请刷新后重试。'); }
    finally { saving.set(false); }
  }
  const action = (id: string, label: string, onPress: () => void, disabled = false, selected = false) =>
    <Button testID={id} onPress={onPress} selected={selected} disabled={disabled} disabledStyle={{ opacity: .48 }}
      style={{ ...control(), ...(selected && { borderColor: '#b89961', backgroundColor: props.dark ? '#354c78' : '#d5e0f5' }),
        paddingHorizontal: 9, paddingVertical: 5, minHeight: 32, justifyContent: 'center' }}
      hoverStyle={controlHover} focusVisibleStyle={controlFocus}><Text class="line-clamp-2" style={text()}>{label}</Text></Button>;
  const input = (id: string, label: string | (() => string), value: () => string, change: (text: string) => void, masked = false) => {
    const name = () => typeof label === 'string' ? label : label();
    return <View style={{ gap: 4 }}>
      <Text style={text()}>{name()}</Text>
      <Input testID={id} accessibilityLabel={name()} masked={masked} autoCorrect={false} autoCapitalize="none" maxLength={masked ? 4096 : 2048}
        style={{ ...control(), ...text(), paddingHorizontal: 9, height: 34 }} value={value()} onChange={e => change(e.value)} />
    </View>;
  };
  function select<Id extends string>(label: string, value: Id, options: readonly (readonly [Id, string])[], update: (id: Id) => void) {
    return <View style={{ gap: 4 }}>
      <Text style={text()}>{label}</Text>
      <Menu popupStyle={{ ...control(), padding: 4, minWidth: 160 }}
        trigger={<Button accessibilityLabel={label} style={{ ...control(), height: 34, paddingHorizontal: 9,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} hoverStyle={controlHover}>
          <Text style={text()}>{options.find(([id]) => id === value)?.[1] ?? value}</Text>
          <DesktopIcon name="chevronDown" color={textColor()} size={14} />
        </Button>}>
        {options.map(([id, name]) => <MenuItem onSelect={() => update(id)} style={{ padding: 8, borderRadius: 6 }} hoverStyle={controlHover}>
          <Text style={text()}>{name}</Text></MenuItem>)}
      </Menu>
    </View>;
  }
  const allowed = () => efforts.filter(([id]) => {
    const group = form().service;
    return group.service !== 'glm' || (group.api === 'openai-responses' ? ['off', 'low', 'high', 'max'].includes(id) : id === 'off');
  });
  function updateProtocol(value: Partial<ServiceConfig>) {
    changeService(value);
    const current = form().model;
    const supported = current.efforts.filter(e => allowed().some(([id]) => id === e));
    changeModel({ efforts: supported.length ? supported : ['off'], defaultEffort: supported.includes(current.defaultEffort) ? current.defaultEffort : supported[0] ?? 'off' });
  }
  const item = (label: string, value: string) => <View style={{ gap: 3 }}>
    <Text style={{ ...text(), opacity: .75, fontSize: 12 }}>{label}</Text>
    <View selectable><Text style={text()}>{value}</Text></View>
  </View>;
  const alreadyDefault = () => globalDefault() === detail()?.model.id && defaultLevel() === detail()?.model.defaultEffort;
  const effortName = (id: string) => efforts.find(option => option[0] === id)?.[1] ?? id;
  return <View testID="model-services" style={{ flexDirection: 'row', flex: 1, minHeight: 0 }}>
    <View style={{ width: Math.min(220, Math.max(148, windowSize().width * .24)), borderRightWidth: 1,
      borderColor: '#8a9dc75c', paddingHorizontal: 12, paddingTop: 15, paddingBottom: 8, gap: 10 }}>
      <Text style={{ ...text(), fontWeight: '600', fontSize: 15 }}>模型列表</Text>
      {action('settings-add-model', '添加模型', () => edit(), loading() || saving())}
      <Scroll testID="settings-model-list" style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 13 }}>
        {services().map(service => <View style={{ gap: 5 }}>
          <Text class="line-clamp-2" style={{ ...text(), fontWeight: '600' }}>{service.name}</Text>
          {service.models.map(model => action(`settings-model-${model.id}`, model.label, () => {
            finish(); message.set(''); selectedId.set(model.id);
          }, saving(), !editing() && selectedId() === model.id))}
          {action(`settings-add-model-${service.id}`, '在此服务添加模型', () => edit(service), saving())}
        </View>)}
      </Scroll>
    </View>
    <Scroll testID="settings-model-details-scroll" style={{ flex: 1, minWidth: 0, minHeight: 0 }}
      contentStyle={{ padding: 17, gap: 12 }}>
    {!editing() && (detail() ? <View testID="settings-model-detail" style={{ gap: 10 }}>
      <Text style={{ ...text(), fontWeight: '600', fontSize: 18 }}>{detail()!.model.label}</Text>
      {item('模型 ID', detail()!.model.model)}
      {item('模型服务', detail()!.service.name)}
      {item('服务地址', detail()!.service.baseUrl)}
      {item('服务类型', types.find(([id]) => id === detail()!.service.service)?.[1] ?? detail()!.service.service)}
      {item('API 协议', apis.find(([id]) => id === detail()!.service.api)?.[1] ?? detail()!.service.api)}
      {item('上下文窗口', detail()!.model.contextWindow.toLocaleString())}
      {item('最大输出 Token', detail()!.model.maxTokens.toLocaleString())}
      {item('图片输入', detail()!.model.imageInput ? '已开启' : '关闭')}
      {item('可选推理强度', detail()!.model.efforts.map(effortName).join(' · '))}
      {item('默认推理强度', effortName(detail()!.model.defaultEffort))}
      <Text style={text()}>选择新会话的默认档位</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {detail()!.model.efforts.map(level => action(`settings-default-effort-${level}`, effortName(level), () => defaultLevel.set(level), saving(), defaultLevel() === level))}
      </View>
      {action('settings-set-default-combination', alreadyDefault() ? '已是新会话默认' : '设为新会话默认', () => void setDefault(), saving() || alreadyDefault())}
      <Text style={{ ...text(), opacity: .75, fontSize: 12 }}>新会话使用此模型和档位；保留已打开会话的选择，不更改正在执行的任务。</Text>
      {action('settings-edit-model', '编辑模型', () => {
        const selected = detail();
        if (selected) edit(selected.service, selected.model);
      })}
    </View> : <View style={{ gap: 6 }}>
      <Text style={{ ...text(), fontWeight: '600', fontSize: 16 }}>{loading() ? '正在读取模型' : '模型详情'}</Text>
      {!loading() && !message() && <Text style={text()}>添加模型后可在这里查看配置。</Text>}
    </View>)}
    {!editing() && <Text testID="settings-default-model" style={{ ...text(), opacity: .75 }}>默认模型 · {props.defaultModel ?? '暂未提供'}</Text>}
    {editing() && <View testID="model-form" style={{ gap: 8 }}>
      <Text style={{ ...text(), fontWeight: '600' }}>{form().model.id ? '编辑模型' : form().service.id ? '为现有服务添加模型' : '添加模型服务'}</Text>
      {input('model-service-name', '服务名称', () => form().service.name, name => changeService({ name }))}
      {input('model-service-url', '服务地址', () => form().service.baseUrl, baseUrl => changeService({ baseUrl }))}
      {select('服务类型', form().service.service, types, service => updateProtocol({ service }))}
      {select('API 协议', form().service.api, apis, api => updateProtocol({ api }))}
      {input('model-api-key', () => form().service.id ? 'API 密钥（留空保留）' : 'API 密钥', key, key.set, true)}
      {input('model-id', '模型 ID', () => form().model.model, model => changeModel({ model }))}
      {input('model-label', '显示名称（选填）', () => form().model.label, label => changeModel({ label }))}
      {input('model-context', '上下文窗口', () => String(form().model.contextWindow || ''), value => changeModel({ contextWindow: Number(value) || 0 }))}
      {input('model-max-output', '最大输出 Token', () => String(form().model.maxTokens || ''), value => changeModel({ maxTokens: Number(value) || 0 }))}
      <Preference id="model-image-input" label="图片输入" description="为已验证支持图片的模型开启" checked={form().model.imageInput}
        color={textColor()} muted={textColor()} onChange={imageInput => changeModel({ imageInput })} />
      <Text style={text()}>可选推理强度</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
        {allowed().map(([id, name]) => <Toggle testID={`model-effort-${id}`} accessibilityLabel={name}
          pressed={form().model.efforts.includes(id)} style={{ ...control(), padding: 7 }} pressedStyle={{ borderColor: '#c5a468', backgroundColor: props.dark ? '#354c78' : '#d5e0f5' }}
          onChange={e => {
            const model = form().model;
            const next = e.pressed ? [...model.efforts, id] : model.efforts.filter(v => v !== id);
            if (next.length) changeModel({ efforts: next, defaultEffort: next.includes(model.defaultEffort) ? model.defaultEffort : next[0] });
          }}><Text style={text()}>{name}</Text></Toggle>)}
      </View>
      {select('默认推理强度', form().model.defaultEffort, efforts.filter(([id]) => form().model.efforts.includes(id)), defaultEffort => changeModel({ defaultEffort }))}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {action('settings-cancel-model', '取消', finish, saving())}
        {action('settings-save-model', saving() ? '正在保存…' : '保存模型', () => void save(), saving())}
      </View>
    </View>}
    {!!message() && <Text testID="model-service-message" style={text()}>{message()}</Text>}
    </Scroll>
  </View>;
}

function ImageGeneration(props: { dark: boolean; onImage: NonNullable<SettingsProps['onImage']> }) {
  const saved = signal<DesktopImageSettings | null>(null);
  const enabled = signal(false), baseUrl = signal(''), model = signal(''), apiKey = signal('');
  const busy = signal(false), message = signal('');
  const ink = () => props.dark ? '#e7edfa' : '#172b50';
  const muted = () => props.dark ? '#b9c8e3' : '#485d7e';
  const text = () => ({ fontFamily: t.fontFamily, fontSize: 13, color: ink() });
  const control = () => ({ ...controlSurface, backgroundColor: props.dark ? '#122144' : '#edf2fc',
    borderWidth: 1, borderColor: '#8a9dc76b', borderRadius: 8 });
  function apply(value: DesktopImageSettings) {
    saved.set(value);
    enabled.set(value.enabled);
    baseUrl.set(value.baseUrl);
    model.set(value.model);
    apiKey.set('');
  }
  effect(() => {
    let stale = false;
    void props.onImage({ action: 'image-status' }).then(result => {
      if (!stale && 'imageSettings' in result) apply(result.imageSettings);
    }).catch(() => { if (!stale) message.set('读取图片生成设置失败。'); });
    return () => { stale = true; };
  });
  const canConnect = () => !!baseUrl().trim() && (!!apiKey().trim() ||
    (saved()?.keyConfigured && saved()?.baseUrl === baseUrl().trim().replace(/\/+$/, '')));
  async function submit(action: 'image-test' | 'image-save') {
    if (busy() || !saved()) return;
    const credentials = { baseUrl: baseUrl().trim(), apiKey: apiKey().trim() };
    busy.set(true);
    message.set(action === 'image-test' ? '正在测试连接…' : '');
    try {
      const result = await props.onImage(action === 'image-test' ? { action, ...credentials } :
        { action, ...credentials, enabled: enabled(), model: model().trim() });
      if ('imageSettings' in result) {
        apply(result.imageSettings);
        message.set(result.imageSettings.enabled ? '已保存。可以在聊天中请求生成图片。' : '图片生成已关闭。');
      } else {
        const { ok, status } = result.imageProbe;
        message.set(ok ? '连接成功。' : status === null ? '无法连接图片服务。' : `连接失败（HTTP ${status}）。`);
      }
    } catch { message.set('请检查 HTTPS 服务地址、模型 ID 和 API 密钥。'); }
    finally { busy.set(false); }
  }
  const field = (id: string, label: string, value: () => string, set: (value: string) => void,
    maxLength: number, masked = false, placeholder?: string) =>
    <View style={{ gap: 4 }}>
      <Text style={text()}>{label}</Text>
      <Input testID={id} accessibilityLabel={label} masked={masked} maxLength={maxLength}
        autoCorrect={false} autoCapitalize="none" placeholder={placeholder} disabled={!saved() || busy()}
        style={{ ...control(), ...text(), paddingHorizontal: 9, height: 34 }} value={value()} onChange={e => set(e.value)} />
    </View>;
  const button = (id: string, label: string, action: 'image-test' | 'image-save', disabled: boolean) =>
    <Button testID={id} disabled={!saved() || busy() || disabled} onPress={() => void submit(action)}
      hoverStyle={controlHover} focusVisibleStyle={controlFocus} disabledStyle={{ opacity: .48 }}
      style={{ ...control(), paddingHorizontal: 13, minHeight: 34, justifyContent: 'center' }}>
      <Text style={text()}>{label}</Text>
    </Button>;
  return <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 20, gap: 13 }}>
    <Text style={{ ...text(), fontSize: 16, fontWeight: '600' }}>图片生成</Text>
    <Text style={{ ...text(), color: muted() }}>在聊天中请求生成图片，图片保存在当前项目的 images/ 目录。</Text>
    {!saved() ? <Text style={{ ...text(), color: muted() }}>{message() || '正在读取图片生成设置…'}</Text> :
      <View style={{ gap: 13 }}>
        <Preference id="image-generation-enabled" label="启用图片生成" description="使用你配置的 OpenAI 兼容图片服务"
          checked={enabled()} disabled={!saved() || busy()} onChange={enabled.set} color={ink()} muted={muted()} />
        {field('image-generation-url', '服务地址', baseUrl, baseUrl.set, 2048, false, 'https://example.com/v1')}
        {field('image-generation-model', '模型 ID', model, model.set, 200)}
        {field('image-generation-key', 'API 密钥', apiKey, apiKey.set, 4096, true,
          saved()?.keyConfigured ? '已保存，留空保留' : '输入 API 密钥')}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {button('image-generation-test', '测试连接', 'image-test', !canConnect())}
          {button('image-generation-save', '保存', 'image-save', enabled() && !canConnect())}
        </View>
        {!!message() && <Text testID="image-generation-message" style={{ ...text(), color: muted() }}>{message()}</Text>}
      </View>}
  </Scroll>;
}

function ExecutionPreferences(props: { dark: boolean; update: NonNullable<SettingsProps['onExecution']>;
  readPermissions?: SettingsProps['onDesktopPermissions'] }) {
  const config = signal<ExecutionSettings | null>(null);
  const busy = signal(false), status = signal('');
  const ink = () => props.dark ? '#e7edfa' : '#172b50';
  const text = () => ({ fontFamily: t.fontFamily, fontSize: 13, color: ink() });
  effect(() => {
    let active = true;
    void props.update({ action: 'execution-status' }).then(value => {
      if (active) config.set(value);
    }).catch(() => { if (active) status.set('读取执行设置失败。'); });
    return () => { active = false; };
  });
  const permissions = signal<DesktopPermissionStatus | null>(null);
  const permissionRequest = signal(0);
  const canCheckPermissions = () => !!props.readPermissions;
  effect(() => {
    permissionRequest();
    if (!canCheckPermissions()) return;
    let active = true;
    permissions.set(null);
    void props.readPermissions!().then(value => {
      if (active) permissions.set(value);
    }).catch(() => { if (active) permissions.set({ status: 'unknown' }); });
    return () => { active = false; };
  });
  function permissionText(key: 'screenCaptureGranted' | 'accessibilityGranted') {
    const value = permissions();
    if (value === null) return '正在检查';
    if (value.status === 'ready') return value[key] ? '已授权' : '未授权';
    return value.status === 'unavailable' ? '不可用' : '无法读取';
  }
  function change(value: Partial<ExecutionSettings>) {
    const saved = config();
    if (saved) config.set({ ...saved, ...value });
  }
  async function save() {
    const saved = config();
    if (!saved || busy()) return;
    busy.set(true);
    try {
      config.set(await props.update({ action: 'execution-save', mode: saved.mode, desktopEnabled: saved.desktopEnabled }));
      status.set('已保存，对之后提交的任务生效。');
    } catch { status.set('保存失败。'); }
    finally { busy.set(false); }
  }
  return <Scroll style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 20, gap: 12 }}>
    <Text style={{ ...text(), fontSize: 16, fontWeight: '600' }}>命令执行</Text>
    {config() && <>
      <RadioGroup style={{ gap: 7 }}>
        {([['workspace-write', '工作区内执行'], ['danger-full-access', '完全访问']] as const).map(([mode, title]) =>
          <Radio testID={`execution-${mode}`} checked={config()?.mode === mode} disabled={busy()}
            onChange={() => change({ mode })} hoverStyle={controlHover} focusVisibleStyle={controlFocus}
            style={{ ...controlSurface, padding: 9 }} checkedStyle={{ borderColor: '#c8ab72', borderWidth: 1 }}>
            <Text style={text()}>{title}</Text>
          </Radio>)}
      </RadioGroup>
      <Text style={text()}>完全访问以当前 macOS 用户权限执行命令，可访问工作区外文件和网络。</Text>
      <Preference id="execution-desktop" label="桌面操作" description={config()!.desktopAvailable ?
        '启用后普通聊天可调用桌面工具，需要 macOS 屏幕录制与辅助功能权限。' : '当前构建未提供 macOS 桌面工具。'}
        checked={config()!.desktopEnabled} disabled={busy() || !config()!.desktopAvailable}
        onChange={desktopEnabled => change({ desktopEnabled })} color={ink()} muted={ink()} />
      {canCheckPermissions() && <View testID="execution-system-permissions" style={{ gap: 7 }}>
        {([['screenCaptureGranted', '屏幕录制'], ['accessibilityGranted', '辅助功能']] as const).map(([key, label]) =>
          <View testID={'execution-permission-' + key}
            style={{ ...controlSurface, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Text style={{ ...text(), flex: 1 }}>{label}</Text>
            <Text style={text()}>{permissionText(key)}</Text>
          </View>)}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button testID="execution-permissions-refresh" disabled={permissions() === null}
            onPress={() => permissionRequest.set(permissionRequest() + 1)} hoverStyle={controlHover} focusVisibleStyle={controlFocus}
            style={{ ...controlSurface, padding: 7 }}><Text style={text()}>刷新授权状态</Text></Button>
          <Text style={{ ...text(), fontSize: 12 }}>可在系统设置的「隐私与安全性」中授权。</Text>
        </View>
      </View>}
      <Button testID="execution-save" style={{ ...controlSurface, padding: 9, alignSelf: 'flex-start' }}
        disabled={busy()} onPress={() => void save()} hoverStyle={controlHover}><Text style={text()}>保存</Text></Button>
    </>}
    {status() && <Text style={text()}>{status()}</Text>}
  </Scroll>;
}

const tokenFormat = new Intl.NumberFormat('zh-CN');
const cnyFormat = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const tokens = (value: number | null) => value === null ? '—' : tokenFormat.format(value);
const money = (value: number | null) => value === null ? '—' :
  value > 0 && value < .0001 ? '< ¥0.0001' : `¥${cnyFormat.format(value)}`;

function TokenUsage(props: { dark: boolean; onUsage: NonNullable<SettingsProps['onUsage']> }) {
  const refresh = signal(0);
  const state = signal<{ status: 'loading' | 'error' } | { status: 'ready'; usage: DesktopUsageSummary }>({ status: 'loading' });
  effect(() => {
    refresh();
    let stale = false;
    state.set({ status: 'loading' });
    void props.onUsage().then(usage => {
      if (!stale) state.set({ status: 'ready', usage });
    }).catch(() => {
      if (!stale) state.set({ status: 'error' });
    });
    return () => { stale = true; };
  });
  const usage = () => {
    const current = state();
    return current.status === 'ready' ? current.usage : null;
  };
  const text = () => ({ fontFamily: t.fontFamily, fontSize: 13, color: props.dark ? '#e7edfa' : '#172b50' });
  const muted = () => ({ ...text(), color: props.dark ? '#b9c8e3' : '#485d7e', fontSize: 12, lineHeight: 18 });
  const card = () => ({ backgroundColor: props.dark ? '#122144' : '#edf2fc', borderWidth: 1,
    borderColor: '#8a9dc75c', borderRadius: 9, padding: 12, gap: 7 });
  return <Scroll testID="settings-usage" style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 18, gap: 12 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <Text style={{ ...text(), fontSize: 17, fontWeight: '600' }}>Token 用量</Text>
      <Button testID="settings-usage-refresh" accessibilityLabel="刷新用量" disabled={state().status === 'loading'}
        style={{ ...controlSurface, padding: 7 }} hoverStyle={controlHover} focusVisibleStyle={controlFocus}
        onPress={() => refresh.set(refresh() + 1)}><Text style={text()}>刷新用量</Text></Button>
    </View>
    {state().status === 'loading' && <Text style={muted()}>正在读取用量…</Text>}
    {state().status === 'error' && <Text style={muted()}>用量读取失败，请刷新。</Text>}
    {usage() && (() => {
      const report = usage()!;
      const { totals } = report;
      return <>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ ...card(), flex: 1, minWidth: 0 }}>
            <Text style={muted()}>累计 Token</Text>
            <Text testID="settings-usage-total" style={{ ...text(), fontSize: 20, fontWeight: '600' }}>{tokens(totals.totalTokens)}</Text>
            <Text style={muted()}>{tokens(totals.requests)} 条用量记录</Text>
          </View>
          <View style={{ ...card(), flex: 1, minWidth: 0 }}>
            <Text style={muted()}>人民币估算</Text>
            <Text testID="settings-usage-cost" style={{ ...text(), fontSize: 20, fontWeight: '600' }}>{money(totals.estimatedCny)}</Text>
            <Text style={muted()}>已计价 {tokens(totals.pricedRequests)} / {tokens(totals.requests)} 条</Text>
          </View>
        </View>
        {totals.requests === 0 ? <Text style={muted()}>暂无用量记录</Text> : <View style={card()}>
          {([
            ['非缓存输入', totals.inputTokens], ['缓存读取', totals.cacheReadTokens],
            ['缓存写入', totals.cacheWriteTokens], ['输出', totals.outputTokens],
          ] as const).map(([label, count]) =>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={text()}>{label}</Text><Text style={text()}>{tokens(count)}</Text>
            </View>)}
        </View>}
        {report.models.length > 0 && <View style={card()}>
          <Text style={{ ...text(), fontWeight: '600' }}>按模型</Text>
          {report.models.map(item =>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text class="line-clamp-1" style={{ ...text(), flex: 1, minWidth: 0 }}>{item.model ?? '其他或未记录模型'}</Text>
              <Text style={muted()}>{tokens(item.totalTokens)} Token</Text>
              <Text style={text()}>{money(item.estimatedCny)}</Text>
            </View>)}
        </View>}
        {totals.pricedRequests < totals.requests && <Text style={muted()}>缺少公开费率或分项 Token 的记录只统计用量。</Text>}
        {report.invalidRecords > 0 && <Text style={muted()}>有 {tokens(report.invalidRecords)} 条无效用量记录。</Text>}
        <Text style={muted()}>{`OpenAI API 标准费率参考（${report.rateDate}），含长上下文费率，缓存写入按 30 分钟计。汇率按 ${report.exchangeDate} 中间价，1 美元 = ${report.usdToCny} 元人民币。实际费用以服务商账单为准。`}</Text>
      </>;
    })()}
  </Scroll>;
}

export function DesktopSettings(props: SettingsProps) {
  keymap.bind('escape', props.onClose, { when: 'always' });
  const ink = () => props.dark ? '#f4eddd' : '#172b50';
  const muted = () => props.dark ? '#b9c8e3' : '#485d7e';
  const gold = () => props.dark ? '#e5c991' : '#76542b';
  const card = (): ViewStyle => ({ padding: 5, gap: 3, borderRadius: 12, borderWidth: 1,
    backgroundColor: props.dark ? '#101f3eba' : '#f7faffc7', borderColor: props.dark ? '#7c93c04a' : '#8a9dc75c' });

  const section = signal<'models' | 'image' | 'execution' | 'usage' | 'shortcuts' | 'appearance' | 'skills' | 'computer' | 'workspaces'>('models');
  const width = () => Math.max(0, Math.min(props.onModels ? 884 : 520, windowSize().width - 32));
  const height = () => Math.max(0, Math.min(props.onModels ? 660 : 492, windowSize().height - 52));
  const appearanceSettings = () =>
        <View style={{ gap: 8 }}>
          <Text style={{ fontFamily: t.fontFamily, color: gold(), fontSize: 14, fontWeight: '600' }}>外观与显示</Text>
          <View style={card()}>
            <View style={{ padding: 10, gap: 7 }}>
              <Text style={{ fontFamily: t.fontFamily, color: ink(), fontSize: 13 }}>界面颜色</Text>
              <RadioGroup style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                {appearances.map(option => <Radio testID={`settings-appearance-${option.id}`} checked={props.appearance === option.id}
                  onChange={() => props.onAppearance(option.id)} hoverStyle={controlHover} focusVisibleStyle={controlFocus}
                  style={{ ...controlSurface, borderWidth: 1, borderColor: 'transparent', minHeight: 32, justifyContent: 'center', paddingHorizontal: 10 }}
                  checkedStyle={{ backgroundColor: props.dark ? '#395689' : '#cdddf5', borderColor: '#c2a272' }}>
                  <Text style={{ fontFamily: t.fontFamily, color: ink(), fontSize: 12 }}>{option.label}</Text>
                </Radio>)}
              </RadioGroup>
            </View>
            <Preference id="settings-characters" label="人物装饰" description={props.art ? '显示工作台两侧及侧栏的人物插画' : '当前预览未加载人物素材'}
              checked={props.art && props.characters} disabled={!props.art} onChange={props.onCharacters} color={ink()} muted={muted()} />
            <Preference id="settings-statistics" label="输入栏会话统计" description="显示轮数、工具步数、缓存命中和上下文"
              checked={props.statistics} onChange={props.onStatistics} color={ink()} muted={muted()} />
          </View>
        </View>;
  const appearanceNote = () =>
    <Text style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 11, lineHeight: 16 }}>显示设置即时生效，仅在本次运行中保留。</Text>;

  return <Dialog testID="desktop-settings-dialog" accessibilityLabel="设置" animation="none"
    closeOnEscape={false}
    onOpenChange={event => { if (!event.open) props.onClose(); }}
    backdropTestID="settings-backdrop" backdropStyle={{ backgroundColor: '#070f2566' }}
    style={{ position: 'absolute', left: (windowSize().width - width()) / 2, top: (windowSize().height - height()) / 2,
      width: width(), height: height(),
      overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: '#bd9a5a',
      backgroundColor: props.dark ? '#182850' : '#ebf0fa',
      backgroundImage: props.dark ? 'linear-gradient(160deg, #223761, #142447)' : 'linear-gradient(160deg, #f0f4fb, #dbe6f7)',
      boxShadow: '0 16px 52px #060f2b65' }}>
    <View testID="settings-content" onLayout={props.onLayout} style={{ flex: 1, minHeight: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 20, paddingVertical: 14,
        borderBottomWidth: 1, borderColor: props.dark ? '#cfac6d55' : '#a77b434d' }}>
        <DesktopIcon name="settings" color={gold()} size={19} />
        <Text style={{ fontFamily: t.fontFamily, flex: 1, color: ink(), fontSize: 21, fontWeight: '600' }}>设置</Text>
        <Button testID="settings-close" accessibilityLabel="关闭设置" onPress={props.onClose}
          hoverStyle={controlHover} activeStyle={controlPressed} focusVisibleStyle={controlFocus}
          style={{ ...controlSurface, paddingHorizontal: 12, height: 32, justifyContent: 'center' }}>
          <Text style={{ fontFamily: t.fontFamily, fontSize: 12, color: ink() }}>关闭</Text>
        </Button>
      </View>
      {props.onModels ? <View style={{ flex: 1, minHeight: 0, flexDirection: 'row' }}>
        <View testID="settings-navigation" style={{ width: Math.min(154, Math.max(108, windowSize().width * .16)),
          padding: 10, gap: 6, borderRightWidth: 1, borderColor: '#8a9dc75c' }}>
          {([['models', '模型'], ['image', '图片生成'], ['execution', '命令执行'], ['computer', 'Computer Use'], ['skills', 'Skills 技能'], ['workspaces', '已归档工作区'], ['usage', 'Token 用量'], ['shortcuts', '快捷键'], ['appearance', '外观与显示']] as const)
            .filter(([id]) => (id !== 'workspaces' || props.onWorkspaces) && (id !== 'skills' || props.onSkills) && (id !== 'computer' || props.onComputer) && (id !== 'usage' || props.onUsage) && (id !== 'image' || props.onImage) && (id !== 'execution' || props.onExecution) && (id !== 'shortcuts' || props.onShortcuts)).map(([id, label]) =>
            <Button testID={`settings-section-${id}`} selected={section() === id} onPress={() => section.set(id)}
              style={{ ...controlSurface, padding: 9, borderRadius: 8, backgroundColor: section() === id ?
                props.dark ? '#354c78' : '#d5e0f5' : 'transparent' }} hoverStyle={controlHover} focusVisibleStyle={controlFocus}>
              <Text style={{ fontFamily: t.fontFamily, fontSize: 13, color: ink() }}>{label}</Text>
            </Button>)}
        </View>
        <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
          {section() === 'models' ? <ModelServices dark={props.dark} defaultModel={props.defaultModel} onModels={props.onModels} /> :
            section() === 'workspaces' && props.onWorkspaces ? <ArchivedWorkspaces dark={props.dark} request={props.onWorkspaces} /> :
            section() === 'skills' && props.onSkills ? <DesktopSkills dark={props.dark} scope={props.skillScope ?? ''} request={props.onSkills} /> :
            section() === 'computer' && props.onComputer ? <ComputerPreferences dark={props.dark} request={props.onComputer} /> :
            section() === 'image' && props.onImage ? <ImageGeneration dark={props.dark} onImage={props.onImage} /> :
            section() === 'execution' && props.onExecution ? <ExecutionPreferences dark={props.dark} update={props.onExecution} readPermissions={props.onDesktopPermissions} /> :
            section() === 'shortcuts' && props.shortcuts && props.onShortcuts ?
              <ShortcutPreferences dark={props.dark} value={props.shortcuts} save={props.onShortcuts} status={props.shortcutStatus} /> :
            section() === 'usage' && props.onUsage ? <TokenUsage dark={props.dark} onUsage={props.onUsage} /> :
            <Scroll testID="settings-scroll" style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 20, gap: 13 }}>
              {appearanceSettings()}
              {appearanceNote()}
            </Scroll>}
        </View>
      </View> : <Scroll testID="settings-scroll" style={{ flex: 1, minHeight: 0 }} contentStyle={{ padding: 20, gap: 13 }}>
        {appearanceSettings()}
        <View style={{ gap: 8 }}>
          <Text style={{ fontFamily: t.fontFamily, color: gold(), fontSize: 14, fontWeight: '600' }}>模型</Text>
          <View style={{ ...card(), padding: 13, gap: 5 }}>
            <Text style={{ fontFamily: t.fontFamily, color: ink(), fontSize: 13 }}>默认模型</Text>
            <Text testID="settings-default-model" class="line-clamp-2" style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 12, lineHeight: 17 }}>{props.defaultModel ?? '暂未提供'}</Text>
            <Text style={{ fontFamily: t.fontFamily, color: muted(), fontSize: 12, lineHeight: 17 }}>在聊天输入栏可为当前会话选择模型和推理等级。</Text>
          </View>
        </View>
        {appearanceNote()}
      </Scroll>}
    </View>
  </Dialog>;
}
