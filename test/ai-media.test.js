'use strict';
// AI check-up with a recording, video frames or photos, and answers tuned to the person (driver vs mechanic).
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('os');
const path = require('path');

const seen = []; const heard = [];
const ANSWER = { understood: { hi: 'इंजन से खटखट', en: 'Knocking from the engine' }, stop_now: false, light: 'amber', confidence: 0.7,
  safe_to_drive: 'yes', urgency: 'today', next_step: { hi: 'मिस्त्री बुलाएँ', en: 'Call a mechanic' }, media_notes: 'Sound suggests a <b>tappet</b> noise',
  pitfalls: ['Do not over-tighten the cover', 'x'.repeat(500), 'a', 'b', 'c', 'd'],
  causes: [{ hi: 'टैपेट ढीला', en: 'Loose tappet', parts: [{ name: 'tappet cover gasket', spec: 'cork, 2.2L', qty: 1, price_inr: 350 }], labour_inr: [300, 400],
    checks: ['Listen with a stethoscope at the head', 'Check clearance with a feeler gauge', 3, '4', '5', '6', '7'], fix_steps: Array.from({ length: 12 }, (_, i) => 'step ' + i), time_hours: [1.2, 999] }] };
const anthropic = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const body = JSON.parse(b); seen.push(body);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(ANSWER) }] }));
  });
});
const wispr = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => { heard.push(JSON.parse(b)); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ text: 'engine se khat khat awaaz' })); });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-aimedia-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ANTHROPIC_API_KEY = 'sk-ant-test'; process.env.LLM_PROVIDERS = 'anthropic';
process.env.WISPR_API_KEY = 'wispr_test'; process.env.STT_PROVIDERS = 'wispr';
process.env.AI_FREE_PER_MONTH = '20'; process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '200';
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => anthropic.listen(0, '127.0.0.1', r)); await new Promise((r) => wispr.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_API_BASE = 'http://127.0.0.1:' + anthropic.address().port;
  process.env.WISPR_API_BASE = 'http://127.0.0.1:' + wispr.address().port;
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); anthropic.close(); wispr.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data };
};
async function signIn(phone, role) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name: 'T ' + role, role }) });
  assert.strictEqual(r.status, 200);
  return call(r.headers.get('set-cookie').split(';')[0]);
}
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]).toString('base64');
function wav(seconds) {
  const n = Math.round(16000 * seconds); const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b.toString('base64');
}
const left = async (api) => (await api('/api/plans')).data.ai.remaining;

test('driver: video frames go to Claude as image blocks, the sound is transcribed, one check-up is used, mechanic detail hidden', async () => {
  const drv = await signIn('9822200011', 'customer');
  const before = await left(drv);
  const r = await drv('/api/diagnose-ai', { vehicle: 'Tata Ace', lang: 'en', mediaKind: 'video', images: [JPEG, 'data:image/jpeg;base64,' + JPEG], audio: 'data:audio/wav;base64,' + wav(2) });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.data.status, 'ok');
  assert.strictEqual(await left(drv), before - 1, 'exactly one check-up per media check');
  const body = seen.at(-1); const content = body.messages[0].content;
  assert.ok(Array.isArray(content));
  const imgs = content.filter((b) => b.type === 'image');
  assert.strictEqual(imgs.length, 2); assert.deepStrictEqual(imgs[0].source, { type: 'base64', media_type: 'image/jpeg', data: JPEG });
  const txt = content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  assert.match(txt, /<driver_report>/); assert.match(txt, /<audio_transcript source="video sound">engine se khat khat awaaz<\/audio_transcript>/);
  assert.match(body.system, /DRIVER/); assert.doesNotMatch(body.system, /talking to a MECHANIC/); assert.strictEqual(body.max_tokens, 1500);
  assert.strictEqual(heard.length, 1);
  assert.strictEqual(r.data.persona, 'customer'); assert.strictEqual(r.data.safeToDrive, 'yes'); assert.strictEqual(r.data.urgency, 'today'); assert.strictEqual(r.data.nextStep.en, 'Call a mechanic');
  assert.strictEqual(r.data.input.transcript, 'engine se khat khat awaaz'); assert.strictEqual(r.data.input.images, 2); assert.strictEqual(r.data.input.kind, 'video');
  assert.strictEqual(r.data.pitfalls, undefined); assert.strictEqual(r.data.causes[0].fixSteps, undefined);
  assert.strictEqual(r.data.mediaNotes, 'Sound suggests a btappet/b noise');
});

