'use strict';
/*
 * Erasing a person (DPDP Act 2023): their personal data goes. Records the law makes us keep (payments, invoices,
 * fees, refunds, payouts) stay for their amounts and dates, with the person's details taken out of them.
 * Used by "Delete my account" and by staff answering an erasure request. Every erasure is written to an audit list.
 */
const geo = require('./geo');

const now = () => new Date().toISOString();
const REMOVED = '[removed]';
const maskUpi = (v) => (v ? String(v).replace(/^[^@]*/, '****') : v);
const OPEN_ORDER = ['awaiting_store', 'quoting', 'placed', 'packed', 'out_for_delivery'];
const OPEN_JOB = ['requested', 'accepted', 'en_route', 'arrived', 'working', 'billed'];

/** Work still in progress that must finish (or be cancelled) before the person can be erased. */
async function openWork(store, u) {
  const [orders, jobs] = await Promise.all([store.list('orders', 5000), store.list('jobs', 5000)]);
  const job = jobs.find((j) => (j.customerId === u.id || j.mechanicId === u.id) && OPEN_JOB.includes(j.status));
  const order = orders.find((o) => (o.customerId === u.id || o.riderId === u.id || o.ownerId === u.id || o.shopId === u.id) && OPEN_ORDER.includes(o.status));
  if (job) return { kind: 'job', id: job.id };
  if (order) return { kind: 'order', id: order.id };
  // marketplace: orders in flight as buyer or seller, open returns, and a seller's money not yet paid out
  const mk = (await store.find('mk_orders', { buyerId: u.id }, 5000)).concat(await store.find('mk_orders', { sellerId: u.id }, 5000))
    .find((o) => MK_OPEN.includes(o.status) || o.hasTodo || (o.status === 'rto' && (!o.rtoClosed || !o.rtoRefunded)) || o.returnId || o.refundDue > 0
      || (o.sellerId === u.id && ['delivered', 'returned'].includes(o.status) && !o.payoutId && o.paid && money.settle(o).net > 0));
  if (mk) return { kind: 'market_order', id: mk.id };
  const pay = (await store.find('mk_payouts', { sellerId: u.id, status: 'pending' }, 5));
  return pay.length ? { kind: 'market_payout', id: pay[0].id } : null;
}
const MK_OPEN = ['reserving', 'pending_payment', 'placed', 'accepted', 'shipped'];
const money = require('./market/money');

