import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { skillStore } from '../../packages/pi-runtime/skill-store.mjs';
import { computerClient } from '../../packages/pi-runtime/computer-client.mjs';

const operations = new Set(['skills-list', 'skills-install', 'skills-toggle', 'skills-remove', 'computer-status', 'computer-enable', 'computer-permission', 'computer-permission-page']);
const exact = (p, keys) => { if (!p || Object.keys(p).some(k => !['action', ...keys].includes(k)) || keys.some(k => !(k in p))) throw Error('扩展操作参数无效'); };
export function desktopExtensions({ store, dataDir, computerHelperPath, project }) {
  const skills = skillStore(join(dataDir, 'skills'));
  function config() {
    const raw = store.getSetting('desktop.computer-plugin');
    if (raw === undefined || raw === null) return { enabled: false };
    const value = JSON.parse(raw);
    if (!value || typeof value.enabled !== 'boolean') throw Error('Computer Use 配置无效，未重置原设置');
    return value;
  }
  const available = () => Boolean(computerHelperPath && existsSync(computerHelperPath));
  const enabled = () => available() && config().enabled;
  async function status(requestPermission) {
    const value = { available: available(), enabled: config().enabled, backgroundOnly: true,
      helperPath: computerHelperPath ?? '', appPath: computerHelperPath ? dirname(dirname(dirname(computerHelperPath))) : '', permissions: null, diagnostic: '' };
    if (!value.available) return { ...value, diagnostic: '当前应用包未提供沐码 Computer Use 辅助应用。' };
    const client = computerClient(computerHelperPath);
    try {
      const result = await client.call(requestPermission ? 'request-permission' : 'capabilities', requestPermission ? { kind: requestPermission } : {});
      if (!requestPermission && (result.protocolVersion !== 1 || result.backgroundOnly !== true)) throw Error('插件协议不匹配');
      value.permissions = requestPermission ? result : result.permissions;
      if (typeof value.permissions?.screenCaptureGranted !== 'boolean' || typeof value.permissions?.accessibilityGranted !== 'boolean') throw Error('权限状态无效');
    } catch { value.permissions = null; value.diagnostic = '无法读取后台插件或权限状态，请检查辅助应用并刷新。'; }
    finally { await client.close(); }
    return value;
  }
  async function dispatch(p) {
    try {
      if (p.action === 'computer-status') { exact(p, []); return { computer: await status() }; }
      if (p.action === 'computer-enable') {
        exact(p, ['enabled']); if (typeof p.enabled !== 'boolean' || (p.enabled && !available())) throw Error('后台插件尚不可用');
        store.setSetting('desktop.computer-plugin', JSON.stringify({ enabled: p.enabled }));
        if (!p.enabled && computerHelperPath) { const { stopComputerTools } = await import('../../packages/pi-runtime/computer-tools.mjs'); await stopComputerTools(computerHelperPath); }
        return { computer: await status() };
      }
      if (p.action === 'computer-permission' || p.action === 'computer-permission-page') {
        exact(p, ['kind']); if (!['screen', 'accessibility'].includes(p.kind)) throw Error('权限类型无效');
        if (p.action === 'computer-permission') return { computer: await status(p.kind) };
        const pane = p.kind === 'screen' ? 'Privacy_ScreenCapture' : 'Privacy_Accessibility';
        await new Promise((resolve, reject) => execFile('/usr/bin/open', ['x-apple.systempreferences:com.apple.preference.security?' + pane], { timeout: 5000 }, e => e ? reject(e) : resolve()));
        return { computer: await status() };
      }
      const cwd = project(p.projectId).path;
      if (p.action === 'skills-list') { exact(p, ['projectId']); return { skills: await skills.list(cwd) }; }
      if (p.action === 'skills-install') { exact(p, ['projectId', 'scope', 'source', 'ref', 'subdirectory']); return { skills: await skills.install({ cwd, ...p }) }; }
      if (p.action === 'skills-toggle') { exact(p, ['projectId', 'id', 'enabled']); return { skills: await skills.toggle(cwd, p.id, p.enabled) }; }
      if (p.action === 'skills-remove') { exact(p, ['projectId', 'id']); return { skills: await skills.remove(cwd, p.id) }; }
      throw Error('未知扩展操作');
    } catch (error) {
      return { extensionError: error.code === 'skill_error' || ['resource_fetch_failed', 'timeout'].includes(error.code) ? error.message :
        p.action.startsWith('skills-') ? '技能操作未完成，请检查来源、范围、使用状态或目录权限。' : '后台插件操作未完成，请检查安装与系统权限。' };
    }
  }
  return { accepts: action => operations.has(action), dispatch, enabled, available, status, close: () => skills.close() };
}
