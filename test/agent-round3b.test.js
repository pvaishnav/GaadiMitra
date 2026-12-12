'use strict';
// Council round 3, reviewer B and the impeccable round-3 chat items. The model is the scripted demo model (AGENT_DEMO=1).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-round3b-' + process.pid);
process.env.AGENT_DEMO = '1'; process.env.NO_SWEEPER = '1';
const store = require('../lib/store');
const agent = require('../lib/agent');
const engine = require('../lib/engine');
const L = require('../public/shared/lang.js');
const E = require('../public/shared/emergency.js');
const AA = require('../public/shared/agent-actions.js');

const ST = 'Chhattisgarh';
const UI = fs.readFileSync(path.join(__dirname, '..', 'public', 'ui.js'), 'utf8');
let n = 0;
async function person(role) { const u = { id: 'U-R3B-' + (++n), role: role || 'customer', name: 'Test', phone: '97300' + String(10000 + n), createdAt: new Date().toISOString() }; await store.add('users', u); return u; }
const say = (user, text, extra) => agent.turn({ user, store, text, lang: 'hi', state: ST, clientActions: AA.TYPES, ...extra });
const DEMO_LINE = 'Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.';
const rule = (t, v) => engine.diagnose({ text: t, vehicleText: v || 'Tata Ace' });

test('B1: "aage" (ahead) is not "aag" (fire); a short danger word matches only itself or a real ending', async () => {
  for (const t of ['Spark plug check kiye, theek hain. Ab aage kya check karun?', 'aage se awaaz aa rahi hai', 'gaadi aage nahi badh rahi', 'head gasket leak hai']) {
    assert.notStrictEqual(rule(t).status, 'danger', t);
  }
  for (const t of ['aag lagi hai', 'aag lag gayi', 'wire jala hua hai', 'gas leak ho rahi hai', 'brakes failed']) assert.strictEqual(rule(t).status, 'danger', t);
  const m = await person('mechanic');
  const a = await say(m, DEMO_LINE);
  const b = await say(m, 'Spark plug check kiye, theek hain. Ab aage kya check karun?', { sessionId: a.sessionId });
  assert.notStrictEqual(b.status, 'danger'); assert.strictEqual(b.unsafe, false);
});

test('B3: a temperature needle in the red is overheating and a stop; a steering that turns nothing while moving is a moving emergency', async () => {
  for (const t of ['temperature meter full red par hai', 'temp ki sui H par hai', 'temperature ki sui upar tak chali gayi']) {
    const r = rule(t); assert.strictEqual(r.status, 'danger', t); assert.strictEqual(r.symptom.id, 'overheat', t);
  }
  assert.strictEqual(rule('temperature meter kaam nahi kar raha').symptom.id, 'gauges', 'a dead gauge is still the gauge');
  const s = await say(await person(), 'Dhalan pe utarte waqt steering ekdum free ho gaya hai, kat hi nahi raha aur gaadi chal rahi hai!');
  assert.strictEqual(s.status, 'danger'); assert.strictEqual(s.diagnosis.emergency.key, 'control'); assert.strictEqual(s.diagnosis.emergency.moving, true);
  assert.match(s.reply, /स्टीयरिंग मज़बूती से पकड़िए/); assert.doesNotMatch(s.reply, /धीरे और कम दूरी/);
  assert.strictEqual(rule('steering mein free play zyada hai').status, 'ok', 'free play is wear, not a failure');
  // the rules-backed answer never says "go slowly, a short way" on a severe first card
  const d = await say(await person(), DEMO_LINE);
  assert.doesNotMatch(d.diagnosis.advice.hi, /धीरे|कम दूरी/); assert.doesNotMatch(d.diagnosis.advice.en, /slowly|short way/);
});

test('B4: "sirf salah chahiye, abhi mechanic nahi bulana" is not a request for a mechanic', async () => {
  const r = await say(await person(), 'Sirf salah chahiye, abhi mechanic nahi bulana');
  assert.deepStrictEqual(r.actions, []); assert.doesNotMatch(r.reply, /बटन/);
  const r2 = await say(await person(), 'mechanic mat bhejo, bas batao clutch kyun slip karta hai Tata Ace mein');
  assert.ok(!r2.actions.some((a) => a.type === 'call_mechanic'));
});

