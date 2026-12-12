'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('os');
const path = require('path');
const fs = require('fs');

test('file store keeps data across restarts and writes atomically', async () => {
  const dir = path.join(os.tmpdir(), 'gm-test-store-' + process.pid);
  process.env.DATA_DIR = dir;
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.KV_REST_API_URL;
  const store = require('../lib/store');
  assert.strictEqual(store.kind, 'file');
  const id = await store.nextId('JOB');
  await store.add('jobs', { id, owner: 'Ramesh', amount: 1500 });
  await store.flush();
  assert.ok(!fs.existsSync(path.join(dir, 'db.json.tmp')), 'temp file must be renamed away');
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
  assert.strictEqual(saved.jobs[0].owner, 'Ramesh');
  assert.strictEqual((await store.get('jobs', id)).amount, 1500);
  assert.strictEqual((await store.counts()).jobs, 1);
  assert.strictEqual(await store.remove('jobs', id), true);
  assert.strictEqual((await store.list('jobs')).length, 0);
});

// A tiny stand-in for the Upstash REST API (/pipeline), implementing the commands the app uses.
function fakeRedis() {
  const kv = new Map(); const lists = new Map(); let seq = 0;
  const exec = ([cmd, ...a]) => {
    switch (cmd) {
      case 'PING': return 'PONG';
      case 'INCR': seq += 1; return seq;
      case 'SET': { const nx = a.includes('NX'); if (nx && kv.has(a[0])) return null; kv.set(a[0], a[1]); return 'OK'; }
      case 'GET': return kv.has(a[0]) ? kv.get(a[0]) : null;
      case 'MGET': return a.map((k) => (kv.has(k) ? kv.get(k) : null));
      case 'DEL': return kv.delete(a[0]) ? 1 : 0;
      case 'INCRBY': { const n = Number(kv.get(a[0]) || 0) + Number(a[1]); kv.set(a[0], String(n)); return n; }
      case 'EXPIRE': return kv.has(a[0]) ? 1 : 0;
      case 'LPUSH': { const l = lists.get(a[0]) || []; l.unshift(a[1]); lists.set(a[0], l); return l.length; }
      case 'LTRIM': { const l = lists.get(a[0]) || []; lists.set(a[0], l.slice(Number(a[1]), Number(a[2]) + 1)); return 'OK'; }
      case 'LRANGE': { const l = lists.get(a[0]) || []; return l.slice(Number(a[1]), Number(a[2]) + 1); }
      case 'LLEN': return (lists.get(a[0]) || []).length;
      case 'LREM': { const l = lists.get(a[0]) || []; const n = l.filter((x) => x === a[2]).length; lists.set(a[0], l.filter((x) => x !== a[2])); return n; }
      default: throw new Error('unsupported ' + cmd);
    }
  };
  return http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.headers.authorization !== 'Bearer tok') { res.writeHead(401); return res.end('{}'); }
      const out = JSON.parse(body).map((c) => { try { return { result: exec(c) }; } catch (e) { return { error: e.message }; } });
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out));
    });
  });
}

test('hosted store (Upstash REST) adapter round-trips rows', async () => {
  const srv = fakeRedis();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { createUpstashStore } = require('../lib/store');
  const store = createUpstashStore('http://127.0.0.1:' + srv.address().port, 'tok');
  try {
    assert.strictEqual(await store.ping(), true);
    const id1 = await store.nextId('GM'); const id2 = await store.nextId('GM');
    assert.notStrictEqual(id1, id2);
    await store.add('orders', { id: id1, part: 'Battery' });
    await store.add('orders', { id: id2, part: 'Clutch plate' });
    const rows = await store.list('orders', 10);
    assert.deepStrictEqual(rows.map((r) => r.id), [id2, id1], 'newest first');
    assert.strictEqual((await store.get('orders', id1)).part, 'Battery');
    assert.strictEqual((await store.counts()).orders, 2);
    assert.strictEqual(await store.remove('orders', id1), true);
    assert.strictEqual((await store.counts()).orders, 1);
    // counter used by the agent's daily token budget, and the per-user job index
    assert.strictEqual(await store.kvIncr('tok:day', 120, 60), 120); assert.strictEqual(await store.kvIncr('tok:day', 30, 60), 150);
    assert.strictEqual(await store.kvGet('tok:day'), 150);
    await store.kvPush('jobs-of:U1', 'J1'); await store.kvPush('jobs-of:U1', 'J2'); await store.kvPush('jobs-of:U1', 'J1');
    assert.deepStrictEqual(await store.kvGet('jobs-of:U1'), ['J1', 'J2']);
    const bad = createUpstashStore('http://127.0.0.1:' + srv.address().port, 'wrong');
    await assert.rejects(() => bad.ping(), /storage 401/);
  } finally { srv.close(); }
});

test('stores support updates, key-value entries with expiry and one-time locks', async () => {
  const srv = fakeRedis();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { createUpstashStore } = require('../lib/store');
  const hosted = createUpstashStore('http://127.0.0.1:' + srv.address().port, 'tok');
  const file = require('../lib/store');
  try {
    for (const store of [file, hosted]) {
      const id = await store.nextId('JOB');
      await store.add('jobs', { id, status: 'requested' });
      const up = await store.update('jobs', id, { status: 'accepted' });
      assert.strictEqual(up.status, 'accepted');
      assert.strictEqual((await store.get('jobs', id)).status, 'accepted');
      assert.strictEqual(await store.update('jobs', 'nope', { a: 1 }), null);
      await store.kvSet('phone:9876543210', 'U-1');
      assert.strictEqual(await store.kvGet('phone:9876543210'), 'U-1');
      assert.strictEqual(await store.claim('lock:' + id, 30), true);
      assert.strictEqual(await store.claim('lock:' + id, 30), false, 'second claim must fail');
      await store.kvDel('phone:9876543210');
      assert.strictEqual(await store.kvGet('phone:9876543210'), null);
    }
  } finally { srv.close(); }
});
