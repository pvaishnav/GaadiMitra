'use strict';
/*
 * The assistant's tools, built per request around the caller (ctx). Read tools see only the caller's own records.
 * Every tool that returns facts also returns `sources` (citation ids), which present_diagnosis is checked against.
 *
 * ctx: { user, persona: 'customer'|'mechanic', lang, loc: {lat,lng}|null, state, jobId, vehicle, api(method, path, body) }
 */
const { tool } = require('langchain');
const { ToolMessage } = require('@langchain/core/messages');
const z = require('zod');
const KB = require('../../kb');
const engine = require('../../engine');
const knowledge = require('../knowledge');
const safety = require('../safety');
const parts = require('./parts');
const offers = require('../offers');
const { T, out, maskReg, firstName, vehicleKind, sourceIds, hadEmergency } = require('./common');

const ACTIVE_JOB = ['requested', 'accepted', 'en_route', 'arrived', 'working', 'billed'];
const ORDER_OPEN = ['awaiting_store', 'quoting', 'placed', 'packed', 'out_for_delivery'];
const stateOf = (config) => (config && config.state) || {};
const messagesOf = (config) => stateOf(config).messages || [];

/** A tool body that never throws: an error becomes { error } for the model. */
const safe = (fn) => async (input, config) => {
  try { return await fn(input || {}, config); } catch (e) {
    return out({ error: e && e.code ? e.code : 'tool_failed', detail: e && e.extra ? e.extra : undefined, message: e && !e.code ? String(e.message || e).slice(0, 200) : undefined });
  }
};

/** A next step to offer: the app checks it, prices a part and writes any wording that is missing. */
const OFFERS = z.array(z.object({
  kind: z.enum(offers.KINDS),
  label: z.string().optional().describe('the button: a short question in their language and script, e.g. "Mechanic bulaun?", "Fuel filter mangwa doon?"'),
  say: z.string().optional().describe('what tapping it says for them, in their words, e.g. "Haan, mechanic bulao"'),
  code: z.string().optional().describe('order_part: a part code from search_parts'),
  qty: z.number().optional().describe('order_part: as many as they said, default 1'),
  vehicle: z.string().optional().describe('order_part: the vehicle exactly as said, when it is not the one in your diagnosis'),
}));

