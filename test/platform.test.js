'use strict';
// End-to-end platform flows with real sessions: customer, mechanic, shop, rider, admin, accountant.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const os = require('os');
const path = require('path');

// a stand-in for Razorpay's Orders API so payment code runs end to end without the internet
const fakeRzp = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const ok = req.headers.authorization === 'Basic ' + Buffer.from('rzp_test_key:rzp_test_secret').toString('base64');
    if (!ok || req.url !== '/v1/orders') { res.writeHead(401); return res.end('{}'); }
    const o = JSON.parse(b);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'order_' + crypto.randomBytes(6).toString('hex'), amount: o.amount, currency: o.currency, status: 'created' }));
  });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-platform-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); // never reuse data left by an earlier run
process.env.ADMIN_PHONES = '9000000001';
process.env.ACCOUNTANT_PHONES = '9000000002';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test';
process.env.OFFER_MINUTES = '0.03'; // ~2 seconds, so the cascade timeout can be tested
process.env.MIN_ORDER_RS = '0'; process.env.DELIVERY_FEE_RS = '0';
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => fakeRzp.listen(0, '127.0.0.1', r));
  process.env.RAZORPAY_API_BASE = 'http://127.0.0.1:' + fakeRzp.address().port;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); fakeRzp.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch (e) { data = text; }
  return { status: r.status, data };
};
async function signIn(phone, role, name) {
  const anon = call();
  const otp = await anon('/api/auth/otp', { phone });
  assert.strictEqual(otp.status, 200);
  assert.match(otp.data.devCode, /^\d{6}$/);
  assert.strictEqual((await anon('/api/auth/verify', { phone, code: '000000x' })).status, 401, 'wrong code rejected');
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  const cookie = r.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Lax/);
  return { api: call(cookie.split(';')[0]), user: (await r.json()).user };
}
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const NEAR = { lat: 21.2361, lng: 81.6337 }; // about 1.7 km away
const FAR = { lat: 22.0797, lng: 82.1409 }; // Bilaspur, about 105 km away

let admin, accountant, cust, mech, mech2, shop, shop2, rider;

test('sign-in: OTP codes are single use and roles come from the signup or configuration', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner');
  assert.strictEqual(admin.user.role, 'admin', 'ADMIN_PHONES wins over the chosen role');
  accountant = await signIn('9000000002', 'customer', 'Meera');
  assert.strictEqual(accountant.user.role, 'accountant');
  cust = await signIn('9811111111', 'customer', 'Mohan Yadav');
  mech = await signIn('9822222222', 'mechanic', 'Imran Khan');
  mech2 = await signIn('9833333333', 'mechanic', 'Far Mechanic');
  shop = await signIn('9844444444', 'shop', 'Sunil Parts');
  shop2 = await signIn('9844444445', 'shop', 'Hub Warehouse');
  rider = await signIn('9855555555', 'rider', 'Sandeep');
  assert.strictEqual(mech.user.approved, false, 'mechanics wait for approval');
  assert.strictEqual((await call()('/api/me')).status, 401);
  assert.strictEqual((await cust.api('/api/me')).data.name, 'Mohan Yadav');
  assert.strictEqual((await call()('/api/auth/verify', { phone: '9866666666', code: '123456', name: 'x', role: 'admin' })).status, 401);
  assert.strictEqual((await call()('/api/auth/otp', { phone: '12345' })).status, 400);
});

