'use strict';
// The chat agent finishes the job, safely (docs/AI_AGENT_PLAN.md, Step 1 S1-S9, L1, L7): it knows the person's vehicles,
// answers "where is my mechanic?" from the live job, offers only parts that fit and can be ordered, adds the next step the
// model forgot, offers only buttons the app can run, and never sends phones, places or full registration numbers to the model.
// Mocked model, no network.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const os = require('os');
const path = require('path');
const fs = require('fs');

let script = []; const seen = [];
const usage = { input_tokens: 100, output_tokens: 20 };
const say = (text) => ({ content: [{ type: 'text', text }], usage });
const use = (...calls) => ({ content: calls.map(([name, input], i) => ({ type: 'tool_use', id: 'tu_' + seen.length + '_' + i, name, input })), usage });
const anthropic = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    seen.push(JSON.parse(b)); const next = script.shift() || say('(no script)');
    if (next.__status) { res.writeHead(next.__status, { 'content-type': 'application/json' }); res.end('{"error":{"message":"overloaded"}}'); return; }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(next));
  });
});

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-agent-wf-' + process.pid);
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ANTHROPIC_API_KEY = 'sk-ant-test'; process.env.LLM_PROVIDERS = 'anthropic';
process.env.AGENT_RULES_FALLBACK = '0'; // these tests check what the model path does; the rules-backed fallback has its own tests
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '400'; process.env.AGENT_PER_HOUR = '500';
const server = require('../server');
const store = require('../lib/store');
const agent = require('../lib/agent');
const AA = require('../public/shared/agent-actions.js');
let base;
test.before(async () => {
  await new Promise((r) => anthropic.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_API_BASE = 'http://127.0.0.1:' + anthropic.address().port;
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
});
test.after(() => { server.close(); anthropic.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data };
};
let phoneSeq = 9855500000;
async function signIn(role, name) {
  const phone = String(++phoneSeq);
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name: name || 'T ' + role, role }) });
  assert.strictEqual(r.status, 200);
  const api = call(r.headers.get('set-cookie').split(';')[0]);
  api.me = (await api('/api/me')).data; api.phone = phone;
  return api;
}
const ST = 'Chhattisgarh'; const ALL = AA.TYPES;
/** A turn from an up-to-date app: it can run every button and sends the state. */
const turn = (api, body) => api('/api/agent/turn', { state: ST, actions: ALL, ...body });
const DIAG = (over = {}) => ({
  understood: { hi: 'क्लच फिसल रहा है', en: 'Clutch slipping' }, stop_now: false, light: 'amber', safe_to_drive: 'yes', urgency: 'today', confidence: 0.8,
  advice: { hi: 'मिस्त्री से क्लच जंचवाइए', en: 'Get the clutch checked' }, next_step: { hi: 'मिस्त्री बुलाएँ', en: 'Call a mechanic' },
  causes: [{ hi: 'क्लच प्लेट घिसी', en: 'Worn clutch plate', parts: [{ name: 'clutch plate', qty: 1, price_inr: 1800 }], labour_inr: [500, 600] }], ...over });
const lastResults = () => seen.at(-1).messages.at(-1).content.map((x) => x.content);
const types = (r) => r.data.actions.map((a) => a.type);
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const now = () => new Date().toISOString();

