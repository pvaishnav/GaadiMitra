'use strict';
// `npm run seed` fills an empty store with a working network, and running it again adds nothing.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-seed-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
const store = require('../lib/store');
const { seed, PEOPLE, ids } = require('../lib/seed');

test('seed data covers every role, live work and history, and is safe to run twice', async () => {
  await seed(store);
  const first = await store.counts();
  await seed(store);
  assert.deepStrictEqual(await store.counts(), first, 'second run adds nothing');
  const users = await store.list('users', 5000);
  assert.strictEqual(users.length, PEOPLE.length);
  assert.strictEqual(new Set(users.map((u) => u.phone)).size, users.length, 'one account per phone');
  for (const role of ['customer', 'mechanic', 'shop', 'rider', 'admin', 'accountant']) assert.ok(users.some((u) => u.role === role), role);
  assert.ok(users.filter((u) => u.role === 'rider' && u.online).length >= 2, 'riders online to take deliveries');
  assert.ok(users.some((u) => u.kyc && u.kyc.status === 'submitted'), 'a KYC waiting for review');
  const orders = await store.list('orders', 5000);
  const waiting = orders.find((o) => o.status === 'packed' && !o.riderId);
  assert.ok(waiting && Date.parse(waiting.riderSearch.expiresAt) > Date.now(), 'an order being offered to riders right now');
  assert.ok(orders.some((o) => o.status === 'placed'), 'an order to pack');
  const delivered = orders.filter((o) => o.status === 'delivered');
  assert.ok(delivered.length > 10 && delivered.every((o) => o.riderId && o.riderPay > 0), 'past deliveries carry the rider and their pay');
  assert.ok(Object.keys((await store.kvGet('stock:' + ids.warehouse)) || {}).length > 5, 'the warehouse has stock');
  assert.ok((await store.list('payouts', 50)).some((p) => p.status === 'requested'), 'a payout request for staff');
  assert.ok((await store.list('jobs', 5000)).length > 50);
});

test('seeding an existing database leaves the stores\' real stock alone', async () => {
  await store.kvDel('seed:extras');
  await store.kvSet('stock:' + ids.warehouse, { real_part: 3 });
  await seed(store);
  assert.deepStrictEqual(await store.kvGet('stock:' + ids.warehouse), { real_part: 3 });
});
