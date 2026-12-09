'use strict';
// Riders work like a ride-hailing app: online riders near the store get the request, the first to accept wins,
// then go to the store, pick up and deliver with the customer's code.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-rider-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.MIN_ORDER_RS = '0'; process.env.DELIVERY_FEE_RS = '0';
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
delete process.env.AUTO_APPROVE;
delete process.env.RAZORPAY_KEY_ID;
const server = require('../server');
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
const CUSTOMER = { lat: 21.2514, lng: 81.6296 };
const NEAR = { lat: 21.2650, lng: 81.6400 };
const FAR = { lat: 22.0797, lng: 82.1409 };

let admin, cust, shop, r1, r2, r3, lastWinner, lastOrder;
async function packedOrder() {
  const o = (await cust.api('/api/orders', { state: 'Chhattisgarh', partId: 'air_filter', qty: 1, loc: CUSTOMER })).data;
  await shop.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  return (await shop.api(`/api/orders/${o.id}/status`, { status: 'packed' })).data;
}

test('setup: an approved store, a customer and three riders', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner');
  cust = await signIn('9811000001', 'customer', 'Kavita');
  shop = await signIn('9844000001', 'shop', 'Pandri Parts');
  r1 = await signIn('9855000001', 'rider', 'Arjun');
  r2 = await signIn('9855000002', 'rider', 'Pooja');
  r3 = await signIn('9855000003', 'rider', 'Far Rider');
  assert.strictEqual((await r1.api('/api/rider/status', { online: true, ...NEAR })).data.error, 'not_approved', 'riders need approval to go online');
  for (const p of [shop, r1, r2, r3]) await admin.api('/api/admin/users/' + p.user.id, { approved: true });
  await shop.api('/api/me', { loc: STORE, radiusKm: 20 });
  assert.strictEqual((await r1.api('/api/rider/status', { online: true, ...NEAR })).data.online, true);
  assert.strictEqual((await r2.api('/api/rider/status', { online: true, ...NEAR })).data.online, true);
  assert.strictEqual((await r3.api('/api/rider/status', { online: true, ...FAR })).data.online, true);
});

test('a packed order is offered to nearby online riders; the first to accept wins', async () => {
  const o = await packedOrder();
  assert.strictEqual(o.riderSearch.open, true, 'packing starts the rider search');
  const offers = (await r1.api('/api/rider/offers')).data;
  const mine = offers.find((x) => x.id === o.id);
  assert.ok(mine, 'a nearby rider sees it');
  assert.ok(mine.pay >= 30 && mine.pickup.name === 'Pandri Parts');
  assert.strictEqual(mine.drop.approx.lat, Math.round(CUSTOMER.lat * 100) / 100, 'only the rough drop area before accepting');
  assert.strictEqual(JSON.stringify(mine).includes('9811000001'), false, 'no customer phone in an offer');
  assert.deepStrictEqual((await r3.api('/api/rider/offers')).data, [], 'a rider 100 km away does not');
  const [a, b] = await Promise.all([r1.api(`/api/orders/${o.id}/rider-accept`, {}), r2.api(`/api/orders/${o.id}/rider-accept`, {})]);
  assert.deepStrictEqual([a.status, b.status].sort(), [200, 409], 'only one rider gets it');
  const winner = a.status === 200 ? r1 : r2; const loser = a.status === 200 ? r2 : r1;
  assert.strictEqual((await loser.api('/api/rider/offers')).data.some((x) => x.id === o.id), false);
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', self: true })).data.error, 'rider_assigned', 'the store waits for the rider');

  // heading to the store: directions and the store's phone, the customer has no code yet
  const going = (await winner.api(`/api/orders/${o.id}/location`, { lat: 21.2630, lng: 81.6380 })).data;
  assert.strictEqual(going.riderStage, 'to_store');
  assert.match(going.directions, new RegExp(`destination=${STORE.lat},${STORE.lng}`));
  assert.strictEqual(going.pickup.phone, '9844000001');
  assert.strictEqual((await cust.api('/api/orders/' + o.id)).data.deliveryCode, undefined);
  assert.strictEqual((await shop.api('/api/orders/' + o.id)).data.rider.phone, winner === r1 ? '9855000001' : '9855000002', 'the store can call the rider');
  assert.strictEqual((await winner.api(`/api/orders/${o.id}/status`, { status: 'at_store' })).data.riderStage, 'at_store');
  assert.strictEqual((await winner.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' })).data.error, 'bad_transition', 'the rider cannot mark pickup alone');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' })).data.status, 'out_for_delivery', 'the store hands the parts over');
  const picked = (await winner.api('/api/orders/' + o.id)).data;
  assert.strictEqual(picked.status, 'out_for_delivery');
  assert.match(picked.directions, new RegExp(`destination=${CUSTOMER.lat},${CUSTOMER.lng}`), 'now directions go to the customer');
  const code = (await cust.api('/api/orders/' + o.id)).data.deliveryCode;
  assert.match(code, /^\d{4}$/, 'the customer gets the code at pickup');
  assert.strictEqual((await winner.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).data.error, 'collect_payment');
  assert.strictEqual((await winner.api('/api/payments/offline', { contextType: 'order', contextId: o.id, amount: o.total, method: 'cash' })).status, 201);
  assert.strictEqual((await winner.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).data.status, 'delivered');
  const s = (await winner.api('/api/rider/summary')).data;
  assert.deepStrictEqual([s.today.trips, s.today.earned, s.cashHeld, s.balance], [1, picked.riderPay, o.total, picked.riderPay]);
  assert.strictEqual(s.recent[0].id, o.id);
  lastWinner = winner; lastOrder = o;
});

