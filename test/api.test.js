'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-api-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); // never reuse data left by an earlier run
delete process.env.OPENAI_API_KEY; delete process.env.ELEVENLABS_API_KEY; delete process.env.ADMIN_PIN; delete process.env.WISPR_API_KEY;
process.env.MIN_ORDER_RS = '0'; process.env.DELIVERY_FEE_RS = '0';
const server = require('../server');

let base;
test.before(() => new Promise((res) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; res(); })));
test.after(() => server.close());
const post = (p, body, cookie) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
let buyer = null;
async function customerCookie() {
  if (buyer) return buyer;
  const { devCode } = await (await post('/api/auth/otp', { phone: '9811100001' })).json();
  const v = await post('/api/auth/verify', { phone: '9811100001', code: devCode, name: 'Test Buyer', role: 'customer' });
  buyer = v.headers.get('set-cookie').split(';')[0];
  return buyer;
}

test('serves the app page with strict security headers', async () => {
  const r = await fetch(base + '/');
  const html = await r.text();
  assert.ok(html.includes('Gaadi Mitra'));
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(r.headers.get('permissions-policy'), /microphone=\(self\)/);
});

test('static files use ETag revalidation and gzip', async () => {
  const first = await fetch(base + '/ui.js', { headers: { 'accept-encoding': 'gzip' } });
  assert.strictEqual(first.status, 200);
  assert.ok(first.headers.get('etag'));
  const again = await fetch(base + '/ui.js', { headers: { 'if-none-match': first.headers.get('etag') } });
  assert.strictEqual(again.status, 304);
  const font = await fetch(base + '/fonts/poppins-400.woff');
  assert.match(font.headers.get('cache-control'), /max-age=604800/);
});

test('unknown pages return a branded 404, unknown API routes return JSON', async () => {
  const page = await fetch(base + '/nope');
  assert.strictEqual(page.status, 404);
  assert.match(await page.text(), /Page not found/);
  const api = await fetch(base + '/api/nope');
  assert.strictEqual(api.status, 404);
  assert.strictEqual((await api.json()).error, 'not_found');
  assert.strictEqual((await fetch(base + '/api/diagnose')).status, 405);
});

test('static files cannot escape the public folder', async () => {
  const r = await fetch(base + '/%2e%2e/server.js');
  assert.ok(r.status === 403 || r.status === 404);
});

test('health reports version and storage', async () => {
  const h = await (await fetch(base + '/api/health')).json();
  assert.strictEqual(h.ok, true);
  assert.strictEqual(h.storage, 'file');
  assert.match(h.version, /^\d+\.\d+\.\d+$/);
});

test('input is validated with clear errors', async () => {
  assert.strictEqual((await post('/api/diagnose', {})).status, 400);
  assert.strictEqual((await post('/api/orders', { state: 'Chhattisgarh', partId: 'battery', qty: 1 })).status, 401, 'orders need a signed-in user');
  const ck = await customerCookie();
  assert.strictEqual((await post('/api/orders', { state: 'Chhattisgarh', partId: 'battery', qty: 'abc' }, ck)).status, 400);
  assert.strictEqual((await post('/api/orders', { state: 'Chhattisgarh', partId: 'nope', qty: 1 }, ck)).status, 400);
  const bad = await fetch(base + '/api/diagnose', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{not json' });
  assert.strictEqual(bad.status, 400);
  const big = await fetch(base + '/api/diagnose', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'x'.repeat(80000) }) });
  assert.strictEqual(big.status, 413);
});

test('orders work in Chhattisgarh only', async () => {
  const ck = await customerCookie();
  const ok = await post('/api/orders', { state: 'Chhattisgarh', partId: 'clutch_plate', qty: 2, vehicle: 'Tata Ace' }, ck);
  assert.strictEqual(ok.status, 201);
  assert.strictEqual((await ok.json()).total, 3700);
  assert.strictEqual((await post('/api/orders', { state: 'Odisha', partId: 'clutch_plate', qty: 1 }, ck)).status, 409);
});

test('waitlist needs consent and a valid phone number', async () => {
  assert.strictEqual((await post('/api/waitlist', { state: 'Odisha', phone: '9876543210' })).status, 400);
  assert.strictEqual((await post('/api/waitlist', { state: 'Odisha', phone: '123', consent: true })).status, 400);
  assert.strictEqual((await post('/api/waitlist', { state: 'Odisha', phone: '9876543210', consent: true })).status, 201);
});

