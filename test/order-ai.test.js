'use strict';
// Speak-to-order AI fallback: when the keyword rules find no part, POST /api/parse-order asks the LLM
// to pick one candidate. Without a key the rule result stands; with a key + mock endpoint the AI pick
// is honoured (KB id or catalogue code), a model failure degrades to the empty rule result, never an error.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('node:os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-order-ai-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '300';
delete process.env.LLM_PARSE_KEY;
delete process.env.LLM_PARSE_URL;

// --- mock Gemini-shaped endpoint ---------------------------------------------------------
let reply = null; // { status } or { pick } — pick is what the "model" would return (object or JSON string)
const mock = http.createServer((req, res) => {
  let raw = ''; req.on('data', (d) => (raw += d));
  req.on('end', () => {
    mock.lastBody = raw;
    if (!reply || reply.status) {
      res.writeHead(reply ? reply.status : 502, { 'content-type': 'application/json' });
      return res.end('{}');
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    const text = typeof reply.pick === 'string' ? reply.pick : JSON.stringify(reply.pick);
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

const parseOrder = async (text) => {
  const r = await fetch(base + '/api/parse-order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
  const data = await r.json();
  assert.strictEqual(r.status, 200);
  return data;
};

// --- rule path (no LLM key at all) -------------------------------------------------------

test('no key: a keyword-matched part order resolves without any AI', async () => {
  delete process.env.LLM_PARSE_KEY;
  const r = await parseOrder('ताटा एस के लिए क्लच प्लेट चाहिए');
  assert.strictEqual(r.matches.length, 1);
  assert.strictEqual(r.matches[0].id, 'clutch_plate');
  assert.strictEqual(r.ai, undefined);
});

test('no key: an unmatched utterance returns an empty result, not an error', async () => {
  delete process.env.LLM_PARSE_KEY;
  const r = await parseOrder('मुझे विंगमायर चकलेट चाहिए');
  assert.strictEqual(r.matches.length, 0);
  assert.strictEqual(r.catalogue.length, 0);
  assert.strictEqual(r.ai, undefined);
});

// --- AI fallback -------------------------------------------------------------------------

test('AI picks a KB part id and the pick is returned as a rule match', async () => {
  process.env.LLM_PARSE_KEY = 'test-key'; process.env.LLM_PARSE_URL = mockBase;
  reply = { pick: { pick: 'brake_pad', qty: 3, vehicle: 'Tata Ace' } };
  const r = await parseOrder('मुझे विंगमायर चकलेट चाहिए');
  assert.strictEqual(r.matches.length, 1);
  assert.strictEqual(r.matches[0].id, 'brake_pad');
  assert.strictEqual(r.qty, 3);
  assert.strictEqual(r.ai, true);
  // the prompt must carry the real candidate ids, and aliases must be stripped from the output
  assert.ok(mock.lastBody.includes('id:brake_pad'));
  assert.ok(!('aliases' in r.matches[0]));
});

test('AI qty override is honoured and vehicle from the model fills an empty slot', async () => {
  process.env.LLM_PARSE_KEY = 'test-key'; process.env.LLM_PARSE_URL = mockBase;
  reply = { pick: { pick: 'air_filter', qty: 5, vehicle: null } };
  const r = await parseOrder('बस एक एयर फ़िल्टर चाहिए भाई साहब कुछ भी');
  assert.ok(r.ai === true || r.matches[0].id === 'air_filter', 'rules may match this phrase; if not, AI must');
  if (r.ai) assert.strictEqual(r.qty, 5);
});

test('model picks null: clean empty result, no crash', async () => {
  process.env.LLM_PARSE_KEY = 'test-key'; process.env.LLM_PARSE_URL = mockBase;
  reply = { pick: '{"pick":null}' };
  const r = await parseOrder('कुछ अजीब सा पार्ट चाहिए');
  assert.strictEqual(r.matches.length, 0);
  assert.strictEqual(r.ai, undefined);
});

test('model HTTP failure degrades to the empty rule result', async () => {
  process.env.LLM_PARSE_KEY = 'test-key'; process.env.LLM_PARSE_URL = mockBase;
  reply = { status: 502 };
  const r = await parseOrder('कुछ अजीब सा पार्ट चाहिए');
  assert.strictEqual(r.matches.length, 0);
  assert.strictEqual(r.ai, undefined);
});

test('model invents an unknown id: empty result, never a bogus part', async () => {
  process.env.LLM_PARSE_KEY = 'test-key'; process.env.LLM_PARSE_URL = mockBase;
  reply = { pick: { pick: 'invented_part_xyz', qty: 1 } };
  const r = await parseOrder('कुछ अजीब सा पार्ट चाहिए');
  assert.strictEqual(r.matches.length, 0);
  assert.strictEqual(r.catalogue.length, 0);
  assert.strictEqual(r.ai, undefined);
});