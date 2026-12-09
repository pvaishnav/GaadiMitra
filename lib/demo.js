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
const crypto = require('crypto');
const KB = require('./kb');
const geo = require('./geo');
const log = require('./log');

const RAIPUR = { lat: 21.2514, lng: 81.6296 };
const off = (dLat, dLng) => ({ lat: Math.round((RAIPUR.lat + dLat) * 1e6) / 1e6, lng: Math.round((RAIPUR.lng + dLng) * 1e6) / 1e6, acc: 15, at: new Date().toISOString() });
const PEOPLE = [
  { key: 'admin', phone: '9000000001', name: 'Operations Admin', role: 'admin' },
  { key: 'accountant', phone: '9000000002', name: 'Meera Accounts', role: 'accountant' },
  { key: 'customer', phone: '9100000001', name: 'Mohan Yadav', role: 'customer', kind: 'driver', vehicles: [{ model: 'Tata Ace', reg: 'CG04 MK 2231' }], rating: [4.7, 12] },
  { key: 'fleet', phone: '9100000002', name: 'Raipur Roadlines', role: 'customer', kind: 'fleet', vehicles: [{ model: 'Tata 407', reg: 'CG04 RL 1102' }, { model: 'Ashok Leyland Dost', reg: 'CG04 RL 1187' }, { model: 'Eicher', reg: 'CG04 RL 1290' }], rating: [4.9, 21] },
  { key: 'mechanic', phone: '9200000001', name: 'Imran Khan', role: 'mechanic', kind: 'garage', loc: off(-0.0153, 0.0041), rating: [4.8, 26], skills: ['Tata', 'Ashok Leyland', 'Clutch', 'Brakes'] },
  { key: 'mech2', phone: '9200000002', name: 'Suresh Sahu', role: 'mechanic', kind: 'independent', loc: off(0.0210, -0.0180), rating: [4.6, 14], skills: ['Electrical', 'Starting'] },
  { key: 'mech3', phone: '9200000003', name: 'Ravi Verma', role: 'mechanic', kind: 'independent', loc: off(0.0080, 0.0290), rating: [4.3, 9], skills: ['Engine', 'Cooling'] },
  { key: 'mech4', phone: '9200000004', name: 'Bilal Auto Works', role: 'mechanic', kind: 'garage', loc: off(-0.0320, -0.0260), rating: [4.7, 31], skills: ['Suspension', 'Trucks'] },
  { key: 'warehouse', phone: '9300000001', name: 'Gaadi Mitra Raipur Warehouse', role: 'shop', kind: 'warehouse', isWarehouse: true, radiusKm: 150, loc: off(0.0280, 0.0384), rating: [4.8, 40] },
  { key: 'shop', phone: '9300000002', name: 'Sharma Auto Parts, Pandri', role: 'shop', kind: 'shop', radiusKm: 12, loc: off(0.0100, 0.0060), rating: [4.5, 18] },
  { key: 'shop2', phone: '9300000003', name: 'Bhilai Motor Stores', role: 'shop', kind: 'shop', radiusKm: 30, loc: { lat: 21.1938, lng: 81.3509, acc: 20, at: new Date().toISOString() }, rating: [4.4, 11] },
  { key: 'rider', phone: '9400000001', name: 'Sandeep Rider', role: 'rider', kind: 'rider', loc: off(0.0275, 0.0380), rating: [4.9, 33] },
];
const PERSONAS = ['customer', 'fleet', 'mechanic', 'warehouse', 'shop', 'rider', 'admin', 'accountant'];
const ids = {};
const enabled = () => process.env.DEMO_MODE === '1';
const autopilot = () => enabled() && process.env.DEMO_AUTOPILOT !== '0';
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const rnd = (seed) => { const h = crypto.createHash('sha256').update(String(seed)).digest(); return h.readUInt32BE(0) / 0xffffffff; };