test("a mechanic's voice service log is private to that mechanic", async () => {
  assert.strictEqual((await post('/api/service-log', { owner: 'Ramesh', vehicle: 'Tata Ace', work: 'x', amount: 2000 })).status, 401);
  const { devCode } = await (await post('/api/auth/otp', { phone: '9811100002' })).json();
  const v = await post('/api/auth/verify', { phone: '9811100002', code: devCode, name: 'Test Mechanic', role: 'mechanic' });
  const mk = v.headers.get('set-cookie').split(';')[0];
  assert.strictEqual((await post('/api/service-log', { owner: 'A', vehicle: 'B', amount: -5 }, mk)).status, 400);
  assert.strictEqual((await post('/api/service-log', { owner: 'A', vehicle: 'B', amount: 99999999 }, mk)).status, 400);
  const saved = await post('/api/service-log', { owner: 'Ramesh', vehicle: 'Tata Ace', work: 'replaced clutch plate', amount: 2000 }, mk);
  assert.strictEqual(saved.status, 201);
  const job = await saved.json();
  const h = await (await fetch(base + '/api/history?vehicle=Tata%20Ace&owner=Ramesh', { headers: { cookie: mk } })).json();
  assert.strictEqual(h.length, 1);
  assert.strictEqual((await fetch(base + '/api/history?vehicle=Tata%20Ace&owner=Ramesh', { headers: { cookie: await customerCookie() } })).status, 403, 'customers cannot read mechanics\' logs');
  assert.strictEqual((await post('/api/reminders', { jobId: job.id, months: 3 }, mk)).status, 201);
  assert.strictEqual((await post('/api/reminders', { jobId: 'SV-0', months: 3 }, mk)).status, 404);
});

test("a voice-logged job keeps the work in both languages for the mechanic's history and the driver's service book", async () => {
  const { devCode } = await (await post('/api/auth/otp', { phone: '9811100003' })).json();
  const v = await post('/api/auth/verify', { phone: '9811100003', code: devCode, name: 'Bilingual Mechanic', role: 'mechanic' });
  const mk = v.headers.get('set-cookie').split(';')[0];
  const ck = await customerCookie(); // "Test Buyer"
  assert.strictEqual((await post('/api/me', { vehicles: [{ model: 'Tata Ace', reg: 'CG04AB1234' }] }, ck)).status, 200);
  const both = { hi: 'क्लच प्लेट बदली', en: 'replaced clutch plate' };
  const saved = await (await post('/api/service-log', { owner: 'Test Buyer', vehicle: 'Tata Ace', work: both.hi, workI18n: both, amount: 2000 }, mk)).json();
  assert.strictEqual(saved.work, both.hi, 'saved as the mechanic said it, not forced to English');
  assert.deepStrictEqual(saved.workI18n, both);
  const h = await (await fetch(base + '/api/history?vehicle=Tata%20Ace&owner=Test%20Buyer', { headers: { cookie: mk } })).json();
  assert.deepStrictEqual(h.find((x) => x.id === saved.id).workI18n, both);
  const g = await (await fetch(base + '/api/garage', { headers: { cookie: ck } })).json();
  assert.deepStrictEqual(g.history.find((x) => x.serviceId === saved.id).titleI18n, both, "the driver's service book can show it in the reader's language");
  const plain = await (await post('/api/service-log', { owner: 'Asha', vehicle: 'Bolero', work: 'tyre rotation', workI18n: { hi: '', en: 'x' }, amount: 300 }, mk)).json();
  assert.strictEqual(plain.workI18n, undefined, 'only a complete pair is kept');
});

test('feedback is stored and summarised in admin', async () => {
  assert.strictEqual((await post('/api/feedback', { helpful: true, symptom: 'clutch' })).status, 201);
  assert.strictEqual((await post('/api/feedback', { helpful: 'yes', symptom: 'clutch' })).status, 400);
  assert.strictEqual((await post('/api/feedback', { helpful: false, symptom: 'made-up' })).status, 400);
  const a = await (await fetch(base + '/api/admin')).json();
  assert.ok(a.feedback.find((f) => f.symptom === 'clutch' && f.helpful >= 1));
});

test('admin can erase a record', async () => {
  const w = await (await post('/api/waitlist', { state: 'Bihar', phone: '9123456780', consent: true })).json();
  const del = await (await post('/api/admin/delete', { table: 'waitlist', id: w.id })).json();
  assert.strictEqual(del.removed, true);
  assert.strictEqual((await post('/api/admin/delete', { table: 'nope', id: 'x' })).status, 400);
});

test('config exposes Hindi vehicle names, icons and no studio voice without a key', async () => {
  const cfg = await (await fetch(base + '/api/config')).json();
  assert.strictEqual(cfg.vehicles[0].hi, 'टाटा एस');
  assert.ok(cfg.parts.every((p) => p.icon));
  assert.strictEqual(cfg.tts, null);
});

test('config shares the support phone and WhatsApp for the Help sheet only when they are set', async () => {
  const keep = { phone: process.env.SUPPORT_PHONE, wa: process.env.SUPPORT_WHATSAPP };
  try {
    delete process.env.SUPPORT_PHONE; delete process.env.SUPPORT_WHATSAPP;
    assert.strictEqual((await (await fetch(base + '/api/config')).json()).support, null, 'nothing invented when unset');
    process.env.SUPPORT_PHONE = '+91 98765 43210'; process.env.SUPPORT_WHATSAPP = '98765 43210';
    assert.deepStrictEqual((await (await fetch(base + '/api/config')).json()).support, { phone: '+919876543210', whatsapp: '919876543210' });
    delete process.env.SUPPORT_PHONE; process.env.SUPPORT_WHATSAPP = 'not a number';
    assert.strictEqual((await (await fetch(base + '/api/config')).json()).support, null, 'a malformed number is not shown');
  } finally {
    if (keep.phone === undefined) delete process.env.SUPPORT_PHONE; else process.env.SUPPORT_PHONE = keep.phone;
    if (keep.wa === undefined) delete process.env.SUPPORT_WHATSAPP; else process.env.SUPPORT_WHATSAPP = keep.wa;
  }
});

