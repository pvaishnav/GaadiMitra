'use strict';
/*
 * Seed data: a Raipur network with 14 days of history and some work in progress.
 * Used by demo mode (lib/demo.js) and by `npm run seed` (tools/seed.js). Safe to run twice: people are matched
 * by phone number and each block of rows is written once.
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
  { key: 'customer2', phone: '9100000003', name: 'Kavita Sahu', role: 'customer', kind: 'driver', vehicles: [{ model: 'Mahindra Bolero Pik-Up', reg: 'CG07 KS 4410' }], rating: [4.6, 5] },
  { key: 'mechanic', phone: '9200000001', name: 'Imran Khan', role: 'mechanic', kind: 'garage', loc: off(-0.0153, 0.0041), rating: [4.8, 26], skills: ['Tata', 'Ashok Leyland', 'Clutch', 'Brakes'] },
  { key: 'mech2', phone: '9200000002', name: 'Suresh Sahu', role: 'mechanic', kind: 'independent', loc: off(0.0210, -0.0180), rating: [4.6, 14], skills: ['Electrical', 'Starting'] },
  { key: 'mech3', phone: '9200000003', name: 'Ravi Verma', role: 'mechanic', kind: 'independent', loc: off(0.0080, 0.0290), rating: [4.3, 9], skills: ['Engine', 'Cooling'] },
  { key: 'mech4', phone: '9200000004', name: 'Bilal Auto Works', role: 'mechanic', kind: 'garage', loc: off(-0.0320, -0.0260), rating: [4.7, 31], skills: ['Suspension', 'Trucks'] },
  { key: 'newmech', phone: '9200000005', name: 'Deepak Patel', role: 'mechanic', kind: 'independent', loc: off(0.0150, 0.0150), approved: false, online: false, skills: ['Two-wheelers', 'Auto rickshaw'] },
  { key: 'warehouse', phone: '9300000001', name: 'Gaadi Mitra Raipur Warehouse', role: 'shop', kind: 'warehouse', isWarehouse: true, radiusKm: 150, loc: off(0.0280, 0.0384), rating: [4.8, 40] },
  { key: 'shop', phone: '9300000002', name: 'Sharma Auto Parts, Pandri', role: 'shop', kind: 'shop', radiusKm: 12, loc: off(0.0100, 0.0060), rating: [4.5, 18] },
  { key: 'shop2', phone: '9300000003', name: 'Bhilai Motor Stores', role: 'shop', kind: 'shop', city: 'Bhilai', radiusKm: 30, loc: { lat: 21.1938, lng: 81.3509, acc: 20, at: new Date().toISOString() }, rating: [4.4, 11] },
  { key: 'newshop', phone: '9300000004', name: 'Gupta Spares, Tatibandh', role: 'shop', kind: 'shop', radiusKm: 10, loc: off(0.0020, -0.0700), approved: false },
  { key: 'rider', phone: '9400000001', name: 'Sandeep Rider', role: 'rider', kind: 'rider', loc: off(0.0275, 0.0380), rating: [4.9, 33], online: true, vehicleNo: 'CG04 SR 7781' },
  { key: 'rider2', phone: '9400000002', name: 'Arjun Netam', role: 'rider', kind: 'rider', loc: off(0.0050, 0.0120), rating: [4.7, 18], online: true, vehicleNo: 'CG04 AN 1290' },
  { key: 'rider3', phone: '9400000003', name: 'Pooja Dhruw', role: 'rider', kind: 'rider', loc: off(-0.0200, 0.0100), rating: [4.8, 22], online: false, vehicleNo: 'CG04 PD 5532' },
];
const RIDERS = ['rider', 'rider2', 'rider3'];
const ids = {};
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const rnd = (seed) => { const h = crypto.createHash('sha256').update(String(seed)).digest(); return h.readUInt32BE(0) / 0xffffffff; };
const part = (id) => KB.PARTS.find((x) => x.id === id);

async function people(store) {
  for (const p of PEOPLE) {
    const existing = await store.kvGet('phone:' + p.phone);
    if (existing) { ids[p.key] = existing; continue; }
    const id = await store.nextId('U');
    await store.add('users', {
      id, phone: p.phone, name: p.name, role: p.role, kind: p.kind || null, approved: p.approved !== false, online: p.online !== undefined ? p.online : p.role === 'mechanic',
      radiusKm: p.radiusKm || 15, city: p.city || (p.role === 'shop' ? 'Raipur' : undefined), skills: p.skills || [], vehicles: p.vehicles || [], isWarehouse: !!p.isWarehouse, vehicleNo: p.vehicleNo || undefined,
      loc: p.loc || null, locAt: p.loc ? new Date().toISOString() : null,
      ratingSum: p.rating ? Math.round(p.rating[0] * p.rating[1]) : 0, ratingCount: p.rating ? p.rating[1] : 0, createdAt: iso(40 * 86400000), demo: true,
    });
    await store.kvSet('phone:' + p.phone, id);
    ids[p.key] = id;
  }
}

/** Starter inventory for the shops (predefined parts), so the stock report has data from day one. */
async function inventory(store) {
  for (const [key, n] of [['warehouse', 48], ['shop', 18]]) {
    const uid = ids[key];
    if (!uid || (await store.kvGet('stock:' + uid))) continue;
    const st = {};
    KB.PARTS.slice(0, n).forEach((p) => { st[p.id] = 1 + Math.floor(rnd('inv' + p.id) * 30); });
    st[KB.PARTS[3].id] = 1; // one part runs low on purpose, so the "low" badge shows
    await store.kvSet('stock:' + uid, st);
    await store.kvSet('ledger:' + uid, [{ at: iso(3 * 86400000), code: KB.PARTS[0].id, delta: st[KB.PARTS[0].id], after: st[KB.PARTS[0].id], reason: 'count', by: uid }]);
  }
}

