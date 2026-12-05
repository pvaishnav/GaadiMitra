'use strict';
// Sign-in codes on WhatsApp (Meta Cloud API authentication template), with a fake Graph API.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

const seen = [];
let fail = new Set();
const graph = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const body = JSON.parse(b); seen.push({ url: req.url, auth: req.headers.authorization, body });
    const bad = fail.has(body.template.language.code);
    res.writeHead(bad ? 404 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(bad ? { error: { message: 'template not found' } } : { messages: [{ id: 'wamid.x' }] }));
  });
});

const kv = new Map();
const store = { kvSet: async (k, v) => kv.set(k, v), kvGet: async (k) => kv.get(k), kvDel: async (k) => kv.delete(k) };
let auth;

test.before(async () => {
  await new Promise((r) => graph.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { WHATSAPP_TOKEN: 'wa-test', WHATSAPP_PHONE_NUMBER_ID: '1234567', WHATSAPP_API_BASE: `http://127.0.0.1:${graph.address().port}/v21.0` });
  delete process.env.TWILIO_ACCOUNT_SID;
  auth = require('../lib/auth');
});
test.after(() => graph.close());

test('the code goes out as a WhatsApp authentication template and is never shown on screen', async () => {
  seen.length = 0;
  const r = await auth.startOtp(store, '9876500001', { lang: 'en' });
  assert.deepStrictEqual(r, { sent: true, via: 'whatsapp', smsBackup: false });
  const [m] = seen;
  assert.strictEqual(m.url, '/v21.0/1234567/messages');
  assert.strictEqual(m.auth, 'Bearer wa-test');
  assert.strictEqual(m.body.to, '919876500001');
  assert.strictEqual(m.body.template.name, 'gaadi_mitra_code');
  const code = m.body.template.components[0].parameters[0].text;
  assert.match(code, /^\d{6}$/);
  assert.strictEqual(m.body.template.components[1].parameters[0].text, code, 'copy-code button carries the same code');
  assert.ok(await auth.checkOtp(store, '9876500001', code));
});

test('a Hindi speaker gets the Hindi template, or English if no Hindi one is approved', async () => {
  seen.length = 0; fail = new Set(['hi']);
  const r = await auth.startOtp(store, '9876500002', { lang: 'hi' });
  assert.strictEqual(r.via, 'whatsapp');
  assert.deepStrictEqual(seen.map((x) => x.body.template.language.code), ['hi', 'en']);
  fail = new Set();
});

test('when WhatsApp refuses and there is no SMS provider, sign-in fails instead of showing the code', async () => {
  fail = new Set(['en']);
  await assert.rejects(auth.startOtp(store, '9876500003', { lang: 'en' }), /whatsapp 404/);
  fail = new Set();
});
