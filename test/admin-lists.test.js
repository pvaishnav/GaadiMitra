'use strict';
// Staff lists page from the server: the jobs list by status and search, the people list by search and
// "awaiting approval", each one page at a time with "show more". Without these options both lists answer as before.
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-admin-lists-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
process.env.ADMIN_PHONES = '9000000021';
process.env.ACCOUNTANT_PHONES = '9000000022';
const server = require('../server');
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

let admin, acct;
const jobIds = [];
test('the jobs list filters by status, searches and pages', async () => {
  admin = await signIn('9000000021', 'customer', 'Owner');
  acct = await signIn('9000000022', 'customer', 'Meera');
  const names = ['Mohan', 'Sohan', 'Rohan'];
  for (let i = 0; i < names.length; i += 1) {
    const c = await signIn('97333300' + (10 + i), 'customer', names[i]);
    const j = await c.api('/api/jobs', { problem: i === 1 ? 'brake noise' : 'clutch slip', vehicle: 'Tata Ace', loc: HERE });
    assert.ok(j.status === 200 || j.status === 201, 'job created');
    jobIds.push(j.data.id);
    if (i === 2) assert.strictEqual((await c.api(`/api/jobs/${j.data.id}/status`, { status: 'cancelled', reason: 'Fixed it myself' })).status, 200);
  }

  const legacy = await admin.api('/api/admin/jobs');
  assert.ok(Array.isArray(legacy.data), 'no options: the plain list as before');

  const open = (await acct.api('/api/admin/jobs?status=open')).data;
  assert.deepStrictEqual(open.items.map((j) => j.id).sort(), jobIds.slice(0, 2).sort());
  assert.strictEqual(open.total, 2);
  const done = (await admin.api('/api/admin/jobs?status=cancelled')).data;
  assert.deepStrictEqual(done.items.map((j) => j.id), [jobIds[2]]);

  assert.deepStrictEqual((await admin.api('/api/admin/jobs?q=brake')).data.items.map((j) => j.id), [jobIds[1]], 'by problem');
  assert.deepStrictEqual((await admin.api('/api/admin/jobs?q=sohan')).data.items.map((j) => j.id), [jobIds[1]], 'by the driver\'s name');
  assert.deepStrictEqual((await admin.api('/api/admin/jobs?q=9733330012')).data.items.map((j) => j.id), [jobIds[2]], 'by the driver\'s number');

  const p1 = (await admin.api('/api/admin/jobs?limit=2')).data;
  assert.deepStrictEqual([p1.items.length, p1.total, p1.more], [2, 3, true]);
  const p2 = (await admin.api('/api/admin/jobs?limit=2&offset=2')).data;
  assert.deepStrictEqual([p2.items.length, p2.more], [1, false]);
  assert.ok(!p1.items.some((j) => j.id === p2.items[0].id), 'the next page does not repeat the first');

  assert.strictEqual((await admin.api('/api/admin/jobs?status=nope')).data.error, 'bad_status');
  assert.strictEqual((await admin.api('/api/admin/jobs?limit=0')).data.error, 'bad_page');
  assert.strictEqual((await admin.api('/api/admin/jobs?limit=500')).data.error, 'bad_page');
  const cust = await signIn('9733330099', 'customer', 'Nobody');
  assert.strictEqual((await cust.api('/api/admin/jobs?status=open')).status, 403);
});

test('the people list searches, shows those awaiting approval and pages', async () => {
  const m1 = await signIn('9744440001', 'mechanic', 'Imran Khan');
  await signIn('9744440002', 'shop', 'Kumar Parts');
  await admin.api('/api/admin/users/' + m1.user.id, { approved: true });

  const legacy = (await admin.api('/api/admin/users')).data;
  assert.ok(Array.isArray(legacy), 'no options: the plain list the dashboard counts');

  const waiting = (await admin.api('/api/admin/users?f=waiting')).data;
  assert.deepStrictEqual(waiting.items.map((x) => x.name), ['Kumar Parts'], 'approved partners and drivers are not waiting');
  const count = (await admin.api('/api/admin/users?f=waiting&limit=1')).data;
  assert.deepStrictEqual([count.items.length, count.total], [1, 1], 'the dashboard counts those waiting from one row and the total');
  assert.strictEqual(waiting.items[0].kycStatus, 'none', 'the approval review shows the identity check state');
  assert.ok('loc' in waiting.items[0] && 'radiusKm' in waiting.items[0], 'and where the partner works');
  assert.deepStrictEqual((await admin.api('/api/admin/users?q=imran')).data.items.map((x) => x.name), ['Imran Khan']);
  assert.deepStrictEqual((await admin.api('/api/admin/users?q=9744440002')).data.items.map((x) => x.name), ['Kumar Parts']);

  const all = (await admin.api('/api/admin/users?limit=100')).data;
  const p1 = (await admin.api('/api/admin/users?limit=3')).data;
  const p2 = (await admin.api('/api/admin/users?limit=3&offset=3')).data;
  assert.strictEqual(p1.total, all.total);
  assert.strictEqual(p1.more, all.total > 3);
  assert.deepStrictEqual([...p1.items, ...p2.items].map((x) => x.id), all.items.slice(0, 6).map((x) => x.id), 'pages follow on');

  assert.strictEqual((await admin.api('/api/admin/users?f=other')).data.error, 'bad_filter');
  assert.strictEqual((await acct.api('/api/admin/users?q=x')).status, 403, 'the people list is for admins');
});
