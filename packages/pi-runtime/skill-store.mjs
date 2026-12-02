import { existsSync, lstatSync, realpathSync } from 'node:fs';
import { chmod, copyFile, lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rename, rm } from 'node:fs/promises';
import { join, relative, resolve, isAbsolute, basename, dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { managedProcess } from './managed-process.mjs';

const MAX_FILES = 512, MAX_FILE = 8 * 1024 * 1024, MAX_TOTAL = 64 * 1024 * 1024, MAX_SKILLS = 128;
const states = new Map(), validId = v => typeof v === 'string' && /^[a-f0-9-]{36}$/.test(v);
const inside = (root, path) => { const p = relative(root, path); return !isAbsolute(p) && p !== '..' && !p.startsWith('../'); };
const hash = data => createHash('sha256').update(data).digest('hex');
const fail = message => Object.assign(new Error(message), { code: 'skill_error' });
async function regular(path, directory = false) {
  const info = await lstat(path);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1)) throw fail('技能不允许链接、特殊文件或硬链接');
  return info;
}
export function githubSkillSource(source, ref = '', subdirectory = '') {
  const url = new URL(source);
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.username || url.password || url.search || url.hash) throw fail('请输入公开 GitHub 仓库的 HTTPS 地址');
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length < 2 || !/^[\w.-]+$/.test(parts[0]) || !/^[\w.-]+$/.test(parts[1])) throw fail('GitHub 地址无效');
  if (parts.length > 2 && parts[2] !== 'tree') throw fail('GitHub 技能地址应为仓库或 tree 目录');
  const version = ref || (parts[2] === 'tree' ? parts[3] : '');
  const path = subdirectory || (parts[2] === 'tree' ? parts.slice(4).join('/') : '');
  if (version && (!/^[\w][\w./-]{0,199}$/.test(version) || version.includes('..'))) throw fail('版本名称无效');
  if (path && (isAbsolute(path) || path.split('/').some(p => !p || p === '.' || p === '..') || /[\0\r\n:]/.test(path))) throw fail('技能子目录无效');
  return { url: `https://github.com/${parts[0]}/${parts[1].replace(/\.git$/, '')}.git`, ref: version, path };
}

