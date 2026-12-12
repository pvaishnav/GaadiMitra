'use strict';
// LLM-primary voice stock parsing: a mock Gemini-shaped endpoint drives multi-op utterances,
// custom (unknown) parts with editable names, and regex fallback when the LLM fails or is absent.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('node:os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-llm-stock-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '300';
delete process.env.AUTO_APPROVE;
delete process.env.LLM_PARSE_KEY;
delete process.env.LLM_PARSE_URL;
delete process.env.LLM_COMPAT_KEY; delete process.env.LLM_COMPAT_BASE; // the chat's Google key would otherwise stand in (llm.parseCfg)

// --- mock Gemini-shaped endpoint ---------------------------------------------------------
let reply = null; // { status, body } — body is what the "model" would return (JSON string or object)
const mock = http.createServer((req, res) => {
  let raw = ''; req.on('data', (d) => (raw += d));
  req.on('end', () => {
    mock.lastBody = raw;
    if (!reply) { res.writeHead(502, { 'content-type': 'application/json' }); return res.end('{}'); }
    const status = reply.status || 200;
    if (status !== 200) { res.writeHead(status, { 'content-type': 'application/json' }); return res.end('{}'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    const text = typeof reply.ops === 'string' ? reply.ops : JSON.stringify({ ops: reply.ops });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
  });
});
let mockBase;
test.before(async () => {
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  mockBase = 'http://127.0.0.1:' + mock.address().port + '/v1beta/models/mock:generateContent';
});
test.after(() => { mock.close(); });

const server = require('../server');
let base;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.close(); });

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
let shop;
test('setup: a shop owner', async () => {
  const admin = await signIn('9000000001', 'customer', 'Owner');
  shop = await signIn('9844400001', 'shop', 'Lalkganj Motors');
  await admin.api('/api/admin/users/' + shop.user.id, { approved: true });
  await shop.api('/api/me', { loc: { lat: 21.28, lng: 81.67 }, radiusKm: 150 });
});
const match = (text) => shop.api('/api/shop/stock/match', { text });

test('no key configured: match falls back to regex and reports the source', async () => {
  delete process.env.LLM_PARSE_KEY;
  const r = await match('add 5 brake pads');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.source, 'regex');
  assert.strictEqual(r.data.candidates[0].code, 'brake_pad');
  assert.strictEqual(r.data.ops.length, 1);
});

test('LLM parses several parts from one utterance into separate confirmed ops', async () => {
  process.env.LLM_PARSE_KEY = 'test-key'; process.env.LLM_PARSE_URL = mockBase;
  reply = { ops: [
    { action: 'add', qty: 4, code: 'brake_pad', part: 'brake_pad', custom: false },
    { action: 'remove', qty: 2, code: 'air_filter', part: 'air_filter', custom: false },
  ] };
  const r = await match('ब्रेक पैड 4 जोड़ो और 2 एयर फ़िल्टर कम करो');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.source, 'llm');
  assert.strictEqual(r.data.ops.length, 2);
  const [a, b] = r.data.ops;
  assert.strictEqual(a.action, 'add'); assert.strictEqual(a.qty, 4); assert.strictEqual(a.candidates[0].code, 'brake_pad');
  assert.strictEqual(b.action, 'remove'); assert.strictEqual(b.qty, 2); assert.strictEqual(b.candidates[0].code, 'air_filter');
  assert.strictEqual(r.data.action, 'add'); assert.strictEqual(r.data.qty, 4, 'top level stays backward compatible with the first op');
  assert.ok(mock.lastBody.includes('brake_pad'), 'known parts are offered to the model in the system prompt');
});

test('an unknown part becomes a custom CU- candidate; saving it stores the shopkeeper name', async () => {
  reply = { ops: [{ action: 'add', qty: 3, code: null, part: 'roof_carrier_rack', custom: true }] };
  const r = await match('छत पर रखने वाला नया रैक 3 जोड़ो');
  assert.strictEqual(r.data.source, 'llm');
  const op = r.data.ops[0];
  assert.strictEqual(op.custom, true);
  const cand = op.candidates[0];
  assert.match(cand.code, /^CU-[A-Z0-9-]+$/);
  assert.strictEqual(cand.source, 'custom');
  assert.ok(/Roof Carrier Rack|Roof/i.test(cand.name), 'a human name suggestion: ' + cand.name);

  // the last-activity panel must work for a not-yet-saved custom code
  const last = await shop.api('/api/shop/stock/last?code=' + cand.code);
  assert.strictEqual(last.status, 200);
  assert.strictEqual(last.data.current, null);

  // save without a name is rejected; with a name it sticks
  const noName = await shop.api('/api/shop/stock', { rows: [{ code: cand.code, qty: 3 }] });
  assert.ok(noName.data.rejected.includes(cand.code) || noName.data.saved === 0, 'custom part needs a name');
  const ok = await shop.api('/api/shop/stock', { rows: [{ code: cand.code, qty: 3, name: 'छत वाला रैक' }] });
  assert.strictEqual(ok.data.saved, 1);
  const stock = await shop.api('/api/shop/stock');
  const row = (Array.isArray(stock.data) ? stock.data : []).find((x) => x.code === cand.code);
  assert.ok(row, 'saved custom part appears in the shop stock list');
  assert.match(String(row.name || ''), /रैक|Rack/i, 'the shopkeeper name is kept: ' + row.name);
  const led = await shop.api('/api/shop/ledger?code=' + cand.code);
  assert.strictEqual(led.status, 200);
  assert.ok(led.data.length >= 1);
  assert.match(String(led.data[0].name || ''), /रैक|Rack/i, 'ledger shows the custom name, not the raw code');
});

test('a malformed model reply falls back to regex instead of failing the request', async () => {
  reply = { ops: 'this is not json{' };
  const r = await match('बैटरी 12 जोड़ो');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.source, 'regex');
  assert.strictEqual(r.data.candidates[0].code, 'battery');
});

test('an HTTP failure from the provider falls back to regex', async () => {
  reply = { status: 503, ops: [] };
  const r = await match('add 2 spark plug');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.source, 'regex');
  assert.strictEqual(r.data.candidates[0].code, 'spark_plug');
});

test('an LLM reply that validates to zero ops falls back to regex', async () => {
  reply = { ops: '[]' };
  const r = await match('add 1 fan belt');
  assert.strictEqual(r.data.source, 'regex');
  assert.strictEqual(r.data.candidates[0].code, 'fan_belt');
});

test('a known catalogue code from the model resolves directly', async () => {
  reply = { ops: [{ action: 'set', qty: 40, code: 'ci-40-9751', part: 'clutch_plate', custom: false }] };
  const r = await match('clutch plate total 40');
  assert.strictEqual(r.data.source, 'llm');
  assert.strictEqual(r.data.ops[0].candidates[0].code, 'CI-40-9751');
  assert.strictEqual(r.data.ops[0].candidates[0].source, 'kb');
});