async function erasePerson(store, u, { by, reason, removeDoc }) {
  const counts = { orders: 0, jobs: 0, ratings: 0, returns: 0, payouts: 0, removed: 0 };
  const touch = async (table, id, patch, key) => { await store.update(table, id, patch); counts[key] += 1; };

  for (const d of ((u.kyc && u.kyc.docs) || []).filter((x) => x.key)) { try { await removeDoc(store, d); } catch (e) { /* already gone */ } }
  for (const o of await store.list('orders', 5000)) {
    if (o.customerId === u.id) await touch('orders', o.id, { deliveryLoc: geo.approx(o.deliveryLoc), vehicle: '', riderLoc: null, buyerGstin: undefined }, 'orders');
    else if (o.riderId === u.id) await touch('orders', o.id, { riderLoc: null }, 'orders');
  }
  for (const j of await store.list('jobs', 5000)) {
    if (j.customerId === u.id) await touch('jobs', j.id, { customerLoc: geo.approx(j.customerLoc), problem: REMOVED, vehicle: '', mechanicLoc: null, trail: [] }, 'jobs');
    else if (j.mechanicId === u.id) await touch('jobs', j.id, { mechanicLoc: null, trail: [] }, 'jobs');
  }
  for (const r of await store.list('ratings', 5000)) if ((r.fromUserId === u.id || r.toUserId === u.id) && r.comment) await touch('ratings', r.id, { comment: '' }, 'ratings');
  for (const r of await store.list('returns', 5000)) if (r.customerId === u.id) await touch('returns', r.id, { note: '', vehicle: '' }, 'returns');
  for (const p of await store.list('payouts', 5000)) if ((p.userId || p.mechanicId) === u.id && p.upi) await touch('payouts', p.id, { upi: maskUpi(p.upi) }, 'payouts');
  // marketplace: addresses, cart and wishlist go; orders keep amounts and tax for the law but lose the contact details;
  // a seller's shop closes and keeps only what invoices and tax returns need (legal name, GSTIN/PAN)
  for (const a of await store.find('addresses', { userId: u.id }, 100)) { await store.remove('addresses', a.id); counts.removed += 1; }
  await store.kvDel('mkcart:' + u.id); await store.kvDel('mkwish:' + u.id);
  for (const o of await store.find('mk_orders', { buyerId: u.id }, 5000)) {
    await touch('mk_orders', o.id, { address: { name: REMOVED, phone: null, line1: REMOVED, line2: '', city: o.address.city, state: o.address.state, pin: String(o.address.pin || '').slice(0, 3) + 'XXX' }, buyerGstin: o.buyerGstin }, 'orders');
  }
  for (const r of await store.find('mk_returns', { buyerId: u.id }, 5000)) await touch('mk_returns', r.id, { note: '' }, 'returns');
  for (const r of await store.find('mk_reviews', { buyerId: u.id }, 5000)) await store.update('mk_reviews', r.id, { name: 'Buyer', text: '' });
  const seller = await store.get('sellers', u.id);
  if (seller) {
    for (const l of await store.find('listings', { sellerId: u.id }, 5000)) if (l.status !== 'deleted') await store.update('listings', l.id, { status: 'deleted' });
    await store.update('sellers', u.id, { status: 'closed', displayName: REMOVED, upi: null, bank: null, payoutTo: null, pickup: { ...seller.pickup, phone: null, line1: REMOVED, line2: '' } });
  }
  for (const p of await store.find('mk_payouts', { sellerId: u.id }, 5000)) {
    if (p.to) await touch('mk_payouts', p.id, { to: p.to.upi ? { upi: maskUpi(p.to.upi) } : { bank: p.to.bank ? { ...p.to.bank, account: 'XXXX' + String(p.to.bank.account || '').slice(-4) } : null } }, 'payouts');
  }

  // rows that exist only to contact or remind this person, or a mechanic's private notes about their customers
  const phone = u.phone ? String(u.phone).slice(-10) : null;
  for (const w of await store.list('waitlist', 5000)) if (phone && String(w.phone || '').slice(-10) === phone) { await store.remove('waitlist', w.id); counts.removed += 1; }
  for (const s of await store.list('services', 5000)) if (s.mechanicId === u.id) { await store.remove('services', s.id); counts.removed += 1; }
  for (const r of await store.list('reminders', 5000)) if (r.mechanicId === u.id || r.customerId === u.id) { await store.remove('reminders', r.id); counts.removed += 1; }
  // WhatsApp: messages we sent them, delivery receipts for their number, and when they last wrote to us
  if (phone) {
    for (const w of await store.list('wa_outbox', 5000)) if (String(w.to || '').slice(-10) === phone) { await store.remove('wa_outbox', w.id); counts.removed += 1; }
    for (const w of await store.list('wa_status', 5000)) if (String(w.to || '').slice(-10) === phone) { await store.remove('wa_status', w.id); counts.removed += 1; }
    await store.kvDel('wa:last:' + phone);
  }

  if (u.phone) await store.kvDel('phone:' + u.phone);
  await store.kvDel('devices:' + u.id);
  await store.update('users', u.id, {
    kyc: u.kyc ? { status: u.kyc.status === 'verified' ? 'verified' : 'none' } : undefined,
    name: 'Deleted user', phone: null, deleted: true, deletedAt: now(), blocked: true, online: false,
    vehicles: [], skills: [], loc: null, locAt: null, kind: null, payoutUpi: null, upi: null, waOptOut: undefined, gstin: null, city: null, address: null, vehicleNo: null, rewardLog: [],
  });
  // what was erased, by whom and why, without the personal data itself
  const audit = (await store.kvGet('audit:erasures')) || [];
  await store.kvSet('audit:erasures', [{ userId: u.id, role: u.role, by, reason: String(reason || '').slice(0, 200), at: now(), counts }, ...audit].slice(0, 2000));
  return counts;
}

module.exports = { erasePerson, openWork, maskUpi };
