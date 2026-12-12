'use strict';
// Regression tests for the code-review findings: sign-in edge cases, per-user job index, agent session vehicle
// and token counting, catalogue part matching, tyre-burst keywords.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('os');
const path = require('path');

let script = [];
const usage = { input_tokens: 100, output_tokens: 20 };
const use = (name, input) => ({ content: [{ type: 'tool_use', id: 'tu_' + Math.random().toString(36).slice(2), name, input }], usage });
const anthropic = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => { const next = script.shift() || { content: [{ type: 'text', text: 'ok' }], usage }; res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(next)); });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-review-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ANTHROPIC_API_KEY = 'sk-ant-test'; process.env.LLM_PROVIDERS = 'anthropic';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '200';
const server = require('../server');
const store = require('../lib/store');
let base;
test.before(async () => {
  await new Promise((r) => anthropic.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_API_BASE = 'http://127.0.0.1:' + anthropic.address().port;
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); anthropic.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};
async function signIn(phone, role) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await call()('/api/auth/verify', { phone, code: otp.data.devCode, name: 'T ' + role, role });
  assert.strictEqual(r.status, 200);
  return call(r.cookie);
}

test('sign-in: a phone index pointing at a missing user still needs a name and role (no blank account)', async () => {
  await store.kvSet('phone:9844400011', 'U-GONE');
  const otp = await call()('/api/auth/otp', { phone: '9844400011' });
  const r = await call()('/api/auth/verify', { phone: '9844400011', code: otp.data.devCode });
  assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'name_required');
  const ok = await call()('/api/auth/verify', { phone: '9844400011', code: otp.data.devCode, name: 'Ravi', role: 'customer' });
  assert.strictEqual(ok.status, 200, 'the code was not used up by the incomplete form'); assert.strictEqual(ok.data.user.name, 'Ravi');
});

test('sign-in: junk verify requests cannot lock the owner out of a correct code', async () => {
  const phone = '9844400022';
  for (let i = 0; i < 16; i++) await call()('/api/auth/verify', { phone, code: '000000' }); // wrong codes, no code was even sent
  const otp = await call()('/api/auth/otp', { phone });
  const r = await call()('/api/auth/verify', { phone, code: otp.data.devCode, name: 'Owner', role: 'customer' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.strictEqual((await call()('/api/auth/verify', { phone, code: '111111' })).status, 429, 'wrong guesses are still limited');
});

test('jobs: a person\'s own jobs are found through the index even when 1000+ newer jobs exist', async () => {
  const drv = await signIn('9844400033', 'customer'); const me = (await drv('/api/me')).data;
  const mine = await store.add('jobs', { id: 'JB-MINE', customerId: me.id, problem: 'old breakdown', vehicle: 'Ace', status: 'completed', createdAt: '2026-01-01T00:00:00.000Z' });
  await store.kvPush('jobs-of:' + me.id, mine.id);
  for (let i = 0; i < 1050; i++) await store.add('jobs', { id: 'JB-F' + i, customerId: 'U-OTHER', problem: 'x', status: 'requested', createdAt: '2026-06-01T00:00:00.000Z' });
  const list = (await drv('/api/jobs/mine')).data;
  assert.ok(list.some((j) => j.id === 'JB-MINE'), 'found via index, not lost behind the scan window');
  const rows = await store.jobsOf(store, me.id, 5);
  assert.deepStrictEqual(rows.map((j) => j.id), ['JB-MINE']);
});

test('agent: the vehicle from the first turn is kept for later turns; tokens are counted per model call', async () => {
  const drv = await signIn('9844400044', 'customer');
  const day = new Date().toISOString().slice(0, 10);
  const before = Number(await store.kvGet('agenttok:' + day)) || 0;
  script = [use('ask_user', { question: 'Kab se?' })];
  const a = await drv('/api/agent/turn', { text: 'clutch slip hota hai', vehicle: 'Tata Ace', lang: 'hi' });
  script = [use('submit_diagnosis', { understood: { hi: 'क्लच', en: 'Clutch' }, light: 'amber', confidence: 0.7, advice: { hi: 'जांच', en: 'Check' }, next_step: { hi: 'मिस्त्री', en: 'Mechanic' },
    causes: [{ hi: 'क्लच प्लेट', en: 'Clutch plate', parts: [{ name: 'clutch plate', qty: 1, price_inr: 1800 }], labour_inr: [500, 600] }] })];
  const b = await drv('/api/agent/turn', { sessionId: a.data.sessionId, text: 'do din se', lang: 'hi' }); // no vehicle sent, like the real clients
  assert.strictEqual(b.data.diagnosis.vehicle, 'Tata Ace');
  assert.strictEqual((Number(await store.kvGet('agenttok:' + day)) || 0) - before, 240, 'two calls x 120 tokens');
});

test('store.kvIncr does not lose counts under concurrency', async () => {
  await Promise.all(Array.from({ length: 50 }, () => store.kvIncr('cnt:test', 3, 60)));
  assert.strictEqual(await store.kvGet('cnt:test'), 150);
});

test('catalogue: a part name never matches an accessory of it, or a part sharing only a generic word', () => {
  const c = require('../lib/catalogue');
  const names = (q) => c.forPartName(q, null, { limit: 3 }).map((p) => p.name.toUpperCase());
  for (const [q, bad] of [['Battery', /TERMINAL/], ['Engine oil', /CAP|DIPSTICK/], ['Head lamp bulb', /CONNECTOR/], ['Tire (rear)', /DOOR|SIDE/], ['Radiator', /CAP/], ['Rear brake shoe', /SPRING/]]) {
    assert.ok(!names(q).some((n) => bad.test(n)), q + ' -> ' + names(q).join(', '));
  }
  assert.ok(!names('oil filter').some((n) => /ECOSPORT|INDICA/.test(n)), 'no vehicle known: no parts for other vehicles');
  const fitFor = (q, v) => c.forPartName(q, v, { limit: 3 }).map((p) => p.fit);
  assert.ok(fitFor('wheel cap', null).every((f) => f === 'universal'));

});

test('rules: "tire blast" is a tyre burst; "blast" elsewhere is not', () => {
  const e = require('../lib/engine');
  const sym = (t) => (e.diagnose({ text: t, vehicleText: 'Tata Ace' }).symptom || {}).id;
  assert.strictEqual(sym('The tire blast'), 'tyre_burst'); assert.notStrictEqual(sym('radiator pipe burst ho gaya'), 'tyre_burst'); assert.strictEqual(sym('tyre blowout'), 'tyre_burst');
  assert.notStrictEqual(sym('battery blast ho gayi'), 'tyre_burst'); assert.notStrictEqual(sym('engine me blast ki awaaz'), 'tyre_burst');
});