test('admin approves mechanics, shop and rider; only admins can', async () => {
  assert.strictEqual((await mech.api('/api/mechanic/status', { online: true, ...RAIPUR })).data.error, 'not_approved');
  assert.strictEqual((await cust.api('/api/admin/users/' + mech.user.id, { approved: true })).status, 403);
  for (const p of [mech, mech2, shop, shop2, rider]) assert.strictEqual((await admin.api('/api/admin/users/' + p.user.id, { approved: true })).data.approved, true);
  // the far mechanic keeps a tight 10 km radius so the out-of-range dispatch case stays testable
  // under the 10000 km platform default
  assert.strictEqual((await mech2.api('/api/me', { radiusKm: 10 })).data.radiusKm, 10);
  assert.strictEqual((await mech.api('/api/mechanic/status', { online: true, ...NEAR })).data.online, true);
  assert.strictEqual((await mech2.api('/api/mechanic/status', { online: true, ...FAR })).data.online, true);
});

let job;
test('customer asks for help; only nearby mechanics see it, at about 1 km precision', async () => {
  const near = await cust.api(`/api/mechanics/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`);
  assert.strictEqual(near.data.count, 1, 'the Bilaspur mechanic is out of range');
  assert.strictEqual(near.data.mechanics[0].phone, undefined, 'no phone numbers before a job is accepted');
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'clutch slip', vehicle: 'Tata Ace' })).data.error, 'location_required');
  const r = await cust.api('/api/jobs', { problem: 'Clutch slipping, Tata Ace', vehicle: 'Tata Ace', symptomId: 'clutch', light: 'amber', estimate: { min: 2900, max: 3500 }, loc: RAIPUR });
  assert.strictEqual(r.status, 201);
  job = r.data;
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'again', loc: RAIPUR })).data.error, 'active_job_exists');
  const seen = await mech.api(`/api/jobs/nearby?lat=${NEAR.lat}&lng=${NEAR.lng}`);
  const mine = seen.data.find((j) => j.id === job.id);
  assert.ok(mine && mine.km < 3);
  assert.deepStrictEqual(mine.approx, { lat: 21.25, lng: 81.63 }, 'rounded location only');
  assert.ok(!(await mech2.api('/api/jobs/nearby')).data.find((j) => j.id === job.id));
  const peek = await mech.api('/api/jobs/' + job.id);
  assert.strictEqual(peek.data.customer.phone, undefined);
  assert.deepStrictEqual(peek.data.customerLoc, { lat: 21.25, lng: 81.63 });
});

