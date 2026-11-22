import { cleanup, Clipboard, effect, Image, List, signal, Text, View } from 'nsh';
import { Button, ContextMenu, MenuItem } from 'nsh/base';
import type { Calls, ImportedAsset, ImportedPage, ImportedRequest, Scope } from './desktop-contract';
import { controlSurface, controlHover, controlFocus } from './desktop-control-style';
import { desktopTheme as t } from './desktop-theme';

export type HistoryImage = { url: string; copy: () => Promise<void> };

export async function copyImageBytes(mime: string, parts: readonly ArrayBuffer[]) {
  const chunks: string[] = [];
  for (const part of parts) {
    const bytes = new Uint8Array(part);
    for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  }
  await Clipboard.writeImage(`data:${mime};base64,${btoa(chunks.join(''))}`);
}

type AttachmentRead = (offset: number, reveal: boolean) => Promise<Calls['sessions.manage']['result']>;

const isPreviewImage = (mime: string, bytes: number) => bytes > 0 && bytes < 16 * 1024 * 1024 &&
  ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'].includes(mime);

async function readImage(read: AttachmentRead, asset: { mime: string; bytes: number }, current: () => boolean) {
  const parts: ArrayBuffer[] = [];
  for (let offset = 0; offset < asset.bytes;) {
    const { asset: chunk } = await read(offset, false);
    if (!current()) return null;
    const bytes = Uint8Array.from(atob(chunk?.data ?? ''), char => char.charCodeAt(0));
    if (!bytes.length || offset + bytes.length > asset.bytes) throw Error('invalid');
    parts.push(bytes.buffer);
    offset += bytes.length;
    if (Boolean(chunk?.end) !== (offset === asset.bytes)) throw Error('invalid');
  }
  const blob = new Blob(parts, { type: asset.mime });
  const copy = () => copyImageBytes(asset.mime, parts);
  const duplicate = (): HistoryImage => ({ url: URL.createObjectURL(blob), copy });
  return { url: URL.createObjectURL(blob), duplicate, copy };
}

