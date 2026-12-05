'use strict';
// One cart, one owner: multi-line orders, branches of one owner topping each other up, the stock ledger.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-multistore-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '300';
process.env.MIN_ORDER_RS = '200'; process.env.DELIVERY_FEE_RS = '40'; process.env.FREE_DELIVERY_ABOVE_RS = '1000';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => server.close());

const call = (cookie) => async (p, body, headers = {}) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const X = 'CI-40-9751'; const Y = 'CI-28-5415'; const Z = 'CI-25-723';
let admin, owner, far, rider, cust, branch;
const cart = (items) => cust.api('/api/orders', { state: 'Chhattisgarh', items, vehicle: 'Tata 407', loc: RAIPUR });
const stockAt = async (who, storeId, code) => (await who.api('/api/shop/stock', undefined, { 'x-store': storeId })).data.find((r) => r.code === code);

test('setup: an owner with a Raipur store and a Bhilai branch, a far store of another owner', async () => {
  admin = await signIn('9000000001', 'customer', 'Admin');
  owner = await signIn('9844410001', 'shop', 'Sharma Auto'); far = await signIn('9844410002', 'shop', 'Bilaspur Parts');
  rider = await signIn('9855510001', 'rider', 'Rider'); cust = await signIn('9811110001', 'customer', 'Buyer');
  for (const p of [owner, far, rider]) await admin.api('/api/admin/users/' + p.user.id, { approved: true });
  await owner.api('/api/me', { loc: { lat: 21.26, lng: 81.64 }, radiusKm: 30 });
  await far.api('/api/me', { loc: { lat: 22.08, lng: 82.15 }, radiusKm: 150 }); // ~107 km away, but delivers to Raipur
  const b = await owner.api('/api/shop/stores', { name: 'Sharma Auto Bhilai', city: 'Bhilai', loc: { lat: 21.19, lng: 81.38 }, radiusKm: 10 });
  assert.strictEqual(b.status, 201); branch = b.data;
  assert.strictEqual(branch.ownerId, owner.user.id); assert.ok(branch.approved, 'approval comes from the owner');
  assert.deepStrictEqual((await owner.api('/api/shop/stores')).data.map((s) => s.id), [owner.user.id, branch.id]);
  await owner.api('/api/shop/stock', { rows: [{ code: X, qty: 5 }, { code: Y, qty: 0 }, { code: Z, qty: 0 }] });
  await owner.api('/api/shop/stock', { rows: [{ code: Y, qty: 5 }, { code: Z, qty: 0 }] }, { 'x-store': branch.id });
  await far.api('/api/shop/stock', { rows: [{ code: X, qty: 5 }, { code: Y, qty: 5 }, { code: Z, qty: 0 }] });
});

test('a store may only act for branches its account owns', async () => {
  assert.strictEqual((await far.api('/api/shop/stock', undefined, { 'x-store': branch.id })).status, 403);
  assert.strictEqual((await far.api('/api/shop/stores/' + branch.id, { name: 'Mine now' })).status, 404);
});

let o1;
test('a nearby store topped up by its sibling beats a far store that has everything', async () => {
  const r = await cart([{ catalogueCode: X, qty: 1 }, { catalogueCode: Y, qty: 1 }, { catalogueCode: X, qty: 1 }]);
  assert.strictEqual(r.status, 201); o1 = r.data;
  assert.deepStrictEqual(o1.lines.map((l) => [l.code, l.qty]), [[X, 2], [Y, 1]], 'duplicate lines are merged');
  assert.strictEqual(o1.offer.shop.id, owner.user.id);
  assert.strictEqual(o1.offer.transfers, undefined, 'the customer does not see the owner\'s transfers');
  assert.strictEqual(o1.deliveryFee, 0, 'delivery fee applies once to the whole cart');
  const seen = (await owner.api('/api/orders/' + o1.id)).data;
  assert.deepStrictEqual(seen.offer.transfers.map((t) => [t.code, t.from]), [[Y, branch.id]]);
});

