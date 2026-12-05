'use strict';
/*
 * Private storage for ID photos sent for manual KYC review. Never served by the static server:
 *   - file store:    {DATA_DIR}/kyc-docs/<key>  (outside public/, mode 0600)
 *   - upstash store: kv "kycdoc:<key>" with a 60-day expiry
 * Files are deleted as soon as an admin decides; only masked metadata stays on the user.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = { 'image/jpeg': [[0xff, 0xd8, 0xff]], 'image/png': [[0x89, 0x50, 0x4e, 0x47]], 'image/webp': [[0x52, 0x49, 0x46, 0x46]], 'application/pdf': [[0x25, 0x50, 0x44, 0x46]] };

const dir = () => path.join(process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/gaadi-mitra' : path.join(__dirname, '..', 'data')), 'kyc-docs');

/** Parse "data:<mime>;base64,<data>". Returns { mime, buf } or throws a code: bad_file_type | file_too_large | bad_file. */
function parse(dataUrl) {
  const m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('bad_file');
  const mime = m[1].toLowerCase();
  if (!TYPES[mime]) throw new Error('bad_file_type');
  if (m[2].length > Math.ceil(MAX_BYTES / 3) * 4 + 8) throw new Error('file_too_large');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_BYTES) throw new Error('file_too_large');
  if (buf.length < 100) throw new Error('bad_file');
  // the bytes must really be what the type says (magic numbers), WebP also needs "WEBP" at offset 8
  const okMagic = TYPES[mime].some((sig) => sig.every((b, i) => buf[i] === b)) && (mime !== 'image/webp' || buf.slice(8, 12).toString('latin1') === 'WEBP');
  if (!okMagic) throw new Error('bad_file_type');
  return { mime, buf };
}

async function save(store, userId, side, file) {
  const key = `${String(userId).replace(/[^A-Za-z0-9-]/g, '')}-${side}-${crypto.randomBytes(8).toString('hex')}`;
  if (store.kind === 'file') {
    await fs.promises.mkdir(dir(), { recursive: true, mode: 0o700 });
    await fs.promises.writeFile(path.join(dir(), key), file.buf, { mode: 0o600 });
  } else {
    await store.kvSet('kycdoc:' + key, { mime: file.mime, b64: file.buf.toString('base64') }, 60 * 86400);
  }
  return { key, side, mime: file.mime, size: file.buf.length };
}

async function read(store, doc) {
  if (!doc || !/^[A-Za-z0-9-]+$/.test(doc.key || '')) return null;
  if (store.kind === 'file') {
    try { return { mime: doc.mime, buf: await fs.promises.readFile(path.join(dir(), doc.key)) }; } catch (e) { return null; }
  }
  const v = await store.kvGet('kycdoc:' + doc.key);
  return v ? { mime: v.mime, buf: Buffer.from(v.b64, 'base64') } : null;
}

async function remove(store, doc) {
  if (!doc || !/^[A-Za-z0-9-]+$/.test(doc.key || '')) return;
  if (store.kind === 'file') await fs.promises.rm(path.join(dir(), doc.key), { force: true });
  else await store.kvDel('kycdoc:' + doc.key);
}

module.exports = { parse, save, read, remove, MAX_BYTES, TYPES: Object.keys(TYPES) };
