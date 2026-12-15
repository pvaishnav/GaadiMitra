'use strict';
// The assistant (lib/assistant): a LangChain agent with tools, approval before acting, a safety floor, citations checked
// against tool results, media kept for one turn, and threads in the app's store. A scripted model, no network.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-assistant-' + process.pid);
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '400'; process.env.ASSISTANT_PER_HOUR = '500';
delete process.env.ASSISTANT_ENABLED;
const { fakeModel } = require('@langchain/core/testing');
const { AIMessage, HumanMessage, ToolMessage } = require('@langchain/core/messages');
const models = require('../lib/assistant/models');
const server = require('../server');
const store = require('../lib/store');

let base; let seq = 0;
test.before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.close(); models.useModels(null); });

const say = (text) => new AIMessage({ content: text });
const use = (...calls) => new AIMessage({ content: '', tool_calls: calls.map(([name, args]) => ({ name, args, id: 'call_' + (++seq), type: 'tool_call' })) });
/** The model's answers, in order; returns the fake (its .calls are the messages each call received). */
function script(...entries) {
  const m = fakeModel(); entries.forEach((e) => m.respond(e));
  models.useModels([{ id: 'fake', model: m, hears: true, sees: true }]);
  return m;
}

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data };
};
/** A streamed request: its events in order, and .of(name) for the data of one kind. */
const streamOf = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  if (!/event-stream/.test(r.headers.get('content-type') || '')) return { status: r.status, json: await r.json(), events: [], of: () => [] };
  const events = (await r.text()).split('\n\n').filter((b) => b && !b.startsWith(':')).map((b) => ({ ev: /event: (.*)/.exec(b)[1], data: JSON.parse(/data: (.*)/.exec(b)[1]) }));
  return { status: r.status, events, of: (n) => events.filter((e) => e.ev === n).map((e) => e.data), csp: r.headers.get('content-security-policy') };
};
let phoneSeq = 9866600000;
async function signIn(role, name) {
  const phone = String(++phoneSeq);
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name: name || 'Test ' + role, role }) });
  assert.strictEqual(r.status, 200);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const api = call(cookie); api.stream = streamOf(cookie);
  api.me = (await api('/api/me')).data;
  return api;
}
const ST = 'Chhattisgarh'; const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const turn = (api, body) => api.stream('/api/assistant/turn', { lang: 'en', state: ST, loc: RAIPUR, ...body });
const textOfMsg = (m) => (typeof m.content === 'string' ? m.content : m.content.map((b) => b.text || '').join(' '));
const toolResult = (fake, k, name) => fake.calls[k].messages.findLast((m) => ToolMessage.isInstance(m) && m.name === name);
const DIAG = (over = {}) => ({ title: 'Clutch slipping', vehicle: 'Tata Ace', summary: 'The clutch plate is most likely worn.', safe_to_drive: 'short_distance', urgency: 'this_week', light: 'amber', confidence: 0.7,
  causes: [{ name: 'Worn clutch plate', why: 'Revs rise on climbs', likelihood: 'high', checks: ['Listen for revs rising without speed'], parts: [{ name: 'clutch plate', qty: 1 }], labour_inr: [800, 1200], source_ids: ['kb:clutch', 'guide:clutch#slipping'] }],
  next_step: 'Get the clutch checked this week.', sources: ['kb:clutch', 'kb:invented'], ...over });

test('config says the assistant is on; a text turn streams, and the chat can be drawn again', async () => {
  const drv = await signIn('customer');
  script(say('Namaste! Gaadi mein kya dikkat hai?'));
  const cfg = await drv('/api/config');
  assert.strictEqual(cfg.data.assistant, true);
  const r = await turn(drv, { text: 'hello' });
  assert.strictEqual(r.status, 200);
  assert.ok(r.csp, 'the stream carries the security headers');
  const threadId = r.of('thread')[0].threadId;
  assert.match(threadId, /^[0-9a-f]{24}$/);
  assert.strictEqual(r.of('token').map((t) => t.text).join(''), 'Namaste! Gaadi mein kya dikkat hai?');
  assert.strictEqual(r.of('done')[0].reply, 'Namaste! Gaadi mein kya dikkat hai?');
  const v = await drv('/api/assistant/thread/' + threadId);
  assert.strictEqual(v.status, 200);
  assert.deepStrictEqual(v.data.items.map((x) => x.type), ['me', 'ai']);
  assert.strictEqual(v.data.items[0].text, 'hello');
  const list = await drv('/api/assistant/threads');
  assert.ok(list.data.threads.some((t) => t.id === threadId && t.title === 'hello'));
});