test('one mechanic wins the job, then both share live location and see the arrival time', async () => {
  const [a, b] = await Promise.all([mech.api(`/api/jobs/${job.id}/accept`, {}), mech2.api(`/api/jobs/${job.id}/accept`, {})]);
  assert.deepStrictEqual([a.status, b.status].sort(), [200, 409], 'exactly one accept succeeds');
  if (a.status !== 200) { // make sure the near mechanic holds the job for the rest of the test
    await mech2.api(`/api/jobs/${job.id}/status`, { status: 'released' });
    assert.strictEqual((await mech.api(`/api/jobs/${job.id}/accept`, {})).status, 200);
  }
  const forMech = (await mech.api('/api/jobs/' + job.id)).data;
  const retry = await mech.api(`/api/jobs/${job.id}/accept`, {});
  assert.strictEqual(retry.status, 200, 'retrying your own accepted job is not another mechanic taking it');
  assert.strictEqual(retry.data.mechanic.id, mech.user.id);
  assert.deepStrictEqual(retry.data.timeline, forMech.timeline, 'retry does not accept or notify again');
  assert.strictEqual((await mech2.api(`/api/jobs/${job.id}/accept`, {})).data.error, 'already_taken');
  assert.strictEqual(forMech.customer.phone, '9811111111', 'mechanic gets the phone after accepting');
  assert.deepStrictEqual([forMech.customerLoc.lat, forMech.customerLoc.lng], [RAIPUR.lat, RAIPUR.lng], 'and the exact location');
  assert.match(forMech.directions, /google\.com\/maps\/dir/);
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/status`, { status: 'en_route' })).data.status, 'en_route');
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/accept`, {})).data.status, 'en_route', 'an old alert must not reset job progress');
  const moved = await mech.api(`/api/jobs/${job.id}/location`, { lat: 21.2450, lng: 81.6310, acc: 12 });
  assert.ok(moved.data.km < 1);
  const view = (await cust.api('/api/jobs/' + job.id)).data;
  assert.strictEqual(view.mechanic.phone, '9822222222');
  assert.ok(view.eta >= 1);
  assert.strictEqual(view.trail.length, 1);
  assert.strictEqual((await cust.api(`/api/jobs/${job.id}/location`, { lat: 21.2515, lng: 81.6297 })).status, 200);
  assert.strictEqual((await mech2.api(`/api/jobs/${job.id}/location`, { lat: 1, lng: 1 })).status, 403, 'other mechanics cannot post');
  assert.strictEqual((await mech2.api('/api/jobs/' + job.id)).status, 403, 'or read it once taken');
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/status`, { status: 'working' })).data.error, 'bad_transition', 'steps happen in order');
  await mech.api(`/api/jobs/${job.id}/status`, { status: 'arrived' });
  await mech.api(`/api/jobs/${job.id}/status`, { status: 'working' });
});

test('mechanic bills; customer pays part online (signature checked) and the rest in cash', async () => {
  const bad = await mech.api(`/api/jobs/${job.id}/bill`, { items: [{ label: 'x', qty: 0, price: 10 }], labour: 0 });
  assert.strictEqual(bad.status, 400);
  const billed = await mech.api(`/api/jobs/${job.id}/bill`, { items: [{ label: 'Clutch cable', qty: 1, price: 450, catalogueCode: 'CI-41-346' }, { label: 'Clutch plate', qty: 1, price: 1850 }], labour: 1300 });
  assert.strictEqual(billed.data.bill.total, 3600);
  assert.strictEqual(billed.data.status, 'billed');
  assert.strictEqual((await mech.api('/api/payments/razorpay/order', { contextType: 'job', contextId: job.id })).status, 403, 'only the payer starts an online payment');
  const rz = await cust.api('/api/payments/razorpay/order', { contextType: 'job', contextId: job.id });
  assert.strictEqual(rz.status, 200);
  assert.strictEqual(rz.data.amount, 360000, 'amount in paise comes from the bill');
  const forged = await cust.api('/api/payments/razorpay/verify', { razorpay_order_id: rz.data.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: 'nope' });
  assert.strictEqual(forged.data.error, 'bad_signature');
  // pay through the webhook instead, as Razorpay would, after a partial cash payment
  const cash = await mech.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 600, method: 'cash', reference: 'paid at roadside' });
  assert.strictEqual(cash.status, 201);
  assert.strictEqual((await mech.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 99999, method: 'cash' })).data.error, 'bad_amount', 'cannot record more than is due');
  assert.strictEqual((await mech.api('/api/payments/offline', { contextType: 'job', contextId: job.id, amount: 10, method: 'bitcoin' })).data.error, 'bad_method');
  const rz2 = await cust.api('/api/payments/razorpay/order', { contextType: 'job', contextId: job.id });
  assert.strictEqual(rz2.data.amount, 300000, 'only the remaining 3,000 is charged');
  const sig = crypto.createHmac('sha256', 'rzp_test_secret').update(rz2.data.orderId + '|pay_ABC').digest('hex');
  const ok = await cust.api('/api/payments/razorpay/verify', { razorpay_order_id: rz2.data.orderId, razorpay_payment_id: 'pay_ABC', razorpay_signature: sig });
  assert.strictEqual(ok.data.payment.status, 'captured');
  // the webhook for the same payment arrives later and must not double count
  const event = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_ABC', order_id: rz2.data.orderId, amount: 300000, method: 'upi' } } } });
  const wsig = crypto.createHmac('sha256', 'whsec_test').update(event).digest('hex');
  const badHook = await fetch(base + '/api/payments/razorpay/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'x' }, body: event });
  assert.strictEqual(badHook.status, 400);
  const hook = await fetch(base + '/api/payments/razorpay/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': wsig }, body: event });
  assert.strictEqual(hook.status, 200);
  let done = (await cust.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([done.paidAmount, done.pendingAmount, done.status, done.payState], [3000, 600, 'billed', 'confirming'], 'the webhook counted once; the cash waits for the customer');
  // the customer confirms the cash the mechanic recorded: only now is the repair finished
  assert.strictEqual((await mech.api(`/api/payments/${cash.data.id}/confirm`, {})).status, 403);
  assert.strictEqual((await cust.api(`/api/payments/${cash.data.id}/confirm`, {})).data.status, 'confirmed');
  assert.strictEqual((await cust.api(`/api/payments/${cash.data.id}/confirm`, {})).data.status, 'confirmed', 'a second tap is harmless');
  done = (await cust.api('/api/jobs/' + job.id)).data;
  assert.strictEqual(done.paidAmount, 3600);
  assert.strictEqual(done.status, 'completed');
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/accept`, {})).data.error, 'bad_transition', 'an old alert cannot reopen a completed job');
  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/location`, { lat: 21.25, lng: 81.63 })).data.error, 'tracking_stopped', 'live location stops when the job ends');
});

test('accepting a cancelled job does not claim another mechanic took it', async () => {
  const r = await cust.api('/api/jobs', { problem: 'Flat tyre', vehicle: 'Tata Ace', loc: RAIPUR });
  assert.strictEqual(r.status, 201);
  assert.strictEqual((await cust.api(`/api/jobs/${r.data.id}/status`, { status: 'cancelled' })).status, 200);
  const accept = await mech.api(`/api/jobs/${r.data.id}/accept`, {});
  assert.strictEqual(accept.status, 409);
  assert.strictEqual(accept.data.error, 'bad_transition');
});

test('ratings: both sides rate once, only after the job is finished', async () => {
  const r1 = await cust.api('/api/ratings', { contextType: 'job', contextId: job.id, toUserId: mech.user.id, stars: 5, comment: 'Came fast, fair price' });
  assert.strictEqual(r1.status, 201);
  assert.strictEqual((await cust.api('/api/ratings', { contextType: 'job', contextId: job.id, toUserId: mech.user.id, stars: 1 })).data.error, 'already_rated');
  assert.strictEqual((await mech.api('/api/ratings', { contextType: 'job', contextId: job.id, toUserId: cust.user.id, stars: 4 })).status, 201);
  assert.strictEqual((await mech2.api('/api/ratings', { contextType: 'job', contextId: job.id, toUserId: mech.user.id, stars: 1 })).status, 403, 'outsiders cannot rate');
  assert.strictEqual((await cust.api('/api/ratings', { contextType: 'job', contextId: job.id, toUserId: mech.user.id, stars: 9 })).status, 400, 'stars must be 1 to 5');
  const prof = (await cust.api('/api/users/' + mech.user.id)).data;
  assert.strictEqual(prof.rating, 5);
  assert.strictEqual(prof.ratingCount, 1);
  assert.strictEqual(prof.recent[0].comment, 'Came fast, fair price');
  const list = (await admin.api('/api/admin/ratings')).data;
  assert.strictEqual((await admin.api(`/api/admin/ratings/${list[0].id}/hide`, {})).data.hidden, true);
});

test('priced parts go to the hub warehouse first, then cascade store by store (pass or timeout)', async () => {
  assert.strictEqual((await admin.api('/api/admin/users/' + shop2.user.id, { isWarehouse: true })).data.warehouse, true);
  await shop.api('/api/me', { loc: { lat: 21.2600, lng: 81.6350 }, radiusKm: 15 });
  await shop2.api('/api/me', { loc: { lat: 21.2794, lng: 81.6680 }, radiusKm: 150 });
  const o = (await cust.api('/api/orders', { state: 'Chhattisgarh', partId: 'battery', qty: 1, vehicle: 'Tata Ace', loc: RAIPUR })).data;
  assert.strictEqual(o.status, 'awaiting_store');
  assert.strictEqual(o.offer.shop.warehouse, true, 'the warehouse gets the first offer');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/offer`, { action: 'accept' })).data.error, 'offer_gone', 'other stores cannot grab it');
  assert.ok(!(await shop.api('/api/orders/queue')).data.some((x) => x.id === o.id), 'and do not see it yet');
  const passed = (await shop2.api(`/api/orders/${o.id}/offer`, { action: 'decline' })).data;
  assert.strictEqual(passed.passed, true);
  assert.strictEqual((await shop2.api('/api/orders/' + o.id)).status, 403, 'a store that passed no longer sees the order');
  const forShop = (await shop.api('/api/orders/queue')).data.find((x) => x.id === o.id);
  assert.ok(forShop && forShop.offer.mine, 'now the partner store holds the offer');
  const ok = (await shop.api(`/api/orders/${o.id}/offer`, { action: 'accept' })).data;
  assert.strictEqual(ok.status, 'placed');
  assert.strictEqual(ok.shop.id, shop.user.id);
  // a second order where nobody answers in time: it moves on by itself, then runs out of stores
  const o2 = (await cust.api('/api/orders', { state: 'Chhattisgarh', partId: 'air_filter', qty: 1, loc: RAIPUR })).data;
  assert.strictEqual(o2.offer.shop.warehouse, true);
  await new Promise((r) => setTimeout(r, 2800));
  const later = (await cust.api('/api/orders/' + o2.id)).data;
  assert.strictEqual(later.offer.shop.id, shop.user.id, 'timed out at the warehouse, offered to the next store');
  await new Promise((r) => setTimeout(r, 2800));
  assert.strictEqual((await cust.api('/api/orders/' + o2.id)).data.status, 'no_store');
  await cust.api(`/api/orders/${o2.id}/status`, { status: 'cancelled' });
});

