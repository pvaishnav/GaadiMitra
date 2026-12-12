'use strict';
// Emergencies (council round 2): one plan for the rules, the model, the wizard, the chat card and what is spoken.
// The model is the scripted demo model (AGENT_DEMO=1): every case here is decided before or without a real model.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-emergency-' + process.pid);
process.env.AGENT_DEMO = '1'; process.env.NO_SWEEPER = '1';
const store = require('../lib/store');
const agent = require('../lib/agent');
const engine = require('../lib/engine');
const E = require('../public/shared/emergency.js');
const AA = require('../public/shared/agent-actions.js');

const ST = 'Chhattisgarh';
let n = 0;
async function person(role) { const u = { id: 'U-EM-' + (++n), role: role || 'customer', name: 'Test', phone: '97000' + String(10000 + n), createdAt: new Date().toISOString() }; await store.add('users', u); return u; }
const say = (user, text, extra) => agent.turn({ user, store, text, lang: 'hi', state: ST, clientActions: AA.TYPES, ...extra });
// the chat card and the wizard's danger screen draw this (ui.js emergencyBody): DOM-free
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const render = (d, lang) => E.html(d.emergency, d, { lang, esc, icon: () => '', sign: () => '<svg></svg>', money: (x) => '₹' + x, help: true });
const firstStep = (html) => (html.match(/<ol class="danger-steps"><li>([^<]*)<\/li>/) || [])[1];

test('item 1: "agar bata sako" is politeness, not a what-if: the stop card comes at once and keeps "still moving" through to the rendered card', async () => {
  for (const text of ['Agar bata sako toh meri gaadi ke brake fail ho gaye, abhi highway pe chal rahi hai', 'Brake pakad hi nahi rahe aur gaadi nahi tham rahi']) {
    const r = await say(await person(), text);
    assert.strictEqual(r.status, 'danger', text); assert.strictEqual(r.provider, 'rules', text);
    assert.strictEqual(r.diagnosis.moving, 'brake', text); assert.strictEqual(r.diagnosis.emergency.moving, true, text);
    assert.match(r.reply, /इंजन बंद मत/, 'what is spoken: keep the engine on'); assert.strictEqual(r.reply, r.diagnosis.emergency.say.hi);
    const html = render(r.diagnosis, 'hi');
    assert.match(firstStep(html), /इंजन बंद मत कीजिए/, 'the card\'s first step, not the generic "switch off"'); assert.doesNotMatch(html, /इंजन बंद कीजिए। गाड़ी मत चलाइए/);
    assert.match(html, /गाड़ी रुक नहीं रही/); assert.match(html, /tel:112/);
  }
  // a real what-if is not a report (no stop card from the rules)
  const w = await say(await person(), 'suppose brake fail ho jaye to kya karna chahiye?');
  assert.notStrictEqual(w.provider, 'rules');
});

test('item 1: the model\'s own stop card (no rules danger) keeps "moving" and the same plan', async () => {
  const tool = agent.TOOLS.find((t) => t.name === 'submit_diagnosis'); const out = {};
  const ctx = { said: 'mere truck ka brake kaam nahi kar raha, highway pe chal raha hoon', rulesNow: null, lang: 'en', persona: 'customer', vehicle: 'Tata Ace', session: {}, state: ST };
  const r = await tool.run({ understood: { hi: 'ब्रेक फेल', en: 'Brake failure' }, stop_now: true, light: 'red', safe_to_drive: 'no', urgency: 'now', confidence: 0.9,
    advice: { hi: 'गाड़ी रोकिए और इंजन बंद कीजिए', en: 'Stop and switch off the engine' }, next_step: { hi: 'रुकिए', en: 'Stop' }, causes: [{ hi: 'ब्रेक ऑयल लीक', en: 'Brake fluid leak' }] }, ctx, out);
  assert.deepStrictEqual(r, { shown: true });
  assert.strictEqual(out.diagnosis.moving, 'brake'); assert.strictEqual(out.diagnosis.emergency.key, 'brake_hydraulic');
  assert.match(out.reply, /^Do not switch off the engine/); assert.doesNotMatch(out.diagnosis.advice.en, /^Stop and switch off/);
  assert.match(firstStep(render(out.diagnosis, 'en')), /Do not switch off the engine/); assert.deepStrictEqual(out.diagnosis.catalogue, []);
});