test('a diagnosis: tools run, the card keeps only citations a tool returned, and costs come from the app', async () => {
  const drv = await signIn('customer');
  const fake = script(
    use(['search_fault_knowledge', { symptoms: 'clutch slip ho raha hai, chadhai pe gaadi nahi chadhti', vehicle: 'Tata Ace' }], ['search_repair_guides', { query: 'clutch slipping' }]),
    new AIMessage({ content: 'It sounds like the clutch.', tool_calls: [{ name: 'present_diagnosis', args: DIAG(), id: 'call_' + (++seq), type: 'tool_call' }] }));
  const r = await turn(drv, { text: 'clutch slip ho raha hai, chadhai pe gaadi nahi chadhti', vehicle: 'Tata Ace' });
  assert.deepStrictEqual(r.of('status').map((s) => s.tool), ['search_fault_knowledge', 'search_repair_guides', 'present_diagnosis']);
  const kb = JSON.parse(toolResult(fake, 1, 'search_fault_knowledge').content);
  assert.strictEqual(kb.symptom.id, 'clutch');
  assert.ok(kb.causes[0].cost_inr.min > 0);
  const ids = r.of('sources').flatMap((s) => s.items.map((x) => x.id));
  assert.ok(ids.includes('kb:clutch') && ids.includes('guide:clutch#slipping'), ids.join(','));
  const card = r.of('card')[0].card;
  assert.deepStrictEqual(card.sources, ['kb:clutch'], 'an id no tool returned is dropped');
  assert.deepStrictEqual(card.causes[0].sources, ['kb:clutch', 'guide:clutch#slipping']);
  assert.strictEqual(card.causes[0].grounded, true);
  const plate = card.causes[0].parts[0];
  assert.strictEqual(plate.code, 'clutch_plate'); assert.strictEqual(plate.price_inr, 1850, 'the app\'s price, not the model\'s');
  assert.deepStrictEqual(card.causes[0].cost_inr, { min: 1850 + 800, max: 1850 + 1200 });
  assert.strictEqual(fake.callCount, 2, 'present_diagnosis ends the turn: no third model call');
  assert.strictEqual(r.of('done')[0].reply, 'It sounds like the clutch.');
  const src = await drv('/api/assistant/source/' + encodeURIComponent('guide:clutch#slipping'));
  assert.match(src.data.text, /Worn clutch plate/);
});

test('an order waits for approval; approve places it at the app\'s price, decline places nothing', async () => {
  const drv = await signIn('customer');
  script(
    use(['search_parts', { query: 'clutch plate', vehicle: 'Tata Ace' }]),
    use(['place_parts_order', { items: [{ code: 'clutch_plate', qty: 1 }], vehicle: 'Tata Ace', delivery: 'tomorrow' }]));
  const r = await turn(drv, { text: 'Tata Ace ka clutch plate mangwa do' });
  const conf = r.of('confirm');
  assert.strictEqual(conf.length, 1);
  assert.strictEqual(conf[0].tool, 'place_parts_order');
  const pv = conf[0].preview;
  assert.strictEqual(pv.ok, true); assert.strictEqual(pv.lines[0].unitPrice, 1850); assert.strictEqual(pv.itemsTotal, 1850);
  assert.strictEqual(pv.total, 1850 + pv.deliveryFee);
  const threadId = r.of('thread')[0].threadId;
  const before = (await store.list('orders', 500)).filter((o) => o.customerId === drv.me.id).length;
  assert.strictEqual(before, 0, 'nothing is ordered before the person approves');
  const v = await drv('/api/assistant/thread/' + threadId + '?state=' + ST + '&lat=' + RAIPUR.lat + '&lng=' + RAIPUR.lng);
  assert.strictEqual(v.data.pending.length, 1, 'a reload still shows the open confirmation');

  const fake = script(say('Done, your clutch plate is ordered.'));
  const a = await drv.stream('/api/assistant/resume', { threadId, decisions: { [conf[0].id]: 'approve' }, state: ST, loc: RAIPUR, lang: 'en' });
  const act = a.of('action')[0];
  assert.strictEqual(act.kind, 'order');
  const o = await store.get('orders', act.id);
  assert.strictEqual(o.customerId, drv.me.id); assert.strictEqual(o.source, 'agent'); assert.strictEqual(o.lines[0].unitPrice, 1850);
  assert.match(textOfMsg(toolResult(fake, 0, 'place_parts_order')), /"done":true/);

  // declined: no order, and the model is told
  script(use(['place_parts_order', { items: [{ code: 'clutch_plate', qty: 2 }], vehicle: 'Tata Ace' }]));
  const r2 = await turn(drv, { threadId, text: 'ek aur bhej do, 2 piece' });
  const c2 = r2.of('confirm')[0];
  const fake2 = script(say('Okay, I have not ordered it.'));
  const d = await drv.stream('/api/assistant/resume', { threadId, decisions: { [c2.id]: 'reject' }, state: ST, loc: RAIPUR, lang: 'en' });
  assert.strictEqual(d.of('declined')[0].tool, 'place_parts_order');
  assert.strictEqual((await store.list('orders', 500)).filter((x) => x.customerId === drv.me.id).length, 1);
  assert.match(textOfMsg(toolResult(fake2, 0, 'place_parts_order')), /declined/);
});

