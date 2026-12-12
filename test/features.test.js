'use strict';
// Feature tests for the June batch: UPI (payUpi + self-recorded upi_direct), SOS breakdown jobs,
// on-duty mechanic beacon, digital service book / fleet dashboard, and WhatsApp webhooks.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-features-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); // never reuse data left by an earlier run
process.env.ADMIN_PHONES = '9000000001';
process.env.WHATSAPP_NOTIFY_DEMO = '1'; // record every WhatsApp message in wa_outbox instead of sending
process.env.WHATSAPP_VERIFY_TOKEN = 'verify-me';
process.env.OTP_IP_LIMIT = '200';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => server.close());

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
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  const cookie = r.headers.get('set-cookie');
  return { api: call(cookie.split(';')[0]), user: (await r.json()).user };
}
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const NEAR = { lat: 21.2361, lng: 81.6337 };  // ~1.7 km from RAIPUR
const MID = { lat: 21.3900, lng: 81.6300 };   // ~15 km from RAIPUR: outside a 10 km radius, inside the 25 km SOS radius

let admin, cust, cust2, cust3, mech, mechFar;
const waitFor = async (fn, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout waiting for condition'); await new Promise((r) => setTimeout(r, 100)); } };
const outbox = async () => (await admin.api('/api/whatsapp/outbox')).data.messages;

test('sign in; admin approves both mechanics', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner');
  cust = await signIn('9811112222', 'customer', 'Mohan Yadav');
  cust2 = await signIn('9811113333', 'customer', 'Sunita Devi');
  cust3 = await signIn('9877777777', 'customer', 'Ravi Kumar');
  mech = await signIn('9822222222', 'mechanic', 'Imran Khan');
  mechFar = await signIn('9833333333', 'mechanic', 'Bilal Khan');
  for (const m of [mech, mechFar]) assert.strictEqual((await admin.api('/api/admin/users/' + m.user.id, { approved: true })).data.approved, true);
  // mechFar keeps the tight 10 km radius so SOS-vs-normal dispatch stays testable (the platform default is now 10000 km)
  assert.strictEqual((await mechFar.api('/api/me', { radiusKm: 10 })).data.radiusKm, 10);
  assert.strictEqual((await mech.api('/api/mechanic/status', { online: true, ...NEAR })).data.online, true);
  assert.strictEqual((await mechFar.api('/api/mechanic/status', { online: true, ...MID })).data.online, true);
});

let jobA;
test('UPI ids are validated and stored lowercase; customers and mechanics can both set one', async () => {
  assert.strictEqual((await mech.api('/api/me', { upi: 'not a upi id' })).status, 400);
  assert.strictEqual((await mech.api('/api/me', { upi: 'Imran@ybl' })).data.upi, 'imran@ybl');
  assert.strictEqual((await cust.api('/api/me', { upi: 'mohan@okaxis' })).data.upi, 'mohan@okaxis');
  assert.strictEqual((await cust.api('/api/me', { upi: '' })).data.upi, null, 'an empty value clears it');
  assert.strictEqual((await cust.api('/api/me', { upi: 'mohan@okaxis' })).data.upi, 'mohan@okaxis');
  assert.strictEqual((await cust.api('/api/me', { vehicles: [{ reg: 'mp09ab1234', model: 'Tata Ace' }] })).data.vehicles[0].reg, 'MP09AB1234');
});

