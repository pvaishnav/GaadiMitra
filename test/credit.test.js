'use strict';
// EMI / pay-later through a lending partner (sandbox lender): offers, consent, disbursal, decline, reversal, webhook.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-credit-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); // never reuse data left by an earlier run
process.env.ADMIN_PHONES = '9000000001';
process.env.CREDIT_PROVIDER = 'sandbox'; process.env.CREDIT_WEBHOOK_SECRET = 'credit_whsec';
process.env.MIN_ORDER_RS = '0'; process.env.DELIVERY_FEE_RS = '0';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '200';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => server.close());

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
let admin, mech;
const webhook = (body, sig) => { const raw = JSON.stringify(body); return fetch(base + '/api/credit/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-credit-signature': sig === undefined ? require('../lib/credit').sign(raw) : sig }, body: raw }).then(async (r) => ({ status: r.status, data: await r.json() })); };

async function billedJob(phone, name, amount) {
  const j = (await mech.api('/api/jobs/direct', { customerPhone: phone, customerName: name, problem: 'Clutch plate change', vehicle: 'Tata Ace', loc: RAIPUR })).data;
  await mech.api(`/api/jobs/${j.id}/bill`, { items: [], labour: amount });
  return { job: j, cust: await signIn(phone, 'customer', name) };
}

test('setup', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner');
  mech = await signIn('9822233301', 'mechanic', 'Credit Mechanic');
  await admin.api('/api/admin/users/' + mech.user.id, { approved: true });
  const cfg = (await call()('/api/config')).data;
  assert.deepStrictEqual([cfg.credit.min, cfg.credit.max], [1000, 100000]);
});

