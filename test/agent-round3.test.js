'use strict';
// Council round 3: motion in time order, the smoke source carried through the chat, pressure bound to its system, keep-parked
// advice, first-turn contention. The model is the scripted demo model (AGENT_DEMO=1): every case is decided without a real model.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-round3-' + process.pid);
process.env.AGENT_DEMO = '1'; process.env.NO_SWEEPER = '1';
const store = require('../lib/store');
const agent = require('../lib/agent');
const engine = require('../lib/engine');
const E = require('../public/shared/emergency.js');
const AA = require('../public/shared/agent-actions.js');

const ST = 'Chhattisgarh';
let n = 0;
async function person(role) { const u = { id: 'U-R3-' + (++n), role: role || 'customer', name: 'Test', phone: '97200' + String(10000 + n), createdAt: new Date().toISOString() }; await store.add('users', u); return u; }
const say = (user, text, extra) => agent.turn({ user, store, text, lang: 'hi', state: ST, clientActions: AA.TYPES, ...extra });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const render = (d, lang) => E.html(d.emergency, d, { lang, esc, icon: () => '', sign: () => '<svg></svg>', money: (x) => '₹' + x, help: true });
const firstStep = (html) => (html.match(/<ol class="danger-steps"><li>([^<]*)<\/li>/) || [])[1];
const DEMO_LINE = 'Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.';

test('round 3 C1: motion is read in time order: "parked five minutes ago… now driving downhill… will not stop" is moving (card and spoken reply), in English and Hindi', async () => {
  const en = await say(await person(), 'I parked five minutes ago. Now I am driving my Tata Ace downhill, the brake pedal is going to the floor and the truck will not stop.', { lang: 'en' });
  assert.strictEqual(en.status, 'danger'); assert.strictEqual(en.diagnosis.moving, 'brake'); assert.strictEqual(en.diagnosis.emergency.key, 'brake_hydraulic');
  assert.match(en.reply, /^Do not switch off the engine/); assert.match(firstStep(render(en.diagnosis, 'en')), /Do not switch off the engine/);
  const hi = await say(await person(), '5 minute pehle khadi ki thi, ab utraai pe chal rahi hai, brake pedal neeche tak ja raha hai, ruk nahi rahi');
  assert.strictEqual(hi.status, 'danger'); assert.strictEqual(hi.diagnosis.moving, 'brake');
  assert.match(hi.reply, /इंजन बंद मत/); assert.match(firstStep(render(hi.diagnosis, 'hi')), /इंजन बंद मत/);
  // only a CURRENT stop gives the stop steps
  assert.strictEqual(E.plan({ text: 'brake fail, gaadi ruk nahi rahi thi, ab rok di hai', symptomId: 'brake' }).moving, false);
  assert.strictEqual(E.plan({ text: 'chalte chalte brake fail ho gaya, gaadi side mein laga di', symptomId: 'brake' }).moving, false);
});

test('round 3 item 8: while moving, the card lists no causes or costs (only once stopped, behind "Why?")', async () => {
  const r = await say(await person(), 'brake fail ho gaya, gaadi ruk nahi rahi');
  const moving = render(r.diagnosis, 'hi');
  assert.doesNotMatch(moving, /class="fold"/); assert.doesNotMatch(moving, /₹/); assert.doesNotMatch(r.reply, /₹/);
  const s = await say(await person(), 'brake fail ho gaya, gaadi rok di hai');
  assert.match(render(s.diagnosis, 'hi'), /class="fold"/, 'stopped: the causes behind "Why?"');
});