/** 14 days of finished work, so dashboards, ledgers and earnings look like a running business. */
async function history(store) {
  if (await store.kvGet('demo:history')) return;
  const mechs = ['mechanic', 'mech2', 'mech3', 'mech4']; const custs = ['customer', 'fleet'];
  const syms = KB.SYMPTOMS.filter((s) => s.causes[0].labour);
  for (let d = 13; d >= 0; d--) {
    const n = 3 + Math.floor(rnd('n' + d) * 6) + (13 - d) / 3;
    for (let i = 0; i < n; i++) {
      const r = rnd(d + ':' + i); const sym = syms[Math.floor(r * syms.length)]; const cause = sym.causes[0];
      const items = (cause.parts || []).map(([pid, q]) => { const pt = part(pid); return { label: pt.en, qty: q, price: pt.price }; });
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
      if (rnd('o' + jid) > 0.6) await pastOrder(store, { d, at, ck, key: jid });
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
}

/** A delivered parts order with the rider's trip, pay and (sometimes) cash collected at the door. */
async function pastOrder(store, { d, at, ck, key }) {
  const pt = KB.PARTS[Math.floor(rnd('pt' + key) * KB.PARTS.length)];
  const oid = await store.nextId('GM');
  const shopKey = rnd('w' + oid) > 0.35 ? 'warehouse' : 'shop';
  const rk = RIDERS[Math.floor(rnd('r' + oid) * RIDERS.length)];
  const from = PEOPLE.find((p) => p.key === shopKey).loc;
  const to = off(rnd('dl' + oid) * 0.05 - 0.025, rnd('dn' + oid) * 0.05 - 0.025);
  const tripKm = geo.km(from, to) || 3;
  const cash = key.startsWith('today') ? key !== 'today0' : rnd('cod' + oid) > 0.7; // some of today's cash is still with the riders
  const placed = at + 900000; const delivered = at - 7200000;
  await store.add('orders', {
    id: oid, customerId: ids[ck], mode: 'direct', partId: pt.id, part: pt.en, qty: 1, unitPrice: pt.price, total: pt.price, itemsTotal: pt.price, deliveryFee: 0,
    lines: [{ code: pt.id, partId: pt.id, name: pt.en, qty: 1, unitPrice: pt.price, total: pt.price }], status: 'delivered', shopId: ids[shopKey], ownerId: ids[shopKey],
    riderId: ids[rk], riderPay: geo.riderPay(tripKm), riderKm: tripKm, deliveryLoc: to, paidAmount: pt.price, paid: true, state: KB.ORDER_STATE,
    createdAt: iso(placed), acceptedAt: iso(placed - 300000), riderAcceptedAt: iso(placed - 2400000), pickedUpAt: iso(placed - 3600000), deliveredAt: iso(delivered),
    deliveredBy: { method: 'code', at: iso(delivered) },
    timeline: [{ s: 'placed', at: iso(placed) }, { s: 'packed', at: iso(placed - 1800000) }, { s: 'out_for_delivery', at: iso(placed - 3600000) }, { s: 'delivered', at: iso(delivered) }], demo: true,
  });
  await store.add('payments', cash
    ? { id: await store.nextId('PAY'), contextType: 'order', contextId: oid, payerId: ids[ck], amount: pt.price, method: 'cash', status: 'confirmed', recordedBy: ids[rk], recordedRole: 'rider', reconciled: d > 2, createdAt: iso(delivered + 60000), // taken at the door, just before handing over
        ...(d > 0 ? { handedOverAt: iso(Math.max(0, delivered - 4 * 3600000)), handedOverTo: ids[shopKey] } : {}), demo: true }
    : { id: await store.nextId('PAY'), contextType: 'order', contextId: oid, payerId: ids[ck], amount: pt.price, method: 'razorpay', payMethod: 'upi', status: 'captured', reconciled: d > 2, createdAt: iso(placed - 60000), demo: true });
}

/** Stores, stock, riders' recent trips, payouts, a KYC queue and orders waiting to be packed and picked up. */
async function extras(store) {
  if (await store.kvGet('seed:extras')) return;
  await store.add('stores', { id: await store.nextId('ST'), ownerId: ids.shop, name: 'Sharma Auto Parts, Telibandha', city: 'Raipur', address: 'GE Road, Telibandha', loc: off(-0.0120, 0.0300), radiusKm: 10, createdAt: iso(20 * 86400000), demo: true });
  const stock = {
    [ids.warehouse]: { clutch_plate: 14, pressure_plate: 6, clutch_cable: 25, brake_pad: 40, brake_fluid: 60, engine_oil: 48, oil_filter: 80, air_filter: 55, fuel_filter: 35, fan_belt: 22, radiator_hose: 18, adblue: 30, spark_plug: 2 },
    [ids.shop]: { clutch_cable: 6, brake_pad: 8, engine_oil: 12, oil_filter: 15, air_filter: 1, fan_belt: 3 },
  };
  for (const [sid, st] of Object.entries(stock)) {
    if (await store.kvGet('stock:' + sid)) continue; // never overwrite a store's real stock
    await store.kvSet('stock:' + sid, st);
    await store.kvSet('ledger:' + sid, Object.entries(st).map(([code, qty]) => ({ at: iso(2 * 86400000), code, delta: qty, after: qty, reason: 'count', orderId: null, by: sid })));
  }
  await store.update('users', ids.newmech, { kyc: { method: 'upload', idType: 'pan', idLast4: 'K7Q2', legalName: 'Deepak Patel', businessName: 'Patel Two-Wheeler Works', address: 'Tatibandh, Raipur', city: 'Raipur', status: 'submitted', submittedAt: iso(3 * 3600000) } });
  for (const k of ['rider2', 'rider3']) await store.update('users', ids[k], { kyc: { idType: 'driving_licence', idLast4: '5521', legalName: PEOPLE.find((p) => p.key === k).name, address: 'Raipur', status: 'verified', submittedAt: iso(25 * 86400000) } });
  await store.add('payouts', { id: await store.nextId('PO'), userId: ids.mech4, mechanicId: ids.mech4, role: 'mechanic', amount: 5000, upi: 'bilalauto@okicici', status: 'paid', reference: 'UTR 402215667801', paidAt: iso(4 * 86400000), createdAt: iso(5 * 86400000), demo: true });
  await store.update('users', ids.mech4, { payoutUpi: 'bilalauto@okicici' });
  await store.add('payouts', { id: await store.nextId('PO'), userId: ids.mech2, mechanicId: ids.mech2, role: 'mechanic', amount: 2000, upi: 'suresh.sahu@ybl', status: 'requested', createdAt: iso(2 * 3600000), demo: true });
  await store.update('users', ids.mech2, { payoutUpi: 'suresh.sahu@ybl' });
  // a few deliveries today, so the riders' earnings screens are not empty
  for (let i = 0; i < 4; i++) await pastOrder(store, { d: 0, at: (i + 1) * 5400000 + 7200000, ck: i % 2 ? 'fleet' : 'customer2', key: 'today' + i });
  const riderNotes = ['Polite and quick', 'Called before arriving', 'Parts packed well'];
  for (let i = 0; i < riderNotes.length; i++) await store.add('ratings', { id: await store.nextId('RT'), contextType: 'order', contextId: 'demo', fromUserId: ids.fleet, fromRole: 'customer', toUserId: ids[RIDERS[i]], toRole: 'rider', stars: 5, comment: riderNotes[i], createdAt: iso(i * 86400000), demo: true });
  // work in progress: one order to pack, and one packed and waiting for a rider
  const live = [
    { ck: 'fleet', partId: 'clutch_plate', qty: 1, status: 'placed', to: off(-0.0060, 0.0150) },
    { ck: 'customer', partId: 'engine_oil', qty: 2, status: 'packed', to: off(0.0040, 0.0200) },
  ];
  for (const x of live) {
    const pt = part(x.partId); const total = pt.price * x.qty; const oid = await store.nextId('GM');
    await store.add('orders', {
      id: oid, customerId: ids[x.ck], mode: 'direct', partId: pt.id, stockCode: pt.id, part: pt.en, qty: x.qty, unitPrice: pt.price, itemsTotal: total, deliveryFee: 0, total,
      lines: [{ code: pt.id, partId: pt.id, name: pt.en, qty: x.qty, unitPrice: pt.price, total }], status: x.status, shopId: ids.warehouse, ownerId: ids.warehouse,
      alloc: [{ storeId: ids.warehouse, code: pt.id, qty: x.qty, reason: 'sale' }], reserved: true, deliveryLoc: x.to, vehicle: x.ck === 'fleet' ? 'Tata 407' : 'Tata Ace',
      paidAmount: total, paid: true, state: KB.ORDER_STATE, delivery: 'today', createdAt: iso(40 * 60000), acceptedAt: iso(35 * 60000),
      timeline: [{ s: 'awaiting_store', at: iso(40 * 60000) }, { s: 'placed', at: iso(35 * 60000) }, ...(x.status === 'packed' ? [{ s: 'packed', at: iso(10 * 60000) }] : [])],
      // the packed one is being offered to riders nearby right now, as packing does in the app
      ...(x.status === 'packed' ? { riderSearch: { at: new Date().toISOString(), expiresAt: new Date(Date.now() + Number(process.env.RIDER_SEARCH_MINUTES || 5) * 60000).toISOString(), skips: [] } } : {}), demo: true,
    });
    await store.add('payments', { id: await store.nextId('PAY'), contextType: 'order', contextId: oid, payerId: ids[x.ck], amount: total, method: 'razorpay', payMethod: 'upi', status: 'captured', createdAt: iso(39 * 60000), demo: true });
    // the store reserved the stock when it accepted, as the app does
    const st = (await store.kvGet('stock:' + ids.warehouse)) || {};
    if (pt.id in st && st[pt.id] >= x.qty) {
      st[pt.id] -= x.qty; await store.kvSet('stock:' + ids.warehouse, st);
      const led = (await store.kvGet('ledger:' + ids.warehouse)) || [];
      await store.kvSet('ledger:' + ids.warehouse, [{ at: iso(35 * 60000), code: pt.id, delta: -x.qty, after: st[pt.id], reason: 'sale', orderId: oid, by: ids.warehouse }, ...led]);
    }
  }
  await store.kvSet('seed:extras', 1);
}

async function seed(store) {
  await people(store);
  await inventory(store);
  await history(store);
  await extras(store);
  log('info', 'seed data ready', { people: PEOPLE.length });
}

module.exports = { seed, PEOPLE, RIDERS, ids, RAIPUR, off, rnd };