test('offers show lender, tenure, EMI and APR; a no-cost offer carries a subvention WE pay, never the borrower', async () => {
  const { job, cust } = await billedJob('9811100501', 'Credit Cust', 3000);
  const o = (await cust.api('/api/credit/offers', { contextType: 'job', contextId: job.id })).data;
  assert.strictEqual(o.amount, 3000);
  assert.match(o.lender, /Sandbox Finance/); assert.match(o.consentText, /I repay the lender directly/);
  const nc = o.offers.find((x) => x.id === 'nc3');
  assert.deepStrictEqual([nc.noCost, nc.emi, nc.total, nc.aprPct, nc.subventionPct], [true, 1000, 3000, 0, 2.5], 'no-cost EMI: the borrower pays exactly the bill');
  const st = o.offers.find((x) => x.id === 'st6');
  assert.ok(st.total > 3000 && st.aprPct === 24 && st.kfsUrl, 'a standard EMI costs interest, with the APR and a Key Fact Statement link');
  assert.strictEqual((await call()('/api/credit/offers', { contextType: 'job', contextId: job.id })).status, 401);
  const other = await signIn('9811100502', 'customer', 'Someone Else');
  assert.strictEqual((await other.api('/api/credit/offers', { contextType: 'job', contextId: job.id })).status, 403, 'only the bill owner can finance it');
  assert.strictEqual((await cust.api('/api/credit/apply', { contextType: 'job', contextId: job.id, offerId: 'nc3' })).data.error, 'consent_required');
  assert.strictEqual((await cust.api('/api/credit/apply', { contextType: 'job', contextId: job.id, offerId: 'nope', consent: true })).data.error, 'bad_offer');
  const a = await cust.api('/api/credit/apply', { contextType: 'job', contextId: job.id, offerId: 'nc3', consent: true });
  assert.strictEqual(a.status, 201); assert.strictEqual(a.data.status, 'disbursed');
  const done = (await mech.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([done.status, done.paidAmount, done.due], ['completed', 3000, 0], 'the mechanic is paid the full bill');
  const pays = (await admin.api('/api/payments')).data.filter((p) => p.contextId === job.id);
  assert.deepStrictEqual([pays[0].method, pays[0].amount, pays[0].partnerFee, pays[0].partnerNet], ['credit_partner', 3000, 75, 2925]);
  assert.strictEqual((await cust.api('/api/credit/apply', { contextType: 'job', contextId: job.id, offerId: 'nc3', consent: true })).data.error, 'nothing_due');
  const e = (await mech.api('/api/rewards')).data.earnings;
  assert.strictEqual(e.online, 3000, 'partner-paid money settles like an online payment');
  const k = (await admin.api('/api/admin/kpis')).data;
  assert.deepStrictEqual([k.creditVolume, k.creditCost], [3000, 75]);
  const adm = (await admin.api('/api/admin/credit')).data;
  assert.deepStrictEqual([adm.volume, adm.subvention, adm.approved], [3000, 75, 1]);
  // the lender repeats its "disbursed" message: nothing is counted twice
  const app = (await cust.api('/api/credit/mine')).data[0];
  assert.strictEqual((await webhook({ event: 'disbursed', applicationId: app.id })).status, 200);
  assert.strictEqual((await mech.api('/api/jobs/' + job.id)).data.paidAmount, 3000);
  // cooling-off: the loan is cancelled, so the payment is undone and the bill is open again
  assert.strictEqual((await webhook({ event: 'cancelled', applicationId: app.id }, 'bad')).status, 400, 'unsigned webhooks are refused');
  assert.strictEqual((await webhook({ event: 'cancelled', applicationId: app.id })).status, 200);
  const back = (await mech.api('/api/jobs/' + job.id)).data;
  assert.deepStrictEqual([back.status, back.paidAmount, back.due], ['billed', 0, 3000]);
  assert.strictEqual((await admin.api('/api/payments')).data.find((p) => p.contextId === job.id).status, 'reversed');
});

test('declined applications leave the bill unchanged; amounts outside the range are not offered', async () => {
  const { job, cust } = await billedJob('9811100000', 'Declined Cust', 4000); // numbers ending 0000 are declined by the sandbox lender
  const a = (await cust.api('/api/credit/apply', { contextType: 'job', contextId: job.id, offerId: 'st6', consent: true })).data;
  assert.strictEqual(a.status, 'rejected');
  assert.strictEqual((await mech.api('/api/jobs/' + job.id)).data.due, 4000);
  const tiny = await billedJob('9811100503', 'Tiny Bill', 500);
  const r = await tiny.cust.api('/api/credit/offers', { contextType: 'job', contextId: tiny.job.id });
  assert.strictEqual(r.status, 409); assert.deepStrictEqual([r.data.min, r.data.max], [1000, 100000]);
  const big = await billedJob('9811100504', 'Big Bill', 60000);
  assert.strictEqual((await big.cust.api('/api/credit/apply', { contextType: 'job', contextId: big.job.id, offerId: 'st12', consent: true })).data.status, 'rejected', 'above the lender limit');
});

test('parts orders can be financed once a store has accepted them', async () => {
  const cust = await signIn('9811100505', 'customer', 'Parts Buyer');
  const shop = await signIn('9844433301', 'shop', 'Credit Store');
  await admin.api('/api/admin/users/' + shop.user.id, { approved: true });
  await shop.api('/api/me', { loc: { lat: 21.2600, lng: 81.6350 }, radiusKm: 30 });
  const o = (await cust.api('/api/orders', { state: 'Chhattisgarh', catalogueCode: 'CI-40-9751', qty: 2, vehicle: 'Tata 407', loc: RAIPUR })).data;
  assert.strictEqual((await cust.api('/api/credit/offers', { contextType: 'order', contextId: o.id })).data.error, 'not_ready', 'not before a store has taken the order');
  await shop.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  const off = (await cust.api('/api/credit/offers', { contextType: 'order', contextId: o.id })).data;
  assert.strictEqual(off.amount, 2188);
  assert.strictEqual((await cust.api('/api/credit/apply', { contextType: 'order', contextId: o.id, offerId: 'nc3', consent: true })).data.status, 'disbursed');
  const after = (await cust.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual([after.paidAmount, after.due], [2188, 0]);
});