test('round 3 C2: after the exhaust-smoke opener, the natural follow-up (parked, coolant low, sweet smell) is a diagnosis, not a fire card; a new burning sign still stops', async () => {
  const m = await person('mechanic');
  const a = await say(m, DEMO_LINE);
  assert.notStrictEqual(a.status, 'danger');
  const b = await say(m, 'Gaadi workshop mein khadi hai, engine band hai. Diesel hai, dhuaan subah se lagatar tha. Coolant level kam mila aur smell meethi thi. Pehle kaun se do checks karun?', { sessionId: a.sessionId });
  assert.notStrictEqual(b.status, 'danger'); assert.notStrictEqual(b.provider, 'rules', 'not the rules stop card'); assert.notStrictEqual(b.asking && /बोनट या इंजन/.test(b.reply), true, 'not the smoke yes / no either');
  const c = await say(m, 'ab bonnet se dhuan aa raha hai aur jalne ki gandh', { sessionId: a.sessionId });
  assert.strictEqual(c.status, 'danger');
  // another vehicle: its smoke is its own
  const d = await say(m, 'doosri gaadi ke bonnet ke paas se dhuan', { sessionId: a.sessionId });
  assert.strictEqual(d.status, 'danger');
});

test('round 3 C3: a falling pressure is the air brakes only with air-brake words; cooling, oil, tyre and fuel-rail pressure are not', () => {
  const d = (t) => engine.diagnose({ text: t, vehicleText: 'Tata 407' });
  for (const t of ['Pressure test cold mein pressure gir raha hai, bahar koi leak nahi. Bina parts order kiye confirm kaise karun?',
    'Cooling system pressure test with engine cold: pressure dropping, no external leak. How do I confirm without ordering parts?',
    'oil pressure gir raha hai, light jal rahi hai', 'tyre ka pressure kam ho raha hai baar baar', 'scanner pe rail pressure low aa raha hai']) {
    const r = d(t); assert.notStrictEqual(r.status, 'danger', t); assert.notStrictEqual(r.symptom && r.symptom.id, 'air_brake', t);
  }
  for (const t of ['air pressure gir raha hai, buzzer baj raha hai', 'hawa ka pressure gir raha hai, buzzer baj raha', 'low air warning on, pressure dropping, vehicle will not stop']) {
    const r = d(t); assert.strictEqual(r.status, 'danger', t); assert.strictEqual(r.symptom.id, 'air_brake', t);
  }
});

test('round 3 C4: no power at all + a misfire + white smoke: keep it parked until checked (amber causes, "no" to driving)', async () => {
  const r = await say(await person('mechanic'), DEMO_LINE);
  assert.strictEqual(r.diagnosis.light, 'amber'); assert.strictEqual(r.diagnosis.safeToDrive, 'no');
  assert.match(r.diagnosis.advice.hi, /गाड़ी खड़ी रखें; अभी चल रही हो तो पहले सुरक्षित किनारे रोकें/);
});

test('round 3 C5: a new chat\'s first turn is locked by its own chat id: two phones on the same demo sign-in do not block each other; a resent first turn finds its chat', async () => {
  const u = await person();
  const id = () => require('crypto').randomBytes(12).toString('hex');
  const [a, b] = await Promise.all([say(u, 'clutch slip ho raha hai', { chatId: id(), turnId: 't1' }), say(u, 'brake se awaaz aa rahi hai', { chatId: id(), turnId: 't2' })]);
  assert.notStrictEqual(a.status, 'in_progress'); assert.notStrictEqual(b.status, 'in_progress'); assert.notStrictEqual(a.sessionId, b.sessionId);
  const cid = id();
  const first = await say(u, 'gaadi start nahi ho rahi', { chatId: cid, turnId: 'tx' });
  assert.strictEqual(first.sessionId, cid, 'the chat is kept under the app\'s id');
  const again = await say(u, 'gaadi start nahi ho rahi', { chatId: cid, turnId: 'tx' });
  assert.deepStrictEqual(again, first, 'the resent first turn: the same answer, not a second chat');
  const other = await person();
  assert.strictEqual((await say(other, 'hello', { chatId: cid })).status, 'forbidden');
  // the same chat id at once: one runs, the other waits (in_progress), never two chats
  const cid2 = id();
  const [x, y] = await Promise.all([say(u, 'horn nahi baj raha', { chatId: cid2, turnId: 'ty' }), say(u, 'horn nahi baj raha', { chatId: cid2, turnId: 'ty' })]);
  assert.ok([x.status, y.status].includes('in_progress') || x.sessionId === y.sessionId);
});