test('a billed job exposes payUpi to the customer, and the customer can self-record a UPI payment', async () => {
  const r = await cust.api('/api/jobs', { problem: 'Clutch slipping', vehicle: 'Tata Ace', loc: RAIPUR });
  assert.strictEqual(r.status, 201);
  jobA = r.data;
  const seen = await mech.api(`/api/jobs/nearby?lat=${NEAR.lat}&lng=${NEAR.lng}`);
  assert.ok(seen.data.find((j) => j.id === jobA.id));
  assert.strictEqual((await mech.api(`/api/jobs/${jobA.id}/accept`, {})).status, 200);
  await mech.api(`/api/jobs/${jobA.id}/status`, { status: 'en_route' });
  await mech.api(`/api/jobs/${jobA.id}/status`, { status: 'arrived' });
  await mech.api(`/api/jobs/${jobA.id}/status`, { status: 'working' });
  const billed = await mech.api(`/api/jobs/${jobA.id}/bill`, { items: [{ label: 'Clutch plate', qty: 1, price: 1850 }], labour: 650 });
  assert.strictEqual(billed.data.bill.total, 2500);

  const view = (await cust.api('/api/jobs/' + jobA.id)).data;
  assert.deepStrictEqual(view.payUpi, { upi: 'imran@ybl', name: 'Imran Khan', amount: 2500 }, 'customer sees the mechanic UPI intent');
  assert.strictEqual((await mech.api('/api/jobs/' + jobA.id)).data.payUpi, null, 'the mechanic never sees their own payUpi card');

  // only the paying customer may self-record a upi_direct payment; a stranger cannot
  assert.strictEqual((await cust2.api('/api/payments/offline', { contextType: 'job', contextId: jobA.id, amount: 2500, method: 'upi_direct', reference: 'X1' })).status, 403);
  assert.strictEqual((await cust.api('/api/payments/offline', { contextType: 'job', contextId: jobA.id, amount: 99999, method: 'upi_direct' })).status, 400, 'more than due is rejected');
  assert.strictEqual((await cust.api('/api/payments/offline', { contextType: 'job', contextId: jobA.id, amount: 500, method: 'cheque' })).status, 403, 'only upi_direct may be self-recorded');

  const part = await cust.api('/api/payments/offline', { contextType: 'job', contextId: jobA.id, amount: 1000, method: 'upi_direct', reference: 'UTR998877' });
  assert.strictEqual(part.status, 201);
  assert.strictEqual(part.data.status, 'claimed', 'the customer\'s own word waits for the mechanic to confirm the money arrived');
  assert.strictEqual(part.data.method, 'upi_direct');
  const mid = (await cust.api('/api/jobs/' + jobA.id)).data;
  assert.strictEqual(mid.status, 'billed', 'a partial UPI payment leaves the job open');
  assert.strictEqual(mid.payUpi.amount, 1500, 'the UPI intent shrinks to the remaining due');
  assert.deepStrictEqual([mid.paidAmount, mid.claimedAmount], [0, 1000], 'not counted as paid until confirmed');

  const rest = await cust.api('/api/payments/offline', { contextType: 'job', contextId: jobA.id, amount: 1500, method: 'upi_direct', reference: 'UTR998878' });
  assert.strictEqual(rest.status, 201);
  let done = (await cust.api('/api/jobs/' + jobA.id)).data;
  assert.deepStrictEqual([done.status, done.payState, done.due], ['billed', 'claimed', 0], 'claimed in full, but not paid yet');
  assert.strictEqual((await cust.api(`/api/payments/${part.data.id}/received`, {})).status, 403, 'only the person paid confirms receipt');
  for (const p of [part, rest]) assert.strictEqual((await mech.api(`/api/payments/${p.data.id}/received`, {})).data.status, 'confirmed');
  done = (await cust.api('/api/jobs/' + jobA.id)).data;
  assert.strictEqual(done.status, 'completed', 'full payment, confirmed by the mechanic, completes the job');
  assert.strictEqual(done.payUpi, null, 'nothing to pay after completion');
});

