'use strict';
// Partner screens (2026-12 UX pass): store details on the owner, the rider's vehicle number,
// a store cancelling an accepted order with a reason, the ledger CSV for a date range, stock changes tied to
// the store they were previewed for, and the accountant ledger computed and paged on the server.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-partner-ux-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '300';
process.env.MIN_ORDER_RS = '200';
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
const X = 'CI-40-9751';
let admin, owner, rider, cust;

test('setup', async () => {
  admin = await signIn('9000000001', 'customer', 'Admin');
  owner = await signIn('9844420001', 'shop', 'Verma Spares'); rider = await signIn('9855520001', 'rider', 'Ravi Rider'); cust = await signIn('9811120001', 'customer', 'Buyer');
  for (const p of [owner, rider]) await admin.api('/api/admin/users/' + p.user.id, { approved: true });
  await owner.api('/api/me', { loc: { lat: 21.26, lng: 81.64 }, radiusKm: 30 });
  await owner.api('/api/shop/stock', { rows: [{ code: X, qty: 4 }] });
});

test('the owner keeps the main store address, city, GSTIN, state and UPI', async () => {
  const r = await owner.api('/api/me', { address: 'Shop 4, Station Road', city: 'Raipur', gstin: '22AAAAA0000A1Z5', state: 'Chhattisgarh', upi: 'verma@okaxis' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.address, 'Shop 4, Station Road'); assert.strictEqual(r.data.city, 'Raipur');
  assert.strictEqual(r.data.gstin, '22AAAAA0000A1Z5'); assert.strictEqual(r.data.state, 'Chhattisgarh'); assert.strictEqual(r.data.upi, 'verma@okaxis');
  const main = (await owner.api('/api/shop/stores')).data[0];
  assert.strictEqual(main.address, 'Shop 4, Station Road', 'the main store shows the owner\'s address');
  assert.strictEqual((await owner.api('/api/me', { state: 'Atlantis' })).data.error, 'bad_state');
  assert.strictEqual((await owner.api('/api/me', { city: 'X' })).data.error, 'city_required');
  assert.strictEqual((await cust.api('/api/me', { address: 'not for drivers' })).data.address, undefined, 'only stores carry a business address');
});

test('a rider sets a vehicle number; nonsense is refused', async () => {
  const ok = await rider.api('/api/me', { vehicleNo: 'cg04 rr 1234' });
  assert.strictEqual(ok.status, 200); assert.strictEqual(ok.data.vehicleNo, 'CG04 RR 1234');
  assert.strictEqual((await rider.api('/api/rider/summary')).data.vehicleNo, 'CG04 RR 1234');
  const bad = await rider.api('/api/me', { vehicleNo: 'hello!' });
  assert.strictEqual(bad.status, 400); assert.strictEqual(bad.data.error, 'bad_vehicle_no');
  assert.strictEqual((await rider.api('/api/me', { vehicleNo: '' })).data.vehicleNo, null, 'it can be cleared');
});

test('a store that cannot fulfil an accepted order cancels it with a reason; stock goes back', async () => {
  const o = await cust.api('/api/orders', { state: 'Chhattisgarh', items: [{ catalogueCode: X, qty: 1 }], vehicle: 'Tata 407', loc: RAIPUR });
  assert.strictEqual(o.status, 201);
  const a = await owner.api(`/api/orders/${o.data.id}/offer`, { action: 'accept' });
  assert.strictEqual(a.data.status, 'placed');
  assert.strictEqual((await owner.api('/api/shop/stock')).data.find((r) => r.code === X).qty, 3);
  const c = await owner.api(`/api/orders/${o.data.id}/status`, { status: 'cancelled', reason: 'Part damaged in the godown' });
  assert.strictEqual(c.status, 200); assert.strictEqual(c.data.status, 'cancelled');
  assert.strictEqual(c.data.cancelledBy, 'store'); assert.strictEqual(c.data.cancelReason, 'Part damaged in the godown');
  assert.strictEqual((await owner.api('/api/shop/stock')).data.find((r) => r.code === X).qty, 4, 'the reserved part is back in stock');
  assert.strictEqual((await cust.api('/api/orders/' + o.data.id)).data.cancelReason, 'Part damaged in the godown', 'the customer sees why');
});

test('staff see the customer\'s UPI ID on a return, to refund by hand', async () => {
  await cust.api('/api/me', { upi: 'buyer@okicici' });
  const o = await cust.api('/api/orders', { state: 'Chhattisgarh', items: [{ catalogueCode: X, qty: 1 }], vehicle: 'Tata 407', loc: RAIPUR });
  await owner.api(`/api/orders/${o.data.id}/offer`, { action: 'accept' });
  await owner.api(`/api/orders/${o.data.id}/status`, { status: 'packed' });
  assert.strictEqual((await owner.api(`/api/orders/${o.data.id}/status`, { status: 'out_for_delivery', self: true })).data.status, 'out_for_delivery');
  const due = (await owner.api('/api/orders/' + o.data.id)).data.due;
  await owner.api('/api/payments/offline', { contextType: 'order', contextId: o.data.id, amount: due, method: 'cash' });
  const code = (await cust.api('/api/orders/' + o.data.id)).data.deliveryCode;
  assert.strictEqual((await owner.api(`/api/orders/${o.data.id}/status`, { status: 'delivered', code })).data.status, 'delivered');
  assert.strictEqual((await cust.api(`/api/orders/${o.data.id}/return`, { reason: 'damaged', qty: 1 })).status, 201);
  const staff = (await admin.api('/api/returns')).data.find((r) => r.orderId === o.data.id);
  assert.strictEqual(staff.customerUpi, 'buyer@okicici');
  const shopSees = (await owner.api('/api/returns')).data.find((r) => r.orderId === o.data.id);
  assert.strictEqual(shopSees.customerUpi, undefined, 'the store does not get the customer\'s UPI ID');
});

test('the ledger CSV can be limited to a date range', async () => {
  const acct = await signIn('9866620001', 'customer', 'Accounts');
  await admin.api('/api/admin/users/' + acct.user.id, { role: 'accountant' });
  const acct2 = await signIn('9866620001', null, 'Accounts');
  const o = await cust.api('/api/orders', { state: 'Chhattisgarh', items: [{ catalogueCode: X, qty: 1 }], vehicle: 'Tata 407', loc: RAIPUR });
  await owner.api(`/api/orders/${o.data.id}/offer`, { action: 'accept' });
  const due = (await owner.api('/api/orders/' + o.data.id)).data.due;
  assert.strictEqual((await owner.api('/api/payments/offline', { contextType: 'order', contextId: o.data.id, amount: due, method: 'cash' })).status, 201);
  const today = new Date().toISOString().slice(0, 10);
  const all = await acct2.api('/api/payments.csv');
  assert.strictEqual(all.status, 200);
  const lines = (s) => String(s).trim().split('\n').length - 1;
  assert.ok(lines(all.data) >= 1);
  assert.strictEqual(lines((await acct2.api(`/api/payments.csv?from=${today}&to=${today}`)).data), lines(all.data));
  assert.strictEqual(lines((await acct2.api('/api/payments.csv?to=2000-01-01')).data), 0, 'nothing before 2000');
  assert.strictEqual(lines((await acct2.api('/api/payments.csv?from=not-a-date')).data), lines(all.data), 'a bad date is ignored');
});

test('stock: a preview made for one store never lands on another; add/remove are deltas; a moved count is sent back', async () => {
  const b = await owner.api('/api/shop/stores', { name: 'Verma Spares Telibandha', city: 'Raipur', loc: { lat: 21.24, lng: 81.66 }, radiusKm: 10 });
  assert.strictEqual(b.status, 201); const branch = b.data.id; const main = owner.user.id;
  const at = (id) => ({ 'x-store': id });
  const qty = async (id) => ((await owner.api('/api/shop/stock', undefined, at(id))).data.find((r) => r.code === X) || {}).qty;
  await owner.api('/api/shop/stock', { rows: [{ code: X, qty: 10 }] }, at(main));
  await owner.api('/api/shop/stock', { rows: [{ code: X, qty: 5 }] }, at(branch));
  const seen = (await owner.api('/api/shop/stock/last?code=' + X, undefined, at(main))).data;
  assert.deepStrictEqual([seen.current, seen.storeId], [10, main], 'the preview knows which store it counted');
  // previewed "10 + 2 = 12" at the main store, then switched to the branch before confirming
  const wrong = await owner.api('/api/shop/stock', { rows: [{ code: X, qty: 12, expected: 10 }], storeId: main }, at(branch));
  assert.strictEqual(wrong.status, 409); assert.strictEqual(wrong.data.error, 'stock_changed');
  assert.strictEqual(wrong.data.storeId, branch);
  assert.deepStrictEqual([await qty(main), await qty(branch)], [10, 5], 'neither store was written');
  // "add 2" lands on whatever the count is now
  assert.strictEqual((await owner.api('/api/shop/stock', { rows: [{ code: X, op: 'add', delta: 2 }], storeId: main }, at(main))).status, 200);
  assert.strictEqual(await qty(main), 12);
  // an absolute "set to" made from a count that has since moved is refused with the fresh count
  const stale = await owner.api('/api/shop/stock', { rows: [{ code: X, qty: 20, expected: 10 }], storeId: main }, at(main));
  assert.strictEqual(stale.status, 409); assert.deepStrictEqual(stale.data.current, { [X]: 12 });
  assert.strictEqual(await qty(main), 12);
  assert.strictEqual((await owner.api('/api/shop/stock', { rows: [{ code: X, qty: 20, expected: 12 }], storeId: main }, at(main))).status, 200);
  assert.strictEqual(await qty(main), 20);
  await owner.api('/api/shop/stock', { rows: [{ code: X, op: 'remove', delta: 500 }], storeId: branch }, at(branch));
  assert.strictEqual(await qty(branch), 0, 'remove never goes below zero');
  const led = (await owner.api('/api/shop/ledger?code=' + X, undefined, at(main))).data;
  assert.ok(led.some((e) => e.delta === 2 && e.after === 12), 'the delta is in the stock history');
});

test('ledger: totals and pages cover every payment (not the first 500); bulk reconcile says and touches exactly N', async () => {
  const store = require('../lib/store');
  const acct = await signIn('9866620009', 'customer', 'Ledger Clerk');
  await admin.api('/api/admin/users/' + acct.user.id, { role: 'accountant' });
  const clerk = await signIn('9866620009', null, 'Ledger Clerk');
  const t0 = Date.parse('2026-11-01T06:00:00Z');
  for (let i = 0; i < 620; i++) {
    await store.add('payments', { id: 'PAYT-' + i, contextType: 'order', contextId: 'GM-T' + i, payerId: cust.user.id, amount: 100 + (i % 7), method: i % 2 ? 'cash' : 'razorpay', status: i % 2 ? 'confirmed' : 'captured', reconciled: i % 5 === 0, createdAt: new Date(t0 + i * 3600000).toISOString() });
  }
  const all = (await store.list('payments', 100000)).filter((p) => p.status !== 'created');
  const open = all.filter((p) => ['captured', 'confirmed', 'recorded'].includes(p.status) && !p.reconciled);
  const first = await clerk.api('/api/admin/ledger?limit=200');
  assert.strictEqual(first.status, 200);
  assert.strictEqual(first.data.rows.length, 200); assert.ok(first.data.nextCursor);
  assert.strictEqual(first.data.totals.count, all.length, 'totals count every payment');
  assert.ok(first.data.totals.count > 500);
  assert.strictEqual(first.data.totals.unreconciledCount, open.length);
  assert.strictEqual(first.data.totals.unreconciledAmount, open.reduce((a, p) => a + p.amount, 0));
  // page to the end: every payment exactly once, newest first
  const ids = []; let cur = null; let prev = null;
  do {
    const pg = (await clerk.api('/api/admin/ledger?limit=150' + (cur ? '&cursor=' + encodeURIComponent(cur) : ''))).data;
    for (const p of pg.rows) { if (prev) assert.ok(String(prev.createdAt) >= String(p.createdAt)); prev = p; ids.push(p.id); }
    cur = pg.nextCursor;
  } while (cur);
  assert.strictEqual(ids.length, all.length); assert.strictEqual(new Set(ids).size, ids.length);
  // a filtered range: November, cash, not reconciled
  const want = all.filter((p) => p.method === 'cash' && String(p.createdAt).slice(0, 7) === '2026-11' && !p.reconciled && ['captured', 'confirmed', 'recorded'].includes(p.status));
  const f = (await clerk.api('/api/admin/ledger?from=2026-11-01&to=2026-11-30&method=cash&reconciled=0')).data;
  assert.strictEqual(f.totals.count, want.length); assert.strictEqual(f.totals.unreconciledCount, want.length);
  assert.strictEqual(f.totals.received, want.reduce((a, p) => a + p.amount, 0));
  // bulk reconcile: the count shown must still be true, or nothing is written
  const filter = { from: '2026-11-01', to: '2026-11-30', method: 'cash', reconciled: '0' };
  const off = await clerk.api('/api/admin/ledger/reconcile', { filter, expectedCount: want.length + 1 });
  assert.strictEqual(off.status, 409); assert.strictEqual(off.data.error, 'ledger_changed'); assert.strictEqual(off.data.count, want.length);
  const ok = await clerk.api('/api/admin/ledger/reconcile', { filter, expectedCount: want.length });
  assert.strictEqual(ok.data.reconciled, want.length);
  assert.strictEqual((await clerk.api('/api/admin/ledger?from=2026-11-01&to=2026-11-30&method=cash&reconciled=0')).data.totals.unreconciledCount, 0);
  assert.strictEqual((await cust.api('/api/admin/ledger')).status, 403, 'drivers cannot read the ledger');
});

test('Hindi names travel with known parts (stock, history, voice candidates); a cart says "first + N more" as data', async () => {
  await owner.api('/api/shop/stock', { rows: [{ code: 'clutch_plate', qty: 3 }] });
  const row = (await owner.api('/api/shop/stock')).data.find((x) => x.code === 'clutch_plate');
  assert.deepStrictEqual([row.name, row.nameHi], ['Clutch plate', 'क्लच प्लेट']);
  const led = (await owner.api('/api/shop/ledger?code=clutch_plate')).data[0];
  assert.strictEqual(led.nameHi, 'क्लच प्लेट');
  const m = (await owner.api('/api/shop/stock/match', { text: 'clutch plate 2 jodo' })).data;
  const cand = m.candidates.find((x) => x.code === 'clutch_plate');
  assert.ok(cand, 'the KB part is a candidate'); assert.strictEqual(cand.nameHi, 'क्लच प्लेट');
  const o = await cust.api('/api/orders', { state: 'Chhattisgarh', items: [{ catalogueCode: X, qty: 1 }, { partId: 'clutch_plate', qty: 1 }], vehicle: 'Tata 407', loc: RAIPUR });
  assert.strictEqual(o.status, 201);
  const ps = (await cust.api('/api/orders/' + o.data.id)).data.partSum;
  assert.strictEqual(ps.more, 1); assert.strictEqual(ps.first, o.data.lines[0].name); assert.ok(ps.firstId);
  await cust.api(`/api/orders/${o.data.id}/status`, { status: 'cancelled' });
});

test('push and WhatsApp texts name a return decision in words, in both languages', () => {
  const { TEXT } = require('../lib/push');
  for (const k of ['returnApproved', 'returnRejected']) {
    assert.ok(TEXT[k] && TEXT[k].hi && TEXT[k].en, k);
    assert.doesNotMatch(TEXT[k].hi.join(' '), /approved|rejected/i, 'no raw English status in Hindi');
  }
  assert.match(TEXT.returnApproved.hi[0], /मंज़ूर/); assert.match(TEXT.returnRejected.hi[0], /नामंज़ूर/);
});

test('a partner store issues its own sale document: a tax invoice with its GSTIN, a plain bill without one', async () => {
  const deliver = async () => {
    const o = await cust.api('/api/orders', { state: 'Chhattisgarh', items: [{ catalogueCode: X, qty: 1 }], vehicle: 'Tata 407', loc: RAIPUR });
    assert.strictEqual(o.status, 201);
    await owner.api(`/api/orders/${o.data.id}/offer`, { action: 'accept' });
    await owner.api(`/api/orders/${o.data.id}/status`, { status: 'packed' });
    await owner.api(`/api/orders/${o.data.id}/status`, { status: 'out_for_delivery', self: true });
    const due = (await owner.api('/api/orders/' + o.data.id)).data.due;
    if (due > 0) await owner.api('/api/payments/offline', { contextType: 'order', contextId: o.data.id, amount: due, method: 'cash' });
    const code = (await cust.api('/api/orders/' + o.data.id)).data.deliveryCode;
    assert.strictEqual((await owner.api(`/api/orders/${o.data.id}/status`, { status: 'delivered', code })).data.status, 'delivered');
    return o.data.id;
  };
  await owner.api('/api/me', { gstin: '22AAAAA0000A1Z5', state: 'Chhattisgarh' });
  const a = await deliver();
  const inv = await cust.api(`/api/orders/${a}/invoice`);
  assert.strictEqual(inv.status, 200, 'a partner store has an invoice now');
  assert.match(inv.data, /कर बीजक/); assert.match(inv.data, /Tax invoice/); assert.match(inv.data, /INV-\d+\/\d\d-\d\d\/\d{5}/);
  assert.match(inv.data, /GSTIN: 22AAAAA0000A1Z5/); assert.match(inv.data, /Verma Spares/); assert.match(inv.data, /CGST 9%/);
  assert.match((await owner.api('/api/orders/' + a)).data.invoiceNo, /^INV-/);
  await owner.api('/api/me', { gstin: '' });
  const b = await deliver();
  const bill = (await cust.api(`/api/orders/${b}/invoice`)).data;
  assert.match(bill, /बिल/); assert.match(bill, /Not registered for GST/); assert.match(bill, /BILL-\d+\/\d\d-\d\d\/00001/);
  assert.doesNotMatch(bill, /CGST|IGST|Tax invoice/, 'an unregistered seller charges no GST');
  assert.strictEqual((await cust.api(`/api/orders/${a}/invoice`)).data.match(/INV-\d+\/\d\d-\d\d\/\d{5}/)[0], inv.data.match(/INV-\d+\/\d\d-\d\d\/\d{5}/)[0], 'an issued invoice never changes');
  await owner.api('/api/me', { gstin: '22AAAAA0000A1Z5' });
});

test('a store sees its sales for today and this month over all its orders', async () => {
  const s = await owner.api('/api/shop/sales');
  assert.strictEqual(s.status, 200);
  const q = (await owner.api('/api/orders/queue')).data.filter((o) => (o.ownerId || o.shopId) === owner.user.id && ['placed', 'packed', 'out_for_delivery', 'delivered'].includes(o.status) && o.total);
  assert.strictEqual(s.data.month.orders, q.length);
  assert.strictEqual(s.data.month.amount, q.reduce((a, o) => a + o.total, 0));
  assert.ok(s.data.deliveredMonth >= 3); assert.ok(s.data.today.orders >= 1);
  assert.strictEqual((await cust.api('/api/shop/sales')).status, 403);
});

test('admin reads diagnosis feedback by symptom name in both languages, not by id', async () => {
  const KB = require('../lib/kb');
  const sym = KB.SYMPTOMS.find((s) => !s.alwaysDanger) || KB.SYMPTOMS[0];
  assert.strictEqual((await cust.api('/api/feedback', { helpful: false, symptom: sym.id })).status, 201);
  const r = await admin.api('/api/admin');
  const row = r.data.feedback.find((f) => f.symptom === sym.id);
  assert.ok(row && row.notHelpful >= 1);
  assert.deepStrictEqual(row.label, { hi: sym.hi, en: sym.en });
});

// ---- round 3: manual rider handoff, delivery problems after pickup, ledger export and bulk reconcile
const newOrder = async () => {
  const o = await cust.api('/api/orders', { state: 'Chhattisgarh', items: [{ catalogueCode: X, qty: 1 }], vehicle: 'Tata 407', loc: RAIPUR });
  assert.strictEqual(o.status, 201);
  assert.strictEqual((await owner.api(`/api/orders/${o.data.id}/offer`, { action: 'accept' })).data.status, 'placed');
  assert.strictEqual((await owner.api(`/api/orders/${o.data.id}/status`, { status: 'packed' })).data.status, 'packed');
  return o.data.id;
};
const qtyOf = async (code) => ((await owner.api('/api/shop/stock')).data.find((x) => x.code === code) || {}).qty;

test('a rider the store picks goes through the counter like an accepted offer: no code until the store hands over', async () => {
  await owner.api('/api/shop/stock', { rows: [{ code: X, op: 'add', delta: 10 }] });
  const id = await newOrder();
  const a = await owner.api(`/api/orders/${id}/status`, { status: 'rider_assigned', riderId: rider.user.id });
  assert.strictEqual(a.status, 200);
  assert.strictEqual(a.data.status, 'packed'); assert.strictEqual(a.data.riderStage, 'to_store'); assert.strictEqual(a.data.riderId, rider.user.id);
  assert.ok(!(await cust.api('/api/orders/' + id)).data.deliveryCode, 'no code while the rider is on the way to the store');
  // the store cannot hand over before the rider says they are at the counter
  assert.strictEqual((await owner.api(`/api/orders/${id}/status`, { status: 'out_for_delivery' })).data.error, 'rider_assigned');
  // the same rider cannot be given a second trip meanwhile
  const other = await newOrder();
  assert.strictEqual((await owner.api(`/api/orders/${other}/status`, { status: 'rider_assigned', riderId: rider.user.id })).data.error, 'rider_busy');
  assert.strictEqual((await owner.api(`/api/orders/${other}/status`, { status: 'rider_assigned', riderId: cust.user.id })).data.error, 'bad_rider');
  assert.strictEqual((await rider.api(`/api/orders/${id}/status`, { status: 'at_store' })).data.riderStage, 'at_store');
  const h = await owner.api(`/api/orders/${id}/status`, { status: 'out_for_delivery' });
  assert.strictEqual(h.data.status, 'out_for_delivery'); assert.strictEqual(h.data.handedOverBy, undefined, 'staff-only detail');
  assert.match(String((await cust.api('/api/orders/' + id)).data.deliveryCode), /^\d{4}$/, 'the code comes with the handover');
  assert.ok((await admin.api('/api/orders/' + id)).data.handedOverBy, 'recorded as a counter handover');
  // finish it so the rider is free again
  const due = (await rider.api('/api/orders/' + id)).data.due;
  if (due > 0) await rider.api('/api/payments/offline', { contextType: 'order', contextId: id, amount: due, method: 'cash' });
  assert.strictEqual((await rider.api(`/api/orders/${id}/status`, { status: 'delivered', code: (await cust.api('/api/orders/' + id)).data.deliveryCode })).data.status, 'delivered');
  // "Rider is here: hand over now" is its own explicit step, recorded as a handover by this store
  const now2 = await owner.api(`/api/orders/${other}/status`, { status: 'out_for_delivery', riderId: rider.user.id });
  assert.strictEqual(now2.data.status, 'out_for_delivery');
  const seen = (await admin.api('/api/orders/' + other)).data;
  assert.strictEqual(seen.handedOverBy, owner.user.id); assert.ok(seen.riderAtStoreAt && seen.pickedUpAt);
  await admin.api(`/api/orders/${other}/status`, { status: 'released' });
  await owner.api(`/api/orders/${other}/status`, { status: 'cancelled', reason: 'test over' });
});

test('after pickup a rider reports a delivery problem; the store tries again with a new code, or closes it when the parts are back', async () => {
  const before = await qtyOf(X);
  const id = await newOrder();
  await owner.api(`/api/orders/${id}/status`, { status: 'rider_assigned', riderId: rider.user.id });
  await rider.api(`/api/orders/${id}/status`, { status: 'at_store' });
  await owner.api(`/api/orders/${id}/status`, { status: 'out_for_delivery' });
  const due = (await rider.api('/api/orders/' + id)).data.due;
  assert.ok(due > 0);
  assert.strictEqual((await rider.api('/api/payments/offline', { contextType: 'order', contextId: id, amount: due, method: 'cash' })).status, 201);
  assert.strictEqual((await rider.api(`/api/orders/${id}/status`, { status: 'delivery_problem', reason: 'lost' })).data.error, 'bad_reason');
  assert.strictEqual((await cust.api(`/api/orders/${id}/status`, { status: 'delivery_problem', reason: 'refused' })).data.error, 'bad_transition', 'only whoever carries the parts');
  const r = await rider.api(`/api/orders/${id}/status`, { status: 'delivery_problem', reason: 'not_reachable', note: 'phone switched off' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.status, 'out_for_delivery');
  assert.deepStrictEqual([r.data.deliveryProblem.reason, r.data.deliveryProblem.cash, r.data.deliveryProblem.note], ['not_reachable', due, 'phone switched off']);
  assert.ok(r.data.returnDirections, 'the rider gets the way back to the store');
  assert.strictEqual((await rider.api(`/api/orders/${id}/status`, { status: 'delivery_problem', reason: 'refused' })).data.error, 'problem_open');
  // the customer reads why, not the rider's note or the cash; the store and staff read all of it
  const cv = (await cust.api('/api/orders/' + id)).data.deliveryProblem;
  assert.deepStrictEqual(Object.keys(cv).sort(), ['at', 'decided', 'reason']);
  assert.strictEqual((await owner.api('/api/orders/' + id)).data.deliveryProblem.note, 'phone switched off');
  assert.ok((await admin.api('/api/orders/queue')).data.find((o) => o.id === id).deliveryProblem.reason, 'staff see it in the order list');
  // try again: a fresh code, and the rider can report again later
  assert.strictEqual((await rider.api(`/api/orders/${id}/status`, { status: 'delivery_retry' })).data.error, 'bad_transition', 'the store or staff decide');
  const t = await owner.api(`/api/orders/${id}/status`, { status: 'delivery_retry' });
  assert.strictEqual(t.data.deliveryProblem.decided, 'retry');
  assert.match(String((await cust.api('/api/orders/' + id)).data.deliveryCode), /^\d{4}$/);
  assert.strictEqual((await owner.api(`/api/orders/${id}/status`, { status: 'returned_to_store', reason: 'x' })).data.error, 'bad_transition', 'nothing to close while the retry is on');
  assert.strictEqual((await rider.api(`/api/orders/${id}/status`, { status: 'delivery_problem', reason: 'refused' })).status, 200);
  // back at the counter: the order closes, the stock comes back, the money paid is owed back, the cash is still to hand in
  assert.strictEqual((await owner.api(`/api/orders/${id}/status`, { status: 'returned_to_store' })).data.error, 'reason_required');
  const back = await owner.api(`/api/orders/${id}/status`, { status: 'returned_to_store', reason: 'Delivery failed: the parts were turned down' });
  assert.strictEqual(back.data.status, 'cancelled'); assert.strictEqual(back.data.deliveryProblem.decided, 'returned'); assert.strictEqual(back.data.cancelledBy, 'store');
  assert.strictEqual(await qtyOf(X), before, 'stock is back');
  assert.strictEqual((await cust.api('/api/orders/' + id)).data.refundOwed, due, 'what the customer paid is owed back');
  const sum = (await rider.api('/api/rider/summary')).data;
  assert.ok(sum.cashByStore.some((x) => x.ownerId === owner.user.id && x.amount >= due), 'the cash is still the rider\'s to hand in');
  // the rider is free for the next trip
  const next = await newOrder();
  assert.strictEqual((await owner.api(`/api/orders/${next}/status`, { status: 'rider_assigned', riderId: rider.user.id })).status, 200);
  await owner.api(`/api/orders/${next}/status`, { status: 'cancelled', reason: 'test over' });
});

test('the ledger export holds exactly the filtered rows; "reconcile all" takes gateway payments unless one method is chosen', async () => {
  const store = require('../lib/store');
  await signIn('9866620019', 'customer', 'Books Clerk').then((a) => admin.api('/api/admin/users/' + a.user.id, { role: 'accountant' }));
  const clerk = await signIn('9866620019', null, 'Books Clerk');
  const t0 = Date.parse('2025-03-01T06:00:00Z'); const M = ['razorpay', 'cash', 'upi_direct'];
  for (let i = 0; i < 30; i++) await store.add('payments', { id: 'PAYR3-' + i, contextType: 'order', contextId: 'GM-R3' + i, payerId: cust.user.id, amount: 100 + i, method: M[i % 3], status: i === 29 ? 'created' : M[i % 3] === 'razorpay' ? 'captured' : 'confirmed', reconciled: false, createdAt: new Date(t0 + i * 3600000).toISOString() });
  const rows = (await store.list('payments', 100000)).filter((p) => String(p.id).startsWith('PAYR3-') && p.status !== 'created');
  const range = 'from=2025-03-01&to=2025-03-31';
  const csvOf = async (q) => { const r = await fetch(base + '/api/payments.csv?' + q, { headers: { cookie: clerk.cookie } }); return (await r.text()).trim().split('\n').slice(1); };
  clerk.cookie = (await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '9866620019', code: (await call()('/api/auth/otp', { phone: '9866620019' })).data.devCode }) })).headers.get('set-cookie').split(';')[0];
  const cash = await csvOf(range + '&method=cash&reconciled=0');
  const screen = (await clerk.api('/api/admin/ledger?' + range + '&method=cash&reconciled=0')).data.totals;
  assert.strictEqual(cash.length, screen.count, 'the export and the screen count the same rows');
  assert.strictEqual(cash.length, rows.filter((p) => p.method === 'cash').length);
  assert.ok(cash.every((l) => l.includes(',cash,')));
  assert.strictEqual((await csvOf(range)).length, rows.length, 'a created (never paid) row is not in the export, as on screen');
  // no method chosen: only gateway rows are in "reconcile all"; the rest are named
  const all = (await clerk.api('/api/admin/ledger?' + range + '&reconciled=0')).data.totals;
  const gw = rows.filter((p) => p.method === 'razorpay');
  assert.strictEqual(all.bulk.count, gw.length); assert.strictEqual(all.bulk.gatewayOnly, true);
  assert.strictEqual(all.bulk.amount, gw.reduce((a, p) => a + p.amount, 0));
  assert.strictEqual(all.bulkLeft.count, rows.length - gw.length); assert.deepStrictEqual(Object.keys(all.bulkLeft.byMethod).sort(), ['cash', 'upi_direct']);
  const filter = { from: '2025-03-01', to: '2025-03-31', reconciled: '0' };
  assert.strictEqual((await clerk.api('/api/admin/ledger/reconcile', { filter, expectedCount: all.unreconciledCount })).data.error, 'ledger_changed', 'the count shown is the gateway count');
  const done = await clerk.api('/api/admin/ledger/reconcile', { filter, expectedCount: gw.length });
  assert.strictEqual(done.data.reconciled, gw.length); assert.deepStrictEqual(Object.keys(done.data.byMethod), ['razorpay']);
  assert.strictEqual((await clerk.api('/api/admin/ledger?' + range + '&method=cash&reconciled=0')).data.totals.unreconciledCount, screen.count, 'cash untouched');
  // one method chosen: that method, with its count and total
  const c = (await clerk.api('/api/admin/ledger?' + range + '&method=cash&reconciled=0')).data.totals.bulk;
  assert.strictEqual(c.gatewayOnly, false); assert.strictEqual(c.count, screen.count); assert.strictEqual(c.byMethod.cash.count, screen.count);
  assert.strictEqual((await clerk.api('/api/admin/ledger/reconcile', { filter: { ...filter, method: 'cash' }, expectedCount: c.count })).data.reconciled, c.count);
  assert.strictEqual((await clerk.api('/api/admin/ledger?' + range + '&reconciled=0')).data.totals.unreconciledCount, rows.filter((p) => p.method === 'upi_direct').length);
});

