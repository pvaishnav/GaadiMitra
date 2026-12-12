'use strict';
// Photo-based vehicle registration: POST /api/vehicles/identify validates uploads and turns a vision
// model's answer into a suggestion, and POST /api/me persists vehicles with year + fuel.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

// Stand-in for an OpenAI-compatible vision endpoint (the shape identifyVehicle uses when LLM_PARSE_URL is set).
let visionMode = 'ok'; const seen = [];
const vision = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const body = JSON.parse(b); seen.push(body);
    if (req.headers.authorization !== 'Bearer test-key') { res.writeHead(401); return res.end('{}'); }
    if (visionMode === 'down') { res.writeHead(500); return res.end('{}'); }
    let out = { identified: true, model: 'Maruti Swift', year: 2019, fuel: 'Diesel', color: 'Red', confidence: 0.9 };
    if (visionMode === 'unsure') out = { identified: false, model: null, year: null, fuel: null, color: null, confidence: 0.1 };
    if (visionMode === 'garbage') out = { identified: true, model: '12345', year: 99999, fuel: 'nuclear', confidence: 5 };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: '```json\n' + JSON.stringify(out) + '\n```' } }] }));
  });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-vehicle-identify-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001';
process.env.OTP_IP_LIMIT = '200';
process.env.NO_SWEEPER = '1';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => vision.listen(0, '127.0.0.1', r));
  process.env.LLM_PARSE_KEY = 'test-key';
  process.env.LLM_PARSE_URL = 'http://127.0.0.1:' + vision.address().port + '/v1/chat/completions';
  process.env.LLM_PARSE_MODEL = 'test-vision-model';
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); vision.close(); });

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

const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 7)]).toString('base64');
const NOT_IMAGE = 'data:image/png;base64,' + Buffer.alloc(200, 3).toString('base64'); // right size, wrong magic bytes
let cust;

test('customers sign in for the vehicle registration flows', async () => {
  cust = await signIn('9811100021', 'customer', 'Anita Sharma');
  assert.strictEqual(cust.user.role, 'customer');
});

test('identify requires login', async () => {
  assert.strictEqual((await call()('/api/vehicles/identify', { images: [PNG] })).status, 401);
});

test('identify validates the image list before calling the model', async () => {
  assert.strictEqual((await cust.api('/api/vehicles/identify', {})).data.error, 'bad_image');
  assert.strictEqual((await cust.api('/api/vehicles/identify', { images: [] })).data.error, 'bad_image');
  assert.strictEqual((await cust.api('/api/vehicles/identify', { images: [PNG, PNG, PNG, PNG] })).data.error, 'bad_image', 'max 3 photos');
  assert.strictEqual((await cust.api('/api/vehicles/identify', { images: [NOT_IMAGE] })).data.error, 'bad_image', 'non-image payload rejected');
  assert.strictEqual(seen.length, 0, 'nothing reached the model');
});

test('a confident model answer becomes a pre-fill suggestion; fuel is lowercased', async () => {
  const r = await cust.api('/api/vehicles/identify', { images: [PNG] });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.identified, true);
  assert.deepStrictEqual(r.data.suggestion, { model: 'Maruti Swift', year: 2019, fuel: 'diesel', color: 'Red', confidence: 0.9 });
  const sent = seen[seen.length - 1];
  assert.strictEqual(sent.model, 'test-vision-model');
  assert.strictEqual(sent.messages[0].role, 'system');
  assert.match(sent.messages[1].content[0].image_url.url, /^data:image\/png;base64,/);
});

test('an unsure or low-confidence answer falls back to manual entry, never a guess', async () => {
  visionMode = 'unsure';
  const r = await cust.api('/api/vehicles/identify', { images: [PNG] });
  assert.deepStrictEqual(r.data, { identified: false, suggestion: null });
  visionMode = 'garbage'; // model overreaches: digits-only model, out-of-range year, bogus fuel
  const g = await cust.api('/api/vehicles/identify', { images: [PNG] });
  assert.deepStrictEqual(g.data, { identified: false, suggestion: null });
  visionMode = 'ok';
});

test('a failing model does not break registration; the customer can always type by hand', async () => {
  visionMode = 'down';
  const r = await cust.api('/api/vehicles/identify', { images: [PNG] });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.data, { identified: false, suggestion: null });
  visionMode = 'ok';
});

test('registered vehicles keep year and fuel; plates are uppercased, bad values dropped', async () => {
  const r = await cust.api('/api/me', { vehicles: [
    { model: 'Swift', reg: 'mh12ab1234', year: 2019, fuel: 'Diesel' },
    { model: 'Baleno', year: 2022, fuel: 'CNG' },
    { model: 'i20', year: 1900, fuel: 'nuclear' },
    { reg: 'GJ01CD5678' },
  ] });
  assert.strictEqual(r.status, 200);
  const v = r.data.vehicles;
  assert.strictEqual(v.length, 4, 'rows with a model or a plate survive');
  assert.deepStrictEqual(v[0], { reg: 'MH12AB1234', model: 'Swift', year: 2019, fuel: 'diesel' });
  assert.deepStrictEqual(v[1], { reg: '', model: 'Baleno', year: 2022, fuel: 'cng' });
  assert.strictEqual(v[2].year, null, 'out-of-range year dropped');
  assert.strictEqual(v[2].fuel, null, 'unknown fuel dropped');
  assert.deepStrictEqual(v[3], { reg: 'GJ01CD5678', model: '', year: null, fuel: null });
});

test('the enriched vehicle label from the picker flows into a breakdown job', async () => {
  const j = await cust.api('/api/jobs', { problem: 'Battery flat', vehicle: 'Swift 2019 · MH12AB1234', loc: { lat: 21.2514, lng: 81.6296 } });
  assert.strictEqual(j.status, 201);
  assert.strictEqual(j.data.vehicle, 'Swift 2019 · MH12AB1234');
});