'use strict';
// Garage search: a customer browses approved garages (mechanics, live location) and parts
// shops (static location) nearby, nearest first, within a configurable radius (15 km default).
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-garages-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); // never reuse data left by an earlier run
process.env.ADMIN_PHONES = '9000000001';
process.env.AUTO_APPROVE = '1';
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
};
async function signIn(phone, role, name) {
  const anon = call();
  const otp = await anon('/api/auth/otp', { phone });
  assert.match(otp.data.devCode, /^\d{6}$/, 'local dev OTP available');
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const user = (await r.json()).user;
  return { api: call(cookie), user };
}

// Raipur and offsets: about 1.7 km, 9.9 km, 14 km — all inside the 15 km default search radius.
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const KM17 = { lat: 21.2361, lng: 81.6337 };
const KM99 = { lat: 21.3404, lng: 81.6296 };
const KM14 = { lat: 21.3764, lng: 81.6296 };

let admin, cust, mechNear, mechMid, shopNear, shopNoLoc, rider;

test('sign-up: customer, mechanics with live locations, shops with a static location', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner');
  assert.strictEqual(admin.user.role, 'admin');
  cust = await signIn('9810000001', 'customer', 'Mohan Yadav');
  mechNear = await signIn('9820000001', 'mechanic', 'Imran Khan');
  mechMid = await signIn('9820000002', 'mechanic', 'Border Line');
  shopNear = await signIn('9840000001', 'shop', 'Sunil Parts');
  shopNoLoc = await signIn('9840000003', 'shop', 'NoPin Parts');
  rider = await signIn('9850000001', 'rider', 'Sandeep Rider');
  // mechanics carry a live location; one of them is offline right now
  assert.strictEqual((await mechNear.api('/api/mechanic/status', { online: true, ...KM17 })).status, 200);
  assert.strictEqual((await mechMid.api('/api/mechanic/status', { online: false, ...KM14 })).status, 200);
  // shops set their storefront location once
  assert.strictEqual((await shopNear.api('/api/me', { loc: KM99, radiusKm: 10 })).status, 200);
  assert.strictEqual(shopNoLoc.user.loc, null, 'a shop that never set a location');
});

test('garage search is open without signing in (a stranded driver) but needs a location', async () => {
  const anon = await call()(`/api/garages/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`);
  assert.strictEqual(anon.status, 200);
  assert.ok(anon.data.garages.every((g) => !g.phone), 'no phone numbers in the directory');
  assert.strictEqual((await cust.api('/api/garages/nearby')).data.error, 'location_required');
});

test('customers see nearby garages and shops, nearest first', async () => {
  const r = await cust.api(`/api/garages/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.count, 3, 'the shop without a location and the rider are not in the directory');
  assert.deepStrictEqual(r.data.garages.map((g) => g.name), ['Imran Khan', 'Sunil Parts', 'Border Line'], 'sorted by distance');
  const [imran, sunil, border] = r.data.garages;
  assert.strictEqual(imran.type, 'garage');
  assert.strictEqual(sunil.type, 'shop');
  assert.strictEqual(border.type, 'garage');
  assert.strictEqual(imran.online, true);
  assert.strictEqual(border.online, false, 'an offline garage is still in the directory');
  assert.ok(imran.km < 3 && imran.km < sunil.km && sunil.km < border.km);
  assert.ok(imran.eta >= 1);
  assert.deepStrictEqual(imran.loc, { lat: 21.24, lng: 81.63 }, 'a mechanic position stays coarse');
  assert.deepStrictEqual(sunil.loc, KM99, 'a shop location is the exact storefront');
  for (const g of r.data.garages) assert.strictEqual(g.phone, undefined, 'no phone numbers in a browse');
  // any signed-in role may browse
  assert.strictEqual((await mechNear.api(`/api/garages/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`)).status, 200);
});

test('a smaller radius trims the list', async () => {
  const r = await cust.api(`/api/garages/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}&radius=5`);
  assert.deepStrictEqual(r.data.garages.map((g) => g.name), ['Imran Khan'], 'only the 1.7 km garage is within 5 km');
});

test('distance follows the driver query location, including a colocated garage', async () => {
  const first = await cust.api(`/api/garages/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`);
  const moved = await cust.api(`/api/garages/nearby?lat=${KM17.lat}&lng=${KM17.lng}`);
  const before = first.data.garages.find((g) => g.id === mechNear.user.id);
  const after = moved.data.garages.find((g) => g.id === mechNear.user.id);
  assert.strictEqual(before.km, 1.8);
  assert.strictEqual(after.km, 0, 'zero is valid when the driver and garage are colocated');
  assert.strictEqual(after.online, before.online, 'distance does not change online status');
});

test('a blocked garage disappears from the search', async () => {
  assert.strictEqual((await admin.api('/api/admin/users/' + mechMid.user.id, { blocked: true })).status, 200);
  const r = await cust.api(`/api/garages/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`);
  assert.ok(!r.data.garages.some((g) => g.id === mechMid.user.id), 'blocked accounts are hidden');
  assert.strictEqual(r.data.count, 2, 'only the other garage and the shop remain');
});