async function seed(store) {
  for (const p of PEOPLE) {
    const existing = await store.kvGet('phone:' + p.phone);
    if (existing) { ids[p.key] = existing; continue; }
    const id = await store.nextId('U');
    await store.add('users', {
      id, phone: p.phone, name: p.name, role: p.role, kind: p.kind || null, approved: true, online: p.role === 'mechanic',
      radiusKm: p.radiusKm || 15, skills: p.skills || [], vehicles: p.vehicles || [], isWarehouse: !!p.isWarehouse,
      loc: p.loc || null, locAt: p.loc ? new Date().toISOString() : null,
      ratingSum: p.rating ? Math.round(p.rating[0] * p.rating[1]) : 0, ratingCount: p.rating ? p.rating[1] : 0, createdAt: iso(40 * 86400000), demo: true,
    });
    await store.kvSet('phone:' + p.phone, id);
    ids[p.key] = id;
  }
  // Starter inventory for the shops (predefined KB parts), so the stock report has data from day one.
  for (const [key, n] of [['warehouse', 48], ['shop', 18]]) {
    const uid = ids[key];
    if (!uid || (await store.kvGet('stock:' + uid))) continue;
    const st = {};
    KB.PARTS.slice(0, n).forEach((p) => { st[p.id] = 1 + Math.floor(rnd('inv' + p.id) * 30); });
    st[KB.PARTS[3].id] = 1; // one part runs low on purpose, so the "low" badge shows
    await store.kvSet('stock:' + uid, st);
    await store.kvSet('ledger:' + uid, [{ at: iso(3 * 86400000), code: KB.PARTS[0].id, delta: st[KB.PARTS[0].id], after: st[KB.PARTS[0].id], reason: 'count', by: uid }]);
  }
  if (await store.kvGet('demo:history')) return;
  // 14 days of finished work, so dashboards and the ledger look like a running business
  const mechs = ['mechanic', 'mech2', 'mech3', 'mech4']; const custs = ['customer', 'fleet'];
  const syms = KB.SYMPTOMS.filter((s) => s.causes[0].labour);
  for (let d = 13; d >= 0; d--) {
    const n = 3 + Math.floor(rnd('n' + d) * 6) + (13 - d) / 3;
    for (let i = 0; i < n; i++) {
      const r = rnd(d + ':' + i); const sym = syms[Math.floor(r * syms.length)]; const cause = sym.causes[0];
      const items = (cause.parts || []).map(([pid, q]) => { const pt = KB.PARTS.find((x) => x.id === pid); return { label: pt.en, qty: q, price: pt.price }; });
      const labour = Math.round(((cause.labour[0] + cause.labour[1]) / 2) / 50) * 50;
      const total = labour + items.reduce((a, it) => a + it.qty * it.price, 0);
      const at = d * 86400000 + Math.floor(r * 10 * 3600000) + 3600000;
      const mk = mechs[Math.floor(rnd('m' + d + i) * mechs.length)]; const ck = custs[Math.floor(rnd('c' + d + i) * 2)];
      const jid = await store.nextId('JB');
      await store.add('jobs', {
        id: jid, customerId: ids[ck], mechanicId: ids[mk], problem: ck === 'customer' ? sym.hi : sym.en, vehicle: ck === 'fleet' ? 'Tata 407' : 'Tata Ace', symptomId: sym.id, light: sym.light || 'amber',
        status: 'completed', customerLoc: off(rnd('la' + jid) * 0.06 - 0.03, rnd('ln' + jid) * 0.06 - 0.03), bill: { items, labour, total, createdAt: iso(at - 1800000) },
        paidAmount: total, paid: true, createdAt: iso(at), acceptedAt: iso(at - 60000 * (2 + Math.floor(r * 5))), completedAt: iso(at - 3600000),
        timeline: [{ s: 'requested', at: iso(at) }, { s: 'accepted', at: iso(at - 180000) }, { s: 'completed', at: iso(at - 3600000) }], demo: true,
      });
      const feePct = ck === 'customer' ? 3 : 10; // some customers were brought by the mechanic (low fee), the rest came through the app
      await store.add('fees', { id: await store.nextId('FE'), jobId: jid, mechanicId: ids[mk], billTotal: total, feeBase: total, pct: feePct, amount: Math.round(total * feePct / 100), reasons: [], createdAt: iso(at - 3500000), demo: true });
      const online = rnd('p' + jid) > 0.45;
      await store.add('payments', {
        id: await store.nextId('PAY'), contextType: 'job', contextId: jid, payerId: ids[ck], amount: total,
        method: online ? 'razorpay' : (rnd('q' + jid) > 0.5 ? 'cash' : 'upi_direct'), payMethod: online ? (rnd('u' + jid) > 0.3 ? 'upi' : 'card') : undefined,
        status: online ? 'captured' : 'confirmed', recordedBy: online ? undefined : ids[mk], reconciled: d > 2, createdAt: iso(at - 3500000), demo: true,
      });
      if (rnd('o' + jid) > 0.6) {
        const pt = KB.PARTS[Math.floor(rnd('pt' + jid) * KB.PARTS.length)];
        const oid = await store.nextId('GM');
        await store.add('orders', {
          id: oid, customerId: ids[ck], mode: 'direct', partId: pt.id, part: pt.en, qty: 1, unitPrice: pt.price, total: pt.price, status: 'delivered',
          shopId: rnd('w' + oid) > 0.35 ? ids.warehouse : ids.shop, riderId: ids.rider, paidAmount: pt.price, paid: true, state: KB.ORDER_STATE,
          createdAt: iso(at + 900000), deliveredAt: iso(at - 7200000), timeline: [{ s: 'placed', at: iso(at + 900000) }, { s: 'delivered', at: iso(at - 7200000) }], demo: true,
        });
        await store.add('payments', { id: await store.nextId('PAY'), contextType: 'order', contextId: oid, payerId: ids[ck], amount: pt.price, method: 'razorpay', payMethod: 'upi', status: 'captured', reconciled: d > 2, createdAt: iso(at - 7000000), demo: true });
      }
    }
  }
  const comments = ['Came in 15 minutes, fair price', 'Explained the problem clearly', 'Fixed the clutch on the highway', 'Good work, slightly late', 'Very honest mechanic'];
  for (let i = 0; i < comments.length; i++) {
    await store.add('ratings', { id: await store.nextId('RT'), contextType: 'job', contextId: 'demo', fromUserId: ids.customer, fromRole: 'customer', toUserId: ids[mechs[i % 4]], toRole: 'mechanic', stars: i === 3 ? 4 : 5, comment: comments[i], createdAt: iso(i * 86400000), demo: true });
  }
  for (const k of ['mechanic', 'mech2', 'mech4']) await store.add('wallet', { id: await store.nextId('WL'), userId: ids[k], kind: 'referral_verified', amount: 200, refId: 'demo-' + k, createdAt: iso(5 * 86400000), demo: true });
  const kycDone = { idType: 'aadhaar', idLast4: '4321', legalName: 'Demo', address: 'Raipur', status: 'verified', submittedAt: iso(30 * 86400000) };
  for (const k of ['mechanic', 'mech2', 'mech4', 'warehouse', 'shop', 'rider']) await store.update('users', ids[k], { kyc: kycDone, rep: { points: k === 'mechanic' ? 82 : 66, app: k === 'mechanic' ? 4.1 : 3.3, overall: k === 'mechanic' ? 4.7 : 4.3, tier: k === 'mechanic' ? 'platinum' : 'gold', at: iso(0) } });
  await store.add('payments', { id: await store.nextId('PAY'), contextType: 'plan', contextId: 'quarterly', payerId: ids.fleet, amount: 249, method: 'razorpay', status: 'captured', reconciled: true, createdAt: iso(3 * 86400000), demo: true });
  await store.kvSet('demo:history', 1);
  log('info', 'demo data seeded', { users: PEOPLE.length });
}

/** Keeps seeded mechanics "online" with fresh positions so they show up as nearby. */
async function keepAlive(store) {
  for (const p of PEOPLE.filter((x) => x.role === 'mechanic')) {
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
  o = await store.update('orders', o.id, { status: 'out_for_delivery', riderId: ids.rider, riderLoc: from, timeline: stamp('out_for_delivery', o.shopId) });
  const to = o.deliveryLoc || RAIPUR;
  for (let i = 1; i <= 12; i++) {
    await wait(2500);
    const cur = await store.get('orders', o.id);
    if (!cur || cur.status !== 'out_for_delivery') return;
    o = await store.update('orders', o.id, { riderLoc: lerp(from, to, i / 12) });
  }
  await wait(1500);
  await store.update('orders', o.id, { status: 'delivered', deliveredAt: new Date().toISOString(), timeline: stamp('delivered', ids.rider) });
}

function attach(deps) {
  if (!enabled()) return;
  const { store } = deps;
  seed(store).then(() => keepAlive(store)).catch((e) => log('error', 'demo seed failed', { err: e.message }));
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