test('unpriced catalogue parts: up to 3 stores quote once, the customer picks, then the rider delivers', async () => {
  const o = (await cust.api('/api/orders', { state: 'Chhattisgarh', catalogueCode: 'CI-28-8815', qty: 2, vehicle: 'Tata Ace', loc: RAIPUR })).data;
  assert.strictEqual(o.status, 'quoting');
  assert.strictEqual(o.quotes.length, 2, 'both nearby stores asked');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/quote`, { unitPrice: 0, etaHours: 2 })).status, 400);
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/quote`, { unitPrice: 320, etaHours: 2, note: 'In stock' })).status, 200);
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/quote`, { unitPrice: 300, etaHours: 2 })).data.error, 'quote_closed', 'one quote per store, no haggling');
  assert.strictEqual((await shop2.api(`/api/orders/${o.id}/quote`, { unitPrice: 290, etaHours: 24 })).status, 200);
  const seenByShop = (await shop.api('/api/orders/' + o.id)).data;
  assert.strictEqual(seenByShop.quotes.length, 1, 'a store sees only its own quote');
  const forCust = (await cust.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual(forCust.quotes.map((q) => q.total).sort(), [580, 640]);
  assert.strictEqual((await cust.api(`/api/orders/${o.id}/choose`, { shopId: rider.user.id })).status, 400);
  const chosen = (await cust.api(`/api/orders/${o.id}/choose`, { shopId: shop.user.id })).data;
  assert.strictEqual(chosen.status, 'placed');
  assert.strictEqual(chosen.total, 640);
  assert.deepStrictEqual(chosen.quotes.map((q) => q.status).sort(), ['lost', 'won']);
  assert.strictEqual((await shop2.api(`/api/orders/${o.id}/status`, { status: 'packed' })).status, 409, 'only the chosen store packs');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'packed' })).data.status, 'packed');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: cust.user.id })).data.error, 'bad_rider');
  const riders = (await shop.api('/api/riders')).data;
  assert.ok(riders.find((r) => r.id === rider.user.id));
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id })).data.status, 'out_for_delivery');
  const moving = (await rider.api(`/api/orders/${o.id}/location`, { lat: 21.2400, lng: 81.6320 })).data;
  assert.match(moving.directions, /google\.com\/maps/);
  const track = (await cust.api('/api/orders/' + o.id)).data;
  assert.ok(track.km > 0 && track.eta >= 1);
  assert.strictEqual(track.rider.phone, '9855555555');
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code: track.deliveryCode })).data.error, 'collect_payment', 'no hand-over while money is due');
  assert.strictEqual((await rider.api('/api/payments/offline', { contextType: 'order', contextId: o.id, amount: 640, method: 'upi_direct', reference: 'UPI ref 4411' })).status, 201);
  const code = track.deliveryCode;
  assert.match(code, /^\d{4}$/, 'the customer sees the delivery code');
  assert.strictEqual((await rider.api('/api/orders/' + o.id)).data.deliveryCode, undefined, 'the rider does not');
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code: code === '0000' ? '1111' : '0000' })).data.error, 'bad_delivery_code');
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).data.status, 'delivered');
  assert.strictEqual((await cust.api('/api/ratings', { contextType: 'order', contextId: o.id, toUserId: rider.user.id, stars: 5 })).status, 201);
  assert.strictEqual((await cust.api('/api/ratings', { contextType: 'order', contextId: o.id, toUserId: shop.user.id, stars: 4 })).status, 201);
  assert.strictEqual((await rider.api('/api/ratings', { contextType: 'order', contextId: o.id, toUserId: cust.user.id, stars: 5 })).status, 201);
});

test('a store with no rider delivers the order itself, closed with the customer code', async () => {
  const o = (await cust.api('/api/orders', { state: 'Chhattisgarh', catalogueCode: 'CI-28-8815', qty: 1, vehicle: 'Tata Ace', loc: RAIPUR })).data;
  await shop.api(`/api/orders/${o.id}/quote`, { unitPrice: 500, etaHours: 2 });
  await shop2.api(`/api/orders/${o.id}/quote`, { decline: true });
  await cust.api(`/api/orders/${o.id}/choose`, { shopId: shop.user.id });
  await shop.api(`/api/orders/${o.id}/status`, { status: 'packed' });
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' })).data.error, 'bad_rider', 'no rider and no self flag');
  assert.strictEqual((await shop2.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', self: true })).status, 409, 'only the delivering store');
  const out = (await shop.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', self: true })).data;
  assert.strictEqual(out.status, 'out_for_delivery');
  assert.strictEqual(out.selfDelivery, true);
  assert.strictEqual(out.riderId, null);
  assert.strictEqual(out.deliveryCode, undefined, 'the store does not see the code');
  const moving = (await shop.api(`/api/orders/${o.id}/location`, { lat: 21.2400, lng: 81.6320 })).data;
  assert.match(moving.directions, /google\.com\/maps/);
  const track = (await cust.api('/api/orders/' + o.id)).data;
  assert.ok(track.km > 0 && track.eta >= 1, 'the customer can follow the store');
  const code = track.deliveryCode;
  assert.match(code, /^\d{4}$/);
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).status, 409, 'a rider not on the order cannot close it');
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).data.error, 'collect_payment');
  assert.strictEqual((await shop.api('/api/payments/offline', { contextType: 'order', contextId: o.id, amount: 500, method: 'cash' })).status, 201);
  assert.strictEqual((await shop.api(`/api/orders/${o.id}/status`, { status: 'delivered', code: code === '0000' ? '1111' : '0000' })).data.error, 'bad_delivery_code');
  const done = (await shop.api(`/api/orders/${o.id}/status`, { status: 'delivered', code })).data;
  assert.strictEqual(done.status, 'delivered');
  assert.strictEqual(done.deliveredBy.method, 'code');
});

test('owner dashboard numbers', async () => {
  const k = (await admin.api('/api/admin/kpis')).data;
  assert.strictEqual(k.series.length, 14);
  assert.ok(k.gmv >= 4240, 'repair 3600 + parts 640');
  assert.ok(k.shops.find((s) => s.warehouse));
  assert.strictEqual((await cust.api('/api/admin/kpis')).status, 403);
});

test('accountant sees every payment, reconciles and exports; customers only see their own', async () => {
  const all = (await accountant.api('/api/payments')).data;
  assert.ok(all.length >= 3);
  const recon = await accountant.api(`/api/payments/${all[0].id}/reconcile`, {});
  assert.strictEqual(recon.data.reconciled, true);
  assert.strictEqual((await cust.api(`/api/payments/${all[0].id}/reconcile`, {})).status, 403);
  const csv = await accountant.api('/api/payments.csv');
  assert.match(csv.data, /^id,createdAt,contextType/);
  assert.strictEqual((await cust.api('/api/payments.csv')).status, 403);
  assert.ok((await mech2.api('/api/payments')).data.length === 0);
});

test('session cookies cannot be forged, and JSON is required for writes', async () => {
  assert.strictEqual((await call('gm_session=eyJ1aWQiOiJVLTEwMDEiLCJleHAiOjk5OTk5OTk5OTk5OTl9.forged')('/api/me')).status, 401);
  const r = await fetch(base + '/api/jobs', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'problem=x' });
  assert.strictEqual(r.status, 415);
});

test('blocking a user ends their access', async () => {
  assert.strictEqual((await admin.api('/api/admin/users/' + mech2.user.id, { blocked: true })).data.online, false);
  assert.strictEqual((await mech2.api('/api/me')).status, 401);
});

test('people can delete their account; records stay, personal details go, the number can sign up again', async () => {
  const temp = await signIn('9877777777', 'customer', 'Temp User');
  assert.strictEqual((await temp.api('/api/me/delete', {})).data.error, 'confirm_required');
  assert.strictEqual((await temp.api('/api/me/delete', { confirm: 'DELETE' })).data.deleted, true);
  assert.strictEqual((await temp.api('/api/me')).status, 401, 'the old session no longer works');
  const users = (await admin.api('/api/admin/users')).data;
  const gone = users.find((x) => x.id === temp.user.id);
  assert.strictEqual(gone.name, 'Deleted user');
  assert.strictEqual(gone.phone, null);
  const again = await signIn('9877777777', 'customer', 'New Account');
  assert.notStrictEqual(again.user.id, temp.user.id);
});

test('a sign-in code is never shown to a request that came through a proxy', async () => {
  const r = await fetch(base + '/api/auth/otp', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify({ phone: '9876512340' }) });
  assert.strictEqual(r.status, 503, 'no SMS provider and not local: refuse instead of leaking the code');
  assert.strictEqual((await r.json()).devCode, undefined);
});

test('the store-review number signs in with its fixed code, and nothing else does', async () => {
  process.env.REVIEW_PHONE = '9123456780'; process.env.REVIEW_CODE = '246810';
  const anon = call();
  const start = await anon('/api/auth/otp', { phone: '9123456780' });
  assert.strictEqual(start.data.devCode, undefined, 'no code is shown or sent');
  const bad = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '9123456780', code: '111111', name: 'Reviewer' }) });
  assert.strictEqual(bad.status, 401);
  const ok = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '9123456780', code: '246810', name: 'App Reviewer', role: 'customer' }) });
  assert.strictEqual(ok.status, 200);
  const other = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '9123456781', code: '246810' }) });
  assert.notStrictEqual(other.status, 200, 'the code works only for the review number');
  delete process.env.REVIEW_PHONE; delete process.env.REVIEW_CODE;
});
