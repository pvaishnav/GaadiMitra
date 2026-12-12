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
  return job ? { kind: 'job', id: job.id } : order ? { kind: 'order', id: order.id } : null;
}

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
