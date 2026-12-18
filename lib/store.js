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

const TABLES = ['orders', 'waitlist', 'jobs', 'reminders', 'feedback', 'users', 'payments', 'ratings', 'services', 'wallet', 'fees', 'payouts', 'credit', 'returns', 'stores', 'wa_outbox', 'wa_status',
  'sellers', 'listings', 'mk_orders', 'mk_reviews', 'mk_payouts', 'mk_returns', 'mk_groups', 'addresses', 'media'];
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
    // check and set with no await in between, so two callers in this process can never both win
    claim(k, ttlSec, val = 1) {
      const v = db.kv[k];
      if (v && !(v.exp && v.exp < Date.now())) return Promise.resolve(false);
      db.kv[k] = { val, exp: ttlSec ? Date.now() + ttlSec * 1000 : 0 }; persist(); return Promise.resolve(true);
    },
    /** Extends k's lifetime only while it still holds val (a lock holder renewing its lease). */
    async extendIf(k, val, ttlSec) { const v = db.kv[k]; if (v && v.val === val) { v.exp = Date.now() + ttlSec * 1000; persist(); return true; } return false; },
    /** Deletes k only while it still holds val (a lock is released only by the holder that took it). */
    async releaseIf(k, val) { const v = db.kv[k]; if (v && v.val === val) { delete db.kv[k]; persist(); return true; } return false; },
    /**
     * Several writes as one: every `expect` is checked first, then all ops apply, or none do (throws 'conflict').
     * ops: { op: 'update', table, id, patch, expect? } | { op: 'add', table, row } | { op: 'kvSet', k, val, ttl } | { op: 'kvExpect', k, val }
     */
    batch(ops) {
      const live = (k) => { const v = db.kv[k]; return v && !(v.exp && v.exp < Date.now()) ? v.val : null; };
      for (const o of ops) {
        if (o.op === 'update') { const r = db[o.table].find((x) => x.id === o.id); if (!r || Object.entries(o.expect || {}).some(([k, v]) => (r[k] ?? null) !== (v ?? null))) return Promise.reject(conflict()); }
        if (o.op === 'kvExpect' && live(o.k) !== o.val) return Promise.reject(conflict());
      }
      const at = new Date().toISOString();
      for (const o of ops) {
        if (o.op === 'update') Object.assign(db[o.table].find((x) => x.id === o.id), o.patch, { updatedAt: at });
        else if (o.op === 'add') db[o.table].push(o.row);
        else if (o.op === 'kvSet') db.kv[o.k] = { val: o.val, exp: o.ttl ? Date.now() + o.ttl * 1000 : 0 };
      }
      persist();
      return Promise.resolve(true);
    },
    flush() { return writing; },
  };
}
const conflict = () => Object.assign(new Error('conflict'), { code: 'conflict' });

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
    async claim(k, ttlSec, val = 1) { const [r] = await pipeline([['SET', 'gm:kv:' + k, JSON.stringify(val), 'NX', 'EX', ttlSec]]); return r === 'OK'; },
    // not atomic on Upstash (no transactions over REST): checks, then writes in order. The launch check refuses the
    // marketplace on this store in production (lib/launch.js), so it serves development and the app's other tables only.
    async batch(ops) {
      for (const o of ops) {
        if (o.op === 'update') { const r = await this.get(o.table, o.id); if (!r || Object.entries(o.expect || {}).some(([k, v]) => (r[k] ?? null) !== (v ?? null))) throw conflict(); }
        if (o.op === 'kvExpect' && (await this.kvGet(o.k)) !== o.val) throw conflict();
      }
      for (const o of ops) {
        if (o.op === 'update') await this.update(o.table, o.id, o.patch);
        else if (o.op === 'add') await this.add(o.table, o.row);
        else if (o.op === 'kvSet') await this.kvSet(o.k, o.val, o.ttl);
      }
      return true;
    },
    async extendIf(k, val, ttlSec) {
      const script = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('EXPIRE', KEYS[1], ARGV[2]) else return 0 end";
      const [r] = await pipeline([['EVAL', script, 1, 'gm:kv:' + k, JSON.stringify(val), ttlSec]]); return Number(r) === 1;
    },
    async releaseIf(k, val) {
      const script = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
      const [r] = await pipeline([['EVAL', script, 1, 'gm:kv:' + k, JSON.stringify(val)]]); return Number(r) === 1;
    },
    flush() { return Promise.resolve(); },
  };
}

