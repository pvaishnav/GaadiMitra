'use strict';
// Service requests: a customer with a breakdown or a missing part, routed to nearby
// mechanics (live location) or shops (static location) within their acceptance radius
// (mechanics default to 10000 km; the far-mechanic case below sets an explicit 10 km),
// accept by availability, live GPS tracking for the customer, push alerts only in radius.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');

// simulated Firebase: OAuth token + FCM v1 send; records everything "delivered"
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const sent = [];
const fake = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (req.url === '/token') {
      const jwt = new URLSearchParams(b).get('assertion');
      const [h, p, sig] = jwt.split('.');
      const valid = crypto.createVerify('RSA-SHA256').update(h + '.' + p).verify(publicKey, Buffer.from(sig, 'base64url'));
      if (!valid) { res.writeHead(401); return res.end('{}'); }
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ access_token: 'ya29.test', expires_in: 3600 }));
    }
    if (req.url === '/v1/projects/gm-test/messages:send') { sent.push(JSON.parse(b).message); res.writeHead(200); return res.end('{}'); }
    res.writeHead(400); res.end('{}');
  });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-service-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.AUTO_APPROVE = '1';
process.env.NO_SWEEPER = '1';
process.env.MIN_ORDER_RS = '0'; process.env.DELIVERY_FEE_RS = '0';
process.env.OTP_IP_LIMIT = '100';
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  process.env.FCM_SERVICE_ACCOUNT = Buffer.from(JSON.stringify({ project_id: 'gm-test', client_email: 'gm@gaadi-test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'http://127.0.0.1:' + fake.address().port + '/token' })).toString('base64');
  process.env.FCM_API_BASE = 'http://127.0.0.1:' + fake.address().port;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); fake.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
};
async function signIn(phone, role, name, token, lang) {
  const { data } = await call()('/api/auth/otp', { phone });
  assert.strictEqual(data.devCode && data.devCode.length, 6, 'local dev OTP available');
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: data.devCode, name, role }) });
  assert.strictEqual(r.status, 200, JSON.stringify(await r.clone().json()));
  const api = call(r.headers.get('set-cookie').split(';')[0]);
  const user = (await r.json()).user;
  assert.strictEqual(user.approved, true, role + ' auto-approved for the test');
  if (token) assert.strictEqual((await api('/api/devices', { token, platform: 'android', lang })).data.ok, true);
  return { api, user };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (n) => 'fcm-token-' + n + '-'.padEnd(30, 'x');
const alerts = (tok, kind) => sent.filter((m) => m.token === tok && m.data && m.data.kind === kind);

// Raipur and offsets: 1.7 km, 9.9 km (inside), 14 km (outside the far mechanic's explicit 10 km radius), ~105 km (Bilaspur)
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const KM17 = { lat: 21.2361, lng: 81.6337 };
const KM99 = { lat: 21.3404, lng: 81.6296 };
const KM14 = { lat: 21.3764, lng: 81.6296 };
const KM40 = { lat: 21.6094, lng: 81.6296 }; // ~40 km: inside the 10000 km mechanic default, outside the old 10 km
const FAR = { lat: 22.0797, lng: 82.1409 };

let cust, mechNear, mechEdge, mechFar, mechMid, shopIn, shopFar, shopNoLoc, rider, jobWinner, order;

test('sign-up: customer, mechanics, shops (static location) and a rider', async () => {
  cust = await signIn('9810000001', 'customer', 'Mohan Yadav', T('cust'), 'en');
  mechNear = await signIn('9820000001', 'mechanic', 'Imran Khan', T('mNear'), 'hi');
  mechEdge = await signIn('9820000002', 'mechanic', 'Border Line', T('mEdge'), 'en');
  mechFar = await signIn('9820000003', 'mechanic', 'Far Away', T('mFar'), 'en');
  mechMid = await signIn('9820000004', 'mechanic', 'Mid Distance', T('mMid'), 'en');
  shopIn = await signIn('9840000001', 'shop', 'Sunil Parts', T('sIn'), 'en');
  shopFar = await signIn('9840000002', 'shop', 'North Parts', T('sFar'), 'en');
  shopNoLoc = await signIn('9840000003', 'shop', 'NoPin Parts', T('sNoloc'), 'en');
  rider = await signIn('9850000001', 'rider', 'Sandeep Rider', T('rider'), 'en');
  // the far mechanic opts into a small radius so the alert boundary stays testable
  assert.strictEqual((await mechFar.api('/api/me', { radiusKm: 10 })).status, 200);
  // one-time static location setup for the shops
  assert.strictEqual((await shopIn.api('/api/me', { loc: KM17, radiusKm: 10 })).status, 200);
  assert.strictEqual((await shopFar.api('/api/me', { loc: KM14, radiusKm: 10 })).status, 200);
  assert.strictEqual(shopNoLoc.user.loc, null, 'shop that never set a location');
});

