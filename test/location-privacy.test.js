'use strict';
// Location privacy after the work is done: exact spots and routes only while a job or delivery is live,
// and a store that only sent a quote never sees the exact drop point.
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-locpriv-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.AUTO_APPROVE = '1';
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
const server = require('../server');
const store = require('../lib/store');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const HERE = { lat: 21.25141, lng: 81.62963 };
const NEAR = { lat: 21.2361, lng: 81.6337 };
const rough = (l) => ({ lat: Math.round(l.lat * 100) / 100, lng: Math.round(l.lng * 100) / 100 });

test('a finished job keeps only the rough area for the mechanic, and no positions or route', async () => {
  const cust = await signIn('9711120001', 'customer', 'Mohan');
  const mech = await signIn('9722220002', 'mechanic', 'Imran');
  await mech.api('/api/mechanic/status', { online: true, ...NEAR });
  const job = (await cust.api('/api/jobs', { problem: 'clutch slip', vehicle: 'Tata Ace', loc: HERE })).data;
  await mech.api(`/api/jobs/${job.id}/accept`, {});
  const live = (await mech.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([live.customerLoc.lat, live.customerLoc.lng], [HERE.lat, HERE.lng], 'exact while the mechanic is coming');
  await store.update('jobs', job.id, { status: 'completed' });
  const after = (await mech.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual({ lat: after.customerLoc.lat, lng: after.customerLoc.lng }, rough(HERE), 'rough area once it is over');
  assert.strictEqual(after.mechanicLoc, null);
  const mine = (await cust.api('/api/jobs/' + job.id)).data;
  assert.strictEqual(mine.mechanicLoc, null, 'the customer no longer sees where the mechanic is');
  assert.strictEqual(mine.trail, undefined, 'nor the route');
});

test('a store that only quoted sees the rough drop area; the rider loses the exact spot after delivery', async () => {
  const cust = await signIn('9711120002', 'customer', 'Ramesh');
  const shop = await signIn('9744440001', 'shop', 'Quote Only Parts');
  const rider = await signIn('9755550001', 'rider', 'Sandeep');
  const o = await store.add('orders', { id: 'GM-LP1', customerId: cust.user.id, part: 'clutch plate', qty: 1, status: 'quoting', deliveryLoc: HERE, quotes: [{ shopId: shop.user.id, status: 'pending' }], createdAt: new Date().toISOString() });
  const q = (await shop.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual({ lat: q.deliveryLoc.lat, lng: q.deliveryLoc.lng }, rough(HERE));
  assert.deepStrictEqual((await cust.api('/api/orders/' + o.id)).data.deliveryLoc, HERE, 'the customer sees their own spot');
  await store.update('orders', o.id, { status: 'out_for_delivery', riderId: rider.user.id, riderLoc: NEAR, quotes: [] });
  assert.deepStrictEqual((await rider.api('/api/orders/' + o.id)).data.deliveryLoc, HERE, 'exact while delivering');
  await store.update('orders', o.id, { status: 'delivered' });
  const done = (await rider.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual({ lat: done.deliveryLoc.lat, lng: done.deliveryLoc.lng }, rough(HERE), 'rough area after delivery');
  assert.strictEqual(done.riderLoc, undefined);
});