test('accepting reserves every line where it sits; packing waits until transfers arrive', async () => {
  const a = await owner.api(`/api/orders/${o1.id}/offer`, { action: 'accept' });
  assert.strictEqual(a.data.status, 'placed'); assert.strictEqual(a.data.transferPending, true);
  assert.strictEqual((await stockAt(owner, owner.user.id, X)).qty, 3);
  assert.strictEqual((await stockAt(owner, branch.id, Y)).qty, 4, 'the transferred line comes out of the branch');
  const early = await owner.api(`/api/orders/${o1.id}/status`, { status: 'packed' });
  assert.strictEqual(early.status, 409); assert.strictEqual(early.data.error, 'transfers_pending');
  const wrong = await owner.api(`/api/orders/${o1.id}/transfers-arrived`, {}, { 'x-store': branch.id });
  assert.strictEqual(wrong.data.error, 'wrong_store', 'the sending branch cannot confirm for the delivering store');
  assert.strictEqual((await owner.api(`/api/orders/${o1.id}/transfers-arrived`, {})).data.transferPending, false);
  assert.strictEqual((await owner.api(`/api/orders/${o1.id}/status`, { status: 'packed' })).data.status, 'packed');
  const led = (await owner.api('/api/shop/ledger?code=' + Y, undefined, { 'x-store': branch.id })).data;
  assert.ok(led.some((e) => e.reason === 'transfer' && e.delta === -1 && e.orderId === o1.id));
});

test('a cart with several lines needs the line when returning', async () => {
  await owner.api(`/api/orders/${o1.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id });
  await rider.api(`/api/orders/${o1.id}/status`, await (async () => { const x = (await cust.api('/api/orders/' + o1.id)).data; if (x.due > 0) await rider.api('/api/payments/offline', { contextType: 'order', contextId: o1.id, amount: x.due, method: 'cash' }); return { status: 'delivered', code: x.deliveryCode }; })());
  const vague = await cust.api(`/api/orders/${o1.id}/return`, { reason: 'not_needed' });
  assert.strictEqual(vague.data.error, 'pick_line');
  const ok = await cust.api(`/api/orders/${o1.id}/return`, { reason: 'not_needed', code: Y });
  assert.ok(ok.status < 300, JSON.stringify(ok.data)); assert.strictEqual((ok.data.ret || ok.data).code, Y);
});

test('reservation is all or nothing: a short line puts the others back and the next store gets the offer', async () => {
  const o = (await cart([{ catalogueCode: X, qty: 1 }, { catalogueCode: Y, qty: 1 }])).data;
  assert.strictEqual(o.offer.shop.id, owner.user.id);
  await owner.api('/api/shop/stock', { rows: [{ code: Y, qty: 0 }] }, { 'x-store': branch.id }); // sold over the counter meanwhile
  assert.strictEqual((await owner.api(`/api/orders/${o.id}/offer`, { action: 'accept' })).data.reason, 'out_of_stock');
  assert.strictEqual((await stockAt(owner, owner.user.id, X)).qty, 3, 'the line already taken went back');
  const led = (await owner.api('/api/shop/ledger?code=' + X)).data;
  assert.ok(led.some((e) => e.reason === 'rollback' && e.delta === 1 && e.orderId === o.id));
  assert.strictEqual((await cust.api('/api/orders/' + o.id)).data.offer.shop.id, far.user.id);
  await cust.api(`/api/orders/${o.id}/status`, { status: 'cancelled' });
});

test('a cart nobody can serve whole names the problem lines', async () => {
  const r = await cart([{ catalogueCode: X, qty: 1 }, { catalogueCode: Z, qty: 50 }]);
  assert.strictEqual(r.status, 409); assert.strictEqual(r.data.error, 'cart_not_coverable');
  assert.deepStrictEqual(r.data.lines.map((l) => l.code), [Z]);
});