test('breakdown request: only online mechanics within their radius get the alert', async () => {
  assert.strictEqual((await mechNear.api('/api/mechanic/status', { online: true, ...KM17 })).status, 200);
  assert.strictEqual((await mechEdge.api('/api/mechanic/status', { online: true, ...KM99 })).status, 200);
  assert.strictEqual((await mechFar.api('/api/mechanic/status', { online: true, ...KM14 })).status, 200);
  assert.strictEqual((await mechMid.api('/api/mechanic/status', { online: true, ...KM40 })).status, 200);
  const r = await cust.api('/api/jobs', { problem: 'Engine will not start', vehicle: 'Tata 407', light: 'red', loc: RAIPUR });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.data.status, 'requested');
  assert.strictEqual(r.data.you, 'customer');
  await wait(400);
  assert.ok(alerts(T('mNear'), 'newJob').length >= 1, 'mechanic 1.7 km away is alerted');
  assert.ok(alerts(T('mEdge'), 'newJob').length >= 1, 'mechanic 9.9 km away (inside 10) is alerted');
  assert.strictEqual(alerts(T('mFar'), 'newJob').length, 0, 'mechanic 14 km away (radius 10) is NOT alerted');
  assert.ok(alerts(T('mMid'), 'newJob').length >= 1, 'mechanic 40 km away is alerted under the 10000 km default');
  // the nearby feed agrees with the alert rule
  const near = (await mechNear.api('/api/jobs/nearby')).data;
  assert.ok(near.some((j) => j.id === r.data.id), 'job visible to the nearby mechanic');
  assert.ok(near.find((j) => j.id === r.data.id).km <= 10);
  const far = (await mechFar.api(`/api/jobs/nearby?lat=${KM14.lat}&lng=${KM14.lng}`)).data;
  assert.ok(!far.some((j) => j.id === r.data.id), 'job hidden from the far mechanic');
  // an unauthenticated stranger cannot browse nearby mechanics
  assert.strictEqual((await call()('/api/mechanics/nearby?lat=21.2514&lng=81.6296')).status, 401);
});

test('availability: the online toggle rules, a stale beacon no longer hides a mechanic', async () => {
  const store = require('../lib/store');
  await store.update('users', mechNear.user.id, { locAt: new Date(Date.now() - 60 * 60000).toISOString() });
  const near = await cust.api(`/api/mechanics/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`);
  assert.ok(near.data.mechanics.some((m) => m.id === mechNear.user.id), 'online with a stale beacon is still listed');
  await store.update('users', mechNear.user.id, { locAt: new Date().toISOString() });
});

test('accept: two mechanics race, exactly one wins', async () => {
  const jid = (await cust.api('/api/jobs/mine')).data[0].id;
  const [a, b] = await Promise.all([mechNear.api(`/api/jobs/${jid}/accept`, {}), mechEdge.api(`/api/jobs/${jid}/accept`, {})]);
  const statuses = [a.status, b.status].sort();
  assert.deepStrictEqual(statuses, [200, 409], 'one accepts, the other is told it was taken');
  const winner = a.status === 200 ? mechNear : mechEdge;
  const win = (a.status === 200 ? a : b).data;
  assert.strictEqual(win.status, 'accepted');
  assert.strictEqual(win.mechanic.name, winner.user.name);
  assert.ok(win.directions, 'the winner gets a Google Maps directions link');
  const cview = (await cust.api(`/api/jobs/${jid}`)).data;
  assert.strictEqual(cview.status, 'accepted');
  assert.strictEqual(cview.mechanic.name, winner.user.name);
  await wait(400);
  assert.ok(alerts(T('cust'), 'accepted').length >= 1, 'customer is alerted that a mechanic is on the way');
  jobWinner = winner;
});

test('live mechanic location: the customer sees the mechanic on the map', async () => {
  const jid = (await cust.api('/api/jobs/mine')).data[0].id;
  const at = { lat: 21.2430, lng: 81.6320 };
  assert.strictEqual((await jobWinner.api(`/api/jobs/${jid}/location`, at)).status, 200);
  const view = (await cust.api(`/api/jobs/${jid}`)).data;
  assert.deepStrictEqual({ lat: view.mechanicLoc.lat, lng: view.mechanicLoc.lng }, { lat: at.lat, lng: at.lng }, 'customer sees the live location');
  assert.strictEqual(view.trail.length, 1);
  assert.ok(view.km > 0 && view.eta > 0, 'distance and ETA shown');
  // a stranger cannot open the job
  assert.strictEqual((await shopNoLoc.api(`/api/jobs/${jid}`)).status, 403);
});