test('stock by voice or text: Hindi digits and number words count, a part\'s name and specs never do', async () => {
  const say = async (text) => (await owner.api('/api/shop/stock/match', { text })).data;
  const codes = (r) => r.candidates.map((x) => x.code);
  let r = await say('बैटरी बारह जोड़ो');
  assert.strictEqual(r.qty, 12); assert.strictEqual(r.action, 'add'); assert.ok(codes(r).includes('battery'), 'बैटरी finds the battery');
  r = await say('बैटरी १२ जोड़ो');
  assert.strictEqual(r.qty, 12, 'Devanagari digits');
  r = await say('दो फ़िल्टर कम करो');
  assert.strictEqual(r.qty, 2); assert.strictEqual(r.action, 'remove');
  assert.ok(codes(r).some((c) => /_filter$/.test(c)), 'फ़िल्टर with a nuqta still finds the KB filters');
  r = await say('इंजन ऑयल 15W40 2 जोड़ो');
  assert.strictEqual(r.qty, 2, 'the grade 15W40 is not a count'); assert.strictEqual(r.candidates[0].code, 'engine_oil');
  r = await say('बैटरी 12V 4 जोड़ो');
  assert.strictEqual(r.qty, 4, '12V is a spec');
  // "kar do" / "de do" is a verb, not two; nothing said means no count (the screen then asks)
  assert.strictEqual((await say('बैटरी 3 कम कर दो')).qty, 3);
  assert.strictEqual((await say('बैटरी कम कर दो')).qty, null);
  assert.strictEqual((await say('add 5 air filters')).qty, 5);
  assert.strictEqual((await say('20L engine oil 6 add')).qty, 6);
});