let jobSos, jobB, jobSos2;
test('an SOS breakdown job is flagged, reaches mechanics beyond their radius, and sorts first', async () => {
  jobSos = (await cust2.api('/api/jobs', { problem: 'Eicher breakdown on highway', vehicle: 'Eicher 1109', loc: RAIPUR, sos: true })).data;
  assert.strictEqual(jobSos.sos, true);
  jobB = (await cust.api('/api/jobs', { problem: 'Overheating', vehicle: 'Tata Ace', loc: RAIPUR })).data;
  assert.strictEqual(jobB.sos, false);

  // the broadcast reached the demo outbox for mechanics within the SOS radius
  const sosMsg = await waitFor(async () => (await outbox()).find((m) => m.kind === 'sos' && m.to === mechFar.user.phone));
  assert.match(sosMsg.text, /Eicher/);
  assert.ok((await outbox()).some((m) => m.kind === 'sos' && m.to === mech.user.phone));

  // far mechanic: SOS only (15 km is outside a 10 km radius but inside SOS_RADIUS_KM)
  const farList = await mechFar.api(`/api/jobs/nearby?lat=${MID.lat}&lng=${MID.lng}`);
  const farIds = farList.data.map((j) => j.id);
  assert.ok(farIds.includes(jobSos.id), 'SOS reaches past the normal radius');
  assert.ok(!farIds.includes(jobB.id), 'the normal job stays inside the customer radius');
  assert.strictEqual(farList.data.find((j) => j.id === jobSos.id).sos, true);

  // near mechanic sees both, SOS first even though the normal job is closer
  const nearList = await mech.api(`/api/jobs/nearby?lat=${NEAR.lat}&lng=${NEAR.lng}`);
  const ids = nearList.data.map((j) => j.id);
  assert.ok(ids.indexOf(jobSos.id) < ids.indexOf(jobB.id), 'SOS sorts above the closer normal job');
});

test('the on-duty beacon reports open jobs and needs a location and the mechanic role', async () => {
  const ping = await mech.api('/api/mechanic/beacon', NEAR);
  assert.strictEqual(ping.status, 200);
  assert.deepStrictEqual({ ok: ping.data.ok, online: ping.data.online, approved: ping.data.approved, openJobs: ping.data.openJobs }, { ok: true, online: true, approved: true, openJobs: 2 });
  const farPing = await mechFar.api('/api/mechanic/beacon', MID);
  assert.strictEqual(farPing.data.openJobs, 1, 'the far mechanic only has the SOS job in range');
  assert.strictEqual((await mech.api('/api/mechanic/beacon', {})).status, 400, 'location required');
  assert.strictEqual((await cust.api('/api/mechanic/beacon', NEAR)).status, 403, 'customers cannot beacon');

  await mech.api(`/api/jobs/${jobB.id}/accept`, {});
  assert.strictEqual((await mech.api('/api/mechanic/beacon', NEAR)).data.openJobs, 1, 'taking a job removes it from the open count');
});

