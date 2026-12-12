'use strict';
// Voice support for customers: the voice app diagnoses a breakdown, then dispatches a mechanic
// (POST /api/jobs with the diagnosis payload and the live location) and searches nearby garages.
// These tests pin the server-side contract the voice flow relies on.
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-voice-dispatch-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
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
  return { api: call(cookie), user: (await r.json()).user };
}

// Raipur and offsets: ~1.7 km (inside the default 10 km mechanic radius) and ~14 km (outside).
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const KM17 = { lat: 21.2361, lng: 81.6337 };
const KM14 = { lat: 21.3764, lng: 81.6296 };

let cust, mechNear, mechFar, shop;

test('sign-up: customer, one mechanic inside the radius and one outside, a parts shop', async () => {
  cust = await signIn('9810000001', 'customer', 'Mohan Yadav');
  mechNear = await signIn('9820000001', 'mechanic', 'Imran Khan');
  mechFar = await signIn('9820000002', 'mechanic', 'Border Line');
  shop = await signIn('9840000001', 'shop', 'Sunil Parts');
  // the far mechanic opts into a small radius so the alert boundary stays testable
  assert.strictEqual((await mechFar.api('/api/me', { radiusKm: 10 })).status, 200);
  assert.strictEqual((await mechNear.api('/api/mechanic/status', { online: true, ...KM17 })).status, 200);
  assert.strictEqual((await mechFar.api('/api/mechanic/status', { online: true, ...KM14 })).status, 200);
  assert.strictEqual((await shop.api('/api/me', { loc: KM17, radiusKm: 10 })).status, 200);
});

let diagnosis;
test('voice diagnosis: the app hears the problem and gets the payload it dispatches with', async () => {
  const r = await cust.api('/api/diagnose', { text: 'overheating', vehicleText: 'Maruti Swift', whenText: '', state: 'Chhattisgarh' });
  assert.strictEqual(r.status, 200);
  diagnosis = r.data;
  assert.strictEqual(diagnosis.status, 'ok');
  assert.ok(diagnosis.symptom && diagnosis.symptom.id, 'a known symptom id to dispatch with');
  assert.ok(['red', 'amber', 'green'].includes(diagnosis.light), 'a traffic light for the mechanic');
  assert.ok(diagnosis.cost && diagnosis.cost.min <= diagnosis.cost.max, 'a cost estimate to share');
});

test('voice dispatch: creating the job with the diagnosis and live location opens tracking', async () => {
  const r = await cust.api('/api/jobs', {
    problem: 'overheating · Maruti Swift', vehicle: 'Maruti Swift',
    symptomId: diagnosis.symptom.id, light: diagnosis.light,
    estimate: { min: diagnosis.cost.min, max: diagnosis.cost.max },
    loc: RAIPUR, sos: false,
  });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.data.status, 'requested');
  assert.strictEqual(r.data.symptomId, diagnosis.symptom.id);
  assert.strictEqual(r.data.light, diagnosis.light);
  // the customer sees their own exact location and a timeline for live tracking
  const view = await cust.api('/api/jobs/' + r.data.id);
  assert.strictEqual(view.status, 200);
  assert.strictEqual(view.data.customerLoc.lat, RAIPUR.lat);
  assert.strictEqual(view.data.customerLoc.lng, RAIPUR.lng);
  assert.strictEqual(view.data.timeline[0].s, 'requested');
});

test('mechanic alert: the job reaches mechanics inside their radius, not outside it', async () => {
  const near = await mechNear.api('/api/jobs/nearby');
  assert.strictEqual(near.status, 200);
  const mine = near.data.find((j) => j.problem.includes('overheating'));
  assert.ok(mine, 'the job is offered to the nearby mechanic');
  assert.ok(mine.km <= 10 && mine.eta != null, 'with distance and an ETA');
  assert.ok(mine.approx, 'only an approximate location is exposed before acceptance');
  const far = await mechFar.api('/api/jobs/nearby');
  assert.strictEqual(far.data.find((j) => j.problem.includes('overheating')), undefined, 'a mechanic 14 km away does not get it');
});

test('double dispatch: a second voice request reuses the live job instead of creating a duplicate', async () => {
  const r = await cust.api('/api/jobs', { problem: 'again', vehicle: '', loc: RAIPUR, sos: false });
  assert.strictEqual(r.status, 409);
  assert.strictEqual(r.data.error, 'active_job_exists');
  assert.ok(r.data.jobId, 'the voice app can open the tracking of the existing job');
});

test('voice dispatch guards: no session and no location are refused', async () => {
  const anon = call();
  assert.strictEqual((await anon('/api/jobs', { problem: 'x', loc: RAIPUR })).status, 401);
  assert.strictEqual((await cust.api('/api/jobs', { problem: 'x', sos: false })).status, 400, 'the voice app falls back to the form when GPS fails');
});

test('voice garage search: nearby garages and shops, nearest first, with what is needed to speak them', async () => {
  const r = await cust.api(`/api/garages/nearby?lat=${RAIPUR.lat}&lng=${RAIPUR.lng}`);
  assert.strictEqual(r.status, 200);
  assert.ok(r.data.count >= 2, 'the nearby mechanic and the shop both show up');
  const km = r.data.garages.map((g) => g.km);
  assert.deepStrictEqual(km, [...km].sort((a, b) => a - b), 'sorted nearest first');
  const types = new Set(r.data.garages.map((g) => g.type));
  assert.ok(types.has('garage') && types.has('shop'), 'mechanics as garages and shops as part shops');
  r.data.garages.forEach((g) => { assert.ok(g.name && g.km != null, 'enough to announce: name and distance'); });
});