test('a rider can give a trip back before pickup; it goes to other riders, never back to them', async () => {
  const o = await packedOrder();
  assert.strictEqual((await r1.api(`/api/orders/${o.id}/rider-accept`, {})).status, 200);
  assert.strictEqual((await r1.api('/api/rider/offers')).data.length, 0, 'one trip at a time');
  const back = (await r1.api(`/api/orders/${o.id}/status`, { status: 'released' })).data;
  assert.deepStrictEqual([back.released, back.status], [true, 'packed']);
  assert.strictEqual((await r1.api('/api/orders/' + o.id)).status, 403, 'the rider no longer sees the order');
  assert.strictEqual((await shop.api('/api/orders/' + o.id)).data.rider, null);
  assert.strictEqual((await r1.api('/api/rider/offers')).data.some((x) => x.id === o.id), false);
  assert.strictEqual((await r2.api('/api/rider/offers')).data.some((x) => x.id === o.id), true);
  await r2.api(`/api/orders/${o.id}/rider-skip`, {});
  assert.strictEqual((await r2.api('/api/rider/offers')).data.some((x) => x.id === o.id), false, 'skipped requests disappear');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/find-rider`, {})).data.error, 'search_open', 'no restart while riders are being asked');
  assert.strictEqual((await r3.api(`/api/orders/${o.id}/rider-accept`, {})).data.error, 'too_far', 'an order id alone is not enough');
  const st = require('../lib/store'); const cur = await st.get('orders', o.id);
  await st.update('orders', o.id, { riderSearch: { ...cur.riderSearch, expiresAt: new Date(Date.now() - 1000).toISOString() } });
  assert.strictEqual((await r1.api('/api/rider/offers')).data.some((x) => x.id === o.id), false, 'an expired search is offered to nobody');
  const again = (await shop.api(`/api/orders/${o.id}/find-rider`, {})).data;
  assert.strictEqual(again.riderSearch.open, true);
  assert.strictEqual(again.ridersNearby, 0, 'riders who gave it back or skipped it are not asked again');
  await r2.api('/api/rider/status', { online: false });
  assert.strictEqual((await r2.api(`/api/orders/${o.id}/rider-accept`, {})).data.error, 'go_online');
  assert.deepStrictEqual((await r2.api('/api/rider/offers')).data, [], 'offline riders get nothing');
});

test('rider pay is withdrawn like a mechanic payout, but only after the store confirms the cash was handed over', async () => {
  const w = lastWinner; const due = lastOrder.total;
  const store = require('../lib/store');
  await store.update('users', w.user.id, { kyc: { status: 'verified', idType: 'driving_licence', idLast4: '1234' } });
  await store.add('wallet', { id: 'WL-R1', userId: w.user.id, kind: 'referral_verified', amount: 100, refId: 'r1', createdAt: new Date().toISOString() });
  const v = (await w.api('/api/rewards')).data;
  assert.strictEqual(v.payout.balance, v.riderEarnings.earned + 100);
  const blocked = (await w.api('/api/payouts/request', { amount: 100, upi: 'rider@okaxis' })).data;
  assert.deepStrictEqual([blocked.error, blocked.amount], ['hand_over_cash', due], 'no payout while holding the store\'s cash');
  assert.strictEqual((await admin.api('/api/admin/settlements/' + w.user.id, { amount: 50, reference: 'UTR 1' })).data.error, 'hand_over_cash', 'staff cannot pay it out either');
  const list = (await shop.api('/api/shop/rider-cash')).data;
  assert.deepStrictEqual(list.map((g) => [g.riderId, g.amount, g.count]), [[w.user.id, due, 1]]);
  assert.strictEqual((await w.api('/api/shop/rider-cash/' + w.user.id, { amount: due })).status, 403, 'the rider cannot confirm it themselves');
  assert.strictEqual((await shop.api('/api/shop/rider-cash/' + w.user.id, { amount: due + 1 })).data.error, 'amount_changed');
  assert.strictEqual((await shop.api('/api/shop/rider-cash/' + w.user.id, { amount: due })).data.amount, due);
  assert.deepStrictEqual((await shop.api('/api/shop/rider-cash')).data, []);
  assert.strictEqual((await w.api('/api/rider/summary')).data.cashHeld, 0);
  const bal = v.payout.balance;
  assert.strictEqual((await w.api('/api/payouts/request', { amount: bal, upi: 'rider@okaxis' })).status, 201);
  const row = (await admin.api('/api/admin/settlements')).data.find((x) => x.id === w.user.id);
  assert.deepStrictEqual([row.role, row.request.amount, row.earned], ['rider', bal, v.riderEarnings.earned], 'staff see rider requests with the rest');
  assert.strictEqual((await admin.api('/api/admin/settlements/' + w.user.id, { reference: 'UTR 77001' })).status, 201);
  assert.strictEqual((await w.api('/api/rider/summary')).data.balance, 0);
});

test('the store can drop a no-show rider; pickup happens at the counter; customer details and cash only after pickup', async () => {
  await r2.api('/api/rider/status', { online: true, ...NEAR });
  const o = await packedOrder();
  assert.strictEqual((await r2.api(`/api/orders/${o.id}/rider-accept`, {})).status, 200);
  const early = (await r2.api('/api/orders/' + o.id)).data;
  assert.strictEqual(early.customer.phone, undefined, 'no customer phone before pickup');
  assert.strictEqual(early.deliveryLoc.lat, Math.round(CUSTOMER.lat * 100) / 100, 'only the rough drop area before pickup');
  assert.strictEqual((await r2.api('/api/payments/offline', { contextType: 'order', contextId: o.id, amount: o.total, method: 'cash' })).data.error, 'collect_at_door');
  assert.strictEqual((await r2.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' })).data.error, 'bad_transition', 'the rider never marks pickup');
  assert.strictEqual((await cust.api(`/api/orders/${o.id}/status`, { status: 'at_store' })).status, 409, 'only the rider marks arrival');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: r1.user.id })).data.error, 'rider_assigned');
  const dropped = (await shop.api(`/api/orders/${o.id}/status`, { status: 'released' })).data;
  assert.deepStrictEqual([dropped.rider, dropped.riderSearch.open], [null, true], 'back to riders nearby');
  assert.strictEqual((await r2.api(`/api/orders/${o.id}/rider-accept`, {})).data.error, 'trip_taken', 'never back to the dropped rider');

  assert.strictEqual((await r1.api(`/api/orders/${o.id}/rider-accept`, {})).status, 200);
  const busy = await packedOrder();
  assert.strictEqual((await shop.api(`/api/orders/${busy.id}/status`, { status: 'out_for_delivery', riderId: r1.user.id })).data.error, 'rider_busy', 'one trip at a time, also by hand');
  // a customer moving the pin cannot inflate the rider's pay
  const pay0 = (await r1.api('/api/orders/' + o.id)).data.riderPay;
  await cust.api(`/api/orders/${o.id}/location`, { lat: 22.5, lng: 82.5 });
  assert.ok((await r1.api('/api/orders/' + o.id)).data.riderPay <= pay0 + 16, 'a moved pin adds at most 2 km of pay');
  await cust.api(`/api/orders/${o.id}/location`, CUSTOMER);
  await r1.api(`/api/orders/${o.id}/status`, { status: 'at_store' });
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'released' })).data.error, 'bad_transition', 'a rider at the counter cannot be dropped by the store');
  const pinned = (await r1.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual([pinned.km, pinned.riderKm], [null, undefined], 'no exact distances to the customer before pickup');
  await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' });
  const picked = (await r1.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual([picked.customer.phone, picked.deliveryLoc.lat], ['9811000001', CUSTOMER.lat], 'the exact spot and phone come with the parts');
  assert.strictEqual((await r1.api(`/api/orders/${o.id}/status`, { status: 'released' })).data.error, 'bad_transition', 'no giving it back after pickup');
  const paid = (await r1.api('/api/payments/offline', { contextType: 'order', contextId: o.id, amount: o.total, method: 'upi_direct' })).data;
  const code = (await cust.api('/api/orders/' + o.id)).data.deliveryCode;
  assert.strictEqual((await r1.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).data.status, 'delivered');

  // money a rider took by any offline method is the store's; a dispute does not make it disappear
  assert.strictEqual((await cust.api(`/api/payments/${paid.id}/dispute`, { note: 'paid less' })).status, 200);
  const held = (await r1.api('/api/rider/summary')).data.cashHeld;
  assert.ok(held >= o.total, 'disputed rider money still counts as held');
  const other = await signIn('9844000002', 'shop', 'Other Store');
  assert.strictEqual((await other.api('/api/shop/rider-cash/' + r1.user.id, { amount: held })).status, 404, 'another store cannot confirm it');
  assert.strictEqual((await admin.api('/api/admin/rider-cash/' + r1.user.id, { amount: held })).data.error, 'note_required');
  assert.strictEqual((await admin.api('/api/admin/rider-cash/' + r1.user.id, { amount: held, note: 'Store confirmed on phone' })).data.amount, held);
  assert.strictEqual((await r1.api('/api/rider/summary')).data.cashHeld, 0);
  const se = (await shop.api('/api/rewards')).data.shopEarnings;
  assert.ok(se.riderCost >= picked.riderPay, 'the store pays for trips by our riders');
});

test('staff can take a trip back after pickup; a rider with no recent position gets no offers', async () => {
  const o = await packedOrder();
  assert.strictEqual((await r2.api(`/api/orders/${o.id}/rider-accept`, {})).status, 200);
  await r2.api(`/api/orders/${o.id}/status`, { status: 'at_store' });
  await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' });
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'released' })).data.error, 'bad_transition', 'the store cannot pull it back after pickup');
  const back = (await admin.api(`/api/orders/${o.id}/status`, { status: 'released' })).data;
  assert.deepStrictEqual([back.status, back.rider, back.deliveryCode], ['packed', null, undefined], 'staff take it back and the code is cancelled');
  assert.strictEqual((await cust.api('/api/orders/' + o.id)).data.deliveryCode, undefined);
  const st = require('../lib/store');
  await st.update('users', r1.user.id, { locAt: new Date(Date.now() - 3600000).toISOString() });
  assert.deepStrictEqual((await r1.api('/api/rider/offers')).data, [], 'an hour-old position lists nothing');
  assert.strictEqual((await r1.api(`/api/orders/${o.id}/rider-accept`, {})).data.error, 'too_far', 'and cannot accept');
});

test('a rider who says "at the store" and vanishes can be dropped after a while; hand-assigned trips cannot be re-priced upward', async () => {
  const st = require('../lib/store');
  await st.update('users', r2.user.id, { locAt: new Date().toISOString() });
  const o = await packedOrder();
  assert.strictEqual((await r2.api(`/api/orders/${o.id}/rider-accept`, {})).status, 200);
  await r2.api(`/api/orders/${o.id}/status`, { status: 'at_store' });
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'released' })).data.error, 'bad_transition', 'not straight away');
  await st.update('orders', o.id, { riderAtStoreAt: new Date(Date.now() - 20 * 60000).toISOString() });
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'released' })).data.rider, null, 'after 15 minutes at the counter without collecting');

  const h = await packedOrder();
  const sent = (await shop.api(`/api/orders/${h.id}/status`, { status: 'out_for_delivery', riderId: r2.user.id })).data;
  assert.strictEqual(sent.status, 'out_for_delivery');
  const base = (await admin.api('/api/orders/' + h.id)).data.riderPay;
  for (const lat of [22.0, 22.5, 23.0, 23.5]) await cust.api(`/api/orders/${h.id}/location`, { lat, lng: 82.5 });
  assert.ok((await admin.api('/api/orders/' + h.id)).data.riderPay <= base + 16, 'repeated pin moves do not ratchet the pay');
});
