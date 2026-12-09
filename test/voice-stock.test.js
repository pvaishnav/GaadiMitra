'use strict';
// Spoken/typed inventory: match (Hindi + English intents, codes, plurals), last (ledger + orders guard against double counting).
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-voice-stock-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '300';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data, type: r.headers.get('content-type') };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
let admin, wh, cust;
test('setup: an admin, an approved warehouse and a customer', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner');
  wh = await signIn('9844400001', 'shop', 'Raipur Warehouse');
  cust = await signIn('9811100601', 'customer', 'Buyer');
  await admin.api('/api/admin/users/' + wh.user.id, { approved: true });
  await admin.api('/api/admin/users/' + wh.user.id, { isWarehouse: true });
  await wh.api('/api/me', { loc: { lat: 21.28, lng: 81.67 }, radiusKm: 150 });
});

const match = (text) => wh.api('/api/shop/stock/match', { text });

test('match: english add with a quantity finds the part', async () => {
  const r = await match('add 5 brake pads');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.action, 'add');
  assert.strictEqual(r.data.qty, 5);
  assert.strictEqual(r.data.candidates[0].code, 'brake_pad');
  assert.strictEqual(r.data.candidates[0].source, 'kb');
});

test('match: hindi जोड़ो adds and कम करो removes, quantity picked up from anywhere', async () => {
  const add = await match('बैटरी 12 जोड़ो');
  assert.strictEqual(add.data.action, 'add');
  assert.strictEqual(add.data.qty, 12);
  assert.strictEqual(add.data.candidates[0].code, 'battery');
  const rm = await match('2 filters kam karo');
  assert.strictEqual(rm.data.action, 'remove');
  assert.strictEqual(rm.data.qty, 2, 'plural word stems to filter');
  const codes = rm.data.candidates.map((c) => c.code);
  assert.ok(codes.includes('oil_filter') && codes.includes('air_filter'), 'all filters are offered: ' + codes.join(','));
  const hindiRm = await match('ब्रेक पैड कम करो');
  assert.strictEqual(hindiRm.data.action, 'remove');
  assert.strictEqual(hindiRm.data.candidates[0].code, 'brake_pad');
});

test('match: set intent and a bare name default to a sane action', async () => {
  const set = await match('clutch plate total 40');
  assert.strictEqual(set.data.action, 'set');
  assert.strictEqual(set.data.qty, 40);
  assert.strictEqual(set.data.candidates[0].code, 'clutch_plate');
  const bare = await match('brake shoe');
  assert.strictEqual(bare.data.action, 'add', 'no verb at all defaults to add');
  assert.strictEqual(bare.data.qty, null, 'no number means no quantity');
});

test('match: a spoken catalogue code wins outright', async () => {
  const r = await match('ci 40 9751 add 2');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.candidates[0].code, 'CI-40-9751');
  assert.strictEqual(r.data.candidates[0].source, 'code');
  assert.strictEqual(r.data.qty, 2);
});

test('match: nothing recognised returns empty candidates, empty text is refused', async () => {
  const none = await match('zzzqqq xxxwww');
  assert.strictEqual(none.status, 200);
  assert.deepStrictEqual(none.data.candidates, []);
  const empty = await match('   ');
  assert.strictEqual(empty.status, 400);
  assert.strictEqual(empty.data.error, 'empty_text');
});

test('match: only a shop may use it', async () => {
  const r = await cust.api('/api/shop/stock/match', { text: 'battery add' });
  assert.strictEqual(r.status, 403);
});

test('last: counts and orders for a part come back, so a double count is visible', async () => {
  const set = await wh.api('/api/shop/stock', { rows: [{ code: 'brake_pad', qty: 20 }] });
  assert.deepStrictEqual(set.data, { saved: 1, rejected: [] });
  const last = await wh.api('/api/shop/stock/last?code=brake_pad');
  assert.strictEqual(last.status, 200);
  assert.strictEqual(last.data.current, 20);
  assert.strictEqual(last.data.ledger[0].reason, 'count');
  assert.strictEqual(last.data.ledger[0].delta, 20);
  assert.strictEqual(last.data.ledger[0].after, 20);

  // a customer order for the same part shows up under recent orders
  await wh.api('/api/shop/stock', { rows: [{ code: 'CI-28-5415', qty: 10 }] });
  const order = await cust.api('/api/orders', { state: 'Chhattisgarh', catalogueCode: 'CI-28-5415', qty: 2, vehicle: 'Tata 407', loc: RAIPUR });
  assert.strictEqual(order.status, 201);
  const accepted = await wh.api(`/api/orders/${order.data.id}/offer`, { action: 'accept' });
  assert.strictEqual(accepted.data.status, 'placed');
  const after = await wh.api('/api/shop/stock/last?code=CI-28-5415');
  assert.ok(after.data.orders.some((o) => o.id === order.data.id), 'the order is listed as recent activity');
  assert.strictEqual(after.data.current, 8, 'accepting reserved the two pieces');
  await cust.api(`/api/orders/${order.data.id}/status`, { status: 'cancelled' });
});

test('last: untracked parts have no current figure; unknown or missing codes are refused', async () => {
  const untrack = await wh.api('/api/shop/stock', { rows: [{ code: 'brake_pad', qty: null }] });
  assert.strictEqual(untrack.data.saved, 1);
  const last = await wh.api('/api/shop/stock/last?code=brake_pad');
  assert.strictEqual(last.data.current, null, 'not tracked anymore');
  assert.strictEqual(last.data.ledger[0].reason, 'untrack');
  const bad = await wh.api('/api/shop/stock/last?code=NOT-A-PART');
  assert.strictEqual(bad.status, 400);
  assert.strictEqual(bad.data.error, 'bad_code');
  const missing = await wh.api('/api/shop/stock/last');
  assert.strictEqual(missing.status, 400);
  assert.strictEqual(missing.data.error, 'bad_code');
});