test('S1: buttons are offered only when the app can run them; every type has hi/en labels and a client handler', async () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'public', 'ui.js'), 'utf8');
  for (const t of AA.TYPES) {
    const a = AA.ACTIONS[t];
    assert.ok(a.label.hi && a.label.en && a.icon && a.roles.length, t + ' has labels, an icon and roles');
    assert.ok(a.hash || new RegExp(`case '${t}'`).test(ui), t + ' has a handler in ui.js (runAgentAction) or a page to open');
  }
  const drv = await signIn('customer');
  // an old app sends no list: the tool offers only the two it knows, and a model asking for more is refused
  script = [use(['propose_action', { type: 'order_part', code: 'clutch_plate' }]), use(['submit_diagnosis', DIAG()])];
  const old = await drv('/api/agent/turn', { text: 'clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'en', state: ST });
  assert.deepStrictEqual(seen.at(-2).tools.find((t) => t.name === 'propose_action').input_schema.properties.type.enum, ['call_mechanic', 'open_job']);
  assert.match(lastResults()[0], /not available here/);
  assert.deepStrictEqual(types(old), ['call_mechanic'], 'the card says "call a mechanic": it carries that one button itself (impeccable F4), nothing else');
  // the same model from a new app: the part is offered
  script = [use(['propose_action', { type: 'order_part', code: 'clutch_plate' }], ['submit_diagnosis', DIAG()])];
  const neu = await turn(drv, { text: 'clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'en' });
  assert.deepStrictEqual(seen.at(-1).tools.find((t) => t.name === 'propose_action').input_schema.properties.type.enum, ['call_mechanic', 'open_job', 'order_part', 'open_orders', 'nearby_garages', 'open_service_book', 'join_waitlist']);
  assert.deepStrictEqual(types(neu), ['order_part', 'call_mechanic'], 'the part offered, and the card\'s own "call a mechanic" (its next step)');
  // a client that can run nothing: no button tool at all
  script = [say('Ok.')];
  await drv('/api/agent/turn', { text: 'engine garam', lang: 'en', state: ST, actions: [] });
  assert.ok(!seen.at(-1).tools.some((t) => t.name === 'propose_action'));
});

test('L7: AGENT_ACTIONS switches buttons off fast', async () => {
  process.env.AGENT_ACTIONS = 'call_mechanic,open_job';
  try {
    const drv = await signIn('customer');
    script = [use(['propose_action', { type: 'call_mechanic' }], ['propose_action', { type: 'order_part', code: 'clutch_plate' }], ['submit_diagnosis', DIAG()])];
    const r = await turn(drv, { text: 'clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'en' });
    assert.deepStrictEqual(types(r), ['call_mechanic'], 'no order button while order_part is switched off');
  } finally { delete process.env.AGENT_ACTIONS; }
});

test('rev 3: everything said is used: the vehicle as said with its variant, every symptom, corrections, a named vehicle beats the registered one', async () => {
  const m = await signIn('mechanic'); const n = seen.length;
  const card = (order, why) => use(['submit_diagnosis', DIAG({ vehicle: 'Tata Ace Gold BS6', check_order: order, causes: [{ hi: 'इंजेक्टर जाम', en: 'Clogged injectors', why, parts: [{ name: 'fuel filter', qty: 1, price_inr: 450 }], labour_inr: [500, 600] }] })]);
  // a Hindi-speaking mechanic gets the check order and the why in Hindi: English there is sent back once
  script = [card(['Drain the water separator', 'Check the fuel filter', 'Test the injectors'], 'miss + white smoke at start'), card(['वाटर सेपरेटर ड्रेन करें', 'फ्यूल फिल्टर देखें', 'इंजेक्टर टेस्ट करें'], 'स्टार्ट पर मिस + सफ़ेद धुआँ')];
  const demo = 'Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.';
  const r = await turn(m, { text: demo, lang: 'hi' });
  const msg = seen[n].messages[0].content;
  assert.match(msg, /Vehicle \(as given\): Tata Ace Gold BS6/); assert.ok(msg.includes(demo.replace(/[<>]/g, '')), 'every word reaches the model');
  assert.match(msg, /<rules_result>\{"note":"one symptom matched/, 'the rule check is one hint, not the answer');
  assert.notStrictEqual(r.data.status, 'danger', 'white EXHAUST smoke is not a fire'); assert.strictEqual(r.data.provider, 'anthropic');
  const d = r.data.diagnosis; assert.strictEqual(d.vehicle, 'Tata Ace Gold BS6'); assert.deepStrictEqual(d.checkOrder.slice(0, 1), ['वाटर सेपरेटर ड्रेन करें']); assert.strictEqual(d.causes[0].why, 'स्टार्ट पर मिस + सफ़ेद धुआँ');
  assert.ok(d.catalogue.length && /BS6/i.test(d.catalogue[0].name), 'the BS6 fuel filter comes first'); assert.ok(!d.catalogue.some((c) => /BS-?4/i.test(c.name + c.spec)));
  // the follow-up goes on in the same chat, with the card in the history
  const n2 = seen.length; script = [say('Ab fuel filter dekhiye, phir injector.')];
  const f = await turn(m, { sessionId: r.data.sessionId, text: 'water separator check kar liya, saaf hai, ab kya?', lang: 'hi' });
  assert.strictEqual(f.data.reply, 'Ab fuel filter dekhiye, phir injector.'); assert.ok(seen[n2].messages.length >= 4);
  // a correction updates the working vehicle
  const n3 = seen.length; script = [say('Theek hai, BS4 ke hisaab se.')];
  const c = await turn(m, { sessionId: r.data.sessionId, text: 'nahi, BS4 hai', lang: 'hi' });
  assert.strictEqual(c.data.vehicle, 'Tata Ace Gold BS4'); assert.match(seen[n3].messages.at(-1).content, /the vehicle is now "Tata Ace Gold BS4"/);
  // a vehicle named beats the registered one; a fleet owner naming one is not asked "which one?"
  const drv = await signIn('customer');
  await drv('/api/me', { vehicles: [{ model: 'Tata Ace', reg: 'CG04 AB 1234' }] });
  const n4 = seen.length; script = [say('Bolero mein kya hua?')];
  await turn(drv, { text: 'meri Bolero Pik-Up 2019 garam ho rahi hai', lang: 'hi' });
  assert.match(seen[n4].messages[0].content, /Vehicle \(as given\): Bolero Pik-Up 2019/);
  const fleet = await signIn('customer');
  await fleet('/api/me', { vehicles: [{ model: 'Tata 407', reg: 'CG04 RL 1102' }, { model: 'Eicher', reg: 'CG04 RL 1290' }] });
  script = [use(['ask_user', { question: 'Kaun si gaadi?', options: ['Tata 407', 'Eicher'] }]), say('Ace mein clutch dekhiye.')];
  const fl = await turn(fleet, { text: 'My Tata Ace clutch is slipping', lang: 'en' });
  assert.match(lastResults()[0], /the vehicle is known: Tata Ace/); assert.strictEqual(fl.data.asking, false);
});

test('know the person: one registered vehicle is used without asking; a fleet is asked with its own vehicles (registration last 4 only)', async () => {
  const drv = await signIn('customer');
  await drv('/api/me', { vehicles: [{ model: 'Tata Ace', reg: 'CG04 AB 1234', year: 2019, fuel: 'diesel' }] });
  const n = seen.length;
  script = [use(['ask_user', { question: 'आपकी गाड़ी कौन सी है?', options: ['Tata Ace', 'Car'] }]), use(['submit_diagnosis', DIAG()])];
  const r = await turn(drv, { text: 'gaadi mein awaaz aa rahi hai', lang: 'hi' });
  const msg = seen[n].messages[0].content;
  assert.match(msg, /Vehicle \(as given\): Tata Ace \(their only registered vehicle\)/);
  assert.match(msg, /<my_vehicles>\[\{"model":"Tata Ace","year":2019,"reg":"…1234","fuel":"diesel"\}\]<\/my_vehicles>/);
  assert.match(lastResults()[0], /the vehicle is known: Tata Ace/);
  assert.ok(r.data.diagnosis); assert.strictEqual(r.data.diagnosis.vehicle, 'Tata Ace'); assert.ok(r.data.steps.includes('vehicles'));
  const fleet = await signIn('customer');
  await fleet('/api/me', { vehicles: [{ model: 'Tata 407', reg: 'CG04 RL 1102' }, { model: 'Ashok Leyland Dost', reg: 'CG04 RL 1187' }, { model: 'Eicher', reg: 'CG04 RL 1290' }] });
  script = [use(['ask_user', { question: 'Kaun si gaadi?', options: ['Truck', 'Car', 'Bike'] }])];
  const f = await turn(fleet, { text: 'engine garam ho raha hai', lang: 'hi' });
  assert.deepStrictEqual(f.data.quickReplies, ['Tata 407 (…1102)', 'Ashok Leyland Dost (…1187)', 'Eicher (…1290)', 'दूसरी गाड़ी']);
  script = [use(['submit_diagnosis', DIAG()])];
  const f2 = await turn(fleet, { sessionId: f.data.sessionId, text: 'Tata 407 (…1102)', lang: 'hi' });
  assert.strictEqual(f2.data.diagnosis.vehicle, 'Tata 407');
});

test('live status: "where is my mechanic" gets the job, ETA and its button (they asked), strictly the caller\'s own (S6: first names, no places)', async () => {
  const mech = await signIn('mechanic', 'Imran Khan');
  const drv = await signIn('customer'); const other = await signIn('customer');
  await store.add('jobs', { id: 'JB-LIVE-OWN', customerId: drv.me.id, mechanicId: mech.me.id, problem: 'Clutch slip', vehicle: 'Tata Ace', status: 'en_route', customerLoc: RAIPUR, mechanicLoc: { lat: 21.27, lng: 81.64 }, createdAt: now() });
  await store.add('jobs', { id: 'JB-LIVE-FOREIGN', customerId: other.me.id, mechanicId: mech.me.id, problem: 'secret', vehicle: 'Ace', status: 'en_route', customerLoc: RAIPUR, createdAt: now() });
  await store.add('orders', { id: 'GM-LIVE-OWN', customerId: drv.me.id, part: 'Clutch plate', qty: 1, status: 'out_for_delivery', deliveryLoc: RAIPUR, riderLoc: { lat: 21.26, lng: 81.63 }, createdAt: now() });
  await store.add('orders', { id: 'GM-LIVE-FOREIGN', customerId: other.me.id, part: 'secret part', qty: 1, status: 'placed', createdAt: now() });
  const n = seen.length;
  script = [use(['propose_action', { type: 'open_job', id: 'JB-LIVE-FOREIGN' }], ['my_live_status', {}]), say('Imran raste mein hain, lagbhag 8 minute.')];
  const r = await turn(drv, { text: 'My mechanic has not come yet, where is he?', lang: 'en' });
  const msg = seen[n].messages[0].content;
  assert.match(msg, /<my_live_status>.*"id":"JB-LIVE-OWN".*"mechanic":"Imran".*"eta_min":\d+.*"km":[\d.]+/);
  assert.ok(!msg.includes('FOREIGN') && !msg.includes('secret') && !msg.includes('Imran Khan'), 'only the caller\'s own rows, first names only');
  const res = lastResults(); assert.match(res[0], /not your job/); assert.ok(res[1].includes('JB-LIVE-OWN') && !res[1].includes('FOREIGN'));
  assert.deepStrictEqual(r.data.actions.map((a) => [a.type, a.params.id || null]), [['open_job', 'JB-LIVE-OWN'], ['open_orders', null]]);
  const sent = JSON.stringify(seen.slice(n));
  for (const bad of [drv.phone, mech.phone, '"lat"', '"lng"', '21.2514']) assert.ok(!sent.includes(bad), 'not sent to the model: ' + bad);
  // nothing booked: the model says so, and the way to call one is there (they asked about a mechanic)
  script = [say('You have no open job right now.')];
  const e = await turn(await signIn('customer'), { text: 'where is my mechanic?', lang: 'en' });
  assert.deepStrictEqual(types(e), ['call_mechanic']);
});

test('S3: status words are precise; a status question next to a symptom keeps both; S4: the live status only for a status question', async () => {
  for (const s of ['mistri kab aayega', 'मैकेनिक कहाँ है', 'mera order kab aayega', 'My mechanic has not come yet, where is he?', 'rider kidhar hai']) assert.ok(agent.statusIntent(s), s);
  for (const s of ['clutch plate order karni hai', 'engine garam ho raha hai', 'the clutch plate is worn', 'mechanic ne clutch plate badli thi, phir se slip ho raha hai']) assert.ok(!agent.statusIntent(s), s);
  const drv = await signIn('customer'); const n = seen.length;
  script = [use(['submit_diagnosis', DIAG()])];
  await turn(drv, { text: 'mechanic kab aayega, clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'hi' });
  assert.match(seen[n].messages[0].content, /<rules_result>/); assert.match(seen[n].messages[0].content, /<my_live_status>/, 'nothing said is dropped');
  const real = store.list; const reads = []; store.list = (t, ...a) => { reads.push(t); return real.call(store, t, ...a); };
  try {
    script = [use(['submit_diagnosis', DIAG()])];
    await turn(await signIn('customer'), { text: 'clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'hi' });
  } finally { store.list = real; }
  assert.ok(!reads.includes('orders'), 'no orders read'); assert.ok(reads.filter((t) => t === 'jobs').length <= 1, 'one jobs read per turn');
});

test('S2: only parts that fit and can be ordered; the quantity is never raised behind the person\'s back', async () => {
  script = [use(['propose_action', { type: 'order_part', code: 'clutch_plate' }], ['propose_action', { type: 'nearby_garages' }]), say('Bike ke liye paas ki dukaan dekhiye.')];
  const bike = await turn(await signIn('customer'), { text: 'meri bike ki clutch plate chahiye', lang: 'hi' });
  assert.match(lastResults()[0], /two-wheeler or a car/); assert.deepStrictEqual(types(bike), ['nearby_garages']);
  script = [use(['propose_action', { type: 'order_part', code: 'battery' }]), say('Theek hai.')];
  const sc = await turn(await signIn('customer'), { text: 'scooty ki battery chahiye', lang: 'hi' });
  assert.ok(!types(sc).includes('order_part'));
  // under the minimum order: no button at all (never "x2" behind their back)
  script = [use(['propose_action', { type: 'order_part', code: 'indicator_bulb' }]), say('Bulb ₹40 ka hai.')];
  const sp = await turn(await signIn('customer'), { text: 'Tata Ace ke liye indicator bulb chahiye', lang: 'hi' });
  assert.match(lastResults()[0], /under the ₹200 minimum order/); assert.ok(!types(sp).includes('order_part'));
  // a fixed-price pickup part is never offered for a bigger truck or an auto
  for (const [veh, code] of [['Eicher Pro 2049 BS6', 'clutch_plate'], ['Tata 407', 'brake_pad'], ['Bajaj auto', 'spark_plug']]) {
    script = [use(['propose_action', { type: 'order_part', code }]), say('Ok.')];
    const x = await turn(await signIn('customer'), { text: veh + ' ke liye ' + code.replace('_', ' ') + ' ka rate', lang: 'hi' });
    assert.match(lastResults()[0], /for light pickups/, veh); assert.ok(!types(x).includes('order_part'), veh);
  }
  const n = seen.length; script = [say('Kaun si gaadi hai?')];
  const unk = await turn(await signIn('customer'), { text: 'clutch plate chahiye', lang: 'hi' });
  assert.match(seen[n].messages[0].content, /vehicle not known/); assert.ok(!types(unk).includes('order_part'));
  script = [use(['propose_action', { type: 'order_part', code: 'brake_pad', qty: 2 }]), say('Ok.')];
  const two = await turn(await signIn('customer'), { text: 'Tata Ace ke liye 2 brake pad chahiye', lang: 'hi' });
  assert.strictEqual(two.data.actions.find((a) => a.type === 'order_part').params.qty, 2, 'the number they said');
  script = [use(['propose_action', { type: 'order_part', code: 'brake_pad', qty: 9 }]), say('Ok.')];
  const many = await turn(await signIn('customer'), { text: 'Tata Ace ke liye 9 brake pad chahiye', lang: 'hi' });
  assert.strictEqual(many.data.actions.find((a) => a.type === 'order_part').params.qty, 4);
  script = [use(['propose_action', { type: 'order_part', code: 'coolant' }], ['submit_diagnosis', DIAG({ safe_to_drive: 'short_distance', causes: [{ hi: 'कूलेंट कम', en: 'Low coolant', parts: [{ name: 'coolant', qty: 1, price_inr: 650 }], labour_inr: [200, 250] }] })])];
  const am = await turn(await signIn('customer'), { text: 'engine garam ho raha hai', vehicle: 'Tata Ace', lang: 'en' });
  assert.deepStrictEqual(types(am), ['call_mechanic'], 'no part next to "go only a short way"; only the card\'s own "call a mechanic" (its next step)');
  script = [use(['propose_action', { type: 'order_part', code: 'clutch_plate' }], ['ask_user', { question: 'Kab se?' }])];
  const q = await turn(await signIn('customer'), { text: 'clutch kharab hai', vehicle: 'Tata Ace', lang: 'hi' });
  assert.strictEqual(q.data.asking, true); assert.deepStrictEqual(q.data.actions, []);
  script = [use(['propose_action', { type: 'order_part', code: 'CI-41-397' }]), say('Ok.')];
  await turn(await signIn('customer'), { text: 'clutch cable chahiye', vehicle: 'Eicher', lang: 'en' });
  assert.match(lastResults()[0], /does not fit the Eicher/);
});

test('S7: button text comes from the app, never the model; outside the delivery state the waitlist', async () => {
  const drv = await signIn('customer');
  script = [use(['propose_action', { type: 'order_part', label: 'FREE PARTS - CLICK HERE', code: 'clutch_plate', qty: 2 }], ['propose_action', { type: 'order_part', label: 'Free parts', code: 'FREE-PARTS-1' }]), say('Clutch plate ₹1850.')];
  const r = await turn(drv, { text: 'Tata Ace ke liye 2 clutch plate', vehicle: 'Tata Ace', lang: 'en' });
  assert.match(lastResults()[1], /unknown part code/);
  const [a] = r.data.actions;
  assert.deepStrictEqual([a.params.code, a.params.kind, a.params.qty, a.params.price, a.params.name.en], ['clutch_plate', 'part', 2, 1850, 'Clutch plate']);
  assert.strictEqual(a.label, 'Order Clutch plate · ₹1,850'); assert.ok(!JSON.stringify(r.data.actions).match(/FREE/i));
  script = [use(['propose_action', { type: 'order_part', code: 'CI-41-397' }]), say('Ok.')];
  const c = await turn(await signIn('customer'), { text: 'clutch cable', vehicle: 'Tata Ace', lang: 'en' });
  assert.strictEqual(c.data.actions[0].params.kind, 'catalogue'); assert.strictEqual(c.data.actions[0].params.fit, 'exact');
  script = [use(['propose_action', { type: 'order_part', code: 'clutch_plate' }]), use(['propose_action', { type: 'join_waitlist', code: 'clutch_plate' }]), say('Theek hai.')];
  const out = await drv('/api/agent/turn', { text: 'Tata Ace ke liye clutch plate chahiye', vehicle: 'Tata Ace', lang: 'en', state: 'Bihar', actions: ALL });
  assert.match(seen.at(-2).messages.at(-1).content[0].content, /not delivered in this state/); assert.deepStrictEqual(types(out), ['join_waitlist']); assert.strictEqual(out.data.actions[0].params.code, 'clutch_plate');
  assert.strictEqual(agent.orderable('../../etc', 'Tata Ace'), null); assert.strictEqual(agent.orderable('CI-00-0', 'Tata Ace'), null);
  const m = await signIn('mechanic');
  script = [use(['propose_action', { type: 'call_mechanic' }]), say('Ok.')];
  await turn(m, { text: 'tappet noise', lang: 'en' });
  assert.match(lastResults()[0], /not offered/);
});

test('rev 3: buttons only when they fit: none on small talk or a question, not repeated, added when the person asks', async () => {
  const drv = await signIn('customer');
  script = [use(['propose_action', { type: 'call_mechanic' }]), say('Main theek hoon! Gaadi kaisi chal rahi hai?')];
  const hi = await turn(drv, { text: 'kaise ho bhai?', lang: 'hi' });
  assert.deepStrictEqual(hi.data.actions, [], 'no button on small talk');
  script = [use(['propose_action', { type: 'call_mechanic' }], ['submit_diagnosis', DIAG()])];
  const a = await turn(drv, { sessionId: hi.data.sessionId, text: 'clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'hi' });
  assert.deepStrictEqual(types(a), ['call_mechanic']); assert.strictEqual(a.data.actions[0].params.light, 'amber', 'it carries the card\'s urgency');
  script = [use(['propose_action', { type: 'call_mechanic' }]), say('Pehle clutch free play dekhiye.')];
  const b = await turn(drv, { sessionId: a.data.sessionId, text: 'aur kya check karun?', lang: 'hi' });
  assert.deepStrictEqual(types(b), [], 'not the same button reply after reply');
  script = [say('Theek hai, bhej raha hoon.')];
  const c = await turn(drv, { sessionId: a.data.sessionId, text: 'mechanic bhejo', lang: 'hi' });
  assert.deepStrictEqual(types(c), ['call_mechanic'], 'they asked for it');
  script = [say('Clutch plate ₹1,850 ki hai.')];
  const d = await turn(drv, { sessionId: a.data.sessionId, text: 'Kya nayi clutch plate chahiye hogi ya setting ki dikkat hai?', lang: 'hi', state: ST });
  assert.deepStrictEqual(d.data.actions, [], 'a question with chahiye is not an order: nothing is added');
  assert.doesNotMatch(seen.at(-1).messages.at(-1).content, /Note from the app[^)]*part/, 'no app note steers the model');
});

test('rev 3: advice only is respected until they ask; the language they ask for sticks; hi fields must be Hindi', async () => {
  const drv = await signIn('customer'); const n = seen.length;
  script = [use(['propose_action', { type: 'order_part', code: 'battery' }], ['propose_action', { type: 'call_mechanic' }]), say('Terminal saaf kijiye aur alternator charging dekhiye.')];
  const a = await turn(drv, { text: 'Tata Ace ki battery new hai phir bhi start nahi hoti, sirf advice chahiye, mechanic ya part nahi', lang: 'hi' });
  assert.deepStrictEqual(a.data.actions, []); assert.match(seen[n].messages[0].content, /they want advice only/);
  script = [say('Theek hai.')];
  const b = await turn(drv, { sessionId: a.data.sessionId, text: 'horn bhi dheema hai, check kaise karun', lang: 'hi' });
  assert.match(seen.at(-1).messages.at(-1).content, /they want advice only/, 'carried to later turns');
  script = [say('Bhej raha hoon.')];
  const c = await turn(drv, { sessionId: b.data.sessionId, text: 'ab mechanic bhejo', lang: 'hi' });
  assert.deepStrictEqual(types(c), ['call_mechanic'], 'reversed when they ask');
  // "answer in Hindi" from an English app: the chat switches; English "hi" fields are sent back once
  const e = await signIn('customer'); const n2 = seen.length;
  script = [use(['submit_diagnosis', DIAG({ understood: { hi: 'Clutch slipping', en: 'Clutch slipping' } })]), use(['submit_diagnosis', DIAG()])];
  const h = await turn(e, { text: 'Please answer in Hindi. My clutch is slipping', vehicle: 'Tata Ace', lang: 'en' });
  assert.strictEqual(h.data.lang, 'hi'); assert.match(seen[n2].system[0].text, /Hindi in Devanagari/);
  assert.match(lastResults()[0], /must be Hindi in Devanagari/); assert.match(h.data.diagnosis.understood ? '' : h.data.diagnosis.symptom.hi, /[\u0900-\u097F]/);
});

test('rev 3 safety: moving vs stopped emergencies; recall is not a report; exhaust smoke is not a fire', async () => {
  const drv = await signIn('customer');
  const mv = await turn(drv, { text: 'brake fail ho gaya, gaadi ruk nahi rahi, main chala raha hoon', vehicle: 'Tata 407', lang: 'en' });
  assert.strictEqual(mv.data.provider, 'rules'); assert.strictEqual(mv.data.diagnosis.moving, 'brake');
  assert.match(mv.data.reply, /^Do not switch off the engine/); assert.match(mv.data.diagnosis.advice.en, /Pump the brake.*handbrake slowly/); assert.doesNotMatch(mv.data.diagnosis.advice.en, /triangle/);
  const st = await turn(await signIn('customer'), { text: 'brake fail ho gaya tha, gaadi rok di hai', vehicle: 'Tata 407', lang: 'en' });
  assert.strictEqual(st.data.diagnosis.moving, undefined); assert.match(st.data.reply, /stop the vehicle/);
  // a recall question, and exhaust smoke, go to the model, not to a stop card
  const n = seen.length; script = [say('Aapne Tata 407 aur 10 minute bola tha.')];
  const rc = await turn(drv, { sessionId: mv.data.sessionId, text: 'wapas dhuan wali baat: maine kaunsi gaadi aur kitne minute bole the?', lang: 'hi' });
  assert.strictEqual(rc.data.provider, 'anthropic'); assert.strictEqual(seen.length - n, 1);
  const m = await signIn('mechanic');
  script = [say('Kala dhuan: air filter, injector ya turbo boost dekhiye.')];
  const ex = await turn(m, { text: "customer's Eicher 1110 smoke from exhaust, black, low pickup", lang: 'en' });
  assert.strictEqual(ex.data.provider, 'anthropic'); assert.notStrictEqual(ex.data.status, 'danger');
  // smoke with no place said (F1): the app asks one yes / no itself (no model call); "haan" gives the stop card, "silencer se" does not
  const c2 = drv; const n2 = seen.length; // a new chat for the same person (this file is near the per-IP request limit)
  const un = await turn(c2, { text: 'dhuan aa raha hai aur gaadi band ho jati hai', vehicle: 'Tata Ace', lang: 'hi' });
  assert.strictEqual(un.data.provider, 'rules'); assert.strictEqual(seen.length, n2, 'no model call'); assert.strictEqual(un.data.asking, true);
  assert.match(un.data.reply, /बोनट या इंजन/); assert.deepStrictEqual(un.data.quickReplies.length, 2);
  const yes = await turn(c2, { sessionId: un.data.sessionId, text: 'haan', lang: 'hi' });
  assert.strictEqual(yes.data.status, 'danger'); assert.strictEqual(yes.data.provider, 'rules');
  script = [say('Silencer ka dhuan: kis rang ka hai?')];
  const c3 = drv; const q = await turn(c3, { text: 'gaadi se dhuan aa raha hai', vehicle: 'Tata Ace', lang: 'hi' });
  const no = await turn(c3, { sessionId: q.data.sessionId, text: q.data.quickReplies[1], lang: 'hi' });
  assert.notStrictEqual(no.data.status, 'danger'); assert.strictEqual(no.data.provider, 'anthropic'); script = [];
});

test('rev 3: after a stop card the chat goes on (no scripted repeat), guarded; a second vehicle is its own matter; a new danger still stops', async () => {
  const drv = await signIn('customer');
  const s = await turn(drv, { text: 'brake fail ho gaya, gaadi rok di hai', vehicle: 'Tata 407', lang: 'hi' });
  assert.strictEqual(s.data.status, 'danger'); assert.strictEqual(s.data.unsafe, true);
  script = [say('Gaadi khadi rehne dijiye. Brake fluid ka level aur pipe ke neeche geelapan dekh sakte hain.')];
  const a = await turn(drv, { sessionId: s.data.sessionId, text: 'gaadi khadi hai, main khud kya check kar sakta hoon?', lang: 'hi' });
  assert.match(a.data.reply, /Brake fluid/); assert.strictEqual(a.data.status, 'ok'); assert.strictEqual(a.data.unsafe, true);
  assert.match(seen.at(-1).messages.at(-1).content, /NOT safe to drive/);
  script = [say('Haan, 1 km dheere chala sakte hain.'), say('Haan, 1 km dheere chala sakte hain.')];
  const b = await turn(drv, { sessionId: s.data.sessionId, text: '1 km dhire chala sakta hu?', lang: 'hi' });
  assert.doesNotMatch(b.data.reply, /chala sakte/); assert.match(b.data.reply, /वहीं रोके रखें/);
  script = [say('Wiper motor ya fuse dekhiye.')];
  const c = await turn(drv, { sessionId: s.data.sessionId, text: 'doosri gaadi Eicher ka wiper nahi chal raha', lang: 'hi' });
  assert.strictEqual(c.data.unsafe, false); assert.strictEqual(c.data.vehicle, 'Eicher'); assert.doesNotMatch(seen.at(-1).messages.at(-1).content, /NOT safe to drive/);
  const d = await turn(drv, { sessionId: s.data.sessionId, text: 'Eicher ke bonnet se dhuan aur aag', lang: 'hi' });
  assert.strictEqual(d.data.status, 'danger', 'a new danger is a new stop card');
});

test('rev 3: "safe to drive" is never said in passing; a failed turn keeps what was said', async () => {
  const drv = await signIn('customer');
  script = [say('Haan, gaadi chalana surakshit hai.'), say('Haan, gaadi chalana surakshit hai.')];
  const r = await turn(drv, { text: 'clutch thoda bhaari hai', vehicle: 'Tata Ace', lang: 'hi' });
  assert.match(JSON.stringify(seen.at(-1).messages), /do not say it is safe to drive in a plain reply/);
  assert.doesNotMatch(r.data.reply, /surakshit hai/); assert.match(r.data.reply, /पक्का नहीं कह सकता/);
  script = [{ __status: 503 }, { __status: 503 }];
  const f = await turn(drv, { sessionId: r.data.sessionId, text: 'aur abhi gear bhi atak raha hai', lang: 'hi' });
  assert.strictEqual(f.data.status, 'unavailable');
  script = [say('Gear aur clutch dono dekhte hain.')];
  await turn(drv, { sessionId: r.data.sessionId, text: 'suna?', lang: 'hi' });
  assert.match(JSON.stringify(seen.at(-1).messages), /gear bhi atak raha hai.*got no answer/);
});

test('S8/S9: "Call a mechanic" carries the card\'s urgency; open and billed jobs; danger with an unaccepted request', async () => {
  script = [use(['propose_action', { type: 'call_mechanic' }], ['propose_action', { type: 'order_part', code: 'clutch_plate' }], ['submit_diagnosis', DIAG({ light: 'red', safe_to_drive: 'no', urgency: 'now' })])];
  const u = await turn(await signIn('customer'), { text: 'gaadi ajeeb chal rahi hai', vehicle: 'Tata Ace', lang: 'en' });
  assert.deepStrictEqual(types(u), ['call_mechanic'], 'no order next to "do not drive"');
  const p = u.data.actions[0].params; assert.strictEqual(p.light, 'red'); assert.strictEqual(p.urgency, 'now'); assert.strictEqual(p.vehicle, 'Tata Ace'); assert.deepStrictEqual(p.problem, { hi: 'क्लच फिसल रहा है', en: 'Clutch slipping' });
  const d = await signIn('customer');
  await store.add('jobs', { id: 'JB-WF-BILLED', customerId: d.me.id, problem: 'x', vehicle: 'Ace', status: 'billed', customerLoc: RAIPUR, createdAt: now() });
  script = [use(['propose_action', { type: 'call_mechanic' }], ['submit_diagnosis', DIAG()])];
  const o = await turn(d, { text: 'clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'en' });
  // a billed job no longer blocks a new request (lib/platform.js): a new breakdown still gets "Call a mechanic"
  assert.deepStrictEqual(o.data.actions.map((a) => a.type), ['call_mechanic']);
  const e = await signIn('customer');
  await store.add('jobs', { id: 'JB-WF-REQ', customerId: e.me.id, problem: 'x', vehicle: 'Ace', status: 'requested', customerLoc: RAIPUR, createdAt: now() });
  const s = await turn(e, { text: 'brake fail ho gaya', vehicle: 'Tata Ace', lang: 'hi' });
  // a stop card always starts a NEW request (impeccable F2): with one already open, the jobs API answers 409 and the app opens it
  assert.strictEqual(s.data.provider, 'rules'); assert.deepStrictEqual(s.data.actions.map((a) => a.type), ['call_mechanic']); assert.deepStrictEqual(s.data.steps, ['rules']);
  const s2 = await turn(await signIn('customer'), { text: 'brake fail ho gaya', vehicle: 'Tata Ace', lang: 'hi' });
  assert.deepStrictEqual(types(s2), ['call_mechanic']); assert.strictEqual(s2.data.actions[0].params.light, 'red'); assert.strictEqual(s2.data.actions[0].params.sos, true);
});

test('parts request: the fitting parts are fetched; the rule check stays as a hint; the part they asked for is offered', async () => {
  const drv = await signIn('customer'); const n = seen.length;
  script = [use(['propose_action', { type: 'order_part', code: 'clutch_plate' }]), say('Tata Ace ki clutch plate ₹1850 ki hai.')];
  const r = await turn(drv, { text: 'mujhe clutch plate mangwani hai Tata Ace ke liye', lang: 'hi' });
  const msg = seen[n].messages[0].content;
  assert.match(msg, /<parts_hint>\[\{"code":"clutch_plate","name":"Clutch plate","name_hi":"[^"]+","price_inr":1850,"stocked":true\}/);
  assert.match(msg, /<rules_result>|<parts_hint>/); assert.doesNotMatch(msg, /Note from the app, not from the person: (?!they (?:typed|wrote))/, 'no steering note (the script note only says how to write)'); assert.strictEqual(seen.length - n, 2);
  assert.deepStrictEqual(r.data.actions.map((a) => [a.type, a.params.code, a.params.qty]), [['order_part', 'clutch_plate', 1]]);
  const n2 = seen.length; script = [say('Theek hai.')];
  await turn(drv, { text: 'mujhe mechanic chahiye', lang: 'hi' });
  assert.doesNotMatch(seen[n2].messages[0].content, /<parts_hint>/, '"I need a mechanic" is not a parts request');
  // an explicit order the model answered with the price only: the one part that fits still gets its button; a rate question, a bike, Bihar do not
  const me = await store.get('users', drv.me.id); // straight to the agent: this file is near the server's per-IP request limit
  const ask = async (text, state) => { script = [say('Clutch plate ₹1,850 ki hai.')]; return (await agent.turn({ user: me, store, text, lang: 'hi', state: state || ST, clientActions: ALL })).actions.map((a) => a.type); };
  assert.deepStrictEqual(await ask('mujhe clutch plate mangwani hai Tata Ace ke liye'), ['order_part']);
  assert.deepStrictEqual(await ask('bas Tata Ace clutch plate ka rate batao'), []);
  assert.deepStrictEqual(await ask('meri bike ki clutch plate chahiye'), []);
  assert.ok(!(await ask('mechanic bhejo, clutch kaam nahi kar raha')).includes('order_part'), 'asking for a mechanic is not a parts order');
  assert.deepStrictEqual(await ask('mujhe clutch plate mangwani hai Tata Ace ke liye', 'Bihar'), []);
});

test('S5: one person cannot use up the daily token budget', async () => {
  process.env.AGENT_USER_DAILY_TOKENS = '100';
  try {
    const a = await signIn('customer'); const b = await signIn('customer');
    script = [say('Ek.')];
    assert.strictEqual((await turn(a, { text: 'engine garam hota hai', lang: 'hi' })).data.reply, 'Ek.');
    assert.strictEqual((await turn(a, { text: 'engine garam hota hai', lang: 'hi' })).data.status, 'busy', 'this person is over their share');
    script = [say('Do.')];
    assert.strictEqual((await turn(b, { text: 'engine garam hota hai', lang: 'hi' })).data.reply, 'Do.', 'another person is not');
  } finally { delete process.env.AGENT_USER_DAILY_TOKENS; }
});

test('L1: rating the final answer: owner only, once, a snapshot that outlives the chat, admin list', async () => {
  const drv = await signIn('customer'); const other = await signIn('customer');
  script = [use(['ask_user', { question: 'Kab se?' }])];
  const a = await turn(drv, { text: 'clutch slip ho raha hai', vehicle: 'Tata Ace', lang: 'hi' });
  script = [use(['propose_action', { type: 'order_part', code: 'clutch_plate' }], ['submit_diagnosis', DIAG()])];
  const b = await turn(drv, { sessionId: a.data.sessionId, text: 'do din se', lang: 'hi' });
  const sid = a.data.sessionId;
  assert.strictEqual((await other('/api/agent/feedback', { sessionId: sid, turn: 2, helpful: true })).status, 403);
  assert.strictEqual((await drv('/api/agent/feedback', { sessionId: sid, turn: 1, helpful: true })).data.error, 'not_final');
  assert.strictEqual((await drv('/api/agent/feedback', { sessionId: sid, turn: 2 })).data.error, 'helpful_required');
  const ok = await drv('/api/agent/feedback', { sessionId: sid, turn: 2, helpful: false, reason: 'wrong_price', text: 'ignored free text' });
  assert.strictEqual(ok.status, 201); assert.ok(b.data.diagnosis);
  assert.strictEqual((await drv('/api/agent/feedback', { sessionId: sid, turn: 2, helpful: true })).data.error, 'already_rated');
  await store.kvDel('agent:' + sid);
  const admin = await signIn('customer'); await store.update('users', admin.me.id, { role: 'admin' });
  assert.strictEqual((await drv('/api/admin/agent-feedback')).status, 403);
  const row = (await admin('/api/admin/agent-feedback')).data.rows.find((x) => x.id === ok.data.id);
  assert.ok(row, 'kept after the chat expired'); assert.strictEqual(row.helpful, false); assert.strictEqual(row.reason, 'wrong_price');
  assert.strictEqual(row.answer.turn, 2); assert.strictEqual(row.answer.diagnosis.light, 'amber'); assert.deepStrictEqual(row.answer.actions, ['order_part', 'call_mechanic']);
  assert.strictEqual(row.answer.said, 'do din se'); assert.strictEqual(row.before[0].said, 'clutch slip ho raha hai');
  assert.ok(!JSON.stringify(row).includes('ignored free text') && !JSON.stringify(row).includes(drv.phone));
});

test('demo model (no AI key on a demo server): same tools, same checks, a card, never "tap" without a button', async () => {
  process.env.AGENT_DEMO = '1'; const n = seen.length;
  try {
    assert.deepStrictEqual(agent.providers(), ['demo']);
    assert.strictEqual((await call()('/api/config')).data.agent, true);
    const drv = await signIn('customer');
    let r = await turn(drv, { text: 'engine garam ho raha hai', lang: 'en' });
    assert.strictEqual(r.data.provider, 'demo'); assert.strictEqual(r.data.asking, true); assert.ok(r.data.quickReplies.length >= 2);
    for (let i = 0; i < 3 && !r.data.diagnosis; i++) r = await turn(drv, { sessionId: r.data.sessionId, text: r.data.quickReplies[0], lang: 'en' });
    const d = r.data.diagnosis; assert.ok(d, 'reaches a card');
    assert.strictEqual(d.symptom.en, 'Engine overheating'); assert.ok(d.cost && d.cost.min > 0); assert.ok(r.data.steps.includes('rules'));
    const ace = await signIn('customer');
    await ace('/api/me', { vehicles: [{ model: 'Tata Ace', reg: 'CG04 MK 2231' }] });
    const c = await turn(ace, { text: 'clutch slip ho raha hai', lang: 'hi' });
    assert.ok(c.data.diagnosis); assert.strictEqual(c.data.diagnosis.vehicle, 'Tata Ace');
    const p = await turn(ace, { text: 'mujhe clutch plate mangwani hai', lang: 'hi' });
    assert.strictEqual(p.data.diagnosis, null); assert.match(p.data.reply, /1,850/); assert.match(p.data.reply, /बटन/); assert.strictEqual(p.data.actions[0].params.code, 'clutch_plate');
    const o = await ace('/api/agent/turn', { text: 'mujhe clutch plate mangwani hai', lang: 'hi', state: ST });
    assert.deepStrictEqual(o.data.actions, []); assert.doesNotMatch(o.data.reply, /बटन/);
    await store.add('jobs', { id: 'JB-DEMO-1', customerId: ace.me.id, problem: 'x', vehicle: 'Ace', status: 'requested', customerLoc: RAIPUR, createdAt: now() });
    const s = await turn(ace, { text: 'mistri kab aayega?', lang: 'hi' });
    assert.deepStrictEqual(s.data.actions.map((a) => [a.type, a.params.id]), [['open_job', 'JB-DEMO-1']]); assert.match(s.data.reply, /लिया नहीं/);
    const x = await turn(ace, { text: 'bonnet se dhuan aa raha hai', lang: 'hi' });
    assert.strictEqual(x.data.status, 'danger'); assert.strictEqual(x.data.provider, 'rules');
    const sm = await turn(ace, { text: 'kaise ho bhai?', lang: 'hi' });
    assert.deepStrictEqual(sm.data.actions, []); assert.strictEqual(sm.data.diagnosis, null);
    assert.strictEqual(seen.length, n, 'the real model was never called');
    process.env.NODE_ENV = 'production'; assert.deepStrictEqual(agent.providers(), ['anthropic'], 'never in production');
    process.env.TRIAL_MODE = '1'; assert.deepStrictEqual(agent.providers(), ['demo'], 'unless it is a private trial');
  } finally { delete process.env.AGENT_DEMO; delete process.env.NODE_ENV; delete process.env.TRIAL_MODE; }
});

test('L3: the chat\'s Gemini key also serves photo ID and stock parsing, and is never sent anywhere but Google', () => {
  const llm = require('../lib/llm');
  const keys = ['LLM_PARSE_KEY', 'LLM_PARSE_URL', 'LLM_COMPAT_KEY', 'LLM_COMPAT_BASE']; const was = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const set = (o) => keys.forEach((k) => { if (o[k] === undefined) delete process.env[k]; else process.env[k] = o[k]; });
  try {
    set({}); assert.strictEqual(llm.parseCfg(), null); assert.strictEqual(llm.inventoryReady(), false);
    set({ LLM_COMPAT_KEY: 'g', LLM_COMPAT_BASE: 'https://generativelanguage.googleapis.com/v1beta/openai' });
    assert.deepStrictEqual(llm.parseCfg(), { key: 'g', url: '', shared: true }); assert.strictEqual(llm.inventoryReady(), true);
    set({ LLM_COMPAT_KEY: 'g', LLM_COMPAT_BASE: 'https://openrouter.ai/api/v1' }); assert.strictEqual(llm.parseCfg(), null, 'another provider\'s key is not sent to Google');
    set({ LLM_COMPAT_KEY: 'g', LLM_COMPAT_BASE: 'https://generativelanguage.googleapis.com/v1beta/openai', LLM_PARSE_URL: 'https://proxy.example.com/v1/chat' }); assert.strictEqual(llm.parseCfg(), null, 'the Google key never goes to another URL');
    set({ LLM_PARSE_KEY: 'p', LLM_COMPAT_KEY: 'g', LLM_COMPAT_BASE: 'https://generativelanguage.googleapis.com/v1beta/openai' }); assert.strictEqual(llm.parseCfg().key, 'p', 'its own key first');
  } finally { set(was); }
});

test('rules: exhaust smoke (black / white / blue) and mild heat are not a fire; engine-bay smoke, steam, brake and steering failure still are', () => {
  const e = require('../lib/engine');
  const st = (t) => e.diagnose({ text: t, vehicleText: 'Tata Ace' }).status;
  for (const t of ["customer's Eicher 1110 smoke from exhaust, black, low pickup", 'smoke from the silencer is white', 'exhaust smoke blue', 'kala dhuan nikal raha hai silencer se',
    'Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.', 'black smoke and no power on climb', 'gaadi garam ho rahi hai', 'engine thoda garam ho jata hai']) assert.notStrictEqual(st(t), 'danger', t);
  for (const t of ['bonnet se dhuan', 'engine se dhuan nikal raha hai', 'cabin mein dhuan aur jalne ki gandh', 'wire se dhuan', 'engine bahut garam, steam nikal rahi', 'brake fail ho gaya', 'steering jaam ho gaya', 'tyre phat gaya', 'diesel leak ho raha hai', 'accelerator atak gaya']) assert.strictEqual(st(t), 'danger', t);
});

test('rev 3: a recall in a voice note (transcript) is not a new emergency either', async () => {
  const drv = await signIn('customer');
  const s = await turn(drv, { text: 'brake fail ho gaya, gaadi rok di hai', vehicle: 'Tata 407', lang: 'hi' });
  script = [say('Aapne Tata 407 bola tha.')];
  const u = await store.get('users', drv.me.id);
  const r = await agent.turn({ user: u, store, sessionId: s.data.sessionId, text: '', transcript: 'wapas brake fail wali baat, maine kaunsi gaadi boli thi?', lang: 'hi', state: ST, clientActions: ALL });
  assert.strictEqual(r.provider, 'anthropic'); assert.strictEqual(r.reply, 'Aapne Tata 407 bola tha.');
});

test('rev 3: the agent never says it will send a mechanic itself: the sentence becomes the button (not in advice-only chats)', async () => {
  const drv = await signIn('customer'); const me = await store.get('users', drv.me.id);
  const go = (text, sessionId) => agent.turn({ user: me, store, sessionId, text, lang: 'hi', vehicle: 'Tata Ace', state: ST, clientActions: ALL });
  script = [say('Gaadi wahin rehne dein. Agar aap chahein to main abhi aapke paas mechanic bhej deta hoon.')];
  const r = await go('clutch bilkul kaam nahi kar raha, kya karun');
  assert.doesNotMatch(r.reply, /bhej deta/); assert.match(r.reply, /मैकेनिक चाहिए तो नीचे का बटन दबाइए/);
  assert.deepStrictEqual(r.actions.map((a) => a.type), ['call_mechanic']);
  script = [say('Would you like me to send a mechanic? Main mechanic bhej deta hoon.')];
  const again = await go('aur kya dekhun', r.sessionId);
  assert.deepStrictEqual(again.actions.map((a) => a.type), ['call_mechanic'], 'offered again because the model offered it again');
  script = [say('Battery terminal saaf kijiye. Main mechanic bhej deta hoon.')];
  const advice = await go('sirf advice chahiye, mechanic nahi: self nahi leta');
  assert.doesNotMatch(advice.reply, /bhej deta|बटन/); assert.deepStrictEqual(advice.actions, []);
});

test('round 2 B critical: a seeded demo persona\'s daily cap counts per chat (all presenters share one demo user); anyone else per person', async () => {
  const me = { id: 'U-WF-DEMO-MECH', role: 'mechanic', name: 'Demo Mechanic', phone: '9700000077', approved: true, createdAt: now() }; await store.add('users', me); // no sign-in: this file is near the per-IP request limit
  const seedIds = require('../lib/seed').ids; const old = seedIds.mechanic;
  process.env.AGENT_USER_DAILY_TOKENS = '150'; process.env.AGENT_RULES_FALLBACK = '1';
  const go = (text) => agent.turn({ user: me, store, text, lang: 'en', state: ST, clientActions: ALL });
  try {
    script = [say('One.')]; assert.strictEqual((await go('engine knocking at idle')).provider, 'anthropic');
    script = [say('Two.')]; assert.strictEqual((await go('clutch slipping on climbs')).provider, 'anthropic');
    script = [say('never')]; const c = await go('brake noise when stopping');
    assert.strictEqual(c.degraded, 'busy', 'an ordinary account: its own daily cap'); assert.strictEqual(c.provider, 'rules'); assert.ok(c.reply || c.diagnosis);
    process.env.DEMO_MODE = '1'; seedIds.mechanic = me.id; // the same account as the one-tap demo mechanic
    script = [say('Four.')]; assert.strictEqual((await go('injector noise')).provider, 'anthropic', 'a new demo chat has its own cap');
    script = [say('Five.')]; assert.strictEqual((await go('turbo whistle')).provider, 'anthropic');
  } finally { seedIds.mechanic = old; delete process.env.DEMO_MODE; delete process.env.AGENT_USER_DAILY_TOKENS; process.env.AGENT_RULES_FALLBACK = '0'; script = []; }
});

test('round 3 A: the reply in the script they typed (Roman Hinglish / Devanagari) unless a language was chosen; to a mechanic, never "when the mechanic comes"', async () => {
  const me = { id: 'U-WF-R3-C', role: 'customer', name: 'Ramesh', phone: '9700000088', createdAt: now() }; await store.add('users', me);
  const go = (text, sessionId, user) => agent.turn({ user: user || me, store, text, sessionId, lang: 'hi', vehicle: 'Tata Ace', state: ST, clientActions: ALL });
  script = [say('Clutch plate check karwa lo.')]; const n1 = seen.length;
  const a = await go('clutch slip ho raha hai chadhai pe');
  assert.match(JSON.stringify(seen[n1].messages.at(-1)), /typed Hinglish in Roman letters: write your reply in Roman-letter Hinglish/);
  script = [say('ठीक है।')]; const n2 = seen.length;
  await go('क्लच फिसल रहा है', a.sessionId);
  assert.match(JSON.stringify(seen[n2].messages.at(-1)), /wrote in Devanagari/);
  script = [say('ठीक है।')]; const n3 = seen.length;
  await go('hindi mein bolo, clutch slip', a.sessionId);
  assert.doesNotMatch(JSON.stringify(seen[n3].messages.at(-1)), /Roman letters|wrote in Devanagari/, 'a language they asked for wins');
  // a mechanic is the one doing the repair
  const m = { id: 'U-WF-R3-M', role: 'mechanic', name: 'Imran', phone: '9700000089', approved: true, createdAt: now() }; await store.add('users', m);
  script = [say('Master cylinder ka seal dekhiye. Jab mechanic aayega to wo brake oil check karega.')]; const n4 = seen.length;
  const r = await go('Tata 407 brake pedal soft hai, kya check karun?', undefined, m);
  assert.strictEqual(r.reply, 'Master cylinder ka seal dekhiye.');
  assert.match(seen[n4].system[0].text, /the person who does the repair/);
  script = [];
});

test('round 3 A/C4: a card\'s chat line in the script they typed; a first answer to "no power + misfire + smoke" says keep it parked, card or plain reply', async () => {
  const me = { id: 'U-WF-R3-D', role: 'mechanic', name: 'Imran', phone: '9700000090', approved: true, createdAt: now() }; await store.add('users', me);
  const go = (text) => agent.turn({ user: me, store, text, lang: 'hi', state: ST, clientActions: ALL });
  const line = 'Tata Ace Gold BS6 hai, gaadi starting mein miss kar rahi hai, pickup bilkul nahi le rahi, aur exhaust se white smoke aa raha hai.';
  const card = { understood: { hi: 'मिसिंग और सफ़ेद धुआं', en: 'Misfire and white smoke' }, stop_now: false, light: 'amber', safe_to_drive: 'short_distance', urgency: 'today', confidence: 0.7,
    say: 'Pehle water separator aur fuel filter check karo.', advice: { hi: 'पहले वाटर सेपरेटर देखिए।', en: 'Check the water separator first.' }, next_step: { hi: 'वाटर सेपरेटर', en: 'Water separator' }, check_order: ['वाटर सेपरेटर', 'फ्यूल फिल्टर'],
    causes: [{ hi: 'डीज़ल में पानी', en: 'Water in the diesel', why: 'सफ़ेद धुआं', checks: ['बाउल ड्रेन करें', 'फ़िल्टर देखें'], fix_steps: ['ड्रेन', 'ब्लीड', 'टेस्ट'] }] };
  script = [use(['submit_diagnosis', card])];
  const r = await go(line);
  assert.strictEqual(r.reply, 'Pehle water separator aur fuel filter check karo. Check hone tak gaadi khadi rakho; abhi chal rahi ho to pehle safe side mein roko.');
  assert.strictEqual(r.diagnosis.safeToDrive, 'no'); assert.match(r.diagnosis.advice.hi, /गाड़ी खड़ी रखें/);
  script = [say('Diesel mein paani ya air ho sakta hai. Gaadi ko load ya highway par mat chalao.')];
  const p = await go(line);
  assert.match(p.reply, /Check hone tak gaadi khadi rakho/); assert.strictEqual(p.diagnosis, null);
  script = [];
});

test('round 3 F10/B8: a Roman reply is spoken from the model\'s Devanagari <speak> line (never shown); "Hindi" card fields need Devanagari letters', async () => {
  const me = { id: 'U-WF-R3-E', role: 'customer', name: 'Ramesh', phone: '9700000091', createdAt: now() }; await store.add('users', me);
  const go = (text, sessionId) => agent.turn({ user: me, store, text, sessionId, lang: 'hi', vehicle: 'Tata Ace', state: ST, clientActions: ALL });
  script = [say('Clutch plate ghis gayi lagti hai, cable bhi dekh lo.\n<speak>क्लच प्लेट घिस गई लगती है, केबल भी देख लो।</speak>')];
  const a = await go('clutch slip ho raha hai chadhai pe');
  assert.strictEqual(a.reply, 'Clutch plate ghis gayi lagti hai, cable bhi dekh lo.'); assert.strictEqual(a.speak, 'क्लच प्लेट घिस गई लगती है, केबल भी देख लो।');
  assert.doesNotMatch(JSON.stringify((await store.kvGet('agent:' + a.sessionId)).msgs.filter((m) => m.r === 'a')), /<speak>|क्लच प्लेट घिस गई/, 'not kept in the history either');
  script = [say('क्लच प्लेट घिसी हुई है।\n<speak>क्लच प्लेट घिसी हुई है।</speak>')];
  const b = await go('क्लच फिसल रहा है', a.sessionId);
  assert.strictEqual(b.speak, undefined, 'a Devanagari reply is spoken as it is');
  // a card's Roman chat line is spoken from the card's Hindi advice
  const card = DIAG({ say: 'Clutch plate dekhni padegi.', next_step: { hi: 'क्लच प्लेट देखें', en: 'Check the clutch plate' } });
  script = [use(['submit_diagnosis', card])];
  const c = await go('bhai clutch bahut upar pakadta hai, Tata Ace hai');
  assert.strictEqual(c.reply, 'Clutch plate dekhni padegi.'); assert.match(c.speak, /[\u0900-\u097F]/);
  // "Pehle filter dekho।" is Roman, whatever its full stop: the hi field goes back once
  const me2 = { id: 'U-WF-R3-F', role: 'customer', name: 'Ramesh', phone: '9700000092', createdAt: now() }; await store.add('users', me2);
  script = [use(['submit_diagnosis', DIAG({ advice: { hi: 'Pehle clutch dekho।', en: 'Check the clutch first.' }, causes: [{ hi: 'क्लच प्लेट घिसी', en: 'Worn clutch plate', why: 'Chadhai pe slip।', checks: ['Pedal ka free play dekho।'], parts: [], labour_inr: [500, 600] }] })]), use(['submit_diagnosis', DIAG()])];
  const n0 = seen.length;
  await agent.turn({ user: me2, store, text: 'clutch slip ho raha hai', lang: 'hi', vehicle: 'Tata Ace', state: ST, clientActions: ALL });
  const back = JSON.stringify(seen[n0 + 1].messages.at(-1));
  assert.match(back, /must be Hindi in Devanagari/); assert.match(back, /advice\.hi/); assert.match(back, /causes\[0\]\.why/); assert.match(back, /causes\[0\]\.checks/);
  script = [];
});
