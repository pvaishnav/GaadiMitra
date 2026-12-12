'use strict';
// Spoken-problem polish: POST /api/polish-problem cleans a voice transcript into one clear line.
// It must never block the form — with no key or a broken model the original text comes back.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

// Stand-in for an OpenAI-compatible chat endpoint (the shape polishProblem uses when LLM_PARSE_URL is set).
let mode = 'ok'; const seen = [];
const chat = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const body = JSON.parse(b); seen.push(body);
    if (req.headers.authorization !== 'Bearer test-key') { res.writeHead(401); return res.end('{}'); }
    if (mode === 'down') { res.writeHead(500); return res.end('{}'); }
    const cleaned = 'Engine overheating on the highway, temperature gauge in red since 10 minutes.';
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: '"' + cleaned + '"' } }] })); // quotes must be stripped
  });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-polish-problem-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.OTP_IP_LIMIT = '200';
process.env.NO_SWEEPER = '1';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => chat.listen(0, '127.0.0.1', r));
  process.env.LLM_PARSE_KEY = 'test-key';
  process.env.LLM_PARSE_URL = 'http://127.0.0.1:' + chat.address().port + '/v1/chat/completions';
  process.env.LLM_PARSE_MODEL = 'test-chat-model';
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); chat.close(); });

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

let cust;
test('customers sign in for the polish flow', async () => {
  cust = await signIn('9811100041', 'customer', 'Voice Tester');
  assert.strictEqual(cust.user.role, 'customer');
});

test('polish requires login', async () => {
  assert.strictEqual((await call()('/api/polish-problem', { text: 'engine noise' })).status, 401);
});

test('polish rejects text shorter than 3 characters', async () => {
  assert.strictEqual((await cust.api('/api/polish-problem', {})).data.error, 'bad_text');
  assert.strictEqual((await cust.api('/api/polish-problem', { text: ' ok ' })).data.error, 'bad_text');
  assert.strictEqual(seen.length, 0, 'nothing reached the model');
});

test('a model answer replaces the transcript, quotes stripped', async () => {
  const r = await cust.api('/api/polish-problem', { text: 'um so the engine, engine is overheating on highway since 10 min' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.polished, true);
  assert.strictEqual(r.data.text, 'Engine overheating on the highway, temperature gauge in red since 10 minutes.');
  const sent = seen[seen.length - 1];
  assert.ok(/speech recognition/i.test(sent.messages[0].content), 'system prompt mentions the spoken origin');
  assert.ok(sent.messages[1].content.includes('engine is overheating'), 'transcript forwarded to the model');
});

test('Hindi requests tell the model the speaker language', async () => {
  await cust.api('/api/polish-problem', { text: 'इंजन गर्म हो रहा है', lang: 'hi' });
  const sent = seen[seen.length - 1];
  assert.ok(sent.messages[1].content.includes('Hindi'), 'language hint added');
});

test('a failing model falls back to the original text', async () => {
  mode = 'down';
  const r = await cust.api('/api/polish-problem', { text: 'brake noise when stopping' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.text, 'brake noise when stopping');
  assert.strictEqual(r.data.polished, false);
  mode = 'ok';
});

test('with no key configured the original text passes through', async () => {
  const had = process.env.LLM_PARSE_KEY;
  delete process.env.LLM_PARSE_KEY;
  try {
    const r = await cust.api('/api/polish-problem', { text: 'battery dead in the morning' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.text, 'battery dead in the morning');
    assert.strictEqual(r.data.polished, false);
  } finally { process.env.LLM_PARSE_KEY = had; }
});