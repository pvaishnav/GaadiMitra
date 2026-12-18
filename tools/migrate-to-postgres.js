#!/usr/bin/env node
'use strict';
/*
 * Copies the file store (data/db.json, or DATA_DIR/db.json) into PostgreSQL, all or nothing (one transaction).
 *   DATABASE_URL=postgres://... node tools/migrate-to-postgres.js [path/to/db.json] [--force]
 * Run it once, with the app stopped, before switching over. It refuses a database that already holds rows or keys;
 * --force replaces matching rows (only to redo a first run that was interrupted). It prints counts to check against the app.
 */
const fs = require('fs');
const path = require('path');

async function main() {
  // a long transaction needs a direct connection: Supabase's session/direct URL, not the transaction pooler
  const url = process.env.MIGRATE_DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) { console.error('Set DATABASE_URL (or MIGRATE_DATABASE_URL for a direct connection)'); process.exit(1); }
  const file = process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'db.json');
  const db = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { createPgStore, TABLES } = require('../lib/store');
  const st = createPgStore(url);
  await st.ping(); // creates the tables
  const client = await st.pool.connect();
  try {
    const n = (await client.query('SELECT (SELECT count(*) FROM gm_rows) + (SELECT count(*) FROM gm_kv) AS n')).rows[0].n;
    if (Number(n) && !process.argv.includes('--force')) {
      console.error(`The database already holds ${n} rows/keys. Stopped: migrating again would overwrite newer data. Use --force only to redo an interrupted first run.`);
      process.exitCode = 1; return;
    }
    await client.query('BEGIN');
    let rows = 0; let keys = 0;
    for (const t of TABLES) {
      for (const r of db[t] || []) {
        if (!r || !r.id) continue;
        await client.query('INSERT INTO gm_rows (tbl, id, data) VALUES ($1, $2, $3) ON CONFLICT (tbl, id) DO UPDATE SET data = EXCLUDED.data', [t, r.id, r]);
        rows++;
      }
    }
    for (const [k, v] of Object.entries(db.kv || {})) {
      if (v && v.exp && v.exp < Date.now()) continue;
      await client.query('INSERT INTO gm_kv (k, val, exp) VALUES ($1, $2, $3) ON CONFLICT (k) DO UPDATE SET val = EXCLUDED.val, exp = EXCLUDED.exp',
        [k, JSON.stringify(v ? v.val : null), v && v.exp ? new Date(v.exp).toISOString() : null]);
      keys++;
    }
    if (db.seq) await client.query("SELECT setval('gm_seq', GREATEST($1::bigint, (SELECT last_value FROM gm_seq)))", [db.seq + 1]);
    await client.query('COMMIT');
    const counts = Object.fromEntries(TABLES.map((t) => [t, (db[t] || []).length]).filter(([, c]) => c));
    console.log(`Copied ${rows} rows and ${keys} keys from ${file}`, counts);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { client.release(); await st.close(); }
}
main().catch((e) => { console.error('Nothing was copied:', e.message); process.exit(1); });
