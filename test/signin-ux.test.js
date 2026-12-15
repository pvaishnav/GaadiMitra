'use strict';
// Sign-in on a weak phone and network: typing mistakes must not cost a person their code.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-signin-ux-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.OTP_IP_LIMIT = '100';
process.env.NO_SWEEPER = '1';
delete process.env.AUTO_APPROVE;
const server = require('../server');
const auth = require('../lib/auth');
const pushLib = require('../lib/push');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => server.close());

const post = async (p, body) => {
  const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};
const memStore = () => { const m = new Map(); return { kvGet: async (k) => m.get(k) || null, kvSet: async (k, v) => { m.set(k, v); }, kvDel: async (k) => { m.delete(k); } }; };

test('a number typed with a leading 0 is accepted', async () => {
  const r = await post('/api/auth/otp', { phone: '09811122233' });
  assert.strictEqual(r.status, 200);
});

test('a missing name or role does not use up the code', async () => {
  const phone = '9811100001';
  const otp = await post('/api/auth/otp', { phone });
  const noName = await post('/api/auth/verify', { phone, code: otp.data.devCode, name: '000000', role: 'customer' }); // digits are not a name
  assert.strictEqual(noName.data.error, 'name_required');
  const noRole = await post('/api/auth/verify', { phone, code: otp.data.devCode, name: 'Ravi', role: 'nope' });
  assert.strictEqual(noRole.data.error, 'role_required');
  const ok = await post('/api/auth/verify', { phone, code: otp.data.devCode, name: 'Ravi', role: 'customer' });
  assert.strictEqual(ok.status, 200, 'the same code still works after the form was fixed');
  assert.strictEqual((await post('/api/auth/verify', { phone, code: otp.data.devCode, name: 'Ravi', role: 'customer' })).status, 401, 'and is then used up');
});

test('a wrong code stays "bad_code" until it is used up, then the person is told to ask for a new one', async () => {
  const phone = '9811100002';
  await post('/api/auth/otp', { phone });
  for (let i = 0; i < 4; i++) assert.strictEqual((await post('/api/auth/verify', { phone, code: '000001', name: 'Sita', role: 'customer' })).data.error, 'bad_code');
  assert.strictEqual((await post('/api/auth/verify', { phone, code: '000001', name: 'Sita', role: 'customer' })).data.error, 'code_expired');
  assert.strictEqual((await post('/api/auth/verify', { phone, code: '000001', name: 'Sita', role: 'customer' })).data.error, 'code_expired', 'no code pending');
});

test('a second "send" within seconds keeps the code that is already on its way', async () => {
  const store = memStore();
  await store.kvSet('otp:9811100003', { h: 'abc', tries: 0, via: 'whatsapp', at: Date.now() - 3000 });
  const r = await auth.startOtp(store, '9811100003', {});
  assert.strictEqual(r.repeat, true);
  assert.strictEqual((await store.kvGet('otp:9811100003')).h, 'abc', 'code not replaced');
  await store.kvSet('otp:9811100003', { h: 'abc', tries: 0, via: 'whatsapp', at: Date.now() - 60000 });
  assert.notStrictEqual((await auth.startOtp(store, '9811100003', { local: true }).catch(() => ({}))).repeat, true, 'after 20 s a resend goes out');
});

test('a phone belongs to one person: signing in as someone else moves the push token', async () => {
  const store = memStore();
  const push = pushLib.make(store);
  const token = 'tok_' + 'x'.repeat(30);
  await push.register('U1', token, 'android', 'hi');
  await push.register('U2', token, 'android', 'hi');
  assert.deepStrictEqual(await store.kvGet('devices:U1'), [], 'the earlier user no longer gets this phone\'s alerts');
  assert.strictEqual((await store.kvGet('devices:U2')).length, 1);
});

test('a code used up in its first seconds is replaced on resend, not "kept"', async () => {
  const store = memStore();
  await store.kvSet('otp:9811100004', { h: 'dead', tries: 5, via: 'whatsapp', at: Date.now() - 2000 });
  const r = await auth.startOtp(store, '9811100004', { local: true }).catch(() => ({}));
  assert.notStrictEqual(r.repeat, true);
});

test('an unapproved mechanic cannot open an open job by its number', async () => {
  const sign = async (phone, role, name) => {
    const o = await post('/api/auth/otp', { phone });
    const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: o.data.devCode, name, role }) });
    return r.headers.get('set-cookie').split(';')[0];
  };
  const get = async (cookie, p, body) => {
    const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const cust = await sign('9811100005', 'customer', 'Driver One');
  const mech = await sign('9811100006', 'mechanic', 'New Mechanic');
  const job = await get(cust, '/api/jobs', { problem: 'engine will not start', vehicle: 'Tata Ace', loc: { lat: 21.25, lng: 81.63 } });
  assert.strictEqual(job.status, 201);
  assert.strictEqual((await get(mech, '/api/jobs/' + job.data.id)).status, 403, 'not approved yet: no access');
});

test('a stranded driver may skip the name (it can be added later); a partner may not', async () => {
  const phone = '9811100002';
  const otp = await post('/api/auth/otp', { phone });
  const mech = await post('/api/auth/verify', { phone, code: otp.data.devCode, name: '', role: 'mechanic' });
  assert.strictEqual(mech.data.error, 'name_required');
  const drv = await post('/api/auth/verify', { phone, code: otp.data.devCode, name: '', role: 'customer' });
  assert.strictEqual(drv.status, 200);
  assert.strictEqual(drv.data.user.name, 'Driver 0002');
});

test('too many codes for one number: the answer says how long to wait', async () => {
  const phone = '9811100077';
  for (let i = 0; i < 5; i++) assert.strictEqual((await post('/api/auth/otp', { phone })).status, 200);
  const r = await fetch(base + '/api/auth/otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone }) });
  const body = await r.json();
  assert.strictEqual(r.status, 429);
  assert.strictEqual(body.error, 'rate_limited');
  assert.ok(body.retryAfter > 60 && body.retryAfter <= 600, 'the per-number window, in seconds');
  assert.strictEqual(r.headers.get('retry-after'), String(body.retryAfter));
});

test('the start-up check answers "signed out" without a 401', async () => {
  const soft = await fetch(base + '/api/me?soft=1');
  assert.strictEqual(soft.status, 200);
  assert.deepStrictEqual(await soft.json(), { signedOut: true });
  assert.strictEqual((await fetch(base + '/api/me')).status, 401, 'without soft=1 it stays an error');
});
