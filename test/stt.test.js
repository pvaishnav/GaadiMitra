'use strict';
// Speech-to-text: Wispr Flow first, OpenAI as fallback, browser when neither is set.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('os');
const path = require('path');

let wisprMode = 'ok'; let lastWispr = null; let lastOpenAI = null;
const wispr = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (req.headers.authorization !== 'Bearer wispr_test') { res.writeHead(401); return res.end('{}'); }
    if (req.url !== '/api/v1/dash/api') { res.writeHead(404); return res.end('{}'); }
    lastWispr = JSON.parse(b);
    if (wisprMode === 'down') { res.writeHead(500, { 'content-type': 'application/json' }); return res.end('{"detail":"Error running inference"}'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'x', text: 'इंजन से खट खट की आवाज आ रही है', detected_language: 'hi', total_time: 300 }));
  });
});
const openai = http.createServer((req, res) => {
  const chunks = []; req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    lastOpenAI = { url: req.url, type: req.headers['content-type'], body: Buffer.concat(chunks).toString('latin1') };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ text: 'engine se khat khat awaaz' }));
  });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-stt-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); // never reuse data left by an earlier run
process.env.WISPR_API_KEY = 'wispr_test';
process.env.OPENAI_API_KEY = 'sk_test';
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => wispr.listen(0, '127.0.0.1', r));
  await new Promise((r) => openai.listen(0, '127.0.0.1', r));
  process.env.WISPR_API_BASE = 'http://127.0.0.1:' + wispr.address().port;
  process.env.OPENAI_API_BASE = 'http://127.0.0.1:' + openai.address().port;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); wispr.close(); openai.close(); });

/** One second of 16 kHz mono 16-bit WAV, as the browser recorder makes it. */
function wav(seconds = 1, rate = 16000) {
  const n = Math.round(seconds * rate); const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), 44 + i * 2);
  return buf.toString('base64');
}
const post = (body) => fetch(base + '/api/stt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('config tells the browser that Wispr Flow is the primary recogniser', async () => {
  const cfg = await (await fetch(base + '/api/config')).json();
  assert.deepStrictEqual(cfg.stt, { providers: ['wispr', 'openai'], primary: 'wispr' });
});

test('Wispr Flow gets 16 kHz WAV, Hindi + English, and our vehicle-parts dictionary', async () => {
  wisprMode = 'ok';
  const r = await post({ audio: wav(), lang: 'hi' });
  assert.strictEqual(r.status, 200);
  const j = await r.json();
  assert.strictEqual(j.provider, 'wispr');
  assert.match(j.text, /खट/);
  assert.deepStrictEqual(lastWispr.language, ['hi', 'en']);
  assert.strictEqual(lastWispr.context.app.type, 'ai');
  assert.ok(lastWispr.context.dictionary_context.includes('Tata Ace'));
  assert.ok(lastWispr.context.dictionary_context.includes('Clutch plate'));
  assert.strictEqual(Buffer.from(lastWispr.audio, 'base64').toString('ascii', 0, 4), 'RIFF');
  await post({ audio: wav(), lang: 'en' });
  assert.deepStrictEqual(lastWispr.language, ['en']);
});

test('when Wispr Flow fails, OpenAI transcription answers instead', async () => {
  wisprMode = 'down';
  const j = await (await post({ audio: wav(), lang: 'hi' })).json();
  assert.strictEqual(j.provider, 'openai');
  assert.deepStrictEqual(j.fallbackFrom, ['wispr']);
  assert.strictEqual(lastOpenAI.url, '/v1/audio/transcriptions');
  assert.match(lastOpenAI.type, /multipart\/form-data/);
  assert.match(lastOpenAI.body, /gpt-4o-mini-transcribe/);
  assert.match(lastOpenAI.body, /name="language"\r\n\r\nhi/);
  wisprMode = 'ok';
});

test('only real WAV audio of a sensible length is accepted', async () => {
  assert.strictEqual((await post({ audio: Buffer.from('not audio at all, just text').toString('base64') })).status, 400);
  assert.strictEqual((await post({ audio: wav(0.1) })).status, 400, 'too short');
  assert.strictEqual((await post({})).status, 400);
  assert.strictEqual((await post({ audio: '<script>' })).status, 400);
});

test('the list of providers follows STT_PROVIDERS and the keys that exist', () => {
  const stt = require('../lib/stt');
  process.env.STT_PROVIDERS = 'openai,wispr';
  assert.deepStrictEqual(stt.providers(), ['openai', 'wispr']);
  const k = process.env.WISPR_API_KEY; delete process.env.WISPR_API_KEY;
  assert.deepStrictEqual(stt.providers(), ['openai']);
  process.env.WISPR_API_KEY = k; delete process.env.STT_PROVIDERS;
});
