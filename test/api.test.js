'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-' + process.pid);
const server = require('../server');

let base;
test.before(() => new Promise((res) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; res(); })));
test.after(() => server.close());
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('serves the app page, not a default server page', async () => {
  const html = await (await fetch(base + '/')).text();
  assert.ok(html.includes('Gaadi Mitra'));
});

test('orders work in Chhattisgarh only', async () => {
  const ok = await post('/api/orders', { state: 'Chhattisgarh', partId: 'clutch_plate', qty: 2, vehicle: 'Tata Ace' });
  assert.strictEqual(ok.status, 201);
  assert.strictEqual((await ok.json()).total, 3700);
  assert.strictEqual((await post('/api/orders', { state: 'Odisha', partId: 'clutch_plate' })).status, 409);
});

test('waitlist needs a valid phone number', async () => {
  assert.strictEqual((await post('/api/waitlist', { state: 'Odisha', phone: '123' })).status, 400);
  assert.strictEqual((await post('/api/waitlist', { state: 'Odisha', phone: '9876543210' })).status, 201);
});

test('mechanic jobs are saved and appear in history', async () => {
  assert.strictEqual((await post('/api/jobs', { owner: 'Ramesh', vehicle: 'Tata Ace', work: 'replaced clutch plate', amount: 2000 })).status, 201);
  const h = await (await fetch(base + '/api/history?vehicle=Tata%20Ace&owner=Ramesh')).json();
  assert.strictEqual(h.length, 1);
});

test('static files cannot escape the public folder', async () => {
  const r = await fetch(base + '/%2e%2e/server.js');
  assert.ok(r.status === 403 || r.status === 404);
});

test('config exposes Hindi vehicle names and no studio voice without a key', async () => {
  const cfg = await (await fetch(base + '/api/config')).json();
  assert.strictEqual(cfg.vehicles[0].hi, 'टाटा एस');
  assert.strictEqual(cfg.tts, null);
});

test('studio voice endpoint says "key not set" instead of failing', async () => {
  delete process.env.OPENAI_API_KEY; delete process.env.ELEVENLABS_API_KEY;
  const r = await post('/api/tts', { text: 'नमस्ते', lang: 'hi' });
  assert.strictEqual(r.status, 501);
  assert.strictEqual((await r.json()).error, 'key_not_set');
});
