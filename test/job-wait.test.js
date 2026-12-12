'use strict';
// A customer waiting for a mechanic: how far the request went, sending it further once, the nearest
// mechanic to phone after a long wait, and the mechanic's bill that starts from the likely cause.
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-jobwait-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.AUTO_APPROVE = '1';
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
process.env.ACCOUNTANT_PHONES = '9799999999';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key'; process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
const server = require('../server');
const store = require('../lib/store');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => server.close());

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
const HERE = { lat: 21.2514, lng: 81.6296 };
const NEAR = { lat: 21.2361, lng: 81.6337 }; // about 1.7 km
const MID = { lat: 21.3900, lng: 81.6296 }; // about 15 km: past a 10 km radius, inside the 25 km wide reach

test('the customer sees how far the request went, can send it further once, and after a wait gets a number to call', async () => {
  const cust = await signIn('9711111111', 'customer', 'Mohan');
  const near = await signIn('9722222222', 'mechanic', 'Imran');
  const mid = await signIn('9733333333', 'mechanic', 'Rakesh');
  // new mechanics default to a 100 km reach; these two have set 10 km, so "send it further" has something to widen
  for (const m of [near, mid]) await store.update('users', m.user.id, { radiusKm: 10 });
  assert.strictEqual((await near.api('/api/mechanic/status', { online: true, ...NEAR })).data.online, true);
  assert.strictEqual((await mid.api('/api/mechanic/status', { online: true, ...MID })).data.online, true);

  const r = await cust.api('/api/jobs', { problem: 'clutch slip', vehicle: 'Tata Ace', loc: HERE });
  assert.strictEqual(r.status, 201);
  const job = r.data;
  assert.deepStrictEqual(job.reach, { n: 1, km: 2 }, 'one mechanic within his radius, the farthest about 1.7 km away');
  assert.strictEqual(job.nearest, undefined, 'no phone number before the wait is long');
  assert.strictEqual((await near.api('/api/jobs/' + job.id)).data.reach, undefined, 'only the customer sees the reach');
  assert.ok(!(await mid.api('/api/jobs/nearby')).data.some((j) => j.id === job.id), 'outside the far mechanic\'s radius');

  assert.strictEqual((await near.api(`/api/jobs/${job.id}/widen`, {})).status, 404, 'only the customer widens');
  const wide = await cust.api(`/api/jobs/${job.id}/widen`, {});
  assert.strictEqual(wide.status, 200);
  assert.strictEqual(wide.data.wide, true);
  assert.deepStrictEqual(wide.data.reach, { n: 2, km: 25 });
  assert.ok((await mid.api('/api/jobs/nearby')).data.some((j) => j.id === job.id), 'the far mechanic now sees it');

  await store.update('jobs', job.id, { createdAt: new Date(Date.now() - 4 * 60000).toISOString() });
  delete process.env.SHARE_NEAREST_PHONE;
  assert.strictEqual((await cust.api('/api/jobs/' + job.id)).data.nearest, null, 'by default a mechanic\'s number is shared only once he accepts');
  process.env.SHARE_NEAREST_PHONE = '1'; // the owner opted in: a driver nobody answered may phone the nearest mechanic
  const later = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([later.nearest.name, later.nearest.phone, later.nearest.online], ['Imran', '9722222222', true]);
  assert.ok(later.nearest.km > 1 && later.nearest.km < 3);
  assert.strictEqual((await near.api('/api/jobs/' + job.id)).data.nearest, undefined);

  // the mechanic's bill starts from the likely cause; the customer never sees it
  assert.strictEqual((await near.api(`/api/jobs/${job.id}/accept`, {})).status, 200);
  assert.strictEqual((await cust.api('/api/jobs/' + job.id)).data.nearest, undefined, 'taken: nothing to phone');
  await near.api(`/api/jobs/${job.id}/status`, { status: 'en_route' });
  assert.strictEqual((await near.api('/api/jobs/' + job.id)).data.billHint, undefined, 'not before arriving');
  await near.api(`/api/jobs/${job.id}/status`, { status: 'arrived' });
  const hint = (await near.api('/api/jobs/' + job.id)).data.billHint;
  assert.strictEqual(hint.items[0].label, 'Clutch plate');
  assert.strictEqual(hint.items[0].hi, 'क्लच प्लेट');
  assert.ok(hint.items[0].price > 0 && hint.labour > 0);
  assert.strictEqual((await cust.api('/api/jobs/' + job.id)).data.billHint, undefined);
  await near.api(`/api/jobs/${job.id}/bill`, { items: [{ label: 'Clutch plate', qty: 1, price: 1850 }], labour: 1350 });
  assert.strictEqual((await near.api('/api/jobs/' + job.id)).data.billHint, undefined, 'gone once billed');
});