test('studio voice says "key not set" instead of failing', async () => {
  const r = await post('/api/tts', { text: 'नमस्ते', lang: 'hi' });
  assert.strictEqual(r.status, 501);
  assert.strictEqual((await r.json()).error, 'key_not_set');
});

test('studio voices are named Indian voices and only listed ones can be used', async () => {
  const real = globalThis.fetch; const sent = [];
  process.env.SARVAM_API_KEY = 'test-key';
  globalThis.fetch = async (url, opts) => {
    if (String(url).startsWith('https://api.sarvam.ai/')) { sent.push(JSON.parse(opts.body)); return new Response(JSON.stringify({ audios: [Buffer.from('RIFFwav').toString('base64')] }), { status: 200 }); }
    return real(url, opts);
  };
  try {
    const cfg = await (await fetch(base + '/api/config')).json();
    assert.strictEqual(cfg.tts.provider, 'sarvam');
    assert.ok(cfg.tts.voices.some((v) => v.gender === 'f') && cfg.tts.voices.some((v) => v.gender === 'm'));
    assert.strictEqual((await post('/api/tts', { text: 'नमस्ते', lang: 'hi', voice: 'someone-else' })).status, 400);
    const r = await post('/api/tts', { text: 'नमस्ते', lang: 'hi', voice: 'shubh' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers.get('content-type'), 'audio/wav');
    assert.strictEqual(Buffer.from(await r.arrayBuffer()).toString(), 'RIFFwav');
    await post('/api/tts', { text: 'Hello', lang: 'en' });
    assert.deepStrictEqual(sent.map((b) => [b.speaker, b.language_code]), [['shubh', 'hi-IN'], [cfg.tts.voices[0].id, 'en-IN']]);
  } finally { globalThis.fetch = real; delete process.env.SARVAM_API_KEY; }
});

test('catalogue search API and ordering by catalogue code', async () => {
  const s = await (await fetch(base + '/api/catalogue?q=clutch%20cable&vehicle=ace')).json();
  assert.ok(s.parts.length && s.parts.every((p) => p.fit === 'exact' || p.fit === 'universal'));
  const ck = await customerCookie();
  const o = await post('/api/orders', { state: 'Chhattisgarh', catalogueCode: s.parts[0].code, qty: 1, vehicle: 'Tata Ace' }, ck);
  assert.strictEqual(o.status, 201);
  const order = await o.json();
  assert.strictEqual(order.mode, 'direct', 'a part on the supplier price list has a fixed price, no quotes needed');
  assert.strictEqual(order.unitPrice, require('../lib/catalogue').get(order.catalogueCode).price.total);
  assert.strictEqual(order.gstRate, 0.18);
  assert.strictEqual(order.discountPct, 15);
  assert.strictEqual(order.netPrice, Math.round(order.listPrice * 0.85), 'list price - 15%, before GST');
  assert.strictEqual(order.unitPrice, Math.round(order.netPrice * 1.18), 'GST extra, on the discounted price');
  assert.strictEqual(order.status, 'no_store', 'no stores are registered in this test');
});

test('speech to text answers "key not set" when no provider is configured (browser recognition is used)', async () => {
  const r = await post('/api/stt', { audio: 'UklGRg==' });
  assert.strictEqual(r.status, 501);
  assert.strictEqual((await r.json()).error, 'key_not_set');
  const cfg = await (await fetch(base + '/api/config')).json();
  assert.strictEqual(cfg.stt, null);
});

test('a catalogue part without a list price (TBC / not listed) still collects store quotes', async () => {
  const r = await post('/api/orders', { state: 'Chhattisgarh', catalogueCode: 'CI-28-8815', qty: 1 }, await customerCookie());
  const o = await r.json();
  assert.strictEqual(o.mode, 'quotes');
  assert.strictEqual(o.total, null);
});

test('a brake failure while still moving gets "keep the engine on" steps; a stopped vehicle keeps the stop card', async () => {
  const moving = await (await post('/api/diagnose', { text: 'brake fail ho gaya, gaadi chal rahi hai' })).json();
  assert.strictEqual(moving.status, 'danger');
  assert.strictEqual(moving.moving, 'brake');
  assert.match(moving.advice.en, /Do not switch off the engine/);
  const stopped = await (await post('/api/diagnose', { text: 'brake fail ho gaya, gaadi rok di hai' })).json();
  assert.strictEqual(stopped.status, 'danger');
  assert.strictEqual(stopped.moving, undefined);
});

test('fleet and rider sign-ups stay invitation-only unless OPEN_SIGNUPS opens them', async () => {
  const cfg = await (await fetch(base + '/api/config')).json();
  assert.deepStrictEqual(cfg.signups, []);
});
