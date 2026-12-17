'use strict';
/*
 * Pitch / demo mode (DEMO_MODE=1). Never enable it on a public production server.
 *  - Seeds a realistic Raipur network: 4 mechanics online, the hub warehouse and 2 partner stores,
 *    a rider, customers, and 14 days of completed jobs, payments, orders and ratings.
 *  - One-tap sign-in as any persona (POST /api/auth/demo).
 *  - Autopilot (unless DEMO_AUTOPILOT=0): a mechanic accepts a new job and drives to the customer;
 *    the warehouse accepts a parts order, packs it and a rider delivers it; partner stores send quotes.
 *    That lets one person show the whole story on one phone.
 */
const geo = require('./geo');
const log = require('./log');
const KB = require('./kb');
const { seed, PEOPLE, RIDERS, ids, RAIPUR, off, rnd } = require('./seed');

const PERSONAS = ['customer', 'fleet', 'mechanic', 'warehouse', 'shop', 'rider', 'admin', 'accountant'];
const enabled = () => process.env.DEMO_MODE === '1';
const autopilot = () => enabled() && process.env.DEMO_AUTOPILOT !== '0';

/** Keeps seeded mechanics and riders "online" with fresh positions so they show up as nearby. */
async function keepAlive(store) {
  for (const p of PEOPLE.filter((x) => (x.role === 'mechanic' || x.role === 'rider') && x.online !== false && x.approved !== false)) {
    const u = await store.get('users', ids[p.key]);
    if (u && !u.onJob) await store.update('users', u.id, { online: true, locAt: new Date().toISOString() });
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lerp = (a, b, f) => ({ lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f, acc: 10, at: new Date().toISOString() });

/** Autopilot: the nearest demo mechanic takes a new job and drives over. */
async function runJob(store, job) {
  try {
    await wait(4000);
    let j = await store.get('jobs', job.id);
    if (!j || j.status !== 'requested' || j.customerId === ids.mechanic) return;
    const m = await store.get('users', ids.mechanic);
    const start = { ...(geo.km(m.loc, j.customerLoc) > 1 && geo.km(m.loc, j.customerLoc) < 8 ? m.loc : lerp(j.customerLoc, { lat: j.customerLoc.lat - 0.018, lng: j.customerLoc.lng + 0.006 }, 1)) };
    const step = (s) => [...(j.timeline || []), { s, at: new Date().toISOString(), by: m.id }];
    if (!(await store.claim('jobaccept:' + j.id, 6 * 3600))) return;
    j = await store.update('jobs', j.id, { status: 'accepted', mechanicId: m.id, acceptedAt: new Date().toISOString(), mechanicLoc: start, timeline: step('accepted') });
    await wait(3000);
    j = await store.update('jobs', j.id, { status: 'en_route', timeline: step('en_route') });
    const trail = [];
    for (let i = 1; i <= 12; i++) {
      await wait(2500);
      const cur = await store.get('jobs', j.id);
      if (!cur || cur.status !== 'en_route') return;
      const p = lerp(start, cur.customerLoc, i / 12);
      trail.push({ lat: p.lat, lng: p.lng, at: p.at });
      j = await store.update('jobs', j.id, { mechanicLoc: p, trail: [...trail] });
    }
    j = await store.update('jobs', j.id, { status: 'arrived', timeline: step('arrived') });
    await wait(3000);
    j = await store.update('jobs', j.id, { status: 'working', timeline: step('working') });
    await wait(5000);
    const sym = KB.SYMPTOMS.find((s) => s.id === j.symptomId) || KB.SYMPTOMS.find((s) => s.id === 'clutch');
    const cause = sym.causes.find((c) => c.labour) || KB.SYMPTOMS[3].causes[0];
    const items = (cause.parts || []).map(([pid, q]) => { const pt = KB.PARTS.find((x) => x.id === pid); return { label: pt.en, qty: q, price: pt.price, catalogueCode: null }; });
    const labour = Math.round(((cause.labour[0] + cause.labour[1]) / 2) / 50) * 50;
    const total = labour + items.reduce((a, it) => a + it.qty * it.price, 0);
    await store.update('jobs', j.id, { status: 'billed', bill: { items, labour, total, createdAt: new Date().toISOString() }, timeline: step('billed') });
  } catch (e) { log('warn', 'demo autopilot (job) stopped', { err: e.message }); }
}

/** Autopilot for parts: the warehouse accepts, packs and a rider drives over; partner stores quote. */
async function runOrder(store, order) {
  try {
    if (order.mode === 'quotes') {
      const base = 300 + Math.floor(rnd(order.catalogueCode) * 2200);
      const plans = { [ids.warehouse]: [3000, 1.0, 4], [ids.shop]: [6000, 1.12, 2], [ids.shop2]: [9000, 0.95, 24] };
      for (const [sid, [ms, f, eta]] of Object.entries(plans).sort((a, b) => a[1][0] - b[1][0])) {
        await wait(ms - (Object.values(plans).filter((x) => x[0] < ms).reduce((a, x) => Math.max(a, x[0]), 0)));
        const o = await store.get('orders', order.id);
        if (!o || o.status !== 'quoting') return;
        if (!o.quotes.some((q) => q.shopId === sid && q.status === 'pending')) continue;
        const unitPrice = Math.round((base * f) / 10) * 10;
        await store.update('orders', o.id, { quotes: o.quotes.map((q) => (q.shopId === sid ? { ...q, status: 'quoted', unitPrice, etaHours: eta, note: eta <= 4 ? 'In stock' : 'From Bhilai godown', at: new Date().toISOString() } : q)) });
      }
      return;
    }
    await wait(4000);
    let o = await store.get('orders', order.id);
    if (!o || o.status !== 'awaiting_store' || !o.offer || o.offer.shopId !== ids.warehouse) return;
    const stamp = (s, by) => [...(o.timeline || []), { s, at: new Date().toISOString(), by }];
    o = await store.update('orders', o.id, { status: 'placed', shopId: ids.warehouse, offer: null, acceptedAt: new Date().toISOString(), timeline: stamp('placed', ids.warehouse) });
    await deliver(store, o);
  } catch (e) { log('warn', 'demo autopilot (order) stopped', { err: e.message }); }
}

async function deliver(store, o0) {
  let o = o0;
  const stamp = (s, by) => [...(o.timeline || []), { s, at: new Date().toISOString(), by }];
  await wait(4000);
  o = await store.update('orders', o.id, { status: 'packed', timeline: stamp('packed', o.shopId) });
  await wait(3000);
  const shopU = await store.get('users', o.shopId);
  const from = shopU && shopU.loc ? shopU.loc : off(0.028, 0.038);
  const to = o.deliveryLoc || RAIPUR;
  const trip = geo.km(from, to) || 0;
  // the first demo rider who is not already on a trip (a presenter may be doing one by hand)
  const open = (await store.list('orders', 2000)).filter((x) => x.riderId && ['packed', 'out_for_delivery'].includes(x.status)).map((x) => x.riderId);
  const online = new Set((await store.list('users', 5000)).filter((u) => u.role === 'rider' && u.online).map((u) => u.id));
  const riderId = RIDERS.map((k) => ids[k]).find((id) => id && online.has(id) && !open.includes(id));
  if (!riderId) return;
  o = await store.update('orders', o.id, { status: 'out_for_delivery', riderId, riderLoc: from, riderPay: geo.riderPay(trip), riderPayAtAccept: geo.riderPay(trip), riderKm: trip, pickedUpAt: new Date().toISOString(), riderSearch: null, timeline: stamp('out_for_delivery', o.shopId) });
  for (let i = 1; i <= 12; i++) {
    await wait(2500);
    const cur = await store.get('orders', o.id);
    if (!cur || cur.status !== 'out_for_delivery') return;
    o = await store.update('orders', o.id, { riderLoc: lerp(from, to, i / 12) });
  }
  await wait(1500);
  await store.update('orders', o.id, { status: 'delivered', deliveredAt: new Date().toISOString(), timeline: stamp('delivered', riderId) });
}

function attach(deps) {
  if (!enabled()) return;
  const { store } = deps;
  seed(store).then(() => require('./market/demo').seedMarket(store, ids)).then(() => keepAlive(store)).catch((e) => log('error', 'demo seed failed', { err: e.message }));
  const t = setInterval(() => keepAlive(store).catch(() => {}), 5 * 60000); if (t.unref) t.unref();
  if (autopilot()) {
    deps.onJob = (j) => { runJob(store, j); };
    deps.onOrder = (o) => { runOrder(store, o); };
    // after the customer picks a quote, the chosen store dispatches automatically
    deps.onOrderPlacedFromQuote = (o) => { deliver(store, o).catch(() => {}); };
  }
  deps.route('POST', '/api/auth/demo', async (c) => {
    const key = PERSONAS.includes(c.body.persona) ? c.body.persona : null;
    if (!key || !ids[key]) throw new deps.HttpError(400, 'bad_persona');
    const u = await store.get('users', ids[key]);
    c.setCookie(require('./auth').sessionCookie(u.id, c.secure));
    return { user: { id: u.id, name: u.name, role: u.role } };
  });
}

module.exports = { attach, enabled, PERSONAS, ids };