test('B5: a part is priced from the variant\'s own catalogue item (BS6 filter for a BS6 Ace); no diesel part for a CNG vehicle', async () => {
  const r = await say(await person(), DEMO_LINE);
  const fuel = r.diagnosis.causes[0].parts.find((p) => /fuel filter/i.test(p.name));
  assert.strictEqual(fuel.catalogueCode, 'PL-21238'); assert.strictEqual(fuel.price, 441);
  const list = [{ name: 'Fuel filter diesel ace' }, { name: 'Spark plug CNG' }, { name: 'Air filter' }];
  assert.deepStrictEqual(agent.variantFirst(list, 'Maruti Super Carry CNG').map((p) => p.name), ['Spark plug CNG', 'Air filter']);
  assert.deepStrictEqual(agent.variantFirst(list, 'Tata Ace Diesel').map((p) => p.name), ['Fuel filter diesel ace', 'Air filter']);
});

test('B6: Super Carry, TVS King, Imperio, Camper, Winger are commercial vehicles; the more specific name wins', () => {
  const cases = [['Maruti Super Carry CNG', 'supercarry', 'light'], ['Maruti Super Carry CNG mini truck', 'supercarry', 'light'], ['TVS King auto', 'tvs_king', 'three'],
    ['Mahindra Imperio', 'imperio', 'light'], ['Bolero Camper', 'camper', 'light'], ['Tata Winger', 'winger', 'light']];
  for (const [t, id, cls] of cases) { const v = L.detectVehicle(t); assert.strictEqual(v && v.id, id, t); assert.strictEqual(v.cls, cls, t); assert.strictEqual(agent.vehicleKind(t).kind, 'cv', t); }
  assert.strictEqual(E.brakeSystem('brake fail', 'Maruti Super Carry CNG'), 'hydraulic');
});

test('B7: no "was this helpful?" under a stop card; the model\'s own line on a stop card drops what the steps already say', () => {
  assert.match(UI, /h\.who === 'card' && h\.d && h\.d\.status !== 'danger'/);
  const p = E.plan({ text: 'engine se dhuan', symptomId: 'smoke', extra: { hi: 'गाड़ी तुरंत रोकें और इंजन बंद करें। रेडिएटर का ढक्कन मत खोलिए।', en: 'Stop the vehicle right away and switch off the engine. Do not open the radiator cap.' } });
  assert.deepStrictEqual(p.steps.en.slice(3), ['Do not open the radiator cap.']); assert.deepStrictEqual(p.steps.hi.slice(3), ['रेडिएटर का ढक्कन मत खोलिए।']);
  const q = E.plan({ text: 'engine se dhuan', symptomId: 'smoke', extra: { hi: 'गाड़ी रोकिए, इंजन बंद कीजिए, दूर हटिए।', en: 'Stop the vehicle, switch off the engine and move away from it.' } });
  assert.strictEqual(q.steps.en.length, 3, 'a pure repeat is dropped');
});

test('B8: a routine follow-up about the same fault is answered in words, not a second card; a new sign (coolant) brings a new card that stays "keep it parked"', async () => {
  const m = await person('mechanic');
  const a = await say(m, DEMO_LINE);
  const b = await say(m, 'aur kya dekhna hai?', { sessionId: a.sessionId });
  assert.strictEqual(b.diagnosis, null, 'no second full card'); assert.match(b.reply, /वाटर सेपरेटर/);
  const c = await say(m, 'Gaadi workshop mein khadi hai, engine band hai. Diesel hai, dhuaan subah se lagatar tha. Coolant level kam mila aur smell meethi thi. Pehle kaun se do checks karun?', { sessionId: a.sessionId });
  assert.ok(c.diagnosis, 'a new most likely cause: a new card'); assert.match(c.diagnosis.causes[0].en, /head gasket/i); assert.notStrictEqual(c.status, 'danger');
  assert.strictEqual(c.diagnosis.safeToDrive, 'no', 'the earlier "keep it parked until checked" holds');
  // a correction of the variant is a new card too
  const d = await say(m, 'nahi, BS4 hai', { sessionId: a.sessionId });
  assert.match(d.vehicle || '', /BS4/);
});