test('an order that cannot be placed is not shown for approval: the model gets the reason', async () => {
  const drv = await signIn('customer');
  const fake = script(use(['place_parts_order', { items: [{ code: 'clutch_plate', qty: 1 }], vehicle: 'Tata Ace' }]), say('Parts are not delivered in your state yet.'));
  const r = await turn(drv, { text: 'clutch plate order karo', state: 'Bihar' });
  assert.strictEqual(r.of('confirm').length, 0);
  assert.match(textOfMsg(toolResult(fake, 1, 'place_parts_order')), /not_serviceable/);
  // a part that does not fit the vehicle
  const fake2 = script(use(['place_parts_order', { items: [{ code: 'clutch_plate', qty: 1 }], vehicle: 'Honda Activa' }]), say('No parts for scooters here.'));
  const r2 = await turn(drv, { text: 'activa ka clutch plate' });
  assert.strictEqual(r2.of('confirm').length, 0);
  assert.match(textOfMsg(toolResult(fake2, 1, 'place_parts_order')), /two-wheeler/);
});

test('a mechanic request waits for approval, then goes out; a second open one is refused', async () => {
  const drv = await signIn('customer');
  script(use(['request_mechanic', { problem: 'Clutch slipping on climbs', vehicle: 'Tata Ace', urgency: 'normal', light: 'amber' }]));
  const r = await turn(drv, { text: 'mechanic bhejo, clutch slip' });
  const c = r.of('confirm')[0];
  assert.strictEqual(c.tool, 'request_mechanic');
  assert.strictEqual(c.preview.problem, 'Clutch slipping on climbs'); assert.strictEqual(c.preview.where, 'gps');
  const threadId = r.of('thread')[0].threadId;
  script(say('A mechanic is on the way soon.'));
  const a = await drv.stream('/api/assistant/resume', { threadId, decisions: { [c.id]: 'approve' }, state: ST, loc: RAIPUR, lang: 'en' });
  const job = await store.get('jobs', a.of('action')[0].id);
  assert.strictEqual(job.customerId, drv.me.id); assert.strictEqual(job.status, 'requested'); assert.strictEqual(job.source, 'agent'); assert.strictEqual(job.light, 'amber');
  script(use(['request_mechanic', { problem: 'Another one', urgency: 'normal' }]));
  const r2 = await turn(drv, { threadId, text: 'ek aur mechanic' });
  const c2 = r2.of('confirm')[0];
  const fake = script(say('You already have a request open.'));
  await drv.stream('/api/assistant/resume', { threadId, decisions: { [c2.id]: 'approve' }, state: ST, loc: RAIPUR, lang: 'en' });
  assert.match(textOfMsg(toolResult(fake, 0, 'request_mechanic')), /active_job_exists/);
});