// --------------------------------------------------------------- postgres ---
/*
 * PostgreSQL (DATABASE_URL). Rows are JSONB documents per table, so every module keeps the same API, with no row cap.
 * Counters and locks are single statements, so they stay correct across many servers.
 * find(table, match, limit) uses JSONB containment (GIN index) instead of scanning in the app.
 */
/*
 * Connection settings, Supabase and Vercel included:
 *  - the URL: DATABASE_URL, or POSTGRES_URL as the Vercel–Supabase integration names it.
 *  - TLS: on for Supabase hosts, sslmode=require/verify-* or PGSSL=1. The server's certificate is verified against PGSSL_CA
 *    (PEM, or base64 of it: Supabase > Project settings > Database > SSL certificate). Without a CA on Supabase, the
 *    connection is still encrypted but the certificate is not checked (a launch warning says so); PGSSL_INSECURE=1 forces that.
 *  - pool: on Vercel each function instance keeps 1 connection (PG_POOL_MAX), with the Supabase transaction pooler
 *    (port 6543) in front so many instances share few database connections.
 */
function pgConfig(env, urlIn) {
  const raw = urlIn || env.DATABASE_URL || env.POSTGRES_URL;
  if (!raw) return null;
  const u = new URL(raw);
  const mode = u.searchParams.get('sslmode');
  ['sslmode', 'sslrootcert', 'supa', 'pgbouncer'].forEach((k) => u.searchParams.delete(k)); // TLS is set below, not by the URL
  const supabase = /\.supabase\.(co|com)$/i.test(u.hostname);
  const wantTls = supabase || env.PGSSL === '1' || /^(require|verify-ca|verify-full|prefer)$/.test(mode || '');
  let ca = env.PGSSL_CA || null;
  if (ca && !ca.includes('BEGIN CERTIFICATE')) ca = Buffer.from(ca, 'base64').toString('utf8');
  const verify = !!ca && env.PGSSL_INSECURE !== '1';
  const ssl = wantTls ? (verify ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: env.PGSSL_INSECURE === '1' ? false : !supabase }) : undefined;
  const serverless = !!env.VERCEL;
  return {
    connectionString: u.toString(), ssl, supabase, verified: !wantTls || verify || (!supabase && env.PGSSL_INSECURE !== '1'),
    pooler: supabase && (u.port === '6543' || /pooler\./i.test(u.hostname)),
    max: Number(env.PG_POOL_MAX || (serverless ? 1 : 10)), idleTimeoutMillis: serverless ? 5000 : 30000, connectionTimeoutMillis: 10000,
  };
}

