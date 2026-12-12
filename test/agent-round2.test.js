'use strict';
// Council round 2 (reviewers A, B, C) and the design critique: the agent's logic, without a real model (AGENT_DEMO=1).
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-round2-' + process.pid);
process.env.AGENT_DEMO = '1'; process.env.NO_SWEEPER = '1';
const store = require('../lib/store');
const agent = require('../lib/agent');
const engine = require('../lib/engine');
const catalogue = require('../lib/catalogue');
const llm = require('../lib/llm');
const L = require('../public/shared/lang.js');
const AA = require('../public/shared/agent-actions.js');

const ST = 'Chhattisgarh';
let n = 0;
async function person(role, extra) { const u = { id: 'U-R2-' + (++n), role: role || 'customer', name: 'Test', phone: '97100' + String(10000 + n), createdAt: new Date().toISOString(), ...extra }; await store.add('users', u); return u; }
const say = (user, text, extra) => agent.turn({ user, store, text, lang: 'hi', state: ST, clientActions: AA.TYPES, ...extra });

test('B2: propose_action refuses inside the tool what settleActions would strip (advice only, after a stop card, an amber card, a repeat), so the reply never says "tap below" for nothing', async () => {
  const tool = agent.TOOLS.find((t) => t.name === 'propose_action');
  const base = { persona: 'customer', lang: 'hi', offer: AA.TYPES, store, user: { id: 'U-x' }, vehicle: 'Tata Ace', said: 'clutch kharab hai', serviceable: true, qty: 1, session: {} };
  const run = (a, ctx, out) => tool.run(a, { ...base, ...ctx }, out || { actions: [] });
  assert.match((await run({ type: 'call_mechanic' }, { session: { adviceOnly: true } })).error, /advice only/);
  assert.match((await run({ type: 'order_part', code: 'clutch_plate' }, { unsafeNow: true })).error, /must not be driven/);
  assert.match((await run({ type: 'order_part', code: 'clutch_plate' }, { session: { lastCard: { safeToDrive: 'short_distance' } } })).error, /does not clear driving/);
  assert.match((await run({ type: 'call_mechanic' }, { session: { recentActs: ['call_mechanic:'] } })).error, /last reply/);
  // asked for in so many words: allowed
  assert.deepStrictEqual(await run({ type: 'call_mechanic' }, { said: 'mechanic bhejo', session: { recentActs: ['call_mechanic:'] } }), { offered: true });
  const ok = await run({ type: 'order_part', code: 'clutch_plate' }, { said: 'clutch plate mangwa do', session: { lastCard: { safeToDrive: 'short_distance' } } });
  assert.strictEqual(ok.offered, true);
});

test('B2: "doosri gaadi bhi Tata 407 hai (another plate)" is another vehicle, even the same model: not the broken truck', async () => {
  const u = await person();
  const a = await say(u, 'Tata 407 CG04 RL 1102 ka brake fail ho gaya, gaadi khadi hai');
  assert.strictEqual(a.status, 'danger'); assert.strictEqual(a.unsafe, true);
  const b = await say(u, 'doosri gaadi bhi Tata 407 hai (CG04 ZZ 9999), uske liye wiper blade chahiye', { sessionId: a.sessionId });
  assert.strictEqual(b.unsafe, false, 'the other truck is not under the stop card');
  const c = await say(u, 'CG04 RL 1102 wali gaadi ka brake oil kitne ka hai?', { sessionId: a.sessionId });
  assert.strictEqual(c.unsafe, true, 'back to the first truck: guarded again');
});

test('B3: variant corrections: a denied norm is not taken, a long correction still counts, "Bada Dost" is a Dost, Devanagari keeps the variant', () => {
  assert.strictEqual(agent.mergeVariant('Tata Ace Gold BS6', 'BS4 hai, BS6 nahi'), 'Tata Ace Gold BS4');
  assert.strictEqual(agent.mergeVariant('Tata Ace Gold BS6', 'nahi, BS4 hai'), 'Tata Ace Gold BS4');
  assert.strictEqual(agent.mergeVariant('Tata Ace Gold BS6', 'Arre customer abhi bol raha hai ye 2018 model BS4 Dicor hai, BS6 nahi, galat bola tha'), 'Tata Ace Gold BS4 2018 Dicor');
  assert.strictEqual(agent.mergeVariant('Tata Ace', '2019 mein clutch badla tha aur ab phir slip ho raha hai, kya karun'), 'Tata Ace', 'a year in a story is not the model year');
  assert.strictEqual(L.detectVehicle('Ashok Leyland Bada Dost hai').id, 'dost'); assert.strictEqual(L.detectVehicle('Ashok Leyland truck').id, 'leyland');
  assert.strictEqual(agent.vehicleSaid('Ashok Leyland Bada Dost hai, brake se awaaz'), 'Ashok Leyland Bada Dost');
  assert.strictEqual(agent.vehicleSaid('टाटा एस गोल्ड BS6 है, स्टार्ट में मिस'), 'Tata Ace Gold BS6');
});