test('safety floor: a sure danger shows the emergency card first, tells the model, and the vehicle stays not safe', async () => {
  const drv = await signIn('customer');
  const fake = script(use(['present_diagnosis', DIAG({ safe_to_drive: 'yes', light: 'green' })]));
  const r = await turn(drv, { text: 'brake fail ho gaye, gaadi ruk nahi rahi', vehicle: 'Tata Ace' });
  assert.strictEqual(r.events[1].ev, 'emergency', 'the emergency card comes before anything the model says');
  const em = r.of('emergency')[0];
  assert.strictEqual(em.from, 'rules'); assert.strictEqual(em.plan.moving, true); assert.strictEqual(em.plan.kind, 'brake');
  assert.match(textOfMsg(fake.calls[0].messages.find((m) => HumanMessage.isInstance(m))), /<safety_alert>/);
  const card = r.of('card')[0].card;
  assert.strictEqual(card.safe_to_drive, 'no'); assert.strictEqual(card.light, 'red');
  // a what-if is not an emergency
  script(say('If brakes fail, pump the pedal and shift down.'));
  const w = await turn(drv, { text: 'agar brake fail ho jaye to kya karu?' });
  assert.strictEqual(w.of('emergency').length, 0);
});

test('the model can raise an emergency itself (moving), and asks for evidence or a choice with one call', async () => {
  const drv = await signIn('customer');
  script(use(['emergency_protocol', { hazard: 'throttle', moving: true, what: 'accelerator atak gaya, speed badh rahi', vehicle: 'Bolero Pik-Up' }]));
  const r = await turn(drv, { text: 'race pedal wapas nahi aa raha' });
  const em = r.of('emergency')[0];
  assert.strictEqual(em.from, 'assistant'); assert.strictEqual(em.plan.kind, 'throttle'); assert.strictEqual(em.plan.moving, true);
  script(use(['request_evidence', { kind: 'audio', what: 'Record 10 seconds at idle near the bonnet', why: 'A knock tells bearings from tappets', seconds: 60 }]));
  const e = await turn(drv, { text: 'engine se khat khat awaaz' });
  assert.deepStrictEqual(e.of('evidence')[0], { kind: 'audio', what: 'Record 10 seconds at idle near the bonnet', why: 'A knock tells bearings from tappets', seconds: 30 });
  script(use(['ask_user', { question: 'When does it happen?', options: ['Cold start', 'When hot', 'Always'] }]));
  const q = await turn(drv, { text: 'gaadi band ho jaati hai' });
  assert.deepStrictEqual(q.of('ask')[0], { question: 'When does it happen?', options: ['Cold start', 'When hot', 'Always'] });
});

test('photos and a sound clip reach the model with their own message only, and are never stored; a model that cannot hear gets a note', async () => {
  const drv = await signIn('customer');
  const wav = (() => { const n = 16000; const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(((i * 7919) % 4001) - 2000, 44 + i * 2); return b.toString('base64'); })();
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(200).fill(1), 0xff, 0xd9]).toString('base64');
  const fake = script(say('I can hear a knock.'), say('Next?'));
  const r = await turn(drv, { text: 'suno', clip: wav, clipKind: 'audio', images: [jpeg] });
  assert.strictEqual(r.status, 200, JSON.stringify(r.json || ''));
  const first = fake.calls[0].messages.find((m) => HumanMessage.isInstance(m));
  assert.deepStrictEqual(first.content.map((b) => b.type), ['text', 'audio', 'image']);
  assert.match(first.content[0].text, /a sound recording \(1 s\) · 1 photo/);
  const threadId = r.of('thread')[0].threadId;
  const saved = JSON.stringify(await store.kvGet('lg:asst:' + threadId));
  assert.ok(saved.length > 100 && !saved.includes(wav.slice(100, 160)), 'the stored thread has no audio');
  await turn(drv, { threadId, text: 'aur?' });
  const older = fake.calls[1].messages.filter((m) => HumanMessage.isInstance(m))[0];
  assert.strictEqual(typeof older.content, 'string', 'the earlier message is text only on the next turn');
  assert.match(older.content, /a sound recording \(1 s\)/);
  // a fallback model that cannot hear: the audio is replaced by a note
  const deaf = fakeModel(); deaf.respond(say('ok'));
  const broken = fakeModel(); broken.alwaysThrow(new Error('down'));
  models.useModels([{ id: 'a', model: broken, hears: true, sees: true }, { id: 'b', model: deaf, hears: false, sees: true }]);
  const f = await turn(drv, { text: 'suno', clip: wav });
  assert.strictEqual(f.of('done')[0].reply, 'ok', 'the next model answers when the first fails');
  const got = deaf.calls[0].messages.find((m) => HumanMessage.isInstance(m));
  assert.ok(!got.content.some((b) => b.type === 'audio'));
  assert.ok(got.content.some((b) => /cannot hear audio/.test(b.text || '')));
});

