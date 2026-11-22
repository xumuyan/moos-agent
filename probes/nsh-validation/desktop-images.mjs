import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const maxImageBytes = 5 * 1024 * 1024;
const maxImages = 8;
const mimeTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function matchesImage(mime, bytes) {
  if (mime === 'image/png') return bytes.subarray(0, 8).equals(png);
  if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/gif') return ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6));
  return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
}

const inputName = value => typeof value === 'string' && value.length > 0 && value.length <= 160 &&
  !/[\/\\\x00-\x1f\x7f]/.test(value) && !['.', '..'].includes(value);
const digest = data => createHash('sha256').update(data).digest('hex');

export function desktopImages(reject) {
  const staging = new Map();
  const keyOf = (projectId, sessionId, batchId) => `${projectId}:${sessionId}:${batchId}`;
  function prune() {
    for (const [key, batch] of staging) if (Date.now() - batch.time > 120000) staging.delete(key);
  }
  return {
    stage({ projectId, sessionId, batchId, index, offset, data, mime, name }) {
      prune();
      if (!Number.isSafeInteger(index) || index < 0 || index >= maxImages ||
          !Number.isSafeInteger(offset) || offset < 0 || !((typeof mime === 'string' && mimeTypes.includes(mime)) ||
          (mime === 'application/octet-stream' && inputName(name))) || (name !== undefined && !inputName(name)) ||
          typeof data !== 'string' || data.length > 12288 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) reject('invalid_request');
      const key = keyOf(projectId, sessionId, batchId);
      if (!data) { staging.delete(key); return {}; }
      let batch = staging.get(key);
      if (!batch) {
        if (index !== 0 || offset !== 0) reject('invalid_request');
        if (staging.size >= 2) reject('limit');
        batch = { time: Date.now(), images: [] };
        staging.set(key, batch);
      }
      const chunk = Buffer.from(data, 'base64');
      let image = batch.images[index];
      if (!image) {
        if (index !== batch.images.length || offset !== 0 || (mimeTypes.includes(mime) && !matchesImage(mime, chunk))) reject('invalid_request');
        image = { mime, name, bytes: 0, chunks: [] };
        batch.images.push(image);
      }
      if (image.mime !== mime || image.bytes !== offset || index !== batch.images.length - 1) reject('invalid_request');
      if (image.bytes + chunk.length > maxImageBytes || image.chunks.length >= 600) reject('limit');
      image.chunks.push(chunk); image.bytes += chunk.length;
      batch.time = Date.now();
      return {};
    },
    peek(projectId, sessionId, batchId) {
      prune();
      const batch = staging.get(keyOf(projectId, sessionId, batchId));
      if (!batch?.images.length) reject('not_found');
      return batch.images.map(i => ({ type: mimeTypes.includes(i.mime) ? 'image' : 'file', mimeType: i.mime,
        data: Buffer.concat(i.chunks, i.bytes).toString('base64'), ...(i.name && { name: i.name }) }));
    },
    consume(projectId, sessionId, batchId) { staging.delete(keyOf(projectId, sessionId, batchId)); },
    clear() { staging.clear(); },
  };
}


export function desktopAssetStore(dataDir) {
  const path = join(dataDir, 'attachments');
  function checkFolder() {
    mkdirSync(path, { recursive: true, mode: 0o700 });
    const status = lstatSync(path);
    if (!status.isDirectory() || status.uid !== process.getuid() || (status.mode & 0o777) !== 0o700) throw Error('Unsafe attachment folder');
  }
  function open(item) {
    if (!item || !/^[0-9a-f]{64}$/.test(item.digest) || !inputName(item.name)) throw Error('Invalid attachment');
    checkFolder();
    const target = join(path, item.digest);
    const fd = openSync(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.uid !== process.getuid() || stat.nlink !== 1 ||
          (stat.mode & 0o777) !== 0o600 || stat.size !== item.bytes) throw Error('Unsafe attachment');
      return { fd, target };
    } catch (error) { closeSync(fd); throw error; }
  }
  return {
    save(items) {
      checkFolder();
      return items.map((item, index) => {
        const bytes = Buffer.from(item.data, 'base64');
        const info = { type: item.type, digest: digest(bytes), mime: item.mimeType, bytes: bytes.byteLength,
          name: item.name ?? `图片-${index + 1}.${item.mimeType.split('/')[1]}` };
        try { writeFileSync(join(path, info.digest), bytes, { flag: 'wx', mode: 0o600 }); }
        catch (error) {
          if (error.code !== 'EEXIST') throw error;
          closeSync(open(info).fd);
        }
        return info;
      });
    },
    payload(info) {
      const { fd } = open(info);
      try {
        const bytes = readFileSync(fd);
        if (digest(bytes) !== info.digest) throw Error('Attachment changed');
        return { type: info.type, mimeType: info.mime, name: info.name, data: bytes.toString('base64') };
      } finally { closeSync(fd); }
    },
    chunk(info, offset) {
      if (!Number.isSafeInteger(offset) || offset < 0 || offset >= info.bytes) throw Error('Invalid attachment offset');
      const { fd } = open(info);
      try {
        const buffer = Buffer.alloc(Math.min(info.bytes - offset, 98304));
        const read = readSync(fd, buffer, 0, buffer.length, offset);
        return { data: buffer.subarray(0, read).toString('base64'), end: offset + read === info.bytes };
      } finally { closeSync(fd); }
    },
    reveal(info) {
      const { fd, target } = open(info);
      closeSync(fd);
      return target;
    },
  };
}
