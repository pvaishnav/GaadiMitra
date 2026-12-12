'use strict';
// Staff to-do list: a driver's problem report on a job is closed by staff with a note both sides see,
// and money paid for an order that never came is recorded as refunded by hand.
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-attention-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.AUTO_APPROVE = '1';
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
process.env.ADMIN_PHONES = '9000000011';
process.env.ACCOUNTANT_PHONES = '9000000012';
const server = require('../server');
const store = require('../lib/store');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.close(); });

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
const NEAR = { lat: 21.2361, lng: 81.6337 };

let admin, acct, cust, mech;
test('a driver reports a problem during the work; staff see it and close it with a note both sides see', async () => {
  admin = await signIn('9000000011', 'customer', 'Owner');
  acct = await signIn('9000000012', 'customer', 'Meera');
  cust = await signIn('9711110001', 'customer', 'Mohan');
  mech = await signIn('9722220001', 'mechanic', 'Imran');
  await mech.api('/api/mechanic/status', { online: true, ...NEAR });
  const job = (await cust.api('/api/jobs', { problem: 'clutch slip', vehicle: 'Tata Ace', loc: HERE })).data;
  await mech.api(`/api/jobs/${job.id}/accept`, {});
  for (const s of ['en_route', 'arrived', 'working']) assert.strictEqual((await mech.api(`/api/jobs/${job.id}/status`, { status: s })).status, 200);
  assert.strictEqual((await cust.api(`/api/jobs/${job.id}/status`, { status: 'issue', reason: 'Asking for more money' })).status, 200);

  const at = (await admin.api('/api/admin/attention')).data;
  assert.ok(at.issues.some((j) => j.id === job.id && j.issue.reason === 'Asking for more money'));
  assert.strictEqual((await cust.api('/api/admin/attention')).status, 403, 'drivers cannot see the staff list');

  assert.strictEqual((await mech.api(`/api/jobs/${job.id}/status`, { status: 'issue_closed', reason: 'x' })).status, 409, 'only staff close a report');
  assert.strictEqual((await admin.api(`/api/jobs/${job.id}/status`, { status: 'issue_closed' })).data.error, 'reason_required');
  const closed = await acct.api(`/api/jobs/${job.id}/status`, { status: 'issue_closed', reason: 'Spoke to both; bill stays at the estimate' });
  assert.strictEqual(closed.status, 200);
  const seen = (await cust.api('/api/jobs/' + job.id)).data.issue;
  assert.deepStrictEqual([seen.closed, seen.note], [true, 'Spoke to both; bill stays at the estimate']);
  assert.ok(!(await admin.api('/api/admin/attention')).data.issues.some((j) => j.id === job.id), 'gone from the to-do list');
});

test('money paid for an order that never came is owed back; staff record a hand refund with a reference', async () => {
  const o = await store.add('orders', { id: 'GM-T1', customerId: cust.user.id, part: 'clutch plate', qty: 1, status: 'no_store', paidAmount: 1850, refunded: 0, createdAt: new Date().toISOString() });
  const at = (await acct.api('/api/admin/attention')).data;
  const row = at.refunds.find((x) => x.id === o.id);
  assert.deepStrictEqual([row.owed, row.customer], [1850, 'Mohan']);
  assert.strictEqual((await cust.api(`/api/admin/orders/${o.id}/refund`, { reference: 'UTR1' })).status, 403);
  assert.strictEqual((await acct.api(`/api/admin/orders/${o.id}/refund`, {})).data.error, 'reference_required_for_manual_refund');
  assert.strictEqual((await acct.api(`/api/admin/orders/${o.id}/refund`, { amount: 5000, reference: 'UTR1' })).data.error, 'bad_amount');
  const r = await acct.api(`/api/admin/orders/${o.id}/refund`, { amount: 1000, reference: 'UTR123' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.refunded, 1000);
  assert.strictEqual((await acct.api('/api/admin/attention')).data.refunds.find((x) => x.id === o.id).owed, 850);
  await admin.api(`/api/admin/orders/${o.id}/refund`, { reference: 'CASH-2' });
  assert.ok(!(await admin.api('/api/admin/attention')).data.refunds.some((x) => x.id === o.id), 'fully refunded');
  assert.strictEqual((await admin.api(`/api/admin/orders/${o.id}/refund`, { reference: 'again' })).data.error, 'nothing_due');
});

test('a paid repair job that was then cancelled shows as refund owed, and staff record the hand refund', async () => {
  const j = await store.add('jobs', { id: 'JB-T1', customerId: cust.user.id, mechanicId: mech.user.id, problem: 'Clutch', status: 'cancelled', paidAmount: 1200, refunded: 0, createdAt: new Date().toISOString(), timeline: [] });
  const row = (await acct.api('/api/admin/attention')).data.refunds.find((x) => x.id === j.id);
  assert.deepStrictEqual([row.kind, row.owed], ['job', 1200]);
  assert.strictEqual((await cust.api(`/api/admin/jobs/${j.id}/refund`, { reference: 'X' })).status, 403);
  const r = await acct.api(`/api/admin/jobs/${j.id}/refund`, { amount: 1200, reference: 'UTR777' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual((await acct.api(`/api/admin/jobs/${j.id}/refund`, { amount: 1200, reference: 'UTR777' })).data.refunded, 1200, 'the same reference twice is one refund');
  assert.ok(!(await acct.api('/api/admin/attention')).data.refunds.some((x) => x.id === j.id));
});

test('staff cannot delete their own account (the role changes first, like staff erase)', async () => {
  const r = await acct.api('/api/me/delete', { confirm: 'DELETE' });
  assert.deepStrictEqual([r.status, r.data.error], [409, 'change_role_first']);
});