test('threads belong to their owner; mechanics get job tools and no mechanic request; shops are not served', async () => {
  const drv = await signIn('customer'); const other = await signIn('customer');
  script(say('Hi'));
  const r = await turn(drv, { text: 'hi' });
  const threadId = r.of('thread')[0].threadId;
  assert.strictEqual((await other('/api/assistant/thread/' + threadId)).status, 403);
  assert.strictEqual((await other.stream('/api/assistant/turn', { threadId, text: 'hi' })).status, 403);
  assert.strictEqual((await other.stream('/api/assistant/resume', { threadId, decisions: { x: 'approve' } })).status, 403);
  const shop = await signIn('shop');
  assert.strictEqual((await shop.stream('/api/assistant/turn', { text: 'hi' })).status, 403);

  const job = await store.add('jobs', { id: 'JB-T' + (++seq), customerId: drv.me.id, problem: 'Engine overheating', vehicle: 'Tata 407', status: 'requested', customerLoc: RAIPUR, createdAt: new Date().toISOString(), timeline: [] });
  const mech = await signIn('mechanic');
  await store.update('users', mech.me.id, { approved: true });
  const fake = script(use(['get_job_context', {}]), say('Check the coolant level first.'));
  await mech.stream('/api/assistant/turn', { text: 'is gaadi mein kya check karun?', jobId: job.id, lang: 'hi', state: ST, loc: RAIPUR });
  const names = require('../lib/assistant/tools').build({ user: mech.me, persona: 'mechanic', jobId: job.id, api: async () => ({}) }).map((t) => t.name);
  assert.ok(!names.includes('request_mechanic'), names.join(','));
  assert.ok(names.includes('get_job_context') && names.includes('place_parts_order'));
  assert.ok(!require('../lib/assistant/tools').build({ user: drv.me, persona: 'customer', api: async () => ({}) }).some((t) => t.name === 'get_job_context'));
  assert.match(textOfMsg(toolResult(fake, 1, 'get_job_context')), /Engine overheating/);
});

test('account tools return the caller\'s own records without phones, places or full plates', async () => {
  const drv = await signIn('customer', 'Ramesh Kumar Sahu');
  await store.update('users', drv.me.id, { vehicles: [{ model: 'Tata Ace Gold', reg: 'CG04AB1234', fuel: 'diesel' }] });
  const fake = script(use(['get_my_vehicles', {}], ['get_my_jobs_and_orders', {}]), say('You have one Tata Ace Gold.'));
  await turn(drv, { text: 'meri gaadi ki service history' });
  const all = fake.calls[1].messages.filter((m) => ToolMessage.isInstance(m)).map(textOfMsg).join(' ');
  assert.match(all, /…1234/); assert.doesNotMatch(all, /CG04AB1234/);
  assert.doesNotMatch(all, new RegExp(drv.me.phone || '98666'));
  assert.doesNotMatch(all, /21\.25|81\.62/);
  const sys = fake.calls[0].messages[0];
  assert.match(textOfMsg(sys), /Ramesh/); assert.doesNotMatch(textOfMsg(sys), /Sahu/);
});