test('item 3: severe power loss, a misfire or smoke on the first card: no driving clearance ("unknown"), diesel checks cheapest first, coolant check for white smoke', async () => {
  const m = await person('mechanic');
  const r = await say(m, 'Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.');
  const d = r.diagnosis; assert.ok(d);
  // round 3: no power at all + a misfire + smoke: keep it parked until checked (the causes stay amber: how sure is a separate matter)
  assert.strictEqual(d.safeToDrive, 'no'); assert.notStrictEqual(d.status, 'danger'); assert.strictEqual(d.light, 'amber'); assert.match(d.advice.hi, /गाड़ी खड़ी रखें/);
  assert.match(d.causes[0].en, /Water or air in the diesel/); assert.ok(!d.causes.some((c) => /glow/i.test(c.en)), 'glow plugs only for a cold-start problem');
  assert.ok(!d.causes.some((c) => /head gasket/i.test(c.en)), 'no head gasket without coolant loss');
  assert.match(d.checkOrder.join(' '), /वाटर सेपरेटर/); assert.match(d.checkOrder.at(-1), /कूलेंट का लेवल/);
  // the model's default for a missing safe_to_drive on amber is no clearance either
  const v = llm.parseAndValidate(JSON.stringify({ understood: { hi: 'x', en: 'x' }, light: 'amber', causes: [{ hi: 'a', en: 'b' }], advice: { hi: 'a', en: 'b' }, next_step: { hi: 'a', en: 'b' }, confidence: 0.5 }));
  assert.strictEqual(v.safeToDrive, 'unknown');
  // rules: white smoke with coolant loss does put the head gasket first
  assert.match(engine.diagnose({ text: 'silencer se safed dhuan, coolant kam ho raha hai', vehicleText: 'Tata Ace' }).causes[0].en, /head gasket/);
});

test('item 4: never an empty turn: the model failing gives the rules-backed answer (a question or a card), marked "degraded"', async () => {
  const saved = process.env.AGENT_DEMO; delete process.env.AGENT_DEMO;
  process.env.LLM_PROVIDERS = 'anthropic'; process.env.ANTHROPIC_API_KEY = 'sk-test'; process.env.ANTHROPIC_API_BASE = 'http://127.0.0.1:9'; // nothing listens there
  try {
    const r = await say(await person(), 'Meri gaadi start nahi ho rahi', { vehicle: 'Tata Ace' });
    assert.strictEqual(r.provider, 'rules'); assert.strictEqual(r.degraded, 'unavailable'); assert.ok(r.reply || r.diagnosis);
    assert.ok(r.sessionId);
  } finally { process.env.AGENT_DEMO = saved; delete process.env.LLM_PROVIDERS; delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_BASE; }
});

test('item 6: the mechanic card\'s catalogue rows are references; an explicit order says so (orderAsked)', async () => {
  const m = await person('mechanic');
  const r = await say(m, 'Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.');
  assert.strictEqual(r.diagnosis.orderAsked, undefined);
  const o = await say(await person(), 'Tata Ace ke liye fuel filter mangwana hai');
  assert.ok(!o.diagnosis || o.diagnosis.orderAsked === true);
});

test('items 7 and 9: no parking-brake parts under a brake complaint; a pedal that goes soft gets none; prices from the catalogue when it has the part', async () => {
  const names = (t) => (engine.diagnose({ text: t, vehicleText: 'Tata Ace' }).catalogue || []).map((p) => p.name).join(' / ');
  assert.doesNotMatch(names('brake pedal naram hai'), /PARKING/i); assert.strictEqual(names('brake pedal naram hai'), '');
  assert.doesNotMatch(names('brake lagane pe awaaz'), /PARKING/i);
  assert.ok(names('gaadi mein jhatka lagta hai').length, 'others unchanged');
  // catalogue: the head noun decides the part type ("OIL FILTER ... MANZA DIESEL" is not a diesel filter)
  const df = catalogue.forPartName('diesel filter', 'ace', { limit: 3 });
  assert.ok(df.length && df.every((p) => /fuel filter/i.test(p.name)), df.map((p) => p.name).join(' / '));
  assert.ok(catalogue.forPartName('Fuel Filter Element', 'ace').length);
  // a model price for a part the catalogue has is replaced by the catalogue price (one price on the card)
  const d = agent.diagnosisPayload(llm.parseAndValidate(JSON.stringify({ understood: { hi: 'मिस', en: 'Misfire' }, light: 'amber', safe_to_drive: 'unknown', confidence: 0.6,
    causes: [{ hi: 'फ्यूल फिल्टर', en: 'Choked fuel filter', parts: [{ name: 'fuel filter', qty: 1, price_inr: 380 }], labour_inr: [200, 250] }], advice: { hi: 'a', en: 'b' }, next_step: { hi: 'a', en: 'b' } })),
  { vehicle: 'Tata Ace Gold BS6', lang: 'hi', persona: 'mechanic', state: ST });
  assert.strictEqual(d.causes[0].parts[0].priceFrom, 'list'); assert.notStrictEqual(d.causes[0].parts[0].price, 380); assert.strictEqual(d.causes[0].cost.priceSource, 'ai', 'labour is still an estimate: shown as "about"');
});

