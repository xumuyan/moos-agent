import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';

function entry(root, path) {
  if (typeof path !== 'string' || path.length > 1024 || /[\x00-\x1f\x7f\\]/.test(path) ||
      (path && path.split('/').some(part => !part || part === '.' || part === '..'))) throw Error('invalid_request');
  const target = resolve(root, path);
  try {
    const canonical = realpathSync(target);
    const name = relative(root, canonical);
    if ((name !== '' && name.startsWith('..' + sep)) || canonical !== target) throw Error('not_found');
    return { target, status: lstatSync(target) };
  } catch { throw Error('not_found'); }
}

export function workspaceDirectory(root, path, offset) {
  if (!Number.isSafeInteger(offset) || offset < 0) throw Error('invalid_request');
  const { target, status } = entry(root, path);
  if (!status.isDirectory()) throw Error('not_found');
  const entries = readdirSync(target, { withFileTypes: true })
    .filter(item => (item.isDirectory() || item.isFile()) && item.name !== '.git' && !/[\x00-\x1f\x7f\\]/.test(item.name))
    .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name, 'zh-CN'));
  return { path, entries: entries.slice(offset, offset + 80).map(item => ({ name: item.name, directory: item.isDirectory() })),
    next: offset + 80 < entries.length ? offset + 80 : null };
}

export function workspacePreview(root, path) {
  if (!path) throw Error('invalid_request');
  const { target, status } = entry(root, path);
  if (!status.isFile()) throw Error('not_found');
  const fd = openSync(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.ino !== status.ino || opened.dev !== status.dev) throw Error('not_found');
    const buffer = Buffer.alloc(Math.min(32768, opened.size));
    const count = readSync(fd, buffer, 0, buffer.length, 0);
    const bytes = buffer.subarray(0, count);
    const binary = bytes.includes(0);
    const text = binary ? null : new TextDecoder().decode(bytes);
    return { path, text, bytes: opened.size, truncated: !binary && opened.size > count };
  } finally { closeSync(fd); }
}

export function workspaceReveal(root, path) {
  const { target, status } = entry(root, path);
  if (!status.isFile() && !status.isDirectory()) throw Error('not_found');
  return target;
}

export function workspaceAttachment(root, path, offset) {
  if (!path || !Number.isSafeInteger(offset) || offset < 0) throw Error('invalid_request');
  const { target, status } = entry(root, path);
  if (!status.isFile() || status.size > 5 * 1024 * 1024 || offset >= status.size) throw Error('invalid_request');
  const fd = openSync(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.size !== status.size || opened.dev !== status.dev || opened.ino !== status.ino) throw Error('not_found');
    const buffer = Buffer.alloc(Math.min(65536, status.size - offset));
    const read = readSync(fd, buffer, 0, buffer.length, offset);
    const name = path.split('/').at(-1);
    const ext = name.split('.').at(-1).toLowerCase();
    const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
    return { name, mime: Object.hasOwn(types, ext) ? types[ext] : 'application/octet-stream', bytes: status.size,
      data: buffer.subarray(0, read).toString('base64'), end: offset + read === status.size };
  } finally { closeSync(fd); }
}