test('voice: the spoken words become the message (shown back as heard), and tokens are counted per person and per day', async () => {
  const stt = require('../lib/stt');
  const real = stt.transcribe; const heard = [];
  stt.transcribe = async (b64) => { heard.push(b64.length); return { text: 'engine se khat khat awaaz aa rahi hai', provider: 'test' }; };
  try {
    const drv = await signIn('customer');
    const wav = (() => { const n = 16000; const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b.toString('base64'); })();
    const fake = script(new AIMessage({ content: 'Kab se aa rahi hai?', usage_metadata: { input_tokens: 100, output_tokens: 20, total_tokens: 120 } }));
    const day = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    const before = Number(await store.kvGet(`asst-tok:${drv.me.id}:${day}`)) || 0;
    const r = await turn(drv, { voice: wav });
    assert.deepStrictEqual(r.of('heard')[0], { text: 'engine se khat khat awaaz aa rahi hai' });
    const msg = fake.calls[0].messages.find((m) => HumanMessage.isInstance(m));
    assert.strictEqual(typeof msg.content, 'string', 'dictation is words, not a recording to diagnose');
    assert.match(msg.content, /<message via="voice">engine se khat khat awaaz aa rahi hai<\/message>/);
    assert.strictEqual(heard.length, 1);
    assert.strictEqual((Number(await store.kvGet(`asst-tok:${drv.me.id}:${day}`)) || 0) - before, 120);
  } finally { stt.transcribe = real; }
});

test('next steps: a diagnosis ends with offers; the app checks and prices them; a tapped offer reaches the model', async () => {
  const drv = await signIn('customer');
  // no offers from the model: the app offers the top cause's part (its own price) and a mechanic
  script(use(['present_diagnosis', DIAG({ sources: [] })]));
  const r = await turn(drv, { text: 'clutch slip ho raha hai', vehicle: 'Tata Ace' });
  const items = r.of('offers')[0].items;
  assert.deepStrictEqual(items.map((o) => o.kind), ['order_part', 'call_mechanic']);
  assert.strictEqual(items[0].code, 'clutch_plate'); assert.strictEqual(items[0].price, 1850);
  assert.strictEqual(items[0].label, 'Order Clutch plate for ₹1,850?');
  // the model's own offers: a part that does not fit is dropped; its words are kept
  script(use(['present_diagnosis', DIAG({ safe_to_drive: 'no', light: 'red', offers: [{ kind: 'order_part', code: 'CI-NOPE-1' }, { kind: 'record_sound', label: 'Awaaz record karoge?' }, { kind: 'call_mechanic', label: 'Mechanic bulaun?', say: 'Haan, mechanic bulao' }] })]));
  const r2 = await turn(drv, { text: 'aur tez awaaz bhi aa rahi hai', vehicle: 'Tata Ace' });
  assert.deepStrictEqual(r2.of('offers')[0].items.map((o) => [o.kind, o.label]), [['call_mechanic', 'Mechanic bulaun?'], ['record_sound', 'Awaaz record karoge?']], 'not safe to drive: the mechanic first');
  // after a plain answer the model offers with one call, and the turn ends
  const threadId = r2.of('thread')[0].threadId;
  const f = script(new AIMessage({ content: 'Clutch plate ₹1,850 ki hai. Mangwa doon?', tool_calls: [{ name: 'offer_next_steps', args: { offers: [{ kind: 'order_part', code: 'clutch_plate', label: 'Mangwa doon?' }] }, id: 'call_' + (++seq), type: 'tool_call' }] }));
  const r3 = await turn(drv, { threadId, text: 'clutch plate kitne ki hai?' });
  assert.deepStrictEqual(r3.of('offers')[0].items.map((o) => o.label), ['Mangwa doon?']);
  assert.strictEqual(f.callCount, 1);
  // tapping it: the offer goes with the words, so the model acts on exactly that
  const f2 = script(say('Theek hai.'));
  await turn(drv, { threadId, text: 'Haan, mangwa do', offer: { kind: 'order_part', code: 'clutch_plate', qty: 1 } });
  assert.match(textOfMsg(f2.calls[0].messages.findLast((m) => HumanMessage.isInstance(m))), /<offer_accepted kind="order_part" code="clutch_plate" qty="1">/);
  // the rules: no delivery here means a shop nearby instead; a mechanic is never offered a mechanic
  const offers = require('../lib/assistant/offers');
  assert.deepStrictEqual(offers.settle([{ kind: 'order_part', code: 'clutch_plate' }], { persona: 'customer', lang: 'en', state: 'Bihar', vehicle: 'Tata Ace' }, null).map((o) => o.kind), ['find_garage']);
  assert.deepStrictEqual(offers.settle([{ kind: 'call_mechanic' }, { kind: 'order_part', code: 'clutch_plate' }], { persona: 'mechanic', lang: 'hi', state: ST, vehicle: 'Tata Ace' }, null).map((o) => [o.kind, o.label]), [['order_part', 'क्लच प्लेट मँगवा दूँ? ₹1,850']]);
  assert.deepStrictEqual(offers.settle([], { persona: 'customer', lang: 'en', state: ST }, { safe_to_drive: 'yes', causes: [] }), [], 'an empty list from the model means none');
});

