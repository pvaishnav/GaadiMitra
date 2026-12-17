'use strict';
// The PostgreSQL backend keeps the same contract as the file store. Runs only with TEST_DATABASE_URL set.
const test = require('node:test');
const assert = require('node:assert');

const URL = process.env.TEST_DATABASE_URL;

test('postgres store', { skip: !URL && 'set TEST_DATABASE_URL to run' }, async (t) => {
  const { createPgStore } = require('../lib/store');
  const st = createPgStore(URL);
  t.after(() => st.close());
  await st.ping();
  await st.pool.query("DELETE FROM gm_rows WHERE tbl = 'pgtest'; DELETE FROM gm_kv WHERE k LIKE 'pgtest:%'");

  const id = await st.nextId('T');
  assert.match(id, /^T-\d+$/);
  await st.add('pgtest', { id: 'a', n: 1, tags: ['x', 'y'], kind: 'one' });
  await st.add('pgtest', { id: 'b', n: 2, kind: 'two' });
  assert.deepStrictEqual((await st.get('pgtest', 'a')).tags, ['x', 'y']);
  assert.deepStrictEqual((await st.list('pgtest', 10)).map((r) => r.id), ['b', 'a']);
  assert.deepStrictEqual((await st.find('pgtest', { kind: 'two' })).map((r) => r.id), ['b']);
  const u = await st.update('pgtest', 'a', { n: 5, kind: undefined });
  assert.strictEqual('kind' in u, false, 'undefined removes a key');
  assert.strictEqual(u.n, 5); assert.ok(u.updatedAt);
  assert.strictEqual(await st.update('pgtest', 'zz', { n: 1 }), null);
  assert.strictEqual(await st.remove('pgtest', 'b'), true);
  assert.strictEqual(await st.remove('pgtest', 'b'), false);

  await st.kvSet('pgtest:s', 'hello');
  assert.strictEqual(await st.kvGet('pgtest:s'), 'hello');
  await st.kvSet('pgtest:o', { a: [1, 2] }, 60);
  assert.deepStrictEqual(await st.kvGet('pgtest:o'), { a: [1, 2] });
  await st.kvSet('pgtest:gone', 1, -1);
  assert.strictEqual(await st.kvGet('pgtest:gone'), null);

  const incs = await Promise.all(Array.from({ length: 20 }, () => st.kvIncr('pgtest:c', 1, 60)));
  assert.strictEqual(Math.max(...incs), 20);
  assert.strictEqual(await st.kvIncr('pgtest:c', 2.5), 22.5);

  await st.kvPush('pgtest:l', 'x', 3);
  assert.deepStrictEqual(await st.kvGet('pgtest:l'), ['x'], 'the first push is a plain string');
  await st.kvPush('pgtest:l', 'y', 3); await st.kvPush('pgtest:l', 'x', 3);
  await st.kvPush('pgtest:l', 'z', 3); await st.kvPush('pgtest:l', 'w', 3);
  assert.deepStrictEqual(await st.kvGet('pgtest:l'), ['w', 'z', 'x']);

  const wins = await Promise.all(Array.from({ length: 10 }, () => st.claim('pgtest:lock', 30)));
  assert.strictEqual(wins.filter(Boolean).length, 1);
  // batch: all or nothing, with expectations
  await st.batch([{ op: 'update', table: 'pgtest', id: 'a', patch: { n: 6 }, expect: { n: 5 } }, { op: 'kvSet', k: 'pgtest:b', val: 'x' }]);
  assert.strictEqual((await st.get('pgtest', 'a')).n, 6);
  await assert.rejects(st.batch([{ op: 'kvSet', k: 'pgtest:b', val: 'y' }, { op: 'update', table: 'pgtest', id: 'a', patch: { n: 7 }, expect: { n: 5 } }]), /conflict/);
  assert.strictEqual(await st.kvGet('pgtest:b'), 'x', 'nothing applied');
  await assert.rejects(st.batch([{ op: 'kvExpect', k: 'pgtest:b', val: 'nope' }]), /conflict/);
  await st.kvDel('pgtest:lock');
  assert.strictEqual(await st.claim('pgtest:lock', 30, 'tokA'), true);
  assert.strictEqual(await st.releaseIf('pgtest:lock', 'tokB'), false, 'only the holder releases');
  assert.strictEqual(await st.extendIf('pgtest:lock', 'tokB', 60), false);
  assert.strictEqual(await st.extendIf('pgtest:lock', 'tokA', 60), true);
  assert.strictEqual(await st.releaseIf('pgtest:lock', 'tokA'), true);
  assert.strictEqual(await st.claim('pgtest:lock', 30), true);
});