function build(ctx) {
  const list = [];
  const add = (fn, fields) => list.push(tool(safe(fn), fields));

  // ------------------------------------------------------------ knowledge ----
  add(async ({ symptoms, vehicle, when }) => {
    const text = T(symptoms, 600);
    const d = engine.diagnose({ text, vehicleText: T(vehicle || ctx.vehicle, 80) || 'light commercial vehicle', whenText: T(when, 60) || 'unknown', state: ctx.state });
    const others = engine.candidates(text, 4).filter((c) => !d.symptom || c.id !== d.symptom.id).map((c) => ({ id: c.id, en: c.en }));
    if (!d || d.status === 'unknown' || !d.symptom) return out({ matched: false, other_symptoms: others, note: 'The app\'s rules do not cover these words. Reason from your own knowledge and the repair guides.' });
    const sym = KB.SYMPTOMS.find((s) => s.id === d.symptom.id) || {};
    return out({
      matched: true,
      symptom: { id: d.symptom.id, en: d.symptom.en, hi: d.symptom.hi }, danger: d.status === 'danger', light: d.light,
      causes: (d.causes || []).map((c, i) => ({ rank: i + 1, en: c.en, hi: c.hi, cost_inr: c.cost ? { min: c.cost.min, max: c.cost.max } : null, price_basis: c.cost ? c.cost.priceSource || 'sample' : null })),
      all_causes_in_rule: (sym.causes || []).map((c) => c.en),
      other_symptoms: others,
      note: 'The rules match ONE symptom from the words and rank its causes by the hint words said. Weigh this with everything the person said, heard and showed. Costs are Raipur estimates (parts + labour); "sample" prices are not yet from the supplier list.',
      sources: [{ id: `kb:${d.symptom.id}`, kind: 'rules', title: `Gaadi Mitra rules: ${d.symptom.en}`, note: 'Mechanic-reviewed rule set (causes, costs, danger signs)' }],
    });
  }, {
    name: 'search_fault_knowledge',
    description: 'The app\'s own reviewed rules for common faults: the symptom the words match, its causes ranked, Raipur repair cost estimates, and whether it is a danger. Cheap and fast: use it for any described problem, alongside your own judgement. Pass the symptoms in the person\'s own words.',
    schema: z.object({ symptoms: z.string().describe('the symptoms, in the person\'s own words (Hindi, Hinglish or English)'), vehicle: z.string().optional().describe('the vehicle exactly as said, with its variant'), when: z.string().optional().describe('when it happens, if known: cold start, when hot, under load, always...') }),
  });

  add(async ({ query }) => {
    const results = knowledge.search(T(query, 200), { limit: 4 });
    if (!results.length) return out({ results: [], note: 'No guide section matched. Try other words (English technical terms work best).' });
    return out({ results: results.map((r) => ({ id: r.id, title: r.title, section: r.section, text: r.text })),
      sources: results.map((r) => ({ id: r.id, kind: 'guide', title: `${r.title} — ${r.section}`, note: r.status })) });
  }, {
    name: 'search_repair_guides',
    description: 'Search the app\'s repair guide library (diesel engines, smoke, power loss, overheating, clutch, gearbox, hydraulic and air brakes, steering and suspension, electrical, BS6 AdBlue/DPF, CNG, tyres, auto-rickshaws, maintenance). Returns sections with checks in order, causes and fixes, each with a citation id. Use English technical words for the query.',
    schema: z.object({ query: z.string().describe('e.g. "BS6 diesel white smoke misfire cold start" or "air brake pressure not building"') }),
  });

  // ---------------------------------------------------------------- parts ----
  add(async ({ query, vehicle }) => out(parts.searchParts(query, T(vehicle || ctx.vehicle, 80))), {
    name: 'search_parts',
    description: 'Find parts the person can order for their vehicle: stocked parts (fixed price) and catalogue parts that fit it (fit exact or related; price in rupees incl. GST, or null when stores quote it). Two-wheelers and cars have no parts here. The vehicle must be known.',
    schema: z.object({ query: z.string().describe('the part name, e.g. "clutch plate", "brake shoe", "head lamp"'), vehicle: z.string().optional().describe('the vehicle exactly as said, with its variant') }),
  });

  // -------------------------------------------------------------- account ----
  add(async () => {
    const u = ctx.user;
    const g = await ctx.api('GET', '/api/garage').catch(() => null);
    const book = g && g.data ? g.data : { vehicles: [], upNext: [], history: [] };
    const vehicles = (u.vehicles || []).slice(0, 8).map((v) => {
      const b = (book.vehicles || []).find((x) => x.reg === v.reg && x.model === v.model) || {};
      return { model: T(v.model, 40), year: v.year || null, fuel: v.fuel || null, reg: maskReg(v.reg), services: b.services || 0, last_service: b.lastAt ? String(b.lastAt).slice(0, 10) : null,
        recent: (b.history || []).slice(0, 5).map((e) => ({ id: e.jobId || e.orderId || e.serviceId, date: String(e.at || '').slice(0, 10), kind: e.kind, what: T(e.title, 80), amount_inr: e.amount || 0 })) };
    });
    const upNext = (book.upNext || []).slice(0, 5).map((r) => ({ kind: r.kind, vehicle: T(r.vehicle, 40), due: r.due, overdue: !!r.overdue }));
    const ids = vehicles.flatMap((v) => v.recent.map((e) => e.id)).filter(Boolean);
    return out({ vehicles, reminders: upNext, note: vehicles.length ? undefined : 'No registered vehicles. They can add one in Profile.',
      sources: ids.slice(0, 8).map((id) => ({ id: `history:${id}`, kind: 'record', title: `Service record ${id}` })) });
  }, {
    name: 'get_my_vehicles',
    description: 'The person\'s registered vehicles (model, year, fuel, last 4 of the plate) with their service history from the app (repairs, parts bought, mechanic service log) and upcoming reminders. Use it when they mean "my vehicle", ask about past repairs or service, or to know the vehicle without asking.',
    schema: z.object({}),
  });

  add(async ({ open_only }) => {
    const [jr, or] = await Promise.all([ctx.api('GET', '/api/jobs/mine').catch(() => null), ctx.api('GET', '/api/orders/mine').catch(() => null)]);
    const jobsAll = (jr && Array.isArray(jr.data) ? jr.data : []);
    const ordersAll = (or && Array.isArray(or.data) ? or.data : []).filter((o) => o.customerId === ctx.user.id);
    const jobs = jobsAll.filter((j) => !open_only || ACTIVE_JOB.includes(j.status)).slice(0, 6).map((j) => ({
      id: j.id, status: j.status, problem: T(j.problem, 120), vehicle: T(j.vehicle, 40), created: String(j.createdAt || '').slice(0, 16),
      mechanic: j.mechanic && ctx.persona === 'customer' ? firstName(j.mechanic.name) : undefined, eta_min: j.eta || null, km: j.km == null ? null : j.km,
      bill_inr: j.bill ? j.bill.total : null, due_inr: j.due || 0, nobody_accepted_yet: j.status === 'requested' || undefined }));
    const orders = ordersAll.filter((o) => !open_only || ORDER_OPEN.includes(o.status)).slice(0, 6).map((o) => ({
      id: o.id, status: o.status, part: T(o.part, 80), qty: o.qty, total_inr: o.total || null, delivery_date: o.deliveryDate || null,
      store: o.shop ? T(o.shop.name, 40) : null, rider: o.rider ? firstName(o.rider.name) : null, eta_min: o.eta || null, quotes: (o.quotes || []).filter((q) => q.unitPrice).length || undefined }));
    return out({ jobs, orders,
      sources: [...jobs.map((j) => ({ id: `job:${j.id}`, kind: 'job', title: `Repair job ${j.id} (${j.status})` })), ...orders.map((o) => ({ id: `order:${o.id}`, kind: 'order', title: `Parts order ${o.id} (${o.status})` }))] });
  }, {
    name: 'get_my_jobs_and_orders',
    description: 'The person\'s own repair jobs (status, mechanic\'s first name, ETA minutes, km away, bill) and parts orders (status, store, rider, delivery date, ETA). Use it for "where is my mechanic / order", "kab aayega", or anything about a booking. Statuses: requested (no mechanic yet), accepted, en_route, arrived, working, billed, completed; orders: awaiting_store, quoting, placed, packed, out_for_delivery, delivered.',
    schema: z.object({ open_only: z.boolean().optional().describe('true = only bookings still in progress') }),
  });

  add(async ({ kind }) => {
    if (!ctx.loc) return out({ error: 'no_location', detail: 'The app has no location for them. Ask them to allow location (the app asks), or to name a landmark or area.' });
    const q = `lat=${ctx.loc.lat}&lng=${ctx.loc.lng}`;
    const want = kind || 'both';
    const [m, g] = await Promise.all([
      want !== 'garages' && ctx.persona === 'customer' ? ctx.api('GET', `/api/mechanics/nearby?${q}`).catch(() => null) : null,
      want !== 'mechanics' ? ctx.api('GET', `/api/garages/nearby?${q}&radius=20`).catch(() => null) : null]);
    const mech = m && m.data ? { online_now: m.data.count, nearest: (m.data.mechanics || []).slice(0, 3).map((x) => ({ name: firstName(x.name), km: x.km, eta_min: x.eta, rating: x.rating || null })) } : undefined;
    const gar = g && g.data ? (g.data.garages || []).slice(0, 5).map((x) => ({ name: T(x.name, 40), type: x.type, km: x.km, open_now: x.online, address: T(x.address, 80) || undefined })) : undefined;
    return out({ mechanics: mech, garages_and_shops: gar });
  }, {
    name: 'find_nearby_help',
    description: 'Mechanics online near the person right now (count, nearest with km and ETA) and garages / parts shops nearby, from the location the app sent. Use it before offering to request a mechanic, or when they ask for a garage or shop.',
    schema: z.object({ kind: z.enum(['mechanics', 'garages', 'both']).optional() }),
  });

  if (ctx.persona === 'mechanic' && ctx.jobId) {
    add(async () => {
      const r = await ctx.api('GET', `/api/jobs/${encodeURIComponent(ctx.jobId)}`);
      const j = r.data;
      return out({ id: j.id, status: j.status, problem: T(j.problem, 300), vehicle: T(j.vehicle, 60), light: j.light, estimate_inr: j.estimate, landmark: T(j.landmark, 80) || undefined,
        bill: j.bill ? { total: j.bill.total, items: (j.bill.items || []).map((x) => T(x.label, 60)) } : null, bill_hint: j.billHint || undefined,
        sources: [{ id: `job:${j.id}`, kind: 'job', title: `Job ${j.id}: ${T(j.problem, 60)}` }] });
    }, {
      name: 'get_job_context',
      description: 'The job this mechanic is working on: the driver\'s reported problem, the vehicle, urgency light, estimate, the bill so far, and the app\'s bill hint. Use it first when the mechanic asks about "this job" or "is gaadi".',
      schema: z.object({}),
    });
  }

  // --------------------------------------------------------- conversation ----
  add(async ({ question, options }) => out({ asked: true, question: T(question, 300), options: (options || []).map((o) => T(o, 48)).filter(Boolean).slice(0, 5) }), {
    name: 'ask_user',
    description: 'Ask ONE clarifying question when the answer really changes the diagnosis or the action, with 2 to 5 short likely answers as tap options. Ends your turn; the reply comes as the next message (they may answer in their own words). Do not ask what they already said or what a tool can tell you.',
    schema: z.object({ question: z.string().describe('in the person\'s language and script'), options: z.array(z.string()).optional().describe('2 to 5 short answers, in their language') }),
    returnDirect: true,
  });

  add(async ({ kind, what, why, seconds }) => out({ requested: true, kind, what: T(what, 300), why: T(why, 200), seconds: kind === 'photo' ? undefined : Math.max(5, Math.min(30, Math.round(Number(seconds)) || 10)) }), {
    name: 'request_evidence',
    description: 'Ask for a recording, photo or video when it would settle the diagnosis: the engine sound at idle and when revving, a knock under load, the smoke colour, a leak, a worn part, a dashboard warning light, tyre wear. Give exact, safe instructions (where to point the phone, engine on or off, how long). Ends your turn; the app shows a capture button.',
    schema: z.object({ kind: z.enum(['audio', 'photo', 'video']), what: z.string().describe('exact instructions, in the person\'s language'), why: z.string().describe('what it will tell you, one short sentence, in their language'), seconds: z.number().optional().describe('audio or video length, 5 to 30') }),
    returnDirect: true,
  });

  add(async (a, config) => {
    const msgs = messagesOf(config);
    const valid = sourceIds(msgs);
    const unsafe = hadEmergency(msgs) && ctx.persona === 'customer';
    const vehicle = T(a.vehicle || ctx.vehicle, 60);
    const dropped = new Set();
    const keepIds = (ids) => (ids || []).map((x) => T(x, 80)).filter((x) => { if (valid.has(x)) return true; if (x) dropped.add(x); return false; });
    const causes = (a.causes || []).slice(0, 4).map((c) => {
      const partsList = (c.parts || []).slice(0, 6).map((p) => {
        const known = p.code ? parts.checkPart(p.code, vehicleKind(vehicle)) : null;
        const priced = known && known.part ? { code: known.part.code, price: known.part.price, from: known.part.kind === 'part' ? 'stock' : 'list' } : parts.priceForName(p.name, vehicle);
        return { name: T(p.name, 60), spec: T(p.spec, 60) || undefined, qty: Math.max(1, Math.min(20, Math.round(Number(p.qty)) || 1)), code: priced ? priced.code : undefined, price_inr: priced && priced.price != null ? priced.price : undefined, price_from: priced ? priced.from : undefined };
      });
      const labour = Array.isArray(c.labour_inr) && c.labour_inr.length === 2 ? c.labour_inr.map((n) => Math.max(0, Math.round(Number(n)) || 0)) : null;
      const partsSum = partsList.reduce((s, p) => s + (p.price_inr || 0) * p.qty, 0);
      const cost = labour || partsSum ? { min: partsSum + (labour ? labour[0] : 0), max: partsSum + (labour ? labour[1] : 0) } : null;
      const src = keepIds(c.source_ids);
      return { name: T(c.name, 90), why: T(c.why, 300), likelihood: c.likelihood || 'medium', checks: (c.checks || []).map((x) => T(x, 240)).slice(0, 6),
        fix_steps: ctx.persona === 'mechanic' ? (c.fix_steps || []).map((x) => T(x, 260)).slice(0, 10) : undefined,
        time_hours: ctx.persona === 'mechanic' && Array.isArray(c.time_hours) ? c.time_hours.slice(0, 2) : undefined,
        parts: partsList, cost_inr: cost, sources: src, grounded: src.length > 0 };
    });
    if (!causes.length) return new ToolMessage({ content: out({ error: 'a diagnosis needs at least one cause' }), tool_call_id: config.toolCallId, name: 'present_diagnosis', status: 'error' });
    let safeToDrive = a.safe_to_drive; let notes = [];
    if (unsafe && ['yes', 'short_distance'].includes(safeToDrive)) { safeToDrive = 'no'; notes.push('An emergency was flagged earlier in this chat, so the card says not safe to drive.'); }
    const card = {
      title: T(a.title, 90), vehicle: vehicle || null, summary: T(a.summary, 500), safe_to_drive: safeToDrive, urgency: a.urgency, light: unsafe ? 'red' : a.light,
      confidence: Math.max(0, Math.min(1, Number(a.confidence) || 0.5)), causes, next_step: T(a.next_step, 300),
      check_order: ctx.persona === 'mechanic' ? (a.check_order || []).map((x) => T(x, 200)).slice(0, 10) : undefined,
      pitfalls: ctx.persona === 'mechanic' ? (a.pitfalls || []).map((x) => T(x, 200)).slice(0, 6) : undefined,
      media_findings: T(a.media_findings, 400) || undefined, sources: keepIds(a.sources), persona: ctx.persona,
    };
    if (dropped.size) notes.push(`Citations not from a tool were removed: ${[...dropped].slice(0, 5).join(', ')}.`);
    return out({ shown: true, card, offers: offers.settle(a.offers, ctx, card), notes: notes.length ? notes : undefined });
  }, {
    name: 'present_diagnosis',
    description: 'Show your diagnosis as a card: ranked causes (why each fits, checks in order, parts, cost), whether it is safe to drive, urgency and the next step, with citations. Cite only ids that a tool returned in this chat (kb:…, guide:…, part:…, job:…). Write all text in the person\'s language and script. Ends your turn; your text before the call is the spoken lead-in, keep it to one or two sentences.',
    schema: z.object({
      title: z.string().describe('the problem in a few words, without the vehicle name (the vehicle has its own field)'),
      vehicle: z.string().optional().describe('exactly as the person said it'),
      summary: z.string().describe('2 or 3 short sentences: what is most likely wrong and why'),
      safe_to_drive: z.enum(['yes', 'short_distance', 'no', 'unknown']).describe('unknown = cannot tell without a check: no load, no highway until checked'),
      urgency: z.enum(['now', 'today', 'this_week', 'when_convenient']),
      light: z.enum(['red', 'amber', 'green']),
      confidence: z.number().describe('0 to 1: how sure you are of the first cause'),
      causes: z.array(z.object({
        name: z.string(), why: z.string().describe('tied to what they said, heard or showed'), likelihood: z.enum(['high', 'medium', 'low']),
        checks: z.array(z.string()).describe('driver: at most one simple, safe check; mechanic: 2 to 4 tests with the tool and the reading that confirms it'),
        fix_steps: z.array(z.string()).optional().describe('mechanic only: 3 to 8 steps with torque, clearances, fluids where they matter'),
        parts: z.array(z.object({ name: z.string(), spec: z.string().optional(), qty: z.number().optional(), code: z.string().optional().describe('a code from search_parts, if any') })).optional(),
        labour_inr: z.array(z.number()).optional().describe('[min, max] labour in rupees, Raipur'),
        time_hours: z.array(z.number()).optional(),
        source_ids: z.array(z.string()).optional().describe('citation ids from tools that support this cause'),
      })).describe('1 to 4 causes, most likely first'),
      next_step: z.string().describe('the one thing to do now; it must agree with safe_to_drive'),
      check_order: z.array(z.string()).optional().describe('mechanic: the whole test sequence across causes, cheapest and quickest first'),
      pitfalls: z.array(z.string()).optional().describe('mechanic: common mistakes'),
      media_findings: z.string().optional().describe('what you heard in the recording or saw in the pictures, if any'),
      sources: z.array(z.string()).optional().describe('citation ids for the diagnosis as a whole'),
      offers: OFFERS.optional().describe('1 to 3 next steps to offer, most useful first; [] when they want advice only'),
    }),
    returnDirect: true,
  });

  add(async ({ offers: proposed }, config) => {
    // the chat's latest diagnosis: its vehicle (for a part's fit) and whether the vehicle may be driven
    const last = messagesOf(config).filter((m) => (m._getType?.() || m.type) === 'tool' && m.name === 'present_diagnosis').map((m) => { try { return JSON.parse(m.content).card; } catch (e) { return null; } }).filter(Boolean).pop() || null;
    return out({ offered: true, offers: offers.settle(proposed || [], ctx, last) });
  }, {
    name: 'offer_next_steps',
    description: 'End a turn without a diagnosis card by offering 1 to 3 next steps as buttons: call a mechanic, order a part (a code from search_parts), show garages nearby, record the sound, send a photo, or check their booking. Your text before the call is the reply; end it with the offer as a question. Ends your turn. Not with a question you ask (use ask_user) and not when they want advice only.',
    schema: z.object({ offers: OFFERS.describe('1 to 3 next steps, most useful first') }),
    returnDirect: true,
  });

  add(async ({ hazard, moving, what, vehicle }) => {
    if (ctx.emergencyShown) return out({ shown: true, already_on_screen: true, note: 'The emergency card is already on screen from the app\'s safety rules: say the single most important step in one or two short sentences.' });
    const plan = safety.planFor({ hazard, moving, words: what, vehicle: vehicle || ctx.vehicle });
    return out({ shown: true, emergency: { hazard, plan, vehicle: T(vehicle || ctx.vehicle, 60) || null } });
  }, {
    name: 'emergency_protocol',
    description: 'Show the emergency card with the first steps (and 112) at once, for a danger: brake or steering failure, a stuck throttle, fire or smoke from the engine bay, cabin or wiring, a fuel or gas leak, severe overheating with steam or the gauge in the red, a tyre burst. Moving or stopped matters: while it still moves the steps are different. Call it before anything else; no questions first. Ends your turn.',
    schema: z.object({ hazard: z.enum(Object.keys(safety.HAZARD_SYMPTOM)), moving: z.boolean().optional().describe('true if the vehicle is still moving and will not stop'), what: z.string().describe('the danger in the person\'s words'), vehicle: z.string().optional() }),
    returnDirect: true,
  });

  // -------------------------------------------------------------- actions ----
  const actions = require('./actions');
  for (const t of actions.build(ctx)) list.push(t);
  return list;
}

module.exports = { build };