test('item 2: air brakes are never pumped; the brake system comes from the words, then the vehicle; unknown says what to do for each', async () => {
  const r = await say(await person(), 'I am driving a Tata 407 with air brakes. Air pressure is dropping, low air warning is on, and the vehicle will not stop', { lang: 'en' });
  assert.strictEqual(r.status, 'danger'); const e = r.diagnosis.emergency;
  assert.strictEqual(e.system, 'air'); assert.strictEqual(e.moving, true);
  assert.match(e.steps.en[0], /Do not pump the brake/); assert.ok(e.steps.en.every((x) => !/^Pump the brake/.test(x)), 'no "pump the brake"');
  assert.match(e.steps.en.join(' '), /press(?:.*)once, firmly, and hold/i); assert.match(e.steps.en.join(' '), /spring brakes/); assert.match(e.steps.en.join(' '), /exhaust brake/);
  assert.doesNotMatch(r.reply, /Pump the brake/); assert.match(e.steps.hi[0], /बार-बार मत दबाइए/);
  const plan = (vehicle, text) => E.plan({ text: text || 'brake fail, gaadi ruk nahi rahi', symptomId: 'brake', vehicle, vehicleClass: (agent.vehicleKind(vehicle).cls) });
  assert.strictEqual(plan('Tata Ace').system, 'hydraulic'); assert.match(plan('Tata Ace').steps.en[1], /Pump the brake pedal fast/);
  assert.strictEqual(plan('Ashok Leyland').system, 'air'); assert.strictEqual(plan('bus').system, 'air');
  const u = plan(''); assert.strictEqual(u.system, 'unknown'); assert.match(u.steps.en.join(' '), /If the pedal is soft, pump it fast\. If the low-air warning is on, do not pump/);
  assert.strictEqual(plan('Tata Ace', 'low air ka buzzer baj raha hai, brake fail, gaadi ruk nahi rahi').system, 'air', 'the words beat the vehicle');
  // the wizard (/api/diagnose) gets the same plan
  const w = agent.movingAdvice('brake fail ho gaya, highway pe chal rahi hai', 'brake');
  assert.strictEqual(w.emergency.key, 'brake_unknown'); assert.strictEqual(w.moving, 'brake');
  assert.strictEqual(agent.movingAdvice('brake fail ho gaya, gaadi rok di hai', 'brake'), null);
});

test('round 2 B5: a fuel line bursting while moving: pull over first, then engine off and away (not "switch off now")', async () => {
  const r = await say(await person(), 'Chalte chalte engine ke paas diesel pipe phat gaya hai!');
  assert.strictEqual(r.status, 'danger'); assert.strictEqual(r.diagnosis.symptom.id, 'fuel_leak');
  const e = r.diagnosis.emergency; assert.strictEqual(e.key, 'fire'); assert.strictEqual(e.moving, true); assert.strictEqual(e.call101, true);
  assert.match(e.steps.hi[0], /सुरक्षित किनारे रुकिए/); assert.match(e.steps.hi[1], /रुकते ही इंजन बंद/);
  assert.match(render(r.diagnosis, 'hi'), /tel:101/);
  // parked: the usual stop steps, fire first aid
  const p = E.plan({ text: 'bonnet se dhuan aa raha hai, gaadi khadi hai', symptomId: 'smoke' });
  assert.strictEqual(p.moving, false); assert.match(p.steps.en.join(' '), /Move away from the vehicle/);
});

test('item 7: the rules\' stop card keeps the vehicle as said ("Tata Ace Gold BS6") and has no parts to buy', async () => {
  const u = await person();
  const first = await say(u, 'Tata Ace Gold BS6 hai, brake pedal zameen tak chala jata hai, gaadi rok di hai');
  assert.strictEqual(first.status, 'danger'); assert.strictEqual(first.diagnosis.vehicle, 'Tata Ace Gold BS6');
  assert.deepStrictEqual(first.diagnosis.catalogue, []); assert.deepStrictEqual(first.diagnosis.suggestedParts, []);
});

test('round 2 B1: denied dangers are not danger ("ubal nahi rahi", "tapak nahi raha", "atak nahi raha"...); said dangers still are', () => {
  const st = (t) => engine.diagnose({ text: t, vehicleText: 'Tata Ace' }).status;
  for (const t of ['ubal nahi rahi', 'Temperature sui aadhe se thoda upar hai, ubal nahi rahi aur coolant poora hai', 'diesel tapak nahi raha hai', 'petrol gir nahi raha',
    'sparking nahi ho rahi', 'air pressure gir nahi raha', 'accelerator atak nahi raha', 'brake fail nahi ho raha, bas awaaz']) assert.notStrictEqual(st(t), 'danger', t);
  for (const t of ['gaadi ubal rahi hai, bhaap nikal rahi', 'diesel tapak raha hai', 'cng nikal rahi hai', 'brake free ho gaya', 'accelerator atak gaya', 'sparking ho rahi hai wire se']) assert.strictEqual(st(t), 'danger', t);
});

test('F1: a danger said next to another problem is not lost (Hindi, Hinglish, English); exhaust smoke still is no danger', () => {
  const d = (t) => engine.diagnose({ text: t });
  for (const t of ['धुआं आ रहा है और गाड़ी बंद हो जाती है', 'chalte chalte engine band ho jata hai, dhuan bhi aata hai', 'engine stops while driving and smoke is coming',
    'horn kharab hai aur brake fail ho gaya', 'clutch slip aur diesel tapak raha hai']) assert.strictEqual(d(t).status, 'danger', t);
  assert.notStrictEqual(d('silencer se safed dhuan').status, 'danger');
  assert.notStrictEqual(d('Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.').status, 'danger');
});

test('F1 (chat): the engine-bay smoke said with a place is a stop card at once; with no place, one yes / no from the app', async () => {
  const sure = await say(await person(), 'chalte chalte engine band ho jata hai, dhuan bhi aata hai');
  assert.strictEqual(sure.status, 'danger'); assert.strictEqual(sure.provider, 'rules');
  const u = await person();
  const q = await say(u, 'धुआं आ रहा है और गाड़ी बंद हो जाती है');
  assert.strictEqual(q.provider, 'rules'); assert.strictEqual(q.asking, true); assert.match(q.reply, /बोनट या इंजन/);
  const yes = await say(u, q.quickReplies[0], { sessionId: q.sessionId });
  assert.strictEqual(yes.status, 'danger');
});