export function skillStore(root) {
  root = resolve(root);
  if (existsSync(root) && lstatSync(root).isSymbolicLink()) throw fail('技能管理目录不能是符号链接');
  const tail = []; let ancestor = root;
  while (!existsSync(ancestor)) { tail.unshift(basename(ancestor)); const parent = dirname(ancestor); if (parent === ancestor) throw fail('技能管理目录无效'); ancestor = parent; }
  root = join(realpathSync(ancestor), ...tail);
  if (!states.has(root) || states.get(root).closed) states.set(root, { serial: Promise.resolve(), leases: new Map(), closed: false, jobs: new Set(), installations: new Set() });
  const state = states.get(root);
  const serial = fn => { const job = state.serial.then(fn); state.serial = job.catch(() => {}); return job; };
  const indexPath = join(root, 'index.json'), content = join(root, 'content');
  const folder = entry => join(content, entry.id, entry.name);
  async function projectKey(cwd) { return hash(await realpath(cwd)); }
  async function index() {
    try { await regular(root, true); } catch (e) { if (e.code === 'ENOENT') return { version: 1, entries: [] }; throw e; }
    let raw;
    try { const info = await regular(indexPath); if (info.size > 512 * 1024) throw fail('技能索引过大'); raw = await readFile(indexPath, 'utf8'); }
    catch (e) { if (e.code === 'ENOENT') return { version: 1, entries: [] }; throw e; }
    let value; try { value = JSON.parse(raw); } catch { throw fail('技能索引损坏，已保留原文件，请恢复后重试'); }
    if (value.version !== 1 || !Array.isArray(value.entries) || value.entries.length > MAX_SKILLS || value.entries.some(e =>
      !validId(e.id) || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(e.name) || typeof e.description !== 'string' || !e.description || e.description.length > 4096 ||
      !['global', 'project'].includes(e.scope) || (e.scope === 'project' && !/^[a-f0-9]{64}$/.test(e.projectKey)) || typeof e.enabled !== 'boolean' ||
      typeof e.origin !== 'string' || e.origin.length > 2048 || !/^[a-f0-9]{64}$/.test(e.digest))) throw fail('技能索引格式无效，未重置已有技能');
    if (new Set(value.entries.map(e => e.id)).size !== value.entries.length) throw fail('技能索引重复');
    return value;
  }
  async function save(value) {
    await mkdir(root, { recursive: true, mode: 0o700 }); await regular(root, true); await chmod(root, 0o700);
    const path = join(root, `.index-${randomUUID()}`), file = await open(path, 'wx', 0o600);
    try { await file.writeFile(JSON.stringify(value, null, 2) + '\n'); await file.sync(); }
    finally { await file.close(); }
    try { await rename(path, indexPath); } finally { await rm(path, { force: true }); }
  }
  async function validateEntry(entry) {
    const base = folder(entry); await regular(content, true); await regular(join(content, entry.id), true); await regular(base, true);
    const path = join(base, 'SKILL.md'); const info = await regular(path);
    if (info.size > MAX_FILE || hash(await readFile(path)) !== entry.digest) throw fail('SKILL.md 已变更或损坏，请重新安装');
    const canonical = await realpath(base);
    return { base: canonical, path: join(canonical, 'SKILL.md') };
  }
  async function list(cwd) {
    const key = await projectKey(cwd), all = (await index()).entries.filter(e => e.scope === 'global' || e.projectKey === key);
    const projectNames = new Set();
    for (const entry of all.filter(e => e.scope === 'project' && e.enabled)) { try { await validateEntry(entry); projectNames.add(entry.name); } catch {} }
    return Promise.all(all.map(async e => {
      let status = e.enabled ? 'loaded' : 'disabled', message = e.enabled ? '将在下一次模型调用中加载' : '已停用';
      try { await validateEntry(e); if (e.enabled && e.scope === 'global' && projectNames.has(e.name)) { status = 'shadowed'; message = '当前项目的同名技能优先'; } }
      catch { status = 'invalid'; message = '技能文件缺失、损坏或包含链接，请重新安装'; }
      return { id: e.id, name: e.name, description: e.description, scope: e.scope, origin: e.origin,
        enabled: e.enabled, status, message, inUse: (state.leases.get(e.id) ?? 0) > 0 };
    }));
  }
  async function copyTree(source, destination, budget, depth = 0) {
    if (depth > 12) throw fail('技能目录层级过深');
    await regular(source, true); await mkdir(destination, { mode: 0o700 });
    for (const name of await readdir(source)) {
      if (['.git', 'node_modules', '.DS_Store'].includes(name)) continue;
      if (++budget.files > MAX_FILES) throw fail('技能文件数或目录数超限');
      const from = join(source, name), to = join(destination, name), info = await lstat(from);
      if (info.isDirectory() && !info.isSymbolicLink()) await copyTree(from, to, budget, depth + 1);
      else {
        await regular(from);
        if (info.size > MAX_FILE || (budget.bytes += info.size) > MAX_TOTAL) throw fail('技能文件数或体积超限');
        await copyFile(from, to); await chmod(to, info.mode & 0o111 ? 0o700 : 0o600);
      }
    }
  }
  async function github(source, ref, subdirectory, stage, signal) {
    const parsed = githubSkillSource(source, ref, subdirectory), repo = join(stage, 'repo');
    const env = { PATH: '/usr/bin:/bin', HOME: root, TMPDIR: stage, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/usr/bin/false' };
    const run = (args, maxBytes) => managedProcess('/usr/bin/git', args, { env, signal, timeoutMs: 60000, maxBytes });
    await run(['-c', 'core.hooksPath=/dev/null', '-c', 'http.followRedirects=false', 'clone', '--depth=1', '--filter=blob:none', '--no-checkout', ...(parsed.ref ? ['--branch', parsed.ref] : []), '--', parsed.url, repo], 1024 * 1024);
    const tree = 'HEAD' + (parsed.path ? ':' + parsed.path : '');
    const records = (await run(['-C', repo, 'ls-tree', '-r', '-l', '-z', tree], 4 * 1024 * 1024)).toString('utf8').split('\0').filter(Boolean);
    if (records.length > MAX_FILES) throw fail('仓库目录过大，请指定技能子目录');
    const output = join(stage, 'download'); await mkdir(output, { mode: 0o700 }); let total = 0;
    for (const line of records) {
      signal.throwIfAborted();
      const match = /^(100644|100755) blob ([a-f0-9]+)\s+(\d+)\t(.+)$/s.exec(line);
      if (!match) throw fail('技能仓库不允许符号链接、子模块或特殊文件');
      const size = Number(match[3]), name = match[4], target = resolve(output, name);
      if (!inside(output, target) || isAbsolute(name) || name.split('/').some(p => p === '..') || size > MAX_FILE || (total += size) > MAX_TOTAL) throw fail('技能仓库路径或体积不符合要求');
      const bytes = await run(['-C', repo, 'show', `HEAD:${parsed.path ? parsed.path + '/' : ''}${name}`], MAX_FILE + 1);
      if (bytes.length !== size) throw fail('技能下载内容长度不一致');
      await mkdir(resolve(target, '..'), { recursive: true, mode: 0o700 }); const file = await open(target, 'wx', match[1] === '100755' ? 0o700 : 0o600);
      try { await file.writeFile(bytes); } finally { await file.close(); }
    }
    return output;
  }
  async function discover(path, depth = 0, budget = { nodes: 0 }) {
    await regular(path, true);
    try { await regular(join(path, 'SKILL.md')); return [path]; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (depth >= 6) return [];
    const found = [];
    for (const name of await readdir(path)) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      if (++budget.nodes > 5000) throw fail('来源目录过大，请指定具体技能目录');
      const child = join(path, name), info = await lstat(child);
      if (info.isSymbolicLink()) throw fail('技能源中不允许符号链接');
      if (info.isDirectory()) found.push(...await discover(child, depth + 1, budget));
      if (found.length > MAX_SKILLS) throw fail('技能数量超限，请选择更具体的目录');
    }
    return found;
  }
  async function installInternal({ cwd, scope, source, ref = '', subdirectory = '' }) {
    if (!['global', 'project'].includes(scope) || typeof source !== 'string' || !source.trim() || source.length > 2048 || typeof ref !== 'string' || typeof subdirectory !== 'string') throw fail('请选择技能来源和安装范围');
    if (source.includes('://') && !/^https:\/\//i.test(source)) throw fail('远程技能仅支持公开 GitHub HTTPS 地址');
    const key = await projectKey(cwd);
    if (state.closed) throw fail('技能管理服务已关闭');
    await index();
    await mkdir(root, { recursive: true, mode: 0o700 }); await regular(root, true); await chmod(root, 0o700);
    await mkdir(content, { mode: 0o700, recursive: true }); await regular(content, true);
    const stage = await mkdtemp(join(root, '.install-')), controller = new AbortController(); state.jobs.add(controller);
    const created = []; let committed = false;
    if (state.closed) controller.abort();
    try {
      controller.signal.throwIfAborted();
      if (!/^https:\/\//i.test(source)) await regular(source, true);
      const local = /^https:\/\//i.test(source) ? await github(source, ref, subdirectory, stage, controller.signal) : await realpath(source);
      if (!/^https:\/\//i.test(source) && (!isAbsolute(source) || subdirectory || ref || inside(root, local))) throw fail('本地来源需是绝对目录，不能从沐码技能管理目录重新导入');
      const roots = await discover(local); if (!roots.length) throw fail('没有找到 SKILL.md');
      const { loadSkillsFromDir } = await import('@earendil-works/pi-coding-agent');
      const additions = [], names = new Set(), budget = { files: 0, bytes: 0 };
      // Download/validate outside the index lock: an install must not stall goal turns.
      for (const skillRoot of roots) {
        controller.signal.throwIfAborted();
        const parsed = loadSkillsFromDir({ dir: skillRoot, source: 'muma' });
        const meta = parsed.skills.find(s => s.filePath === join(skillRoot, 'SKILL.md'));
        if (!meta || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(meta.name) || !meta.description?.trim() || meta.description.length > 4096 || names.has(meta.name)) throw fail('技能名称、说明无效或在同一来源重复');
        names.add(meta.name);
        const id = randomUUID(), parent = join(stage, id), dest = join(parent, meta.name); await mkdir(parent, { mode: 0o700 });
        await copyTree(skillRoot, dest, budget);
        additions.push({ id, name: meta.name, description: meta.description, scope, ...(scope === 'project' && { projectKey: key }), enabled: true, origin: source, digest: hash(await readFile(join(dest, 'SKILL.md'))) });
      }
      return await serial(async () => {
        controller.signal.throwIfAborted();
        const current = await index();
        const replacements = current.entries.filter(e => names.has(e.name) && e.scope === scope && (scope === 'global' || e.projectKey === key));
        if (replacements.some(e => state.leases.has(e.id))) throw fail('技能正在被任务使用，请结束相关任务后更新');
        const entries = [...current.entries.filter(e => !replacements.includes(e)), ...additions];
        if (entries.length > MAX_SKILLS) throw fail('已安装技能数量达到上限');
        for (const entry of additions) { await rename(join(stage, entry.id), join(content, entry.id)); created.push(entry.id); }
        await save({ version: 1, entries }); committed = true;
        for (const old of replacements) await rm(join(content, old.id), { recursive: true, force: true });
        return list(cwd);
      });
    } finally {
      state.jobs.delete(controller);
      if (!committed) for (const id of created) await rm(join(content, id), { recursive: true, force: true });
      await rm(stage, { recursive: true, force: true });
    }
  }
  function install(request) {
    const job = installInternal(request); state.installations.add(job);
    return job.finally(() => state.installations.delete(job));
  }
  async function change(cwd, id, enabled) {
    if (!validId(id) || !(enabled === undefined || typeof enabled === 'boolean')) throw fail('技能操作无效');
    return serial(async () => {
      const value = await index(), key = await projectKey(cwd), entry = value.entries.find(e => e.id === id && (e.scope === 'global' || e.projectKey === key));
      if (!entry) throw fail('技能不存在或不属于当前项目');
      if (enabled === undefined && state.leases.has(id)) throw fail('技能正在使用，请停止相关任务后卸载');
      await save({ version: 1, entries: enabled === undefined ? value.entries.filter(e => e !== entry) : value.entries.map(e => e === entry ? { ...e, enabled } : e) });
      if (enabled === undefined) await rm(join(content, id), { recursive: true, force: true });
      return list(cwd);
    });
  }
  async function acquire(cwd) {
    return serial(async () => {
      const key = await projectKey(cwd), selected = (await index()).entries.filter(e => e.enabled && (e.scope === 'global' || e.projectKey === key)).sort((a, b) => Number(b.scope === 'project') - Number(a.scope === 'project'));
      const names = new Set(), skills = [], diagnostics = [], ids = [], readRoots = [];
      const { loadSkillsFromDir } = await import('@earendil-works/pi-coding-agent');
      for (const entry of selected) {
        if (names.has(entry.name)) continue;
        try {
          const { base, path } = await validateEntry(entry), loaded = loadSkillsFromDir({ dir: base, source: entry.scope === 'project' ? 'project' : 'user' });
          const skill = loaded.skills.find(s => s.filePath === path && s.name === entry.name);
          if (!skill) throw fail('技能无法加载');
          names.add(entry.name); skills.push(skill); readRoots.push(base); ids.push(entry.id); state.leases.set(entry.id, (state.leases.get(entry.id) ?? 0) + 1);
          diagnostics.push(...loaded.diagnostics);
        } catch { diagnostics.push({ type: 'warning', path: folder(entry), message: `技能 ${entry.name} 未能加载，请在技能设置中重新安装。` }); }
      }
      let released = false;
      return { skills, diagnostics, readRoots, release() { if (released) return; released = true; for (const id of ids) { const n = (state.leases.get(id) ?? 1) - 1; if (n > 0) state.leases.set(id, n); else state.leases.delete(id); } } };
    });
  }
  async function close() { state.closed = true; for (const job of state.jobs) job.abort(); await Promise.allSettled([...state.installations]); await state.serial; }
  return { list, install, toggle: (cwd, id, enabled) => change(cwd, id, enabled), remove: (cwd, id) => change(cwd, id), acquire, close };
}