test('a mechanic reads back the work and reminders they logged by voice; nobody else sees them', async () => {
  const m = await signIn('9833320041', 'mechanic', 'Log Mechanic'); const other = await signIn('9833320042', 'mechanic', 'Other Mechanic');
  const sv = await m.api('/api/service-log', { owner: 'Ramesh', vehicle: 'Tata Ace', work: 'clutch plate badli', workI18n: { hi: 'क्लच प्लेट बदली', en: 'Replaced clutch plate' }, amount: 1800 });
  assert.strictEqual(sv.status, 201);
  assert.strictEqual((await m.api('/api/reminders', { jobId: sv.data.id, months: 3 })).status, 201);
  const log = (await m.api('/api/service-log')).data;
  assert.strictEqual(log[0].id, sv.data.id); assert.deepStrictEqual(log[0].workI18n, { hi: 'क्लच प्लेट बदली', en: 'Replaced clutch plate' }); assert.strictEqual(log[0].amount, 1800);
  const rem = (await m.api('/api/reminders')).data;
  assert.strictEqual(rem.length, 1); assert.strictEqual(rem[0].owner, 'Ramesh'); assert.strictEqual(rem[0].overdue, false);
  assert.deepStrictEqual((await other.api('/api/service-log')).data, []); assert.deepStrictEqual((await other.api('/api/reminders')).data, []);
  assert.strictEqual((await other.api(`/api/reminders/${rem[0].id}/done`, {})).status, 404, 'only the mechanic who set it');
  assert.strictEqual((await cust.api('/api/service-log')).status, 403);
  assert.strictEqual((await m.api(`/api/reminders/${rem[0].id}/done`, {})).status, 200);
  assert.deepStrictEqual((await m.api('/api/reminders')).data, [], 'done leaves the mechanic\'s list');
});