test('an empty-looking problem still needs words; a short default is accepted', async () => {
  const cust = await signIn('9744444444', 'customer', 'Ramesh');
  assert.strictEqual((await cust.api('/api/jobs', { problem: '', loc: HERE })).data.error, 'problem_required');
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'गाड़ी रुकी है / Vehicle stopped', loc: HERE })).status, 201);
});

test('a mechanic asking for help does not see himself among the nearby mechanics', async () => {
  const m = await signIn('9755555555', 'mechanic', 'Self Check');
  await m.api('/api/mechanic/status', { online: true, ...NEAR });
  const near = await m.api(`/api/mechanics/nearby?lat=${HERE.lat}&lng=${HERE.lng}`);
  assert.ok(!near.data.mechanics.some((x) => x.id === m.user.id));
});

test('a request nobody takes ends after the 3-hour window and no longer blocks a new one', async () => {
  const cust = await signIn('9766666666', 'customer', 'Suresh');
  const job = (await cust.api('/api/jobs', { problem: 'tyre puncture', loc: HERE })).data;
  await store.update('jobs', job.id, { createdAt: new Date(Date.now() - 3.2 * 3600000).toISOString() });
  const v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.expired], ['cancelled', true]);
  assert.ok(v.nearest && v.nearest.phone, 'whom to phone instead');
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'tyre puncture', loc: HERE })).status, 201, 'a new request goes through');
});

test('after arrival the customer cancels with a reason; during the work they report a problem for staff', async () => {
  const cust = await signIn('9777777777', 'customer', 'Gopal');
  const mech = await signIn('9788888888', 'mechanic', 'Salim');
  await mech.api('/api/mechanic/status', { online: true, ...NEAR });
  let job = (await cust.api('/api/jobs', { problem: 'battery dead', loc: HERE })).data;
  await mech.api(`/api/jobs/${job.id}/accept`, {});
  await mech.api(`/api/jobs/${job.id}/status`, { status: 'en_route' });
  await mech.api(`/api/jobs/${job.id}/status`, { status: 'arrived' });
  assert.strictEqual((await cust.api(`/api/jobs/${job.id}/status`, { status: 'cancelled' })).data.error, 'reason_required');
  const c = await cust.api(`/api/jobs/${job.id}/status`, { status: 'cancelled', reason: 'He asked for too much' });
  assert.deepStrictEqual([c.data.status, c.data.issue.reason], ['cancelled', 'He asked for too much']);

  job = (await cust.api('/api/jobs', { problem: 'battery dead', loc: HERE })).data;
  await mech.api(`/api/jobs/${job.id}/accept`, {});
  for (const s of ['en_route', 'arrived', 'working']) await mech.api(`/api/jobs/${job.id}/status`, { status: s });
  assert.strictEqual((await cust.api(`/api/jobs/${job.id}/status`, { status: 'cancelled', reason: 'x' })).data.error, 'bad_transition', 'work started: no cancel');
  const i = await cust.api(`/api/jobs/${job.id}/status`, { status: 'issue', reason: 'Work is taking too long' });
  assert.deepStrictEqual([i.data.status, i.data.issue.stage], ['working', 'working']);
  assert.strictEqual((await cust.api(`/api/jobs/${job.id}/status`, { status: 'issue', reason: 'again' })).data.error, 'issue_open');
  assert.strictEqual((await mech.api('/api/jobs/' + job.id)).data.issue.reason, 'Work is taking too long', 'the mechanic sees it too');

  // a recorded cash entry waits for the customer; a dispute needs a reason and keeps the job unpaid until staff decide
  await mech.api(`/api/jobs/${job.id}/bill`, { items: [], labour: 500 });
  const cash = await mech.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 500, method: 'cash' });
  let v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.payState, v.paidAmount, v.pendingAmount, v.due], ['billed', 'confirming', 0, 500, 0], 'recorded, not yet paid');
  assert.strictEqual((await cust.api('/api/ratings', { contextType: 'job', contextId: job.id, toUserId: mech.user.id, stars: 5 })).data.error, 'not_finished', 'no rating before the repair is finished');
  assert.strictEqual((await cust.api(`/api/payments/${cash.data.id}/dispute`, {})).data.error, 'reason_required');
  await cust.api(`/api/payments/${cash.data.id}/dispute`, { note: 'I paid 300' });
  v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.disputed, v.payState], ['billed', true, 'disputed']);
  const acc = await signIn('9799999999', 'customer', 'Meera');
  await acc.api(`/api/payments/${cash.data.id}/resolve`, { valid: true, note: 'checked by phone' });
  v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.disputed, v.due], ['completed', false, 0]);
  assert.strictEqual((await acc.api(`/api/payments/${cash.data.id}/resolve`, { valid: false })).data.status, 'confirmed', 'deciding twice changes nothing');
});

