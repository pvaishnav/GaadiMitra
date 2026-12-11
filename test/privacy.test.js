'use strict';
// Erasing a person: personal data goes, records the law makes us keep stay (anonymised), and every erasure is logged.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-privacy-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.MIN_ORDER_RS = '0'; process.env.DELIVERY_FEE_RS = '0';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '100';
process.env.SELLER_GSTIN = '22AAAAA0000A1Z5';
delete process.env.AUTO_APPROVE; delete process.env.RAZORPAY_KEY_ID;
const server = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; r(); })));
test.after(() => server.close());

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let data; try { data = JSON.parse(text); } catch (e) { data = text; }
  return { status: r.status, data };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const STORE = { lat: 21.2614, lng: 81.6356 };
const HOME = { lat: 21.251437, lng: 81.629612 };

test('a customer deletes their account: personal data goes, the tax invoice and the money records stay', async () => {
  const admin = await signIn('9000000001', 'customer', 'Owner');
  const cust = await signIn('9811000009', 'customer', 'Kavita Sahu');
  const wh = await signIn('9844000009', 'shop', 'Raipur Warehouse');
  const rider = await signIn('9855000009', 'rider', 'Arjun');
  for (const p of [wh, rider]) await admin.api('/api/admin/users/' + p.user.id, { approved: true });
  await admin.api('/api/admin/users/' + wh.user.id, { isWarehouse: true });
  await wh.api('/api/me', { loc: STORE, radiusKm: 20 });
  await cust.api('/api/me', { gstin: '22BBBBB1111B1Z6', vehicles: [{ model: 'Tata Ace', reg: 'CG04 AB 1234' }] });

  const o = (await cust.api('/api/orders', { state: 'Chhattisgarh', partId: 'air_filter', qty: 1, loc: HOME })).data;
  await wh.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'packed' });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id });
  await rider.api('/api/payments/offline', { contextType: 'order', contextId: o.id, amount: o.total, method: 'cash' });
  const code = (await cust.api('/api/orders/' + o.id)).data.deliveryCode;
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).data.status, 'delivered');
  assert.ok((await store.get('orders', o.id)).invoice.no, 'the tax invoice is issued at delivery');
  await cust.api('/api/ratings', { contextType: 'order', contextId: o.id, toUserId: rider.user.id, stars: 4, comment: 'Called me on 9811000009, near my house' });

  const open = (await cust.api('/api/orders', { state: 'Chhattisgarh', partId: 'air_filter', qty: 1, loc: HOME })).data;
  assert.strictEqual((await cust.api('/api/me/delete', { confirm: 'DELETE' })).data.error, 'active_order', 'open work is finished first');
  await cust.api(`/api/orders/${open.id}/status`, { status: 'cancelled' });
  await cust.api('/api/me', { upi: 'kavita@okaxis' });
  await store.add('wa_outbox', { id: 'WA-T1', to: '9811000009', kind: 'dispatched', text: 'Your part is on the way', at: new Date().toISOString() });
  await store.add('wa_status', { id: 'wamid.x:sent', to: '919811000009', status: 'sent', at: new Date().toISOString() });
  await store.kvSet('wa:last:9811000009', { at: new Date().toISOString(), kind: 'text' });
  assert.strictEqual((await cust.api('/api/me/delete', { confirm: 'DELETE' })).data.deleted, true);
  assert.strictEqual(await store.get('wa_outbox', 'WA-T1'), null, 'WhatsApp messages to them go');
  assert.strictEqual(await store.get('wa_status', 'wamid.x:sent'), null);
  assert.strictEqual(await store.kvGet('wa:last:9811000009'), null);
  assert.strictEqual((await store.get('users', cust.user.id)).upi, null, 'their UPI ID goes');

  const u = await store.get('users', cust.user.id);
  assert.deepStrictEqual([u.name, u.phone, u.vehicles, u.gstin, u.deleted], ['Deleted user', null, [], null, true]);
  const kept = await store.get('orders', o.id);
  assert.deepStrictEqual(kept.deliveryLoc, { lat: 21.25, lng: 81.63 }, 'only the rough area stays');
  assert.strictEqual(kept.total, o.total, 'amounts stay');
  const rating = (await store.list('ratings', 50)).find((r) => r.contextId === o.id);
  assert.deepStrictEqual([rating.stars, rating.comment], [4, ''], 'stars stay, the comment goes');
  const inv = (await admin.api(`/api/orders/${o.id}/invoice`)).data;
  assert.match(inv, /Kavita Sahu/); assert.match(inv, /GSTIN: 22BBBBB1111B1Z6/, 'an issued tax invoice keeps what was printed on it');
  const again = await signIn('9811000009', 'customer', 'New Person');
  assert.notStrictEqual(again.user.id, cust.user.id, 'the number is free for a new account');
  assert.strictEqual((await admin.api('/api/admin/erasures')).data[0].userId, cust.user.id);
});

test('staff erase a person on request, with a reason; staff accounts and people mid-trip are refused', async () => {
  const admin = await signIn('9000000001', 'customer', 'Owner');
  const rider = await signIn('9855000009', 'rider', 'Arjun');
  await store.add('payouts', { id: 'PO-T1', userId: rider.user.id, role: 'rider', amount: 500, upi: 'arjun.netam@okaxis', status: 'paid', reference: 'UTR 1', createdAt: new Date().toISOString() });
  assert.strictEqual((await admin.api(`/api/admin/users/${rider.user.id}/erase`, {})).data.error, 'reason_required');
  assert.strictEqual((await admin.api(`/api/admin/users/${admin.user.id}/erase`, { reason: 'x' })).data.error, 'change_role_first');
  assert.strictEqual((await rider.api(`/api/admin/users/${rider.user.id}/erase`, { reason: 'x' })).status, 403);
  const done = (await admin.api(`/api/admin/users/${rider.user.id}/erase`, { reason: 'Request by email, 9 Dec' })).data;
  assert.strictEqual(done.erased, true);
  assert.strictEqual((await store.get('payouts', 'PO-T1')).upi, '****@okaxis', 'the payout record stays, the UPI ID is masked');
  assert.strictEqual((await store.get('payouts', 'PO-T1')).amount, 500);
  const log = (await admin.api('/api/admin/erasures')).data[0];
  assert.deepStrictEqual([log.userId, log.by, log.reason], [rider.user.id, admin.user.id, 'Request by email, 9 Dec']);
  assert.strictEqual(JSON.stringify(log).includes('okaxis'), false, 'the log holds no personal data');
});