test('next steps: a plain answer after looking up a part still ends with offers; not after a question or "advice only"', async () => {
  const drv = await signIn('customer');
  const f = script(use(['search_parts', { query: 'clutch plate', vehicle: 'Tata Ace' }]), say('Clutch plate ₹1,850 ki aati hai.'));
  const r = await turn(drv, { text: 'Tata Ace ki clutch plate kitne ki hai' });
  assert.deepStrictEqual(r.of('offers')[0].items.map((o) => [o.kind, o.code || null]), [['order_part', 'clutch_plate'], ['call_mechanic', null]]);
  assert.strictEqual(r.of('done')[0].reply, 'Clutch plate ₹1,850 ki aati hai.', 'the answer itself is unchanged');
  assert.strictEqual(f.callCount, 2, 'no extra model call for the offers');
  script(use(['search_parts', { query: 'clutch plate', vehicle: 'Tata Ace' }]), say('Kaunsa variant hai, Gold ya Zip?'));
  assert.strictEqual((await turn(drv, { text: 'Tata Ace clutch plate' })).of('offers').length, 0, 'the model asked a question: no buttons under it');
  script(use(['search_parts', { query: 'clutch plate', vehicle: 'Tata Ace' }]), say('Lagbhag ₹1,850.'));
  assert.strictEqual((await turn(drv, { text: 'sirf rate bata do, Tata Ace clutch plate' })).of('offers').length, 0, 'advice only');
});

test('next steps: none after an approved order, none in an emergency but the mechanic, and a button never shows a price that is not the app\'s', async () => {
  const drv = await signIn('customer');
  script(use(['search_parts', { query: 'clutch plate', vehicle: 'Tata Ace' }]), use(['place_parts_order', { items: [{ code: 'clutch_plate', qty: 1 }], vehicle: 'Tata Ace' }]));
  const r = await turn(drv, { text: 'Tata Ace ka clutch plate mangwa do' });
  const c = r.of('confirm')[0];
  script(say('Order ho gaya, kal tak aa jayega.'));
  const a = await drv.stream('/api/assistant/resume', { threadId: r.of('thread')[0].threadId, decisions: { [c.id]: 'approve' }, state: ST, loc: RAIPUR, lang: 'en' });
  assert.strictEqual(a.of('action').length, 1);
  assert.strictEqual(a.of('offers').length, 0, 'the part was just ordered: it is not offered again');
  // an emergency: only the mechanic, never a part next to the stop card
  script(use(['search_fault_knowledge', { symptoms: 'brake fail ho gaye', vehicle: 'Tata Ace' }], ['search_parts', { query: 'brake shoe', vehicle: 'Tata Ace' }]), say('Gaadi rokiye, main madad bhejta hoon.'));
  const e = await turn(drv, { text: 'brake fail ho gaye, gaadi ruk nahi rahi', vehicle: 'Tata Ace' });
  assert.deepStrictEqual(e.of('offers')[0].items.map((o) => o.kind), ['call_mechanic']);
  // the model's label with its own price: the app's label instead
  const offers = require('../lib/assistant/offers');
  const [o] = offers.settle([{ kind: 'order_part', code: 'clutch_plate', label: 'Clutch plate ₹999 mangwa doon?' }], { persona: 'customer', lang: 'en', state: ST, vehicle: 'Tata Ace' }, null);
  assert.strictEqual(o.label, 'Order Clutch plate for ₹1,850?');
  const [o2] = offers.settle([{ kind: 'order_part', code: 'clutch_plate', label: 'Clutch plate ₹1,850 mangwa doon?' }], { persona: 'customer', lang: 'en', state: ST, vehicle: 'Tata Ace' }, null);
  assert.strictEqual(o2.label, 'Clutch plate ₹1,850 mangwa doon?', 'the right price: the model\'s words stay');
  // under a Devanagari answer, Roman offers give way to the app's Hindi words; Devanagari ones stay; Hinglish typers keep Roman
  const deva = { persona: 'customer', lang: 'hi', state: ST, vehicle: 'Tata Ace', script: 'deva' };
  const [m1, p1] = offers.settle([{ kind: 'call_mechanic', label: 'Mechanic bulaun?', say: 'Haan, mechanic bulao' }, { kind: 'order_part', code: 'clutch_plate', label: 'Clutch plate ₹1,850 mangwa doon?' }], deva, null);
  assert.strictEqual(m1.label, 'मैकेनिक बुलाऊँ?'); assert.strictEqual(m1.say, 'हाँ, मेरे पास मैकेनिक बुला दो');
  assert.ok(/[ऀ-ॿ]/.test(p1.label) && p1.label.includes('₹1,850'), p1.label);
  assert.strictEqual(offers.settle([{ kind: 'call_mechanic', label: 'मिस्त्री बुला दूँ?' }], deva, null)[0].label, 'मिस्त्री बुला दूँ?');
  assert.strictEqual(offers.settle([{ kind: 'call_mechanic', label: 'Mechanic bulaun?' }], { ...deva, script: 'latin' }, null)[0].label, 'Mechanic bulaun?');
  assert.strictEqual(offers.settle([{ kind: 'call_mechanic', label: 'Mechanic bulaun?' }], { ...deva, script: undefined }, null)[0].label, 'मैकेनिक बुलाऊँ?', 'app in Hindi, script unknown: Devanagari');
});