test('the service book and fleet dashboard aggregate completed work per vehicle', async () => {
  // finish the still-open jobB first so the book sees both Tata Ace repairs
  await mech.api(`/api/jobs/${jobB.id}/status`, { status: 'en_route' });
  await mech.api(`/api/jobs/${jobB.id}/status`, { status: 'arrived' });
  await mech.api(`/api/jobs/${jobB.id}/status`, { status: 'working' });
  await mech.api(`/api/jobs/${jobB.id}/bill`, { items: [{ label: 'Radiator', qty: 1, price: 2000 }], labour: 500 });
  const upiB = (await cust.api('/api/payments/offline', { contextType: 'job', contextId: jobB.id, amount: 2500, method: 'upi_direct', reference: 'UTR444444' })).data;
  await mech.api(`/api/payments/${upiB.id}/received`, {}); // the mechanic confirms the UPI arrived

  const g = await cust.api('/api/garage');
  assert.strictEqual(g.status, 200);
  const v = g.data.vehicles.find((x) => x.reg === 'MP09AB1234');
  assert.ok(v, 'the saved vehicle shows up in the book');
  assert.strictEqual(v.services, 2, 'jobA and jobB were both for the Tata Ace');
  assert.strictEqual(v.spend, 5000);
  assert.ok(v.lastAt && v.history.length === 2 && v.history.every((e) => e.kind === 'repair'));
  assert.ok(v.history.some((e) => e.jobId === jobA.id));
  assert.ok(g.data.history.some((e) => e.kind === 'repair' && e.title === 'Clutch slipping' && e.amount === 2500));
  // the SOS job is still open, so it must not appear in the book yet
  assert.ok(!g.data.history.some((e) => e.jobId === jobSos.id));

  const f = await cust.api('/api/fleet');
  assert.strictEqual(f.data.totals.repairs, 2);
  assert.strictEqual(f.data.totals.parts, 0);
  assert.strictEqual(f.data.totals.spend, 5000);
  assert.strictEqual(f.data.vehicles[0].spend, 5000);
  assert.strictEqual(f.data.unassignedSpend, 0, 'both repairs are matched to the saved vehicle');

  // a job for an unsaved vehicle counts as unassigned spend
  const jobC = (await cust.api('/api/jobs', { problem: 'Tyre burst', vehicle: 'Ashok Leyland', loc: RAIPUR })).data;
  await mech.api(`/api/jobs/${jobC.id}/accept`, {});
  await mech.api(`/api/jobs/${jobC.id}/status`, { status: 'en_route' });
  await mech.api(`/api/jobs/${jobC.id}/status`, { status: 'arrived' });
  await mech.api(`/api/jobs/${jobC.id}/status`, { status: 'working' });
  await mech.api(`/api/jobs/${jobC.id}/bill`, { items: [{ label: 'Tyre 11.00-20', qty: 2, price: 6000 }], labour: 400 });
  const upiC = (await cust.api('/api/payments/offline', { contextType: 'job', contextId: jobC.id, amount: 12400, method: 'upi_direct', reference: 'UTR555555' })).data;
  await mech.api(`/api/payments/${upiC.id}/received`, {});
  const f2 = await cust.api('/api/fleet');
  assert.strictEqual(f2.data.totals.repairs, 3);
  assert.strictEqual(f2.data.unassignedSpend, 12400, 'repair with no saved matching vehicle is unassigned');
});

test('WhatsApp webhook: Meta verification challenge, wrong token rejected, STOP opts a user out', async () => {
  const ok = await fetch(base + '/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=challenge-42');
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(await ok.text(), 'challenge-42', 'the challenge comes back as plain text');
  const bad = await fetch(base + '/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=x');
  assert.strictEqual(bad.status, 403);

  // a normal inbound message is accepted
  const post = (body) => fetch(base + '/api/whatsapp/webhook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const msg = (from, text) => ({ entry: [{ changes: [{ value: { messages: [{ from, type: 'text', timestamp: new Date().toISOString(), text: { body: text } }] } }] }] });
  assert.strictEqual((await post(msg('9198333333333', 'hello'))).status, 200);

  // STOP for mechFar: the next SOS broadcast must skip him but still reach the near mechanic
  assert.strictEqual((await post(msg('91' + mechFar.user.phone, 'STOP'))).status, 200);
  const before = (await outbox()).filter((m) => m.to === mechFar.user.phone).length;
  const jobSos3 = (await cust3.api('/api/jobs', { problem: 'Bolero SOS call', vehicle: 'Bolero', loc: RAIPUR, sos: true })).data;
  assert.strictEqual(jobSos3.sos, true);
  await waitFor(async () => (await outbox()).some((m) => m.kind === 'sos' && m.to === mech.user.phone && m.text.includes('Bolero SOS call')));
  const after = (await outbox()).filter((m) => m.to === mechFar.user.phone).length;
  assert.strictEqual(after, before, 'an opted-out user gets no further WhatsApp messages');

  // START brings them back
  assert.strictEqual((await post(msg('91' + mechFar.user.phone, 'start'))).status, 200);
  jobSos2 = (await cust.api('/api/jobs', { problem: 'Mahindra SOS again', vehicle: 'Mahindra', loc: NEAR, sos: true })).data;
  assert.strictEqual(jobSos2.sos, true);
  await waitFor(async () => (await outbox()).some((m) => m.kind === 'sos' && m.to === mechFar.user.phone && m.text.includes('Mahindra SOS again')));
});