test('item 8: a plain question with two or three obvious answers gets them as chips (answers, not actions); sub-questions and small talk get none', () => {
  assert.deepStrictEqual(agent.answersOf('When does it happen: on a cold start, when hot, or all the time?'), ['On a cold start', 'When hot', 'All the time']);
  assert.deepStrictEqual(agent.answersOf('यह कब होता है: ठंडे इंजन पर, गरम होने पर, या हमेशा?'), ['ठंडे इंजन पर', 'गरम होने पर', 'हमेशा']);
  assert.deepStrictEqual(agent.answersOf('Ye thande mein hota hai ya garam hone par?').length, 2);
  assert.deepStrictEqual(agent.answersOf('Is the gauge in the red, is there steam, or is coolant leaking?'), []);
  assert.deepStrictEqual(agent.answersOf('Kaunsi gaadi hai?'), []);
});

test('minor: titles and advice are cut at a word or sentence, never mid-word; the vehicle is not repeated inside the title', () => {
  const v = llm.parseAndValidate(JSON.stringify({ understood: { hi: 'x', en: 'Diagnostic check needed for the engine misfire with white smoke and low pickup on a BS6 Tata Ace Gold when cold and also when hot running' },
    light: 'amber', causes: [{ hi: 'a', en: 'b' }], advice: { hi: 'a', en: 'b' }, next_step: { hi: 'a', en: 'b' }, confidence: 0.5 }));
  assert.match(v.understood.en, /(\w|…)$/); assert.ok(v.understood.en.endsWith('…') || v.understood.en.length <= 120); assert.doesNotMatch(v.understood.en, /chec$/);
  assert.strictEqual(agent.withoutVehicle('टाटा ऐस चलते-चलते बंद होना और धुआं देना', ['Tata Ace', 'Tata Ace', 'टाटा एस']), 'चलते-चलते बंद होना और धुआं देना');
  assert.strictEqual(agent.withoutVehicle('Tata Ace Gold BS6 has starting misfire, no pickup, and white smoke from exhaust.', ['Tata Ace Gold BS6', 'Tata Ace']), 'Starting misfire, no pickup, and white smoke from exhaust.');
});

test('minor: a first message typed in English on a Hindi screen is answered in English; the header\'s language switch is followed', async () => {
  const u = await person();
  const r = await say(u, 'My clutch is slipping on climbs and the revs go up', { vehicle: 'Tata Ace' });
  assert.strictEqual(r.lang, 'en');
  const r2 = await say(u, 'aur kya dekhun', { sessionId: r.sessionId, lang: 'en' });
  assert.strictEqual(r2.lang, 'en');
  const r3 = await say(u, 'ab hindi screen', { sessionId: r.sessionId, lang: 'hi' }); // switched in the header
  assert.strictEqual(r3.lang, 'hi');
  const h = await say(await person(), 'clutch slip ho raha hai, chadhai pe', { vehicle: 'Tata Ace' });
  assert.strictEqual(h.lang, 'hi', 'Hinglish stays Hindi');
});

test('item 3 (model card): a head gasket only with a coolant sign; on a severe first card the model\'s own check stays and "no load, no highway" is added', async () => {
  const tool = agent.TOOLS.find((t) => t.name === 'submit_diagnosis');
  const card = (said) => { const out = {}; return tool.run({ understood: { hi: 'मिसिंग', en: 'Misfire' }, stop_now: false, light: 'amber', safe_to_drive: 'short_distance', urgency: 'today', confidence: 0.7,
    advice: { hi: 'धीरे-धीरे गैराज तक ले जाइए। पहले वाटर सेपरेटर देखिए।', en: 'Drive slowly to the garage. Check the water separator first.' }, next_step: { hi: 'वाटर सेपरेटर', en: 'Water separator' },
    causes: [{ hi: 'डीज़ल में पानी', en: 'Water in the diesel' }, { hi: 'हेड गैसकेट', en: 'Head gasket leak' }] }, { said, lang: 'en', persona: 'customer', vehicle: 'Tata Ace', session: {}, state: ST }, out).then(() => out.diagnosis); };
  const a = await card('starting mein miss, pickup bilkul nahi, white smoke');
  assert.deepStrictEqual(a.causes.map((c) => c.en), ['Water in the diesel']); assert.strictEqual(a.safeToDrive, 'no');
  assert.match(a.advice.en, /^Check the water separator first\. Keep it parked until it is checked; if it is moving now, pull over safely first\.$/);
  const p = await card('pickup bilkul nahi le rahi, chadhai pe'); // no power alone: not parked, but no load and no highway
  assert.strictEqual(p.safeToDrive, 'unknown'); assert.match(p.advice.en, /do not load it or take it on the highway/);
  const b = await card('white smoke aur coolant kam ho raha hai');
  assert.ok(b.causes.some((c) => /Head gasket/.test(c.en)));
});