function createPgStore(url) {
  const { Pool } = require('pg');
  const cfg = pgConfig(process.env, url);
  const pool = new Pool({ connectionString: cfg.connectionString, ssl: cfg.ssl, max: cfg.max, idleTimeoutMillis: cfg.idleTimeoutMillis, connectionTimeoutMillis: cfg.connectionTimeoutMillis });
  pool.on('error', (e) => log('error', 'postgres pool error', { err: e.message }));
  let ready = null;
  const init = () => (ready = ready || pool.query(`
    CREATE TABLE IF NOT EXISTS gm_rows (tbl TEXT NOT NULL, id TEXT NOT NULL, seq BIGSERIAL, data JSONB NOT NULL, PRIMARY KEY (tbl, id));
    CREATE INDEX IF NOT EXISTS gm_rows_tbl_seq ON gm_rows (tbl, seq DESC);
    CREATE INDEX IF NOT EXISTS gm_rows_data ON gm_rows USING GIN (data jsonb_path_ops);
    CREATE TABLE IF NOT EXISTS gm_kv (k TEXT PRIMARY KEY, val JSONB, exp TIMESTAMPTZ);
    CREATE SEQUENCE IF NOT EXISTS gm_seq START 1001;
    -- Supabase publishes the public schema through its REST API: with row-level security on and no policies, only the
    -- table owner (this server) can read or write these tables, never a browser holding the anon key.
    ALTER TABLE gm_rows ENABLE ROW LEVEL SECURITY;
    ALTER TABLE gm_kv ENABLE ROW LEVEL SECURITY;`).catch((e) => { ready = null; throw e; }));
  const q = async (sql, args) => { await init(); return pool.query(sql, args); };
  const live = "(exp IS NULL OR exp > now())";
  const expOf = (ttlSec) => (ttlSec ? new Date(Date.now() + ttlSec * 1000).toISOString() : null);
  return {
    kind: 'postgres',
    pool, pg: { supabase: cfg.supabase, verified: cfg.verified, pooler: cfg.pooler },
    async nextId(prefix) { const r = await q("SELECT nextval('gm_seq') AS n"); return prefix + '-' + r.rows[0].n; },
    async add(table, row) {
      await q('INSERT INTO gm_rows (tbl, id, data) VALUES ($1, $2, $3) ON CONFLICT (tbl, id) DO UPDATE SET data = EXCLUDED.data', [table, row.id, row]);
      return row;
    },
    async get(table, id) { const r = await q('SELECT data FROM gm_rows WHERE tbl = $1 AND id = $2', [table, id]); return r.rows[0] ? r.rows[0].data : null; },
    async list(table, limit = 50) { const r = await q('SELECT data FROM gm_rows WHERE tbl = $1 ORDER BY seq DESC LIMIT $2', [table, limit]); return r.rows.map((x) => x.data); },
    async find(table, match, limit = 500) {
      const r = await q('SELECT data FROM gm_rows WHERE tbl = $1 AND data @> $2 ORDER BY seq DESC LIMIT $3', [table, match || {}, limit]);
      return r.rows.map((x) => x.data);
    },
    async remove(table, id) { const r = await q('DELETE FROM gm_rows WHERE tbl = $1 AND id = $2', [table, id]); return r.rowCount === 1; },
    async counts() {
      const r = await q('SELECT tbl, count(*)::int AS n FROM gm_rows GROUP BY tbl');
      const c = {}; TABLES.forEach((t) => { c[t] = 0; }); r.rows.forEach((x) => { c[x.tbl] = x.n; }); return c;
    },
    async ping() { await q('SELECT 1'); return true; },
    async update(table, id, patch) {
      // keys set to undefined are removed, as Object.assign leaves them undefined (and JSON drops them) in the other stores
      const gone = Object.keys(patch).filter((k) => patch[k] === undefined);
      const r = await q("UPDATE gm_rows SET data = (data - $4::text[]) || $3 WHERE tbl = $1 AND id = $2 RETURNING data", [table, id, { ...patch, updatedAt: new Date().toISOString() }, gone]);
      return r.rows[0] ? r.rows[0].data : null;
    },
    async kvGet(k) { const r = await q(`SELECT val FROM gm_kv WHERE k = $1 AND ${live}`, [k]); return r.rows[0] ? r.rows[0].val : null; },
    async kvSet(k, val, ttlSec) {
      await q('INSERT INTO gm_kv (k, val, exp) VALUES ($1, $2, $3) ON CONFLICT (k) DO UPDATE SET val = EXCLUDED.val, exp = EXCLUDED.exp', [k, JSON.stringify(val === undefined ? null : val), expOf(ttlSec)]);
    },
    async kvDel(k) { await q('DELETE FROM gm_kv WHERE k = $1', [k]); },
    async kvIncr(k, by, ttlSec) {
      const r = await q(`INSERT INTO gm_kv (k, val, exp) VALUES ($1, to_jsonb($2::numeric), $3)
        ON CONFLICT (k) DO UPDATE SET
          val = CASE WHEN gm_kv.exp IS NOT NULL AND gm_kv.exp <= now() THEN to_jsonb($2::numeric) ELSE to_jsonb(COALESCE((gm_kv.val #>> '{}')::numeric, 0) + $2::numeric) END,
          exp = CASE WHEN gm_kv.exp IS NOT NULL AND gm_kv.exp <= now() THEN EXCLUDED.exp ELSE gm_kv.exp END
        RETURNING val`, [k, by, expOf(ttlSec)]);
      return Number(r.rows[0].val);
    },
    async kvPush(k, id, max = 20) {
      await q(`INSERT INTO gm_kv (k, val) VALUES ($1, jsonb_build_array($2::jsonb)) ON CONFLICT (k) DO UPDATE SET exp = NULL, val = (
        SELECT jsonb_agg(x) FROM (SELECT x FROM (SELECT $2::jsonb AS x, 0 AS o UNION ALL
          SELECT e, 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(gm_kv.val) = 'array' AND (gm_kv.exp IS NULL OR gm_kv.exp > now()) THEN gm_kv.val ELSE '[]'::jsonb END) e WHERE e <> $2::jsonb) s ORDER BY o LIMIT $3) t)`,
      [k, JSON.stringify(id), max]);
    },
    async claim(k, ttlSec, val = 1) {
      const r = await q(`INSERT INTO gm_kv (k, val, exp) VALUES ($1, $3, $2) ON CONFLICT (k) DO UPDATE SET val = EXCLUDED.val, exp = EXCLUDED.exp
        WHERE gm_kv.exp IS NOT NULL AND gm_kv.exp <= now() RETURNING k`, [k, expOf(ttlSec), JSON.stringify(val)]);
      return r.rowCount === 1;
    },
    async releaseIf(k, val) { const r = await q('DELETE FROM gm_kv WHERE k = $1 AND val = $2::jsonb', [k, JSON.stringify(val)]); return r.rowCount === 1; },
    async extendIf(k, val, ttlSec) { const r = await q('UPDATE gm_kv SET exp = $3 WHERE k = $1 AND val = $2::jsonb', [k, JSON.stringify(val), expOf(ttlSec)]); return r.rowCount === 1; },
    /** One transaction: rows and keys named by an expectation are locked (FOR UPDATE) and checked, then every op applies. */
    async batch(ops) {
      await init();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const o of ops) {
          if (o.op === 'update') {
            const r = await client.query('SELECT data FROM gm_rows WHERE tbl = $1 AND id = $2 FOR UPDATE', [o.table, o.id]);
            const row = r.rows[0] && r.rows[0].data;
            if (!row || Object.entries(o.expect || {}).some(([k, v]) => (row[k] ?? null) !== (v ?? null))) throw conflict(); // a missing field counts as null
          } else if (o.op === 'kvExpect') {
            const r = await client.query(`SELECT val FROM gm_kv WHERE k = $1 AND ${live} FOR UPDATE`, [o.k]);
            if (!r.rows[0] || JSON.stringify(r.rows[0].val) !== JSON.stringify(o.val)) throw conflict();
          }
        }
        const at = new Date().toISOString();
        for (const o of ops) {
          if (o.op === 'update') {
            const gone = Object.keys(o.patch).filter((k) => o.patch[k] === undefined);
            await client.query('UPDATE gm_rows SET data = (data - $4::text[]) || $3 WHERE tbl = $1 AND id = $2', [o.table, o.id, { ...o.patch, updatedAt: at }, gone]);
          } else if (o.op === 'add') await client.query('INSERT INTO gm_rows (tbl, id, data) VALUES ($1, $2, $3) ON CONFLICT (tbl, id) DO UPDATE SET data = EXCLUDED.data', [o.table, o.row.id, o.row]);
          else if (o.op === 'kvSet') await client.query('INSERT INTO gm_kv (k, val, exp) VALUES ($1, $2, $3) ON CONFLICT (k) DO UPDATE SET val = EXCLUDED.val, exp = EXCLUDED.exp', [o.k, JSON.stringify(o.val === undefined ? null : o.val), expOf(o.ttl)]);
        }
        await client.query('COMMIT');
        return true;
      } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    },
    flush() { return Promise.resolve(); },
    close() { return pool.end(); },
  };
}

/** Scan fallback for find() on stores without a query engine: every key of `match` must equal the row's value. */
function addFind(st) {
  if (st.find) return st;
  st.find = async (table, match, limit = 500) => {
    const keys = Object.keys(match || {});
    return (await st.list(table, MAX_ROWS)).filter((r) => keys.every((k) => r[k] === match[k])).slice(0, limit);
  };
  return st;
}

function create() {
  const pgUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL; // POSTGRES_URL: the Vercel–Supabase integration's name
  if (pgUrl) return createPgStore(pgUrl);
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

module.exports = addFind(create());
module.exports.jobsOf = jobsOf;
module.exports.TABLES = TABLES;
module.exports.createUpstashStore = createUpstashStore;
module.exports.createPgStore = createPgStore;
module.exports.pgConfig = pgConfig;