test('money: a customer\'s own UPI needs a real UTR and the mechanic\'s confirmation; one dispute among two keeps the job disputed; repeats count once', async () => {
  const cust = await signIn('9712340001', 'customer', 'Hari');
  const mech = await signIn('9712340002', 'mechanic', 'Javed');
  await mech.api('/api/mechanic/status', { online: true, ...NEAR });
  const job = (await cust.api('/api/jobs', { problem: 'clutch slip', loc: HERE })).data;
  await mech.api(`/api/jobs/${job.id}/accept`, {});
  for (const s of ['en_route', 'arrived', 'working']) await mech.api(`/api/jobs/${job.id}/status`, { status: s });
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/bill`, { items: Array.from({ length: 21 }, (_, i) => ({ label: 'Part ' + i, qty: 1, price: 10 })), labour: 0 })).data.error, 'too_many_items', 'never cut a bill silently');
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/bill`, { items: [{ label: 'Plate', qty: 1, price: 1500.5 }], labour: 0 })).data.error, 'bad_item', 'whole rupees only');
  await mech.api(`/api/jobs/${job.id}/bill`, { items: [{ label: 'Plate', qty: 1, price: 1500 }], labour: 500 });
  // the customer's word: a short or missing UTR is refused; a real one waits for the mechanic
  assert.strictEqual((await cust.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 1000, method: 'upi_direct', reference: '12' })).data.error, 'bad_utr');
  const claim = await cust.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 1000, method: 'upi_direct', reference: '412345678901', requestId: 'r-1' });
  assert.strictEqual(claim.data.status, 'claimed');
  const again = await cust.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 1000, method: 'upi_direct', reference: '412345678901', requestId: 'r-1' });
  assert.strictEqual(again.data.id, claim.data.id, 'a repeated tap returns the same payment');
  assert.ok((await mech.api('/api/payments')).data.some((p) => p.id === claim.data.id && p.status === 'claimed'), 'the mechanic sees the UPI the customer reported');
  let v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.paidAmount, v.claimedAmount, v.due], [0, 1000, 1000], 'not counted until the mechanic confirms');
  assert.strictEqual((await mech.api(`/api/payments/${claim.data.id}/not_received`, {})).data.error, 'reason_required');
  // the mechanic records cash for the rest; both are on their way, the job is not finished
  const cash = await mech.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 1000, method: 'cash', requestId: 'm-1' });
  assert.strictEqual((await mech.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 1000, method: 'cash', requestId: 'm-1' })).data.id, cash.data.id);
  v = (await mech.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.due], ['billed', 0]);
  // the mechanic says the UPI never came; the customer confirms the cash: still disputed, not finished
  await mech.api(`/api/payments/${claim.data.id}/not_received`, { note: 'Nothing in my account' });
  await cust.api(`/api/payments/${cash.data.id}/confirm`, {});
  v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.disputed, v.paidAmount], ['billed', true, 1000]);
  // concurrent confirmations of the same payment count once
  const acc = await signIn('9799999999', 'customer', 'Meera');
  await Promise.all([acc.api(`/api/payments/${claim.data.id}/resolve`, { valid: true }), acc.api(`/api/payments/${claim.data.id}/resolve`, { valid: true })]);
  v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.paidAmount, v.disputed], ['completed', 2000, false]);
  // the UTR cannot be used again
  const job2 = (await cust.api('/api/jobs', { problem: 'brake noise', loc: HERE })).data;
  assert.ok(job2.id);
  const store = require('../lib/store');
  await store.update('jobs', job2.id, { status: 'billed', mechanicId: mech.user.id, bill: { items: [], labour: 700, total: 700 } });
  assert.strictEqual((await cust.api('/api/payments/offline', { contextType: 'job', contextId: job2.id, amount: 700, method: 'upi_direct', reference: '412345678901' })).data.error, 'utr_used');
  // staff cancel a billed job: what was due is written off; nothing can be paid on it afterwards
  const admin = await signIn('9799999998', 'customer', 'Owner');
  await store.update('users', admin.user.id, { role: 'admin' });
  assert.strictEqual((await cust.api(`/api/jobs/${job2.id}/status`, { status: 'cancelled', reason: 'x' })).data.error, 'bad_transition', 'the customer cannot cancel a bill');
  const cx = await admin.api(`/api/jobs/${job2.id}/status`, { status: 'cancelled', reason: 'customer left, agreed' });
  assert.deepStrictEqual([cx.data.status, cx.data.due, cx.data.writeOff.amount], ['cancelled', 0, 700]);
  assert.strictEqual((await mech.api('/api/payments/offline', { contextType: 'job', contextId: job2.id, amount: 700, method: 'cash' })).data.error, 'job_closed');
});

