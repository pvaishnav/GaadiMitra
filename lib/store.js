'use strict';
/*
 * Storage with two interchangeable backends:
 *   - file:    a JSON file, written atomically (temp file, then rename). Good for one server / Docker.
 *   - upstash: a hosted Redis over HTTPS (Upstash, or Vercel KV). Survives Vercel's short-lived functions.
 * Chosen automatically: Upstash if UPSTASH_REDIS_REST_URL/TOKEN (or KV_REST_API_URL/TOKEN) are set.
 */
const fs = require('fs');
const path = require('path');
const log = require('./log');

const TABLES = ['orders', 'waitlist', 'jobs', 'reminders', 'feedback', 'users', 'payments', 'ratings', 'services', 'wallet', 'fees', 'payouts', 'credit', 'returns', 'stores', 'wa_outbox', 'wa_status'];
const MAX_ROWS = 5000; // per table, oldest dropped first

// ------------------------------------------------------------------ file ----
function createFileStore() {
  const DIR = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/gaadi-mitra' : path.join(__dirname, '..', 'data'));
  const FILE = path.join(DIR, 'db.json');
  const TMP = FILE + '.tmp';
  const db = { seq: 1000 };
  TABLES.forEach((t) => { db[t] = []; });
  try { Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch (e) { /* first run */ }
  TABLES.forEach((t) => { if (!Array.isArray(db[t])) db[t] = []; });
  if (!db.kv || typeof db.kv !== 'object') db.kv = {};

  let writing = Promise.resolve();
  function persist() {
    writing = writing
      .then(() => fs.promises.mkdir(DIR, { recursive: true }))
      .then(() => fs.promises.writeFile(TMP, JSON.stringify(db)))
      .then(() => fs.promises.rename(TMP, FILE))
      .catch((e) => log('error', 'could not save data', { err: e.message }));
    return writing;
  }
  return {
    kind: 'file',
    async nextId(prefix) { db.seq += 1; return prefix + '-' + db.seq; },
    async add(table, row) { db[table].push(row); if (db[table].length > MAX_ROWS) db[table].shift(); persist(); return row; },
    async get(table, id) { return db[table].find((r) => r.id === id) || null; },
    async list(table, limit = 50) { return db[table].slice(-limit).reverse(); },
    async remove(table, id) { const n = db[table].length; db[table] = db[table].filter((r) => r.id !== id); persist(); return n !== db[table].length; },
    async counts() { const c = {}; TABLES.forEach((t) => { c[t] = db[t].length; }); return c; },
    async ping() { return true; },
    async update(table, id, patch) {
      const r = db[table].find((x) => x.id === id);
      if (!r) return null;
      Object.assign(r, patch, { updatedAt: new Date().toISOString() });
      persist(); return r;
    },
    // small key-value store for indexes (phone -> user), one-time codes and locks
    async kvGet(k) {
      const v = db.kv[k];
      if (!v) return null;
      if (v.exp && v.exp < Date.now()) { delete db.kv[k]; return null; }
      return v.val;
    },
    async kvSet(k, val, ttlSec) { db.kv[k] = { val, exp: ttlSec ? Date.now() + ttlSec * 1000 : 0 }; persist(); },
    async kvDel(k) { delete db.kv[k]; persist(); },
    /** Adds `by` to a counter and returns the new total. No await between read and write, so concurrent callers never lose counts. */
    async kvIncr(k, by, ttlSec) {
      const v = db.kv[k]; const live = v && !(v.exp && v.exp < Date.now());
      const n = (live ? Number(v.val) || 0 : 0) + by;
      db.kv[k] = { val: n, exp: live ? v.exp : (ttlSec ? Date.now() + ttlSec * 1000 : 0) }; persist(); return n;
    },
    /** Newest-first list of ids under one key (an index such as "the jobs of this user"), at most `max` long. */
    async kvPush(k, id, max = 20) {
      const v = db.kv[k]; const cur = v && Array.isArray(v.val) ? v.val : [];
      db.kv[k] = { val: [id, ...cur.filter((x) => x !== id)].slice(0, max), exp: 0 }; persist();
    },
    /** Take a lock once: true for the first caller, false for everyone else until it expires. */
    async claim(k, ttlSec) { if (await this.kvGet(k)) return false; await this.kvSet(k, 1, ttlSec); return true; },
    flush() { return writing; },
  };
}

// --------------------------------------------------------------- upstash ----
function createUpstashStore(url, token) {
  const base = url.replace(/\/+$/, '');
  async function pipeline(cmds) {
    const r = await fetch(base + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmds),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error('storage ' + r.status);
    const out = await r.json();
    return out.map((o) => { if (o && o.error) throw new Error('storage ' + o.error); return o ? o.result : null; });
  }
  const rowKey = (t, id) => `gm:${t}:${id}`;
  const listKey = (t) => `gm:${t}:ids`;
  return {
    kind: 'upstash',
    async nextId(prefix) { const [n] = await pipeline([['INCR', 'gm:seq']]); return prefix + '-' + (1000 + Number(n)); },
    async add(table, row) {
      await pipeline([['SET', rowKey(table, row.id), JSON.stringify(row)], ['LPUSH', listKey(table), row.id], ['LTRIM', listKey(table), 0, MAX_ROWS - 1]]);
      return row;
    },
    async get(table, id) { const [v] = await pipeline([['GET', rowKey(table, id)]]); return v ? JSON.parse(v) : null; },
    async list(table, limit = 50) {
      const [ids] = await pipeline([['LRANGE', listKey(table), 0, limit - 1]]);
      if (!ids || !ids.length) return [];
      const [vals] = await pipeline([['MGET', ...ids.map((id) => rowKey(table, id))]]);
      return (vals || []).filter(Boolean).map((v) => JSON.parse(v));
    },
    async remove(table, id) { const r = await pipeline([['LREM', listKey(table), 0, id], ['DEL', rowKey(table, id)]]); return Number(r[1]) === 1; },
    async counts() { const r = await pipeline(TABLES.map((t) => ['LLEN', listKey(t)])); const c = {}; TABLES.forEach((t, i) => { c[t] = Number(r[i]) || 0; }); return c; },
    async ping() { await pipeline([['PING']]); return true; },
    async update(table, id, patch) {
      const [v] = await pipeline([['GET', rowKey(table, id)]]);
      if (!v) return null;
      const row = Object.assign(JSON.parse(v), patch, { updatedAt: new Date().toISOString() });
      await pipeline([['SET', rowKey(table, id), JSON.stringify(row)]]);
      return row;
    },
    async kvGet(k) { const [v] = await pipeline([['GET', 'gm:kv:' + k]]); return v == null ? null : JSON.parse(v); },
    async kvSet(k, val, ttlSec) { await pipeline([ttlSec ? ['SET', 'gm:kv:' + k, JSON.stringify(val), 'EX', ttlSec] : ['SET', 'gm:kv:' + k, JSON.stringify(val)]]); },
    async kvDel(k) { await pipeline([['DEL', 'gm:kv:' + k]]); },
    async kvIncr(k, by, ttlSec) {
      const [r] = await pipeline([['INCRBY', 'gm:kv:' + k, Math.round(by)]]);
      const n = Number(r) || 0;
      if (ttlSec && n === Math.round(by)) await pipeline([['EXPIRE', 'gm:kv:' + k, ttlSec]]); // first add created the key: give it its lifetime
      return n;
    },
    async kvPush(k, id, max = 20) {
      const cur = (await this.kvGet(k)) || [];
      await this.kvSet(k, [id, ...(Array.isArray(cur) ? cur : []).filter((x) => x !== id)].slice(0, max));
    },
    async claim(k, ttlSec) { const [r] = await pipeline([['SET', 'gm:kv:' + k, '1', 'NX', 'EX', ttlSec]]); return r === 'OK'; },
    flush() { return Promise.resolve(); },
  };
}

function create() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return createUpstashStore(url, token);
  return createFileStore();
}

/**
 * A person's jobs (as customer or mechanic), newest first. Uses the per-user index ('jobs-of:<id>') and
 * tops it up from a scan of recent jobs, which covers jobs created before the index existed.
 */
async function jobsOf(st, userId, n = 30) {
  const ids = (await st.kvGet('jobs-of:' + userId)) || [];
  const mine = (j) => j && (j.customerId === userId || j.mechanicId === userId); // a released job stays in the index: check it is still theirs
  const fromIndex = (await Promise.all((Array.isArray(ids) ? ids : []).map((id) => st.get('jobs', id)))).filter(mine);
  const seen = new Set(fromIndex.map((j) => j.id));
  const scanned = fromIndex.length >= n ? [] : (await st.list('jobs', 1000)).filter((j) => !seen.has(j.id) && (j.customerId === userId || j.mechanicId === userId));
  return [...fromIndex, ...scanned].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, n);
}

module.exports = create();
module.exports.jobsOf = jobsOf;
module.exports.TABLES = TABLES;
module.exports.createUpstashStore = createUpstashStore;