test('parts order: only shops within 10 km of the delivery address get the offer', async () => {
  const r = await cust.api('/api/orders', { state: 'Chhattisgarh', partId: 'battery', qty: 1, vehicle: 'Tata 407', loc: RAIPUR });
  assert.strictEqual(r.status, 201, JSON.stringify(r.data));
  assert.strictEqual(r.data.status, 'awaiting_store');
  assert.ok(r.data.offer, 'a store has the first offer');
  assert.ok(r.data.offer.shop, 'customer sees which shop it went to');
  assert.strictEqual(r.data.offer.shop.name, 'Sunil Parts', 'the 1.7 km shop, not the 14 km one');
  assert.strictEqual(r.data.candidates, undefined, 'candidate list is not leaked');
  await wait(400);
  assert.ok(alerts(T('sIn'), 'storeOffer').length >= 1, 'in-radius shop owner is alerted');
  assert.strictEqual(alerts(T('sFar'), 'storeOffer').length, 0, '14 km shop is NOT alerted');
  assert.strictEqual(alerts(T('sNoloc'), 'storeOffer').length, 0, 'shop without a static location is NOT alerted');
  order = r.data;
});

test('shop accepts, packs, dispatches a rider; the customer tracks the rider live', async () => {
  const o = order;
  assert.strictEqual((await shopIn.api(`/api/orders/${o.id}/offer`, { action: 'accept' })).data.status, 'placed');
  await wait(400);
  assert.ok(alerts(T('cust'), 'storeAccepted').length >= 1, 'customer is alerted that the order is confirmed');
  assert.strictEqual((await shopIn.api(`/api/orders/${o.id}/status`, { status: 'packed' })).data.status, 'packed');
  const disp = (await shopIn.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id })).data;
  assert.strictEqual(disp.status, 'out_for_delivery');
  await wait(400);
  assert.ok(alerts(T('rider'), 'assigned').length >= 1, 'rider gets the delivery alert');
  assert.ok(alerts(T('cust'), 'dispatched').length >= 1, 'customer gets the delivery code');
  const cview = (await cust.api(`/api/orders/${o.id}`)).data;
  assert.match(cview.deliveryCode, /^\d{4}$/);
  // rider GPS: shop → en route → at the customer's gate
  const hop1 = { lat: 21.2450, lng: 81.6340 };
  const hop2 = { lat: 21.2514, lng: 81.6296 };
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/location`, hop1)).status, 200);
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/location`, hop2)).status, 200);
  const live = (await cust.api(`/api/orders/${o.id}`)).data;
  assert.deepStrictEqual({ lat: live.riderLoc.lat, lng: live.riderLoc.lng }, { lat: hop2.lat, lng: hop2.lng }, 'customer tracks the rider on the map');
  assert.ok(live.km < 0.5 && live.eta >= 1, 'distance and arrival time shown');
  // the customer can also update where the parts should go
  assert.strictEqual((await cust.api(`/api/orders/${o.id}/location`, { lat: 21.2520, lng: 81.6300 })).status, 200);
  // hand-over needs the delivery code and the money
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code: cview.deliveryCode })).status, 409, 'cannot hand over before collecting the payment');
  const due = (await cust.api(`/api/orders/${o.id}`)).data.due;
  assert.ok(due > 0);
  assert.strictEqual((await rider.api('/api/payments/offline', { contextType: 'order', contextId: o.id, method: 'cash', amount: due })).status, 201);
  const wrong = await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code: '0000' });
  assert.strictEqual(wrong.status, 400, 'wrong delivery code rejected');
  assert.strictEqual((await rider.api(`/api/orders/${o.id}/status`, { status: 'delivered', code: cview.deliveryCode })).status, 200, 'right code accepted');
  const fin = (await cust.api(`/api/orders/${o.id}`)).data;
  assert.strictEqual(fin.status, 'delivered');
  assert.strictEqual(fin.due, 0);
  await wait(400);
  assert.ok(alerts(T('cust'), 'delivered').length >= 1, 'customer is alerted when the part arrives');
});

test('no store within 10 km: the customer is told instead of a silent failure', async () => {
  const cust2 = await signIn('9810000002', 'customer', 'Bilaspur Buyer', T('cust2'), 'en');
  const r = await cust2.api('/api/orders', { state: 'Chhattisgarh', partId: 'battery', qty: 1, vehicle: 'Tata 407', loc: FAR });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.data.status, 'no_store', '105 km from every shop, nobody can deliver');
});