test('a cash entry nobody disputes counts by itself after the window', async () => {
  const cust = await signIn('9712340011', 'customer', 'Lata');
  const mech = await signIn('9712340012', 'mechanic', 'Rafiq');
  await mech.api('/api/mechanic/status', { online: true, ...NEAR });
  const job = (await cust.api('/api/jobs', { problem: 'horn', loc: HERE })).data;
  await mech.api(`/api/jobs/${job.id}/accept`, {});
  for (const s of ['en_route', 'arrived', 'working']) await mech.api(`/api/jobs/${job.id}/status`, { status: s });
  await mech.api(`/api/jobs/${job.id}/bill`, { items: [], labour: 300 });
  const cash = (await mech.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 300, method: 'cash' })).data;
  const store = require('../lib/store');
  const past = new Date(Date.now() - 60000).toISOString();
  await store.update('payments', cash.id, { disputeUntil: past }); await store.update('jobs', job.id, { pendingUntil: past });
  const v = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([v.status, v.paidAmount], ['completed', 300]);
});

test('an expired request cannot be taken from a stale page or widened', async () => {
  const cust = await signIn('9712340021', 'customer', 'Om');
  const mech = await signIn('9712340022', 'mechanic', 'Zaid');
  await mech.api('/api/mechanic/status', { online: true, ...NEAR });
  const job = (await cust.api('/api/jobs', { problem: 'tyre', loc: HERE })).data;
  await store0().update('jobs', job.id, { createdAt: new Date(Date.now() - 4 * 3600000).toISOString() });
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/accept`, {})).data.error, 'job_expired');
  assert.strictEqual((await cust.api(`/api/jobs/${job.id}/widen`, {})).data.error, 'job_expired');
});
const store0 = () => require('../lib/store');

test('a parts order cannot be paid online before a store has taken it', async () => {
  const cust = await signIn('9711112222', 'customer', 'Asha');
  const o = await store.add('orders', { id: 'GM-T1', customerId: cust.user.id, status: 'awaiting_store', part: 'Clutch plate', qty: 1, total: 1900, paidAmount: 0, createdAt: new Date().toISOString() });
  assert.strictEqual((await cust.api('/api/payments/razorpay/order', { contextType: 'order', contextId: o.id })).data.error, 'not_ready');
  await store.update('orders', o.id, { status: 'no_store', paidAmount: 1900 });
  assert.strictEqual((await cust.api('/api/orders/' + o.id)).data.refundOwed, 1900, 'paid but no store: the money is owed back');
});

test('the order sheet can open on one catalogue part by its code, and the config says the order money rules', async () => {
  const one = await call()('/api/catalogue?code=CI-41-346');
  assert.strictEqual(one.status, 200);
  assert.strictEqual(one.data.parts.length, 1);
  assert.strictEqual(one.data.parts[0].code, 'CI-41-346');
  assert.deepStrictEqual((await call()('/api/catalogue?code=NOPE')).data.parts, []);
  const cfg = (await call()('/api/config')).data;
  assert.deepStrictEqual(Object.keys(cfg.orderRules).sort(), ['deliveryFee', 'freeAbove', 'minOrder']);
});

test('a late online capture on a cancelled order still counts and shows as owed back; the webhook twice counts once', async () => {
  const crypto = require('node:crypto');
  process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_late';
  const cust = await signIn('9712340031', 'customer', 'Gita');
  const store = require('../lib/store');
  const o = await store.add('orders', { id: 'GM-LATE', customerId: cust.user.id, status: 'cancelled', part: 'Clutch plate', qty: 1, total: 1900, paidAmount: 0, createdAt: new Date().toISOString() });
  await store.add('payments', { id: 'PAY-LATE', contextType: 'order', contextId: o.id, payerId: cust.user.id, amount: 1900, method: 'razorpay', status: 'created', razorpayOrderId: 'order_LATE', createdAt: new Date().toISOString() });
  await store.kvSet('rzp:order_LATE', 'PAY-LATE');
  const event = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_LATE', order_id: 'order_LATE', amount: 190000, method: 'upi' } } } });
  const sig = crypto.createHmac('sha256', 'whsec_late').update(event).digest('hex');
  const hook = () => fetch(base + '/api/payments/razorpay/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': sig }, body: event });
  await Promise.all([hook(), hook()]);
  const v = (await cust.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual([v.paidAmount, v.refundOwed, v.due], [1900, 1900, 0]);
});

test('no GPS: a request goes out with a landmark, reaches on-duty mechanics without a radius, and shows no distance', async () => {
  const cust = await signIn('9712340041', 'customer', 'Bhola');
  const far = await signIn('9712340042', 'mechanic', 'Far Away Garage');
  await far.api('/api/mechanic/status', { online: true, lat: 21.60, lng: 81.90 }); // ~45 km: outside any radius
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'tyre burst', vehicle: 'Tata Ace' })).data.error, 'location_required', 'without GPS a place is needed');
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'tyre burst', landmark: 'x' })).data.error, 'landmark_required');
  const r = await cust.api('/api/jobs', { problem: 'tyre burst', vehicle: 'Tata Ace', landmark: 'NH53 km 214, near Arang toll', state: 'Chhattisgarh' });
  assert.strictEqual(r.status, 201);
  assert.deepStrictEqual([r.data.locApprox, r.data.landmark, r.data.km], [true, 'NH53 km 214, near Arang toll', null]);
  assert.ok(r.data.reach.n >= 1 && r.data.reach.km === null, 'asked across the service area, no radius');
  const seen = (await far.api('/api/jobs/nearby')).data.find((j) => j.id === r.data.id);
  assert.ok(seen, 'a mechanic far outside his radius still sees it');
  assert.deepStrictEqual([seen.km, seen.eta, seen.approx, seen.landmark], [null, null, null, 'NH53 km 214, near Arang toll']);
  assert.strictEqual((await far.api('/api/jobs/' + r.data.id)).data.customerLoc, null, 'no point is shown to a mechanic deciding');
  await far.api(`/api/jobs/${r.data.id}/accept`, {});
  const taken = (await far.api('/api/jobs/' + r.data.id)).data;
  assert.match(taken.directions, /maps\/search\/\?api=1&query=NH53/, 'directions search the landmark');
  assert.strictEqual(taken.eta, null);
});

test('a fleet may have one open request per vehicle; a driver one in all; a plate not on the account is ignored', async () => {
  const store = require('../lib/store');
  const fleet = await signIn('9712340051', 'customer', 'Raipur Roadlines');
  await store.update('users', fleet.user.id, { kind: 'fleet', vehicles: [{ model: 'Tata 407', reg: 'CG04 RL 1102' }, { model: 'Ashok Leyland Dost', reg: 'CG04 RL 1187' }] });
  const a = await fleet.api('/api/jobs', { problem: 'clutch', vehicle: 'Ashok Leyland Dost · CG04 RL 1187', vehicleReg: 'cg04rl1187', loc: HERE });
  assert.deepStrictEqual([a.status, a.data.vehicleReg], [201, 'CG04RL1187']);
  const again = await fleet.api('/api/jobs', { problem: 'clutch', vehicleReg: 'CG04 RL 1187', loc: HERE });
  assert.deepStrictEqual([again.data.error, again.data.jobId], ['active_job_exists', a.data.id], 'the same vehicle cannot be asked twice');
  const b = await fleet.api('/api/jobs', { problem: 'brake', vehicle: 'Tata 407 · CG04 RL 1102', vehicleReg: 'CG04 RL 1102', loc: HERE });
  assert.strictEqual(b.status, 201, 'another vehicle of the fleet can');
  const stranger = await fleet.api('/api/jobs', { problem: 'horn', vehicleReg: 'MH12 AB 0001', loc: HERE });
  assert.strictEqual(stranger.status, 201, 'a plate that is not on the account counts as no vehicle');
  assert.strictEqual(stranger.data.vehicleReg, null);
  assert.strictEqual((await fleet.api('/api/jobs', { problem: 'horn again', loc: HERE })).data.error, 'active_job_exists', 'one open request without a vehicle');
  // a driver stays at one open request
  const drv = await signIn('9712340052', 'customer', 'Sunil');
  await store.update('users', drv.user.id, { vehicles: [{ model: 'Tata Ace', reg: 'CG04 AA 1111' }, { model: 'Bolero', reg: 'CG04 BB 2222' }] });
  assert.strictEqual((await drv.api('/api/jobs', { problem: 'x1', vehicleReg: 'CG04 AA 1111', loc: HERE })).status, 201);
  assert.strictEqual((await drv.api('/api/jobs', { problem: 'x2', vehicleReg: 'CG04 BB 2222', loc: HERE })).data.error, 'active_job_exists');
});

test('a billed visit waiting for payment does not block a new request (a fleet stays one per vehicle); bill lines keep their stocked part', async () => {
  const cust = await signIn('9712340061', 'customer', 'Mohan Bill');
  const mech = await signIn('9712340062', 'mechanic', 'Imran Bill');
  await mech.api('/api/mechanic/status', { online: true, ...NEAR });
  const finish = async (id) => {
    assert.strictEqual((await mech.api(`/api/jobs/${id}/accept`, {})).status, 200);
    for (const s of ['en_route', 'arrived', 'working']) assert.strictEqual((await mech.api(`/api/jobs/${id}/status`, { status: s })).status, 200);
  };
  const job = (await cust.api('/api/jobs', { problem: 'clutch slip', symptomId: 'clutch', vehicle: 'Tata Ace', loc: HERE })).data;
  await finish(job.id);
  const hint = (await mech.api('/api/jobs/' + job.id)).data.billHint;
  assert.ok(hint.items.length && hint.items.every((it) => it.partId), 'the likely cause\'s parts say which stocked part they are');
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'tyre', loc: HERE })).data.error, 'active_job_exists', 'while the mechanic works, one request');
  const billed = await mech.api(`/api/jobs/${job.id}/bill`, { items: [{ label: 'Clutch plate', qty: 1, price: 1850, partId: 'clutch_plate' }, { label: 'Valeo clutch kit', qty: 1, price: 900, partId: 'not_a_part' }], labour: 600 });
  assert.strictEqual(billed.status, 200);
  assert.deepStrictEqual(billed.data.bill.items.map((it) => it.partId), ['clutch_plate', undefined], 'a stocked part is kept, an unknown one dropped');
  assert.ok((await cust.api('/api/jobs/' + job.id)).data.due > 0, 'the bill is still unpaid');
  const next = await cust.api('/api/jobs', { problem: 'tyre burst on the way home', loc: HERE });
  assert.strictEqual(next.status, 201, 'an unpaid bill does not block a new breakdown');
  assert.deepStrictEqual([(await cust.api('/api/jobs', { problem: 'again', loc: HERE })).data.error], ['active_job_exists'], 'the new request being dispatched does');

  const fleet = await signIn('9712340063', 'customer', 'Bill Roadlines');
  await store.update('users', fleet.user.id, { kind: 'fleet', vehicles: [{ model: 'Tata 407', reg: 'CG04 RL 2102' }] });
  const fa = (await fleet.api('/api/jobs', { problem: 'brake', vehicleReg: 'CG04 RL 2102', loc: HERE })).data;
  await finish(fa.id);
  assert.strictEqual((await mech.api(`/api/jobs/${fa.id}/bill`, { items: [], labour: 500 })).status, 200);
  const fb = await fleet.api('/api/jobs', { problem: 'brake again', vehicleReg: 'CG04 RL 2102', loc: HERE });
  assert.strictEqual(fb.status, 201, 'the same vehicle can call again while its last bill waits');
  const fc = await fleet.api('/api/jobs', { problem: 'brake third', vehicleReg: 'CG04 RL 2102', loc: HERE });
  assert.deepStrictEqual([fc.data.error, fc.data.jobId], ['active_job_exists', fb.data.id], 'but not twice while one is dispatched');
});