test('mechanic: technical prompt, bigger budget, checks / fix steps / parts spec validated and capped', async () => {
  const m = await signIn('9822200022', 'mechanic');
  const r = await m('/api/diagnose-ai', { text: 'tappet noise at idle, cold start', vehicle: 'Tata Ace', lang: 'en' });
  assert.strictEqual(r.data.status, 'ok', JSON.stringify(r.data));
  const body = seen.at(-1);
  assert.match(body.system, /talking to a MECHANIC/); assert.strictEqual(body.max_tokens, 2500);
  assert.match(body.messages[0].content, /<mechanic_report>tappet noise at idle, cold start<\/mechanic_report>/);
  const c = r.data.causes[0];
  assert.strictEqual(r.data.persona, 'mechanic');
  assert.strictEqual(c.checks.length, 5); assert.strictEqual(c.checks[2], '3');
  assert.strictEqual(c.fixSteps.length, 8); assert.deepStrictEqual(c.timeHours, [1, 72]);
  assert.strictEqual(c.parts[0].spec, 'cork, 2.2L');
  assert.strictEqual(r.data.pitfalls.length, 4); assert.ok(r.data.pitfalls[1].length <= 220);
});

test('uploads are checked: bad / too many / oversized images, bad audio, empty request', async () => {
  const drv = await signIn('9822200033', 'customer');
  const before = await left(drv); const n = seen.length;
  assert.strictEqual((await drv('/api/diagnose-ai', { images: [Buffer.from('GIF89a....').toString('base64')] })).data.error, 'bad_image');
  assert.strictEqual((await drv('/api/diagnose-ai', { images: Array(7).fill(JPEG) })).data.error, 'too_many_images');
  assert.strictEqual((await drv('/api/diagnose-ai', { images: ['/9j/' + 'A'.repeat(1700000)] })).data.error, 'bad_image');
  assert.strictEqual((await drv('/api/diagnose-ai', { audio: Buffer.from('not a wav file at all, sorry').toString('base64') })).data.error, 'bad_audio');
  assert.strictEqual((await drv('/api/diagnose-ai', { audio: wav(70) })).status, 400, 'over 60 s');
  assert.strictEqual((await drv('/api/diagnose-ai', {})).data.error, 'problem_required');
  const big = await drv('/api/diagnose-ai', { images: ['/9j/' + 'A'.repeat(11 * 1024 * 1024)] });
  assert.strictEqual(big.status, 413);
  assert.strictEqual(seen.length, n, 'nothing reached the model'); assert.strictEqual(await left(drv), before, 'no check-up used');
});

test('a danger sign is never "safe to drive", whatever the model says', () => {
  const llm = require('../lib/llm');
  const v = llm.parseAndValidate(JSON.stringify({ ...ANSWER, stop_now: true, safe_to_drive: 'yes', urgency: 'when_convenient' }));
  assert.strictEqual(v.light, 'red'); assert.strictEqual(v.safeToDrive, 'no'); assert.strictEqual(v.urgency, 'now');
});

test('chat mic: a spoken answer is one request, its words become the message, and it does not use the media allowance', async () => {
  const drv = await signIn('9822200099', 'customer');
  const first = await drv('/api/agent/turn', { text: 'gaadi mein dikkat hai', vehicle: 'Tata Ace', lang: 'hi' });
  assert.strictEqual(first.status, 200); const sid = first.data.sessionId; assert.ok(sid);
  const h0 = heard.length;
  for (let i = 0; i < 11; i++) { // more than AI_MEDIA_PER_HOUR (10): spoken answers count like dictation, not like a media check
    const n = seen.length;
    const r = await drv('/api/agent/turn', { sessionId: sid, text: '', lang: 'hi', mediaKind: 'audio', audio: wav(1.5), voice: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.strictEqual(r.data.input.transcript, 'engine se khat khat awaaz', 'the client shows the words that were heard');
    const msg = seen[n].messages.at(-1).content;
    assert.strictEqual(typeof msg, 'string', 'no audio or image blocks: the words are the message');
    assert.match(msg, /<driver_message>engine se khat khat awaaz<\/driver_message>/); assert.doesNotMatch(msg, /audio_transcript/);
  }
  assert.strictEqual(heard.length - h0, 11, 'transcribed once per answer');
  // without the flag, or as the first message, it is a media check as before
  const r = await drv('/api/agent/turn', { text: '', lang: 'hi', mediaKind: 'audio', audio: wav(1.5), voice: true });
  assert.strictEqual(r.status, 200); assert.match(seen.at(-1).messages.at(-1).content, /<audio_transcript/);
});