test('a turn cut off half-way (a tool call with no result) is repaired before the next one', async () => {
  const { run } = require('../lib/assistant/run'); const agentLib = require('../lib/assistant/agent'); const { KvSaver } = require('../lib/assistant/checkpointer');
  const fake = script(say('Thik hai.'));
  const ctx = { user: { id: 'U-CUT' }, persona: 'customer', lang: 'hi', state: ST, profile: {}, now: 'now', api: async () => ({ data: {} }), tokens: { n: 0 } };
  const saver = new KvSaver(store); const config = { configurable: { thread_id: 'asst:CUT1' } };
  await agentLib.create(ctx, saver).updateState(config, { messages: [new HumanMessage({ id: 'h1', content: 'clutch plate kitne ki' }),
    new AIMessage({ id: 'a1', content: '', tool_calls: [{ id: 'c1', name: 'search_parts', args: { query: 'clutch plate' }, type: 'tool_call' }] })] }, 'model_request');
  await saver.flush();
  const r = await run({ ctx, store, threadId: 'CUT1', input: new HumanMessage({ id: 'h2', content: '<message via="text">aur?</message>' }), emit: () => {} });
  assert.strictEqual(r.reply, 'Thik hai.');
  assert.deepStrictEqual(fake.calls[0].messages.map((m) => m._getType()), ['system', 'human', 'ai', 'tool', 'human'], 'the cut-off call got a result');
});

test('limits: a chat in use is busy, the off switch works, and feedback is taken once', async () => {
  const drv = await signIn('customer');
  script(say('Hi'));
  const r = await turn(drv, { text: 'hi' });
  const threadId = r.of('thread')[0].threadId;
  await store.claim('asst-lock:' + threadId, 30);
  assert.strictEqual((await turn(drv, { threadId, text: 'again' })).status, 409);
  await store.kvDel('asst-lock:' + threadId);
  assert.strictEqual((await drv('/api/assistant/feedback', { threadId, helpful: true })).status, 201);
  assert.strictEqual((await drv('/api/assistant/feedback', { threadId, helpful: false })).status, 409);
  process.env.ASSISTANT_ENABLED = '0';
  try { assert.strictEqual((await turn(drv, { text: 'hi' })).status, 503); } finally { delete process.env.ASSISTANT_ENABLED; }
});

test("the prompt tells the model the voice's gender, so it speaks of itself the same way", () => {
  const { systemPrompt } = require('../lib/assistant/prompt');
  const at = (voice) => systemPrompt({ persona: 'customer', lang: 'hi', voice, user: {}, now: '2026-12-12 10:00 IST' });
  assert.match(at('f'), /woman's voice.*देख रही हूँ/);
  assert.match(at('m'), /man's voice.*देख रहा हूँ/);
  assert.doesNotMatch(at(''), /'s voice:/);
});