export function DesktopChatAttachment(props: {
  scope: Scope; asset: ImportedAsset; testID: string; dark: boolean;
  read: (scope: Scope, offset: number, reveal: boolean) => ReturnType<AttachmentRead>;
  onPreview: (image: HistoryImage) => void;
}) {
  const image = signal<Awaited<ReturnType<typeof readImage>>>(null);
  const failed = signal(false), attempt = signal(0);
  const copyStatus = signal<'idle' | 'copying' | 'copied' | 'error'>('idle');
  let menuImage: ReturnType<typeof image> = null;
  const scope = () => ({ projectId: props.scope.projectId, sessionId: props.scope.sessionId });
  const previewable = () => isPreviewImage(props.asset.mime, props.asset.bytes);
  effect(() => {
    const owner = scope(), { mime, bytes } = props.asset;
    props.testID;
    attempt();
    menuImage = null;
    image.set(null);
    failed.set(false);
    copyStatus.set('idle');
    if (!isPreviewImage(mime, bytes)) return;
    let active = true;
    let url: string | undefined;
    // Defer the host request so workbench updates cannot become effect dependencies.
    void Promise.resolve().then(async () => {
      if (!active) return;
      const read = props.read;
      const loaded = await readImage((offset, reveal) => read(owner, offset, reveal), { mime, bytes }, () => active);
      if (!loaded) return;
      if (!active) { URL.revokeObjectURL(loaded.url); return; }
      url = loaded.url;
      image.set(loaded);
    }).catch(() => { if (active) failed.set(true); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  });
  function open() {
    const inline = image();
    if (inline) { props.onPreview(inline.duplicate()); return; }
    if (previewable()) { attempt.set(attempt() + 1); return; }
    void props.read(scope(), 0, true).catch(() => failed.set(true));
  }
  async function copy() {
    const current = menuImage;
    if (!current || current !== image() || copyStatus() === 'copying') return;
    copyStatus.set('copying');
    try {
      await current.copy();
      if (image() === current) copyStatus.set('copied');
    } catch {
      if (image() === current) copyStatus.set('error');
    }
  }
  const attachment = () => <Button testID={props.testID} onPress={open}
    accessibilityLabel={previewable() ? '查看图片 ' + props.asset.name : props.asset.name}
    disabled={!props.asset.bytes || (previewable() && !image() && !failed())}
    hoverStyle={controlHover} focusVisibleStyle={controlFocus}
    style={{ ...controlSurface, alignSelf: 'flex-start', minWidth: 0, maxWidth: '100%', overflow: 'hidden',
      ...(previewable() ? { width: 224, height: 144, padding: 3, alignItems: 'center', justifyContent: 'center' } :
        { paddingHorizontal: 9, paddingVertical: 7 }) }}>
    {image() ? <Image testID={props.testID + '-inline'} src={image()!.url}
      style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> :
      <Text class="line-clamp-2" style={{ fontFamily: t.fontFamily, fontSize: 13, color: props.dark ? t.dark.ink : t.ink }}>
        {previewable() ? failed() ? '图片读取失败，点击重试' : '正在加载图片…' :
          props.asset.name + (!props.asset.bytes ? '（文件缺失）' : failed() ? '（打开失败）' : '')}
      </Text>}
  </Button>;
  return <View style={{ alignSelf: 'flex-start', minWidth: 0, maxWidth: '100%' }}>
    {previewable() ? <ContextMenu disabled={!image()} trigger={attachment()}
      onOpenChange={({ open }) => { if (open) menuImage = image(); }}
      popupStyle={{ ...controlSurface, padding: 4, backgroundColor: props.dark ? '#18294f' : '#e7edf9' }}>
      <MenuItem testID={props.testID + '-copy'} disabled={copyStatus() === 'copying'} onSelect={() => void copy()}
        hoverStyle={controlHover} style={{ paddingHorizontal: 10, minHeight: 30, justifyContent: 'center' }}>
        <Text style={{ fontFamily: t.fontFamily, fontSize: 13, color: props.dark ? t.dark.ink : t.ink }}>复制图片</Text>
      </MenuItem>
    </ContextMenu> : attachment()}
    {(copyStatus() === 'copied' || copyStatus() === 'error') &&
      <Text testID={props.testID + '-copy-feedback'} style={{ position: 'absolute', right: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 4,
        borderRadius: 6, backgroundColor: '#101c36e8', color: '#fff', fontSize: 11, pointerEvents: 'none' }}>
        {copyStatus() === 'copied' ? '已复制图片' : '复制图片失败'}
      </Text>}
  </View>;
}

export function DesktopImportedHistory(props: { dark: boolean; projectId: string; sessionId: string;
  load: (request: ImportedRequest) => Promise<Calls['sessions.manage']['result']> }) {
  const page = signal<ImportedPage | null>(null);
  const busy = signal(true), error = signal(''), cursors = signal<(number | null)[]>([null]);
  const image = signal<HistoryImage | null>(null), copied = signal(false);
  let edition = 0, selection = 0, disposed = false;
  const closeImage = () => {
    const preview = image();
    if (preview) URL.revokeObjectURL(preview.url);
    image.set(null); copied.set(false);
  };
  cleanup(() => { disposed = true; closeImage(); });
  const ink = () => ({ fontFamily: t.fontFamily, color: props.dark ? t.dark.ink : t.ink, fontSize: 13 });
  const button = (label: string, action: () => void, id?: string, disabled = false) => <Button testID={id}
    accessibilityLabel={label} onPress={action} disabled={disabled} disabledStyle={{ opacity: .4 }}
    style={{ ...controlSurface, paddingHorizontal: 9, paddingVertical: 7, alignSelf: 'flex-start' }} hoverStyle={controlHover} focusVisibleStyle={controlFocus}>
    <Text style={ink()}>{label}</Text></Button>;
  const messageDate = (date: string) => date.slice(0, 10) + ' ' + date.slice(11, 16) + ' UTC';
  async function fetchPage(sessionId: string, history: (number | null)[]) {
    const version = ++edition;
    closeImage(); busy.set(true); error.set('');
    try {
      const result = await props.load({ action: 'importedPage', projectId: props.projectId, sessionId, before: history.at(-1) ?? null });
      if (!result.importedPage) throw Error('missing');
      if (!disposed && version === edition) { cursors.set(history); page.set(result.importedPage); }
    } catch { if (!disposed && version === edition) error.set('无法读取该页聊天记录'); }
    finally { if (!disposed && version === edition) busy.set(false); }
  }
  function viewImage(preview: HistoryImage) {
    closeImage();
    error.set('');
    image.set(preview);
  }
  effect(() => {
    const { sessionId } = props;
    const version = ++selection;
    // Host dispatch can read other signals. Track only the selected session here.
    void Promise.resolve().then(() => {
      if (disposed || version !== selection) return;
      page.set(null);
      return fetchPage(sessionId, [null]);
    });
  });
  return <View testID="imported-history" style={{ flex: 1, minHeight: 0, gap: 10, paddingVertical: 8 }}>
    {busy() && <Text style={ink()}>正在读取…</Text>}
    {!!error() && <Text style={ink()}>{error()}</Text>}
    {image() ? <>
      {button('返回聊天记录', closeImage, 'imported-close-image')}
      {button(copied() ? '已复制图片' : '复制图片', () => {
        const preview = image();
        if (!preview) return;
        void preview.copy().then(() => { if (image() === preview) copied.set(true); })
          .catch(() => { if (image() === preview) error.set('复制图片失败。'); });
      }, 'copy-imported-image')}
      <Image src={image()!.url} style={{ flex: 1, width: '100%', objectFit: 'contain' }} />
    </> : page() ? <>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 }}>
        <Text style={{ ...ink(), fontSize: 12 }}>原工作区 {page()!.session.workspace} · 历史记录{page()!.session.archived ? ' · 已归档' : ''}</Text>
        {!!page()!.session.linked && button(page()!.session.origin === 'DSH' ? '关联的 PI 记录' : '原会话', () => void fetchPage(page()!.session.linked!, [null]))}
        {button('更早', () => void fetchPage(page()!.session.id, [...cursors(), page()!.before]), 'imported-older', busy() || !page()!.before)}
        {button('更晚', () => void fetchPage(page()!.session.id, cursors().slice(0, -1)), 'imported-newer', busy() || cursors().length < 2)}
      </View>
      {!page()!.items.length && <Text style={ink()}>这个会话没有消息</Text>}
      <List testID="imported-messages" each={page()!.items} keyExtractor={item => String(item.id)} estimatedItemSize={84}
        style={{ flex: 1, minHeight: 0 }} contentStyle={{ gap: 8 }}>
        {item => <View style={{ gap: 5, padding: 10, borderRadius: 9, backgroundColor: props.dark ? '#263858' : '#f8faff' }}>
          <Text style={{ ...ink(), opacity: .75, fontSize: 11 }}>
            {item().role === 'user' ? '你' : item().role === 'assistant' ? '助手' : item().role}{item().continuation ? ' · 续' : ''} · {messageDate(item().date)}
          </Text>
          {!!item().body && <View selectable><Text style={{ ...ink(), lineHeight: 20 }}>{item().body}</Text></View>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            {item().assets.map(asset => <DesktopChatAttachment asset={asset} testID={`imported-asset-${asset.id}`} dark={props.dark}
              scope={{ projectId: props.projectId, sessionId: page()!.session.id }} onPreview={viewImage}
              read={(scope, offset, reveal) => props.load({ ...scope, action: 'importedAsset', assetId: asset.id, offset, reveal })} />)}
          </View>
        </View>}
      </List>
    </> : null}
  </View>;
}
