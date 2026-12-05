'use strict';
// Push notifications through a simulated Firebase (OAuth token endpoint + FCM v1 send endpoint).
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const os = require('os');
const path = require('path');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const sent = []; let goneToken = null; let authOk = 0;
const fake = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (req.url === '/token') {
      const jwt = new URLSearchParams(b).get('assertion');
      const [h, p, sig] = jwt.split('.');
      const valid = crypto.createVerify('RSA-SHA256').update(h + '.' + p).verify(publicKey, Buffer.from(sig, 'base64url'));
      const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
      if (!valid || claims.scope !== 'https://www.googleapis.com/auth/firebase.messaging') { res.writeHead(401); return res.end('{}'); }
      authOk++;
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ access_token: 'ya29.test', expires_in: 3600 }));
    }
    if (req.url === '/v1/projects/gaadi-test/messages:send' && req.headers.authorization === 'Bearer ya29.test') {
      const m = JSON.parse(b).message;
      if (m.token === goneToken) { res.writeHead(404); return res.end('{"error":{"status":"NOT_FOUND"}}'); }
      sent.push(m); res.writeHead(200); return res.end('{"name":"projects/gaadi-test/messages/1"}');
    }
    res.writeHead(400); res.end('{}');
  });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-push-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); // never reuse data left by an earlier run
process.env.AUTO_APPROVE = '1';
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const f = 'http://127.0.0.1:' + fake.address().port;
  process.env.FCM_SERVICE_ACCOUNT = Buffer.from(JSON.stringify({ project_id: 'gaadi-test', client_email: 'push@gaadi-test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: f + '/token' })).toString('base64');
  process.env.FCM_API_BASE = f;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); fake.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
};
async function signIn(phone, role, name) {
  const { data } = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: data.devCode, name, role }) });
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (n) => 'fcm-token-' + n + '-'.padEnd(30, 'x');

test('the apps register push tokens; mechanics are alerted to nearby jobs, customers to progress', async () => {
  const cfg = await call()('/api/config');
  assert.strictEqual(cfg.data.push, true);
  const cust = await signIn('9811111112', 'customer', 'Mohan');
  const mech = await signIn('9822222223', 'mechanic', 'Imran');
  assert.strictEqual((await cust.api('/api/devices', { token: 'short', platform: 'android' })).status, 400);
  assert.strictEqual((await cust.api('/api/devices', { token: T('c'), platform: 'web' })).status, 400);
  assert.strictEqual((await cust.api('/api/devices', { token: T('c'), platform: 'ios', lang: 'en' })).data.ok, true);
  assert.strictEqual((await mech.api('/api/devices', { token: T('m'), platform: 'android', lang: 'hi' })).data.ok, true);
  await mech.api('/api/mechanic/status', { online: true, lat: 21.2361, lng: 81.6337 });
  const job = (await cust.api('/api/jobs', { problem: 'Clutch slip', vehicle: 'Tata Ace', loc: { lat: 21.2514, lng: 81.6296 } })).data;
  await wait(300);
  const alert = sent.find((m) => m.token === T('m'));
  assert.ok(alert, 'nearby mechanic gets a push');
  assert.strictEqual(alert.notification.title, 'नया काम पास में', 'in the mechanic\'s language');
  assert.match(alert.notification.body, /Clutch slip/);
  assert.strictEqual(alert.data.url, '#/job/' + job.id, 'tapping opens the job');
  assert.strictEqual(alert.android.priority, 'high');
  assert.strictEqual(alert.android.notification.channel_id, 'jobs');
  await mech.api(`/api/jobs/${job.id}/accept`, {});
  await wait(300);
  const acc = sent.find((m) => m.token === T('c'));
  assert.strictEqual(acc.notification.title, 'Mechanic on the way');
  assert.match(acc.notification.body, /Imran/);
  assert.strictEqual(authOk, 1, 'the OAuth token is cached between sends');
});

test('tokens of uninstalled apps are removed when Firebase says they are gone', async () => {
  const cust = await signIn('9811111113', 'customer', 'Gone');
  const mech = await signIn('9822222224', 'mechanic', 'Near');
  goneToken = T('gone');
  await mech.api('/api/devices', { token: goneToken, platform: 'android' });
  await mech.api('/api/mechanic/status', { online: true, lat: 21.2361, lng: 81.6337 });
  const before = sent.length;
  await cust.api('/api/jobs', { problem: 'Brake', loc: { lat: 21.2514, lng: 81.6296 } });
  await wait(300);
  assert.ok(!sent.slice(before).some((m) => m.token === goneToken));
  const store = require('../lib/store');
  assert.deepStrictEqual(await store.kvGet('devices:' + mech.user.id), []);
});
