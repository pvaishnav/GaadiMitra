'use strict';
// The driver's service book: reminders the driver sets themselves (date, what, vehicle), marking one done,
// and job titles that are a known symptom's label shown in the reader's language.
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-servicebook-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.AUTO_APPROVE = '1';
process.env.NO_SWEEPER = '1';
process.env.OTP_IP_LIMIT = '100';
const server = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null) };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

let drv, other, mech;
test('a driver sets a reminder; it shows under "up next" for them only', async () => {
  drv = await signIn('9810000101', 'customer', 'Mohan Yadav');
  other = await signIn('9810000102', 'customer', 'Ramesh Sahu');
  mech = await signIn('9820000101', 'mechanic', 'Imran Khan');
  const r = await drv.api('/api/garage/reminders', { kind: 'insurance', vehicle: 'Tata Ace · CG04 MK 2231', due: inDays(30), note: 'ICICI' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.customerId, drv.user.id);
  assert.strictEqual(r.data.kind, 'insurance');
  const mine = (await drv.api('/api/garage')).data.upNext;
  assert.strictEqual(mine.length, 1);
  assert.strictEqual(mine[0].note, 'ICICI');
  assert.strictEqual((await other.api('/api/garage')).data.upNext.length, 0, 'another driver never sees it');
});

test('reminders refuse past or malformed dates, a missing vehicle, unknown kinds fall back, and non-drivers', async () => {
  assert.strictEqual((await drv.api('/api/garage/reminders', { kind: 'oil', vehicle: 'Tata Ace', due: inDays(-1) })).data.error, 'bad_date');
  assert.strictEqual((await drv.api('/api/garage/reminders', { kind: 'oil', vehicle: 'Tata Ace', due: '31-12-2027' })).data.error, 'bad_date');
  assert.strictEqual((await drv.api('/api/garage/reminders', { kind: 'oil', due: inDays(5) })).data.error, 'vehicle_required');
  const odd = await drv.api('/api/garage/reminders', { kind: '<script>', vehicle: 'Tata Ace', due: inDays(5) });
  assert.strictEqual(odd.data.kind, 'service');
  assert.strictEqual((await mech.api('/api/garage/reminders', { kind: 'oil', vehicle: 'x', due: inDays(5) })).status, 403);
});

test('only the owner can mark a reminder done; then it is gone', async () => {
  const list = (await drv.api('/api/garage')).data.upNext;
  const id = list[0].id;
  assert.strictEqual((await other.api(`/api/garage/reminders/${id}/done`, {})).status, 404);
  assert.strictEqual((await drv.api(`/api/garage/reminders/${id}/done`, {})).status, 200);
  assert.ok(!(await drv.api('/api/garage')).data.upNext.some((r) => r.id === id));
});

test('a job whose problem is a known symptom label carries both languages; typed words stay as typed', async () => {
  const KB = require('../lib/kb');
  const sym = KB.SYMPTOMS.find((s) => s.id === 'clutch') || KB.SYMPTOMS.find((s) => s.group !== 'danger');
  const loc = { lat: 21.2514, lng: 81.6296 };
  const a = await drv.api('/api/jobs', { problem: sym.hi, symptomId: sym.id, vehicle: 'Tata Ace', loc, ...loc });
  assert.ok(a.status === 200 || a.status === 201, JSON.stringify(a.data));
  const view = (await drv.api('/api/jobs/mine')).data.find((j) => j.id === a.data.id);
  assert.deepStrictEqual(view.problemI18n, { hi: sym.hi, en: sym.en });
  await drv.api(`/api/jobs/${a.data.id}/status`, { status: 'cancelled', reason: 'test' });
  const b = await other.api('/api/jobs', { problem: 'clutch thoda hard hai', symptomId: sym.id, vehicle: 'Tata Ace', loc, ...loc });
  assert.ok(b.status === 200 || b.status === 201, JSON.stringify(b.data));
  const v2 = (await other.api('/api/jobs/mine')).data.find((j) => j.id === b.data.id);
  assert.strictEqual(v2.problemI18n, null);
  assert.strictEqual(v2.problem, 'clutch thoda hard hai');
});

test('an overdue reminder stays until cleared; a mechanic\'s old reminder for someone with the same name stays private', async () => {
  const store = require('../lib/store');
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  await drv.api('/api/me', { vehicles: [{ model: 'Tata Ace', reg: 'CG04MK2231' }] });
  await store.add('reminders', { id: 'RM-T-OVER', customerId: drv.user.id, owner: 'Mohan Yadav', vehicle: 'Tata Ace', kind: 'oil', due: day(-5) });
  const over = (await drv.api('/api/garage')).data.upNext.find((r) => r.id === 'RM-T-OVER');
  assert.ok(over && over.overdue === true, 'overdue reminders are shown, marked overdue');
  // a mechanic logged a reminder for "Mohan Yadav" with a vehicle this driver does not own: a namesake's, not his
  await store.add('reminders', { id: 'RM-T-NAMESAKE', mechanicId: mech.user.id, owner: 'Mohan Yadav', vehicle: 'Mahindra Bolero', due: day(10) });
  await store.add('reminders', { id: 'RM-T-HIS', mechanicId: mech.user.id, owner: 'Mohan Yadav', vehicle: 'Tata Ace CG04MK2231', due: day(12) });
  const ids = (await drv.api('/api/garage')).data.upNext.map((r) => r.id);
  assert.ok(!ids.includes('RM-T-NAMESAKE'), 'same name, different vehicle: not shown');
  assert.ok(ids.includes('RM-T-HIS'), 'same name and his vehicle: shown');
});

test('a job started from a symptom chip or the default "vehicle stopped" also reads in either language', async () => {
  const KB = require('../lib/kb');
  const chip = KB.SYMPTOM_CHIPS.find((c) => c.id === 'clutch');
  const loc = { lat: 21.2514, lng: 81.6296 };
  for (const j of (await other.api('/api/jobs/mine')).data.filter((x) => x.status === 'requested')) await other.api(`/api/jobs/${j.id}/status`, { status: 'cancelled', reason: 'test' });
  const a = await other.api('/api/jobs', { problem: chip.en, vehicle: 'Tata Ace', loc });
  assert.deepStrictEqual((await other.api('/api/jobs/mine')).data.find((j) => j.id === a.data.id).problemI18n, { hi: chip.hi, en: chip.en });
  await other.api(`/api/jobs/${a.data.id}/status`, { status: 'cancelled', reason: 'test' });
  const b = await other.api('/api/jobs', { problem: 'गाड़ी रुकी है', vehicle: 'Tata Ace', loc });
  assert.deepStrictEqual((await other.api('/api/jobs/mine')).data.find((j) => j.id === b.data.id).problemI18n, { hi: 'गाड़ी रुकी है', en: 'Vehicle stopped' });
  await other.api(`/api/jobs/${b.data.id}/status`, { status: 'cancelled', reason: 'test' });
});

test("a mechanic's reminder for the driver's vehicle can be cleared by the driver; the mechanic keeps theirs", async () => {
  const store = require('../lib/store');
  await drv.api('/api/me', { vehicles: [{ model: 'Tata Ace', reg: 'CG04MK2231' }] });
  const r = await store.add('reminders', { id: 'RM-LEG1', owner: 'Mohan Yadav', vehicle: 'Tata Ace', due: inDays(5), mechanicId: mech.user.id, createdAt: new Date().toISOString() });
  assert.ok((await drv.api('/api/garage')).data.upNext.some((x) => x.id === r.id));
  assert.strictEqual((await other.api(`/api/garage/reminders/${r.id}/done`, {})).status, 404, 'someone else cannot clear it');
  assert.strictEqual((await drv.api(`/api/garage/reminders/${r.id}/done`, {})).status, 200);
  assert.ok(!(await drv.api('/api/garage')).data.upNext.some((x) => x.id === r.id), 'gone for the driver');
  assert.ok(await store.get('reminders', r.id), 'still there for the mechanic');
});

test('parts delivered for a vehicle count on that vehicle, and stocked parts read in Hindi', async () => {
  const store = require('../lib/store');
  await drv.api('/api/me', { vehicles: [{ model: 'Tata Ace', reg: 'CG04MK2231' }] });
  const at = new Date().toISOString();
  await store.add('orders', { id: 'GM-SB1', customerId: drv.user.id, status: 'delivered', deliveredAt: at, createdAt: at, vehicle: 'Tata Ace · CG04MK2231', part: 'Clutch plate', qty: 1, total: 1890, lines: [{ partId: 'clutch_plate', name: 'Clutch plate', qty: 1 }] });
  const g = (await drv.api('/api/garage')).data;
  const e = g.history.find((x) => x.orderId === 'GM-SB1');
  assert.deepStrictEqual(e.titleI18n, { hi: 'क्लच प्लेट ×1', en: 'Clutch plate ×1' });
  const ace = g.vehicles.find((v) => v.model === 'Tata Ace');
  assert.ok(ace.history.some((x) => x.orderId === 'GM-SB1'), 'listed under the Tata Ace');
  assert.ok(ace.spend >= 1890, 'and counted in its spend');
});