test('B9: a driver is never told to jack the vehicle up, get under it or touch hot or pressurised parts', () => {
  const sys = agent.systemFor('customer', 'hi');
  assert.match(sys, /Never ask a driver to jack the vehicle up, get under it, spin a wheel by hand/);
  assert.match(require('../lib/llm').PERSONA ? JSON.stringify(require('../lib/llm').PERSONA.customer) : fs.readFileSync(path.join(__dirname, '..', 'lib', 'llm.js'), 'utf8'), /never ask them to jack|Never ask a driver to jack/i);
});

test('F2/F3: a stop card\'s help starts a NEW request (an open or billed job never takes its place) and nothing else sits under it', async () => {
  const u = await person();
  await store.add('jobs', { id: 'JB-R3B-1', customerId: u.id, problem: 'x', vehicle: 'Ace', status: 'billed', createdAt: new Date().toISOString() });
  await store.add('jobs', { id: 'JB-R3B-2', customerId: u.id, problem: 'x', vehicle: 'Ace', status: 'requested', createdAt: new Date().toISOString() });
  const r = await say(u, 'brake fail ho gaya, Tata Ace', { vehicle: 'Tata Ace' });
  assert.strictEqual(r.status, 'danger'); assert.deepStrictEqual(r.actions.map((a) => a.type), ['call_mechanic']);
  assert.match(UI, /if \(help\) help\.onclick = \(\) => callMechanicFor\(dg, regNow\(\)\);/);
  assert.doesNotMatch(UI, /if \(job\) runAgentAction\(job\); else callMechanicFor\(dg, regNow\(\)\);/);
});

test('F4: a card that says "call a mechanic" carries that button; in an advice-only chat it says what to check instead', async () => {
  const r = await say(await person(), 'Tata Ace mein clutch slip ho raha hai');
  assert.match(r.diagnosis.nextStep.hi, /मैकेनिक बुलाएँ/); assert.deepStrictEqual(r.actions.map((a) => a.type), ['call_mechanic']);
  const u = await person();
  const a = await say(u, 'sirf salah chahiye');
  const b = await say(u, 'Tata Ace mein clutch slip ho raha hai', { sessionId: a.sessionId });
  assert.ok(b.diagnosis); assert.doesNotMatch(`${b.diagnosis.nextStep.hi} ${b.diagnosis.nextStep.en}`, /मैकेनिक बुला|call a mechanic/i); assert.deepStrictEqual(b.actions, []);
  assert.match(UI, /help\.secondary \? 'ghost ai-card-call'/);
});

test('F8/F9: the app\'s own check is not labelled "AI"; "clutch slip" stays the clutch', () => {
  assert.match(UI, /const aiOnly = d\.ai && !d\.rules && !d\.degraded;/);
  assert.strictEqual(rule('clutch slip ho raha hai chadhai pe pickup nahi').symptom.id, 'clutch');
  assert.strictEqual(rule('pickup nahi le rahi chadhai pe').symptom.id, 'power_loss');
});

test('F20/F28/F10: one mic on the opening screen; the chat\'s sign-in says why; a Devanagari "speak" is what the voice reads', () => {
  assert.match(UI, /id="aiChatMic" type="button" aria-label="[^"]*"[^>]*hidden>/);
  assert.match(UI, /const m = \$\('#aiChatMic'\); if \(m\) m\.hidden = false;/);
  assert.match(UI, /ensureLogin\(undefined, t\('whyAi'\)\)/);
  assert.match(UI, /Voice\.speak\(d\.speak \|\| d\.reply, S\.lang\)/); assert.match(UI, /speakNow\(\(d\.speak \|\| d\.reply \|\| ''\)/);
});
