'use strict';
/*
 * The multi-persona platform:
 *   customer (owner-driver, fleet manager)  - asks for a mechanic, shares live location, orders parts, pays, rates
 *   mechanic (independent, garage)          - goes online, accepts nearby jobs, shares live location, bills, records cash
 *   shop (parts shop, godown staff)         - prices catalogue orders, packs, hands to a rider
 *   rider                                   - delivers with live location, records cash on delivery
 *   admin (owner) / accountant              - approvals and roles / payments ledger and reconciliation
 *
 * Privacy rules enforced here:
 *   - A mechanic sees a customer's location only to about 1 km until accepting the job.
 *   - Phone numbers are shown only between the two people on an active job or order.
 *   - Live location is accepted only while a job or delivery is in progress.
 */
const crypto = require('crypto');
const auth = require('./auth');
const { jobsOf } = require('./store');
const geo = require('./geo');
const pay = require('./payments');
const catalogue = require('./catalogue');
const engine = require('./engine');
const pushLib = require('./push');
const wa = require('./whatsapp');
const registerGrowth = require('./growth');
const registerCredit = require('./credit');
const registerOps = require('./ops');
const registerMarket = require('./market');
const privacy = require('./privacy');
const gst = require('./gst');
const kycdocs = require('./kycdocs');
const log = require('./log');

const ACTIVE_JOB = ['requested', 'accepted', 'en_route', 'arrived', 'working', 'billed'];
const MECH_NEXT = { accepted: 'en_route', en_route: 'arrived', arrived: 'working' };
const ORDER_OPEN = ['awaiting_store', 'quoting', 'placed', 'packed', 'out_for_delivery'];

module.exports = function register(route, deps) {
  const { store, HttpError, need, str, limiter, KB } = deps;
  const now = () => new Date().toISOString();
  const AUTO_APPROVE = process.env.AUTO_APPROVE === '1';
  // Every push also gets a WhatsApp copy (lib/whatsapp.js) for users whose language/device says so.
  const basePush = pushLib.make(store);
  const push = { ...basePush, notify: (ids, kind, vars, url) => { basePush.notify(ids, kind, vars, url); wa.notify(store, ids, kind, vars).catch(() => {}); } };
  let growth = null; // set at the end of this function (lib/growth.js)
  let ops = null;    // lib/ops.js: stock, delivery fee, returns, invoices
  let market = null; // lib/market: the multi-seller marketplace

  // ---------------------------------------------------------------- helpers --
  const phoneOf = (v) => {
    const d = String(v || '').replace(/\D/g, '');
    // people type 98XXXXXXXX, 098XXXXXXXX, 9198XXXXXXXX or +91 98XXXXXXXX
    const p = d.length === 12 && d.startsWith('91') ? d.slice(2) : (d.length === 11 && d.startsWith('0') ? d.slice(1) : d);
    return /^[6-9]\d{9}$/.test(p) ? p : null;
  };
  const requireUser = (c, roles) => {
    if (!c.user) throw new HttpError(401, 'login_required');
    if (roles && !roles.includes(c.user.role) && c.user.role !== 'admin') throw new HttpError(403, 'forbidden');
    return c.user;
  };
  // the error carries how long to wait, so the screen can say "try again in 4 min" instead of a guess
  const limit = (key, n, ms) => { if (!limiter.allow(key, n, ms)) { const e = new HttpError(429, 'rate_limited'); e.extra = { retryAfter: limiter.retryIn(key, n, ms) }; throw e; } };
  const intIn = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
  const MECH_RADIUS = 10000; // a mechanic's default job-finding radius; the admin cap for manual sets is the same
  const me = (u) => ({ ...auth.publicUser(u), warehouse: !!u.isWarehouse, phone: u.phone, approved: !!u.approved, online: !!u.online, radiusKm: u.radiusKm || (u.role === 'mechanic' ? MECH_RADIUS : 10), vehicles: u.vehicles || [], loc: u.loc || null, upi: u.upi || null,
    ...(['mechanic', 'shop', 'rider'].includes(u.role) ? { kycStatus: (u.kyc && u.kyc.status) || 'none' } : {}),
    ...(u.role === 'shop' ? { gstin: u.gstin || null, state: u.state || null, city: u.city || null, address: u.address || null } : {}), ...(u.role === 'rider' ? { vehicleNo: u.vehicleNo || null } : {}) });
  const tl = (row, s, by) => [...(row.timeline || []), { s, at: now(), by: by || null }];
  const userById = (id) => (id ? store.get('users', id) : null);

  // ---------------------------------------------------------------- stores --
  // An owner (a shop user) has a main store (id = the owner's user id) and optional branches (rows in `stores`, ids ST-…).
  // Approval, warehouse status and blocking belong to the owner and apply to every branch.
  const NEARBY_KM = () => Number(process.env.NEARBY_KM || 40);
  const SOS_KM = () => Number(process.env.SOS_RADIUS_KM || 25); // an SOS reaches mechanics further away than a normal job
  const TRANSFER_PENALTY_KM = () => Number(process.env.TRANSFER_PENALTY_KM || 30);
  const ownerOf = (row) => (row ? row.ownerId || row.shopId : null);
  const asStore = (b, owner) => (owner ? {
    id: b ? b.id : owner.id, ownerId: owner.id, main: !b, name: b ? b.name : owner.name, city: b ? b.city || '' : owner.city || '', address: b ? b.address || '' : owner.address || '',
    loc: b ? b.loc || null : owner.loc || null, radiusKm: (b ? b.radiusKm : owner.radiusKm) || 10, gstin: (b ? b.gstin : owner.gstin) || null, state: (b ? b.state : owner.state) || null,
    approved: !!owner.approved, isWarehouse: !!owner.isWarehouse, blocked: !!owner.blocked || !!owner.deleted || !!(b && b.closed), ownerName: owner.name,
  } : null);
  async function storeById(id) {
    if (!id) return null;
    if (String(id).startsWith('ST')) { const b = await store.get('stores', id); return b ? asStore(b, await userById(b.ownerId)) : null; }
    const u = await userById(id); return u && u.role === 'shop' ? asStore(null, u) : (u ? { ...asStore(null, u), notShop: true } : null);
  }
  const storePub = (s, km) => (s ? { id: s.id, ownerId: s.ownerId, name: s.name, city: s.city, main: s.main, warehouse: s.isWarehouse, km: km === undefined ? undefined : km } : null);
  /** The store an owner is working in: the x-store header (or storeId), honoured only for stores this account owns. */
  async function activeStore(c, u) {
    const want = str(c.req.headers['x-store'] || c.body.storeId || c.url.searchParams.get('storeId'), 20);
    if (want && want !== u.id) { const s = await storeById(want); if (s && s.ownerId === u.id && !s.notShop) return s; if (u.role !== 'admin') throw new HttpError(403, 'not_your_store'); if (s) return s; }
    return asStore(null, u);
  }
  async function allStores() {
    const users = (await store.list('users', 5000)).filter((x) => x.role === 'shop');
    const byId = new Map(users.map((x) => [x.id, x]));
    const branches = (await store.list('stores', 5000)).map((b) => asStore(b, byId.get(b.ownerId))).filter(Boolean);
    return [...users.map((x) => asStore(null, x)), ...branches];
  }

  route('GET', '/api/shop/stores', async (c) => {
    const u = requireUser(c, ['shop']);
    const mine = (await store.list('stores', 5000)).filter((b) => b.ownerId === u.id && !b.closed).map((b) => asStore(b, u));
    return [asStore(null, u), ...mine.sort((a, b) => a.name.localeCompare(b.name))];
  });
  const branchFields = (b, isNew) => {
    const patch = {};
    if (b.name !== undefined || isNew) { const n = str(b.name, 60); need(n.length >= 2, 'name_required'); patch.name = n; }
    if (b.city !== undefined || isNew) { const n = str(b.city, 40); need(n.length >= 2, 'city_required'); patch.city = n; }
    if (b.address !== undefined) patch.address = str(b.address, 160);
    if (b.loc !== undefined || isNew) { const l = geo.loc(b.loc); need(l, 'bad_location'); patch.loc = l; }
    if (b.radiusKm !== undefined) { const r = intIn(b.radiusKm, 1, 300); need(r, 'bad_radius'); patch.radiusKm = r; }
    if (b.gstin !== undefined) { const g = str(b.gstin, 15).toUpperCase(); need(g === '' || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g), 'bad_gstin'); patch.gstin = g || null; }
    if (b.state !== undefined) { const code = gst.codeOfName(b.state); need(code, 'bad_state'); patch.state = gst.STATES[code]; }
    return patch;
  };
  route('POST', '/api/shop/stores', async (c) => {
    const u = requireUser(c, ['shop']);
    limit('branch:' + u.id, 20, 86400000);
    const count = (await store.list('stores', 5000)).filter((b) => b.ownerId === u.id && !b.closed).length;
    if (count >= 25) throw new HttpError(409, 'too_many_stores');
    const b = await store.add('stores', { id: await store.nextId('ST'), ownerId: u.id, radiusKm: 10, ...branchFields(c.body, true), createdAt: now() });
    return [201, asStore(b, u)];
  });
  route('POST', '/api/shop/stores/:id', async (c) => {
    const u = requireUser(c, ['shop']);
    const b = await store.get('stores', c.params.id);
    if (!b || (b.ownerId !== u.id && u.role !== 'admin')) throw new HttpError(404, 'not_found');
    const patch = c.body.closed === true ? { closed: true } : branchFields(c.body, false);
    return asStore(await store.update('stores', b.id, patch), await userById(b.ownerId));
  });

  async function loadCtx(type, id) {
    if (type === 'job') return { type, row: await store.get('jobs', str(id, 30)) };
    if (type === 'order') return { type, row: await store.get('orders', str(id, 30)) };
    throw new HttpError(400, 'bad_context');
  }
  const participants = (type, r) => (type === 'job'
    ? [r.customerId, r.mechanicId].filter(Boolean)
    : [r.customerId, ownerOf(r), r.riderId].filter(Boolean));
  const totalOf = (type, r) => (type === 'job' ? (r.bill ? r.bill.total : 0) : (r.total || 0));
  const DISPUTE_DAYS = () => Number(process.env.PAYMENT_DISPUTE_DAYS || 3);
  const CLOSED = { job: ['cancelled'], order: ['cancelled', 'no_store'] };
  // still to pay: the bill less what counts as paid and what is already on its way (cash a partner recorded,
  // UPI the payer says they sent). A closed job or order asks for nothing.
  const dueOf = (type, r) => (CLOSED[type] && CLOSED[type].includes(r.status) ? 0 : Math.max(0, totalOf(type, r) - (r.paidAmount || 0) - (r.pendingAmount || 0) - (r.claimedAmount || 0)));
  // before parts are handed over: the partner holds the cash they recorded; a payer's own word (direct UPI) is not enough yet
  const unpaidAtDoor = (r) => Math.max(0, totalOf('order', r) - (r.paidAmount || 0) - (r.pendingAmount || 0));
  // money paid for something that was then cancelled (or never came) goes back: staff see it as a refund owed
  const refundOwedOf = (type, r) => (CLOSED[type].includes(r.status) ? Math.max(0, (r.paidAmount || 0) + (r.pendingAmount || 0) - (r.refunded || 0)) : 0); // cash a partner recorded is with them too

  /**
   * The money on a job or order, always worked out again from its payments, so a repeat or a race cannot count twice:
   *   paid     online captures, lender payouts and confirmed offline payments;
   *   pending  cash a partner recorded: the payer confirms it, or it counts by itself once the dispute window passes;
   *   claimed  money the payer says they sent straight to the partner (direct UPI with the UTR): counts once the partner confirms.
   * A fully paid repair is finished here; a repair whose money stops counting (a dispute) goes back to "billed".
   */
  const COUNTED = ['captured', 'confirmed'];
  const isClaim = (p) => p.status === 'claimed' || (p.status === 'recorded' && !!p.recordedBy && p.recordedBy === p.payerId); // older direct-UPI entries
  async function recomputeMoney(type, id) {
    const table = type === 'job' ? 'jobs' : 'orders';
    const r = await store.get(table, id);
    if (!r) return null;
    const pays = (await store.list('payments', 5000)).filter((p) => p.contextType === type && p.contextId === id);
    for (const p of pays) {
      if (p.status === 'recorded' && !isClaim(p) && p.disputeUntil && Date.parse(p.disputeUntil) < Date.now()) Object.assign(p, await store.update('payments', p.id, { status: 'confirmed', confirmedAt: now(), autoConfirmed: true }));
    }
    const sum = (f) => pays.filter(f).reduce((a, p) => a + (p.amount || 0), 0);
    const pend = pays.filter((p) => p.status === 'recorded' && !isClaim(p));
    const paidAmount = sum((p) => COUNTED.includes(p.status));
    const total = totalOf(type, r);
    const patch = { paidAmount, pendingAmount: sum((p) => pend.includes(p)), claimedAmount: sum(isClaim), disputed: pays.some((p) => p.status === 'disputed'),
      pendingUntil: pend.map((p) => p.disputeUntil).filter(Boolean).sort()[0] || null, paid: total > 0 && paidAmount >= total };
    let completed = false;
    if (type === 'job' && r.bill) {
      if (patch.paid && r.status === 'billed') { patch.status = 'completed'; patch.timeline = [...tl(r, 'paid'), { s: 'completed', at: now() }]; patch.completedAt = now(); completed = true; }
      else if (!patch.paid && r.status === 'completed') { patch.status = 'billed'; patch.completedAt = null; patch.timeline = tl(r, patch.disputed ? 'disputed' : 'reopened'); }
    }
    const same = Object.keys(patch).every((k) => JSON.stringify(r[k] === undefined ? null : r[k]) === JSON.stringify(patch[k] === undefined ? null : patch[k]));
    const saved = same ? r : await store.update(table, id, patch);
    if (completed && growth) await growth.onCompleted(saved);
    return saved;
  }
  /** Every change to the money of one job or order runs alone: a short lock per job or order, held until the change is saved. */
  // The lease outlives the slowest work done under it (payment-provider and courier calls time out in 15 s), and only the
  // holder's own token releases it, so a late finisher never frees a lock someone else has taken since.
  async function withLock(key, fn) {
    const token = crypto.randomBytes(8).toString('hex');
    for (let i = 0; !(await store.claim('lock:' + key, 120, token)); i++) {
      if (i >= 150) throw new HttpError(409, 'busy_try_again');
      await new Promise((res) => setTimeout(res, i < 20 ? 50 : 200));
    }
    // the holder renews its lease while it works, so long courier or payment calls never let a second worker in
    const renew = setInterval(() => {
      store.extendIf('lock:' + key, token, 120).then((held) => { if (!held) log('error', 'lock lost while held', { key }); }).catch((e) => log('warn', 'lock renewal failed', { key, err: e.message }));
    }, 40000);
    if (renew.unref) renew.unref();
    try { return await fn(); } finally { clearInterval(renew); await store.releaseIf('lock:' + key, token); }
  }
  const moneyKey = (type, id) => `money:${type}:${id}`;
  /** For the lender module and the routes: the money is recomputed from the payments (any amount passed is ignored). */
  async function applyPayment(type, id) { return withLock(moneyKey(type, id), () => recomputeMoney(type, id)); }
  /** A partner's cash entry nobody disputed in time counts by itself: settle it when the job or order is next read. */
  const settleDue = async (type, r) => (r && r.pendingAmount > 0 && r.pendingUntil && Date.parse(r.pendingUntil) < Date.now() ? (await applyPayment(type, r.id)) || r : r);

  // ------------------------------------------------------------ sign in ----
  // sign-in codes per IP in 10 min (OTP_IP_LIMIT); read on each request so tests can set it
  const otpIpLimit = () => Number(process.env.OTP_IP_LIMIT || 60);
  route('POST', '/api/auth/otp', async (c) => {
    const phone = phoneOf(c.body.phone);
    need(phone, 'bad_phone');
    // per IP only a high ceiling: on Indian mobile networks many phones share one address (CGNAT), and a stranded
    // driver must not be locked out by strangers; the per-number limit below is the real guard
    limit('otp-ip:' + c.ip, otpIpLimit(), 600000);
    limit('otp-phone:' + phone, 5, 600000);
    let r;
    try { r = await auth.startOtp(store, phone, { via: c.body.via === 'sms' ? 'sms' : undefined, lang: c.body.lang === 'hi' ? 'hi' : 'en', local: auth.isLocalRequest(c.req) }); } catch (e) { throw new HttpError(e.status || 502, e.message === 'sms_not_configured' ? 'sms_not_configured' : 'sms_failed'); }
    return { ...r, existing: !!(await store.kvGet('phone:' + phone)) };
  });

  route('POST', '/api/auth/verify', async (c) => {
    const phone = phoneOf(c.body.phone);
    need(phone, 'bad_phone');
    limit('verify-ip:' + c.ip, otpIpLimit() * 2, 600000);
    const forced = auth.configuredRole(phone);
    const uid = await store.kvGet('phone:' + phone);
    const existing = uid ? await store.get('users', uid) : null; // the index can outlive its row: judge by the row
    // A new person's name and role are checked before the code is used up, so a typo there never costs them their code.
    // a name must have a letter in it ("000000" is not a name); a stranded driver may skip it and fill it in later
    const typed = str(c.body.name, 60);
    const newRole = forced || (auth.SELF_SERVE_ROLES.includes(c.body.role) ? c.body.role : null);
    const newName = typed || (newRole === 'customer' ? `Driver ${phone.slice(-4)}` : '');
    const nameOk = newName.length >= 2 && /\p{L}/u.test(newName);
    const formOk = !!existing || (nameOk && !!newRole);
    const codeOk = await auth.checkOtp(store, phone, c.body.code, !formOk);
    if (!codeOk) {
      // only WRONG codes count here, so junk requests from many IPs cannot lock the owner out of a correct code
      limit('verify-phone:' + phone, 15, 600000);
      throw new HttpError(401, (await auth.codeTriesLeft(store, phone)) > 0 ? 'bad_code' : 'code_expired');
    }
    if (!formOk) { need(nameOk, 'name_required'); need(newRole, 'role_required'); }
    let u = existing;
    if (!u) {
      const name = newName; const role = newRole;
      u = await store.add('users', {
        id: await store.nextId('U'), phone, name, role, kind: str(c.body.kind, 20) || null,
        // mechanics, shops and riders are checked by the admin before they get work (unless AUTO_APPROVE=1)
        approved: role === 'customer' || role === 'admin' || role === 'accountant' || AUTO_APPROVE,
        online: false, radiusKm: newRole === 'mechanic' ? MECH_RADIUS : 10, skills: [], vehicles: [], ratingSum: 0, ratingCount: 0, createdAt: now(), phoneVerified: true,
      });
      await store.kvSet('phone:' + phone, u.id);
      const referrer = c.body.ref && growth ? await growth.userByCode(c.body.ref) : null;
      if (referrer && referrer.id !== u.id) u = await store.update('users', u.id, { referredBy: referrer.id });
      u = growth ? await growth.ensureRefCode(u) : u;
    } else if (forced && u.role !== forced) {
      u = await store.update('users', u.id, { role: forced, approved: true });
    }
    if (u.blocked) throw new HttpError(403, 'blocked');
    if (!u.phoneVerified) u = await store.update('users', u.id, { phoneVerified: true }); // a pre-registered customer proved the number
    c.setCookie(auth.sessionCookie(u.id, c.secure));
    return { user: me(u) };
  });

  route('POST', '/api/auth/logout', async (c) => {
    if (c.user && c.body.deviceToken) await push.unregister(c.user.id, str(c.body.deviceToken, 300));
    c.setCookie(auth.clearCookie(c.secure)); return { ok: true };
  });

  // The Android / iOS app registers its push token after sign-in.
  route('POST', '/api/devices', async (c) => {
    const u = requireUser(c);
    limit('device:' + u.id, 20, 3600000);
    const token = str(c.body.token, 300);
    need(token.length > 20, 'bad_token');
    need(['android', 'ios'].includes(c.body.platform), 'bad_platform');
    await push.register(u.id, token, c.body.platform, c.body.lang);
    return { ok: true, push: pushLib.enabled() };
  });

  // ?soft=1: the app's start-up check. Signed out is an answer there, not an error (no red 401 on every page load).
  route('GET', '/api/me', async (c) => (!c.user && c.url.searchParams.get('soft') === '1' ? { signedOut: true } : me(requireUser(c))));

  route('POST', '/api/me', async (c) => {
    const u = requireUser(c);
    const patch = {};
    if (c.body.name !== undefined) { const n = str(c.body.name, 60); need(n.length >= 2, 'name_required'); patch.name = n; }
    if (Array.isArray(c.body.vehicles)) patch.vehicles = c.body.vehicles.slice(0, 50).map((v) => {
      const year = intIn(v && v.year, 1980, 2100);
      const fuelRaw = str(v && v.fuel, 12).toLowerCase();
      const fuel = ['petrol', 'diesel', 'cng', 'electric', 'hybrid', 'lpg'].includes(fuelRaw) ? fuelRaw : '';
      return { reg: str(v && v.reg, 15).toUpperCase(), model: str(v && v.model, 40), year: year || null, fuel: fuel || null };
    }).filter((v) => v.model || v.reg);
    if (Array.isArray(c.body.skills)) patch.skills = c.body.skills.slice(0, 12).map((s) => str(s, 30)).filter(Boolean);
    if (c.body.radiusKm !== undefined) { const r = intIn(c.body.radiusKm, 1, u.role === 'shop' ? 300 : 10000); need(r, 'bad_radius'); patch.radiusKm = r; }
    if (c.body.kind !== undefined) patch.kind = str(c.body.kind, 20) || null;
    if (c.body.gstin !== undefined) { const g = str(c.body.gstin, 15).toUpperCase(); need(g === '' || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g), 'bad_gstin'); patch.gstin = g || null; }
    if (c.body.upi !== undefined) { const p = str(c.body.upi, 80).toLowerCase(); need(p === '' || /^[a-z0-9._-]{2,}@[a-z][a-z0-9]{1,}$/.test(p), 'bad_upi'); patch.upi = p || null; }
    if (c.body.state !== undefined && u.role === 'shop') { const code = gst.codeOfName(c.body.state); need(code, 'bad_state'); patch.state = gst.STATES[code]; }
    // the owner's main store: address and city (branches keep theirs on the store row)
    if (c.body.address !== undefined && u.role === 'shop') patch.address = str(c.body.address, 160) || null;
    if (c.body.city !== undefined && u.role === 'shop') { const n = str(c.body.city, 40); need(n === '' || n.length >= 2, 'city_required'); patch.city = n || null; }
    // the rider's vehicle number, shown to the store at the counter (e.g. "CG04 SR 7781")
    if (c.body.vehicleNo !== undefined && u.role === 'rider') {
      const v = str(c.body.vehicleNo, 16).toUpperCase().replace(/\s+/g, ' '); const flat = v.replace(/[\s-]/g, '');
      need(v === '' || (/^[A-Z0-9]{6,11}$/.test(flat) && /\d/.test(flat) && /[A-Z]/.test(flat)), 'bad_vehicle_no'); patch.vehicleNo = v || null;
    }
    if (c.body.loc !== undefined && ['shop', 'mechanic', 'customer'].includes(u.role)) { const l = geo.loc(c.body.loc); need(l, 'bad_location'); patch.loc = l; patch.locAt = l.at; }
    return me(await store.update('users', u.id, patch));
  });

  // Delete my account (required by the App Store and Play Store). Personal details are removed;
  // payment and job records stay, without the name or number, because accounts and tax need them.
  route('POST', '/api/me/delete', async (c) => {
    const u = requireUser(c);
    need(c.body.confirm === 'DELETE', 'confirm_required');
    if (['admin', 'accountant'].includes(u.role)) throw new HttpError(409, 'change_role_first'); // like staff erase: the role goes first, so the books keep an owner
    const busy = await privacy.openWork(store, u);
    if (busy) throw new HttpError(409, busy.kind === 'job' ? 'active_job' : 'active_order');
    await privacy.erasePerson(store, u, { by: u.id, reason: 'self-service deletion', removeDoc: kycdocs.remove });
    c.setCookie(auth.clearCookie(c.secure));
    return { deleted: true };
  });

  // Staff answer an erasure request made outside the app (a call, an email), with the reason recorded.
  route('POST', '/api/admin/users/:id/erase', async (c) => {
    const a = requireUser(c, ['admin']);
    const x = await userById(c.params.id);
    if (!x || x.deleted) throw new HttpError(404, 'not_found');
    if (['admin', 'accountant'].includes(x.role)) throw new HttpError(409, 'change_role_first');
    const reason = str(c.body.reason, 200); need(reason, 'reason_required');
    const busy = await privacy.openWork(store, x);
    if (busy) throw Object.assign(new HttpError(409, busy.kind === 'job' ? 'active_job' : 'active_order'), { extra: busy });
    return { erased: true, counts: await privacy.erasePerson(store, x, { by: a.id, reason, removeDoc: kycdocs.remove }) };
  });
  route('GET', '/api/admin/erasures', async (c) => {
    requireUser(c, ['admin']);
    return (await store.kvGet('audit:erasures')) || [];
  });

  route('GET', '/api/users/:id', async (c) => {
    requireUser(c);
    const u = await userById(c.params.id);
    if (!u) throw new HttpError(404, 'not_found');
    const ratings = (await store.list('ratings', 500)).filter((r) => r.toUserId === u.id && !r.hidden && r.comment).slice(0, 10)
      .map((r) => ({ stars: r.stars, comment: r.comment, fromRole: r.fromRole, at: r.createdAt }));
    return { ...auth.publicUser(u), recent: ratings };
  });

  // ------------------------------------------------------------ mechanics ----
  route('POST', '/api/mechanic/status', async (c) => {
    const u = requireUser(c, ['mechanic']);
    const l = geo.loc(c.body);
    const online = !!c.body.online;
    need(!online || l || u.loc, 'location_required');
    if (online && !u.approved) throw new HttpError(403, 'not_approved');
    return me(await store.update('users', u.id, { online, loc: l || u.loc, locAt: l ? now() : u.locAt }));
  });

  async function onlineMechanics(near) {
    // Availability is the mechanic's own online toggle; a stale beacon no longer hides them,
    // so the directory's "Online now" and dispatch agree. The beacon only refreshes position.
    return (await store.list('users', 5000))
      .filter((u) => u.role === 'mechanic' && u.online && u.approved && !u.blocked && u.loc)
      .map((u) => ({ u, km: geo.km(near, u.loc) }))
      .filter((x) => x.km != null && x.km <= (x.u.radiusKm || MECH_RADIUS))
      .sort((a, b) => a.km - b.km);
  }

  // A request that waits: online mechanics further away (up to SOS_KM, past their own radius) and, after
  // WAIT_HELP_MS, the nearest mechanic or garage the customer may phone directly.
  const WAIT_HELP_MS = 3 * 60000;
  /** A number plate as a key: letters and digits only, upper case ("CG04 RL 1187" = "cg04rl1187"). */
  const regKey = (r) => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15) || null;
  async function mechanicsAround(near, exceptId) {
    const fresh = Date.now() - 30 * 60000;
    return (await store.list('users', 5000))
      .filter((x) => x.role === 'mechanic' && x.approved && !x.blocked && !x.deleted && x.loc && x.id !== exceptId)
      .map((x) => ({ u: x, km: near ? geo.km(near, x.loc) : null, live: !!x.online && Date.parse(x.locAt || 0) > fresh }))
      .filter((y) => !near || (y.km != null && y.km <= SOS_KM()))
      .sort((a, b) => (a.km || 0) - (b.km || 0));
  }
  // mechanics see an open request for JOB_WINDOW_MS; after that it ends for the customer too, so it cannot block a new one
  const JOB_WINDOW_MS = 3 * 3600000;
  async function expireJob(j) {
    if (!j || j.status !== 'requested' || Date.now() - Date.parse(j.createdAt) <= JOB_WINDOW_MS) return j;
    await store.kvDel('jobaccept:' + j.id);
    return store.update('jobs', j.id, { status: 'cancelled', cancelReason: 'expired', timeline: [...(j.timeline || []), { s: 'cancelled', at: now() }] });
  }
  async function nearestHelp(j) {
    // A mechanic's own number is shared only once he accepts a job (README, privacy tests). Giving the nearest one to a
    // driver nobody answered is the owner's choice: SHARE_NEAREST_PHONE=1. Otherwise the driver gets the support line.
    if (process.env.SHARE_NEAREST_PHONE !== '1') return null;
    const best = (await mechanicsAround(j.customerLoc, j.customerId)).filter((y) => y.u.phone)
      .sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || a.km - b.km)[0];
    return best ? { name: best.u.name, phone: best.u.phone, km: best.km == null ? null : Math.round(best.km * 10) / 10, online: best.live } : null;
  }

  route('GET', '/api/mechanics/nearby', async (c) => {
    const u = requireUser(c);
    const l = geo.loc({ lat: c.url.searchParams.get('lat'), lng: c.url.searchParams.get('lng') });
    need(l, 'location_required');
    const list = (await onlineMechanics(l)).filter((x) => x.u.id !== u.id); // a mechanic calling for help is not his own helper
    return { count: list.length, mechanics: list.slice(0, 8).map((x) => ({ ...auth.publicUser(x.u), km: x.km, eta: geo.etaMinutes(x.km), approx: geo.approx(x.u.loc) })) };
  });

  // Garage search: approved garages (mechanics) and parts shops with a location, nearest first.
  // This is a directory browse, so online status does not matter; a mechanic's position stays
  // coarse (~1 km, same as the job flow) while a shop's is a storefront address and exact.
  // Open without signing in: a stranded driver may need a garage's address before anything else (no phone numbers here).
  route('GET', '/api/garages/nearby', async (c) => {
    limit('garages-ip:' + c.ip, 60, 600000);
    const l = geo.loc({ lat: c.url.searchParams.get('lat'), lng: c.url.searchParams.get('lng') });
    need(l, 'location_required');
    const maxKm = Math.min(50, Math.max(1, Number(c.url.searchParams.get('radius')) || 15));
    const list = (await store.list('users', 5000))
      .filter((u) => (u.role === 'mechanic' || u.role === 'shop') && u.approved && !u.blocked && !u.deleted && u.loc)
      .map((u) => ({ u, km: geo.km(l, u.loc) }))
      .filter((x) => x.km != null && x.km <= maxKm)
      .sort((a, b) => a.km - b.km)
      .slice(0, 20);
    return {
      count: list.length,
      garages: list.map(({ u, km }) => ({
        ...auth.publicUser(u),
        type: u.role === 'shop' ? 'shop' : 'garage',
        online: u.role === 'mechanic' ? !!u.online : undefined,
        km: Math.round(km * 10) / 10,
        eta: geo.etaMinutes(km),
        address: u.role === 'shop' ? (u.address || '') : undefined,
        loc: u.role === 'shop' ? { lat: u.loc.lat, lng: u.loc.lng } : geo.approx(u.loc),
      })),
    };
  });

  // ----------------------------------------------------------------- jobs ----
  /** A problem that is only a known label (a symptom, a symptom chip, the default "vehicle stopped") is shown in the
   *  reader's language; words the person typed stay as typed. */
  const FIXED_PROBLEMS = [{ hi: 'गाड़ी रुकी है', en: 'Vehicle stopped' }];
  const problemI18n = (j) => {
    const p = String(j.problem || '').trim();
    const s = j.symptomId && KB.SYMPTOMS.find((x) => x.id === j.symptomId);
    if (s && (p === s.hi || p === s.en)) return { hi: s.hi, en: s.en };
    const c = KB.SYMPTOM_CHIPS.find((x) => p === x.hi || p === x.en);
    if (c) return { hi: c.hi, en: c.en };
    const f = FIXED_PROBLEMS.find((x) => p === x.hi || p === x.en || p === `${x.hi} / ${x.en}`);
    return f ? { hi: f.hi, en: f.en } : null;
  };
  /** What the person asking may see of a job. */
  async function jobView(j, u) {
    const isCustomer = u.id === j.customerId;
    const isMech = j.mechanicId && u.id === j.mechanicId;
    const staff = u.role === 'admin' || u.role === 'accountant';
    const pending = j.status === 'requested' && u.role === 'mechanic' && u.approved && !isMech;
    if (!isCustomer && !isMech && !staff && !pending) throw new HttpError(403, 'forbidden');
    const [cust, mech] = await Promise.all([userById(j.customerId), userById(j.mechanicId)]);
    const live = ACTIVE_JOB.includes(j.status);
    const dist = geo.km(j.customerLoc, j.mechanicLoc || (mech && mech.loc));
    const ratedKeys = await Promise.all(participants('job', j).filter((p) => p !== u.id).map(async (p) => ((await store.kvGet(`rated:job:${j.id}:${u.id}:${p}`)) ? p : null)));
    return {
      id: j.id, status: j.status, problem: j.problem, problemI18n: problemI18n(j), vehicle: j.vehicle, light: j.light, estimate: j.estimate, symptomId: j.symptomId,
      createdAt: j.createdAt, timeline: j.timeline, bill: j.bill || null, paidAmount: j.paidAmount || 0, due: dueOf('job', j), paid: !!j.paid,
      // money on its way: cash the mechanic recorded (the customer confirms it), UPI the customer says they sent (the mechanic confirms it)
      pendingAmount: j.pendingAmount || 0, claimedAmount: j.claimedAmount || 0, refundOwed: refundOwedOf('job', j), refunded: j.refunded || 0, writeOff: staff || isMech ? (j.writeOff || null) : undefined,
      payState: j.status === 'cancelled' ? 'closed' : !j.bill ? 'none' : j.disputed ? 'disputed' : j.paid ? 'paid' : j.pendingAmount > 0 ? 'confirming' : j.claimedAmount > 0 ? 'claimed' : 'due',
      customer: cust ? { ...auth.publicUser(cust), phone: (isMech && live) || staff ? cust.phone : undefined } : null,
      mechanic: mech ? { ...auth.publicUser(mech), phone: (isCustomer && live) || staff ? mech.phone : undefined } : null,
      // exact location only for the two people on the job while it is live (and staff); about 1 km for mechanics deciding
      // and for the mechanic once it is over; the mechanic's own position and the route only while it is live
      customerLoc: isCustomer || staff || (isMech && live) ? j.customerLoc : j.locApprox ? null : geo.approx(j.customerLoc),
      mechanicLoc: staff || ((isCustomer || isMech) && live) ? (j.mechanicLoc || null) : null,
      trail: staff || (isCustomer && live) ? (j.trail || []).slice(-30) : undefined,
      km: j.locApprox ? null : dist, eta: live && j.mechanicId && !j.locApprox ? geo.etaMinutes(dist) : null,
      directions: isMech && live ? (j.locApprox && j.landmark ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(j.landmark) : geo.directionsUrl(j.customerLoc)) : null,
      // no GPS: the place the driver described (seen by the mechanics who are asked, like the rough area), and no distance
      locApprox: !!j.locApprox, landmark: j.landmark || null, vehicleReg: isCustomer || isMech || staff ? (j.vehicleReg || null) : undefined,
      you: isCustomer ? 'customer' : isMech ? 'mechanic' : staff ? 'staff' : 'candidate',
      rated: ratedKeys.filter(Boolean),
      online: pay.enabled(),
      direct: !!j.direct, warrantyUntil: j.warrantyUntil || null, sos: !!j.sos,
      // how the customer can pay this bill by UPI: the mechanic's own ID, pre-filled with the due
      payUpi: isCustomer && j.status === 'billed' && dueOf('job', j) > 0 && mech && mech.upi ? { upi: mech.upi, name: mech.name, amount: dueOf('job', j) } : null,
      fee: isMech || staff ? (j.fee || null) : undefined, // the platform fee is shown to the mechanic, not the customer
      // a waiting customer sees how far the request went; after a long wait, whom to phone
      reach: isCustomer ? (j.reach || null) : undefined, wide: !!j.wide,
      expired: j.status === 'cancelled' && j.cancelReason === 'expired', disputed: !!j.disputed, cancelledByStaff: j.status === 'cancelled' && String(j.cancelReason || '').startsWith('admin:'),
      cancelledBy: j.status === 'cancelled' ? ((j.timeline || []).slice(-1)[0] || {}).by || null : undefined,
      issue: j.issue && (isCustomer || isMech || staff) ? { reason: j.issue.reason, at: j.issue.at, stage: j.issue.stage, closed: !!j.issue.closed, note: j.issue.note || null } : null,
      nearest: isCustomer && ((j.status === 'requested' && Date.now() - Date.parse(j.createdAt) >= WAIT_HELP_MS) || (j.status === 'cancelled' && j.cancelReason === 'expired')) ? await nearestHelp(j) : undefined,
      // the mechanic's bill starts from the likely cause's parts and labour
      billHint: isMech && ['arrived', 'working'].includes(j.status) && !j.bill ? engine.billHint(j) : undefined,
    };
  }

  route('POST', '/api/jobs', async (c) => {
    const u = requireUser(c, ['customer', 'mechanic', 'shop']);
    limit('newjob:' + u.id, 6, 3600000);
    // No GPS (permission denied, no fix): the request still goes out when the driver says where they are. The point sent is
    // then the last known one (or none), flagged approximate: mechanics see the landmark and no distance.
    const landmark = str(c.body.landmark, 120);
    const sent = geo.loc(c.body.loc);
    const approxLoc = !sent || c.body.approx === true;
    if (!sent) { need(landmark, 'location_required'); need(landmark.length >= 3, 'landmark_required'); }
    const l = sent || (landmark ? (u.loc ? geo.loc(u.loc) : null) : null);
    const problem = str(c.body.problem, 300);
    need(problem, 'problem_required');
    // which registered vehicle (by its plate): a fleet may have one open request per vehicle, a driver one in all
    const vehicleReg = regKey(c.body.vehicleReg) && (u.vehicles || []).some((v) => regKey(v.reg) === regKey(c.body.vehicleReg)) ? regKey(c.body.vehicleReg) : null;
    // only a request being dispatched or worked on counts: a visit that is billed and waiting for payment does not block a new breakdown
    const busy = (j) => ACTIVE_JOB.includes(j.status) && j.status !== 'billed';
    const open = (await Promise.all((await store.list('jobs', 500)).filter((j) => j.customerId === u.id && busy(j)).map(expireJob))).filter(busy);
    const mine = u.kind === 'fleet' ? open.find((j) => (j.vehicleReg || null) === vehicleReg) : open[0];
    if (mine) throw Object.assign(new HttpError(409, 'active_job_exists'), { extra: { jobId: mine.id, vehicleReg: mine.vehicleReg || null } });
    const est = c.body.estimate && intIn(c.body.estimate.min, 0, 500000) != null && intIn(c.body.estimate.max, 0, 500000) != null
      ? { min: c.body.estimate.min, max: c.body.estimate.max } : null;
    const j = await store.add('jobs', {
      id: await store.nextId('JB'), customerId: u.id, problem, vehicle: str(c.body.vehicle, 60), sos: c.body.sos === true,
      symptomId: KB.SYMPTOMS.some((s) => s.id === c.body.symptomId) ? c.body.symptomId : null,
      light: ['red', 'amber', 'green'].includes(c.body.light) ? c.body.light : null, estimate: est,
      status: 'requested', customerLoc: l, paidAmount: 0, createdAt: now(), timeline: [{ s: 'requested', at: now() }], vehicleReg,
      ...(approxLoc ? { locApprox: true, landmark: landmark || null, state: KB.STATES.includes(c.body.state) ? c.body.state : null } : (landmark ? { landmark } : {})),
      ...(c.body.source === 'agent' ? { source: 'agent' } : {}), // started from the AI chat's button
    });
    await store.kvPush('jobs-of:' + u.id, j.id);
    // no precise point: every on-duty mechanic in the service area is asked (distance unknown), not those within a radius
    const near = approxLoc ? (await mechanicsAround(null, u.id)).filter((y) => y.live).slice(0, 25).map((y) => ({ u: y.u, km: null }))
      : (await onlineMechanics(l)).filter((x) => x.u.id !== u.id).slice(0, 10);
    near.forEach((x) => push.notify(x.u.id, 'newJob', { km: x.km, problem: problem.slice(0, 80) }, '#/job/' + j.id));
    let reach = { n: near.length, km: approxLoc ? null : near.length ? Math.max(1, Math.ceil(near[near.length - 1].km)) : 0 };
    let notified = near.map((x) => x.u.id);
    if (j.sos && !approxLoc) {
      // emergency: reach every online mechanic within SOS_KM, whatever their own radius is
      const wide = (await store.list('users', 5000))
        .filter((x) => x.role === 'mechanic' && x.online && x.approved && !x.blocked && x.loc && x.id !== u.id)
        .map((x) => ({ x, km: geo.km(l, x.loc) }))
        .filter((y) => y.km != null && y.km <= SOS_KM())
        .sort((a, b) => a.km - b.km).slice(0, 25);
      wide.forEach((y) => push.notify(y.x.id, 'sos', { km: Math.round(y.km), problem: problem.slice(0, 80) }, '#/job/' + j.id));
      notified = [...new Set([...notified, ...wide.map((y) => y.x.id)])];
      reach = { n: notified.length, km: SOS_KM() };
    }
    if (deps.onJob) deps.onJob(j);
    return [201, await jobView(await store.update('jobs', j.id, { reach, notified }), u)];
  });

  // Nobody took the request: the customer sends it once more, to online mechanics up to SOS_KM away.
  route('POST', '/api/jobs/:id/widen', async (c) => {
    const u = requireUser(c);
    const j = await expireJob(await store.get('jobs', c.params.id));
    if (!j || j.customerId !== u.id) throw new HttpError(404, 'not_found');
    if (j.status !== 'requested') throw new HttpError(409, j.cancelReason === 'expired' ? 'job_expired' : 'bad_transition');
    if (j.wide || j.sos) return jobView(j, u);
    // only online mechanics not asked before; the count is everyone this request has now reached, each once
    const before = new Set(j.notified || []);
    const fresh = (await mechanicsAround(j.customerLoc, u.id)).filter((y) => y.live && !before.has(y.u.id)).slice(0, 25);
    fresh.forEach((y) => push.notify(y.u.id, 'newJob', { km: y.km, problem: String(j.problem).slice(0, 80) }, '#/job/' + j.id));
    const notified = [...before, ...fresh.map((y) => y.u.id)];
    return jobView(await store.update('jobs', j.id, { wide: true, wideAt: now(), notified, reach: { n: notified.length, km: SOS_KM() } }), u);
  });

  route('GET', '/api/jobs/mine', async (c) => {
    const u = requireUser(c);
    const rows = await jobsOf(store, u.id, 30);
    return Promise.all(rows.map(async (j) => jobView(await settleDue('job', await expireJob(j)), u)));
  });

  route('GET', '/api/jobs/nearby', async (c) => {
    const u = requireUser(c, ['mechanic']);
    if (!u.approved) throw new HttpError(403, 'not_approved');
    const q = c.url.searchParams;
    const here = (q.has('lat') && q.has('lng') && geo.loc({ lat: q.get('lat'), lng: q.get('lng') })) || u.loc;
    need(here, 'location_required');
    const since = Date.now() - 3 * 3600000;
    return (await store.list('jobs', 1000))
      .filter((j) => j.status === 'requested' && Date.parse(j.createdAt) > since && j.customerId !== u.id)
      .map((j) => ({ j, km: j.locApprox ? null : geo.km(here, j.customerLoc) }))
      .filter((x) => x.j.locApprox || (x.km != null && x.km <= (x.j.sos || x.j.wide ? SOS_KM() : (u.radiusKm || MECH_RADIUS))))
      // SOS jobs come first, then the nearest job; requests without GPS (distance unknown) after the ones with a distance
      .sort((a, b) => (b.j.sos ? 1 : 0) - (a.j.sos ? 1 : 0) || (a.km == null) - (b.km == null) || a.km - b.km).slice(0, 20)
      .map(({ j, km }) => ({ id: j.id, problem: j.problem, problemI18n: problemI18n(j), vehicle: j.vehicle, light: j.light, estimate: j.estimate, sos: !!j.sos, km, eta: km == null ? null : geo.etaMinutes(km), approx: j.locApprox ? null : geo.approx(j.customerLoc), locApprox: !!j.locApprox, landmark: j.landmark || null, createdAt: j.createdAt }));
  });

  // On-duty beacon: a mechanic pings this while driving around so their location stays fresh and
  // they immediately learn how many open jobs wait for them. One ping per 30 s is enough.
  route('POST', '/api/mechanic/beacon', async (c) => {
    const u = requireUser(c, ['mechanic']);
    limit('beacon:' + u.id, 240, 3600000);
    const l = geo.loc(c.body);
    need(l, 'location_required');
    await store.update('users', u.id, { loc: l, locAt: l.at });
    const since = Date.now() - 3 * 3600000;
    const open = (await store.list('jobs', 1000)).filter((j) => j.status === 'requested' && j.customerId !== u.id && Date.parse(j.createdAt) > since
      && (j.locApprox || (geo.km(l, j.customerLoc) != null && geo.km(l, j.customerLoc) <= (j.sos || j.wide ? SOS_KM() : (u.radiusKm || MECH_RADIUS))))).length;
    return { ok: true, online: !!u.online, approved: !!u.approved, openJobs: open };
  });

  // ------------------------------------------------- service book & fleet ----
  // The digital service book: completed jobs, delivered part orders and mechanic service logs,
  // matched against the customer's saved vehicles by reg number or model words.
  const vwords = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  /** A mechanic's reminder carries only the owner's name and vehicle: it is this driver's when both match (and they have not cleared it). */
  const legacyReminderOf = (u, r) => !r.customerId && !(r.doneBy || []).includes(u.id) && String(r.owner || '').toLowerCase() === String(u.name || '').toLowerCase()
    && (u.vehicles || []).some((v) => vmatch(v, r.vehicle));
  const vmatch = (v, veh) => {
    const s = String(veh || '').toLowerCase();
    if (v.reg && s.includes(String(v.reg).toLowerCase())) return true;
    const mw = vwords(v.model);
    return mw.length > 0 && mw.every((w) => s.includes(w));
  };

  async function vehicleBook(u) {
    const [jobs, orders, services, reminders] = await Promise.all([
      store.list('jobs', 1000), store.list('orders', 1000), store.list('services', 1000), store.list('reminders', 1000),
    ]);
    const entries = [];
    for (const j of jobs) {
      if (j.customerId !== u.id || j.status !== 'completed') continue;
      entries.push({ at: j.completedAt || j.createdAt, kind: 'repair', title: j.problem, titleI18n: problemI18n(j), amount: j.bill ? j.bill.total : (j.paidAmount || 0), vehicle: j.vehicle || null, jobId: j.id });
    }
    for (const o of orders) {
      if (o.customerId !== u.id || o.status !== 'delivered') continue;
      const lines = o.lines || [];
      const partName = (l, lang) => { const k = l.partId && KB.PARTS.find((p) => p.id === l.partId); return k ? k[lang] : l.name; }; // stocked parts in the reader's language
      const named = (lang) => lines.slice(0, 4).map((l) => `${partName(l, lang)} ×${l.qty}`).join(', ');
      entries.push({ at: o.deliveredAt || o.createdAt, kind: 'part', title: named('en') || 'Parts', titleI18n: lines.length ? { hi: named('hi'), en: named('en') } : null,
        amount: o.total || 0, vehicle: o.vehicle || null, orderId: o.id }); // the vehicle the parts were ordered for: its card counts them
    }
    const owner = String(u.name || '').toLowerCase();
    for (const s of services) {
      // a mechanic's service log names the owner only: it is this driver's when a registered vehicle matches too
      if (String(s.owner || '').toLowerCase() !== owner || !(u.vehicles || []).some((v) => vmatch(v, s.vehicle))) continue;
      entries.push({ at: s.createdAt, kind: 'repair', title: s.work || 'Service', titleI18n: s.workI18n || null, amount: s.amount || 0, vehicle: s.vehicle || null, serviceId: s.id });
    }
    entries.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const vehicles = (u.vehicles || []).map((v) => {
      const own = entries.filter((e) => e.vehicle && vmatch(v, e.vehicle));
      const repairs = own.filter((e) => e.kind === 'repair');
      return { reg: v.reg || '', model: v.model || '', spend: own.reduce((s, e) => s + (e.amount || 0), 0),
        services: repairs.length, lastAt: own[0] ? own[0].at : null, history: own.slice(0, 20) };
    });
    const parts = entries.filter((e) => e.kind === 'part');
    const month = new Date().toISOString().slice(0, 7);
    const today = new Date().toISOString().slice(0, 10);
    const longAgo = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
    // a mechanic's old reminder carries only the owner's name: show it only when one of this driver's vehicles matches too
    const legacyMine = (r) => legacyReminderOf(u, r);
    const upNext = reminders
      .filter((r) => (r.customerId === u.id || legacyMine(r)) && String(r.due) >= (r.customerId === u.id ? '0000' : longAgo)) // overdue ones stay until cleared
      .map((r) => ({ ...r, overdue: String(r.due) < today }))
      .sort((a, b) => String(a.due).localeCompare(String(b.due))).slice(0, 10);
    return { entries, vehicles, upNext,
      totals: { repairs: entries.filter((e) => e.kind === 'repair').length, parts: parts.length,
        spend: entries.reduce((s, e) => s + (e.amount || 0), 0),
        thisMonth: entries.filter((e) => String(e.at).slice(0, 7) === month).reduce((s, e) => s + (e.amount || 0), 0),
        lastServiceAt: (entries.find((e) => e.kind === 'repair') || {}).at || null } };
  }

  route('GET', '/api/garage', async (c) => {
    const u = requireUser(c);
    const b = await vehicleBook(u);
    return { vehicles: b.vehicles, upNext: b.upNext, history: b.entries.slice(0, 50) };
  });

  // The driver's own reminders (service, oil change, insurance, fitness, permit), set from the service book.
  const REMINDER_KINDS = ['service', 'oil', 'insurance', 'fitness', 'permit', 'puc', 'other'];
  route('POST', '/api/garage/reminders', async (c) => {
    const u = requireUser(c, ['customer']);
    limit('reminder:' + u.id, 30, 3600000);
    const due = str(c.body.due, 10);
    const today = new Date().toISOString().slice(0, 10);
    need(/^\d{4}-\d{2}-\d{2}$/.test(due) && !Number.isNaN(Date.parse(due)) && due >= today && due <= '2100-01-01', 'bad_date');
    const kind = REMINDER_KINDS.includes(c.body.kind) ? c.body.kind : 'service';
    const vehicle = str(c.body.vehicle, 60);
    need(vehicle, 'vehicle_required');
    const mine = (await store.list('reminders', 5000)).filter((r) => r.customerId === u.id && r.due >= today);
    if (mine.length >= 50) throw new HttpError(409, 'too_many_reminders');
    return store.add('reminders', { id: await store.nextId('RM'), customerId: u.id, owner: u.name, vehicle, kind, note: str(c.body.note, 80), due, createdAt: new Date().toISOString() });
  });
  route('POST', '/api/garage/reminders/:id/done', async (c) => {
    const u = requireUser(c, ['customer']);
    const r = await store.get('reminders', c.params.id);
    if (r && r.customerId === u.id) { await store.remove('reminders', r.id); return { ok: true }; }
    // a mechanic's reminder for this driver's vehicle: cleared for the driver, still in the mechanic's own list
    if (r && legacyReminderOf(u, r)) { await store.update('reminders', r.id, { doneBy: [...(r.doneBy || []), u.id] }); return { ok: true }; }
    throw new HttpError(404, 'not_found');
  });

  // A mechanic's own voice-logged work and the reminders they set, read back on #/work. Only their own rows.
  route('GET', '/api/service-log', async (c) => {
    const u = requireUser(c, ['mechanic']);
    return (await store.list('services', 5000)).filter((s) => s.mechanicId === u.id).slice(0, 200) // newest first
      .map((s) => ({ id: s.id, owner: s.owner, vehicle: s.vehicle, work: s.work, workI18n: s.workI18n || null, partId: s.partId || null, amount: s.amount, createdAt: s.createdAt }));
  });
  route('GET', '/api/reminders', async (c) => {
    const u = requireUser(c, ['mechanic']);
    const today = new Date().toISOString().slice(0, 10);
    return (await store.list('reminders', 5000)).filter((r) => r.mechanicId === u.id && !r.mechDoneAt)
      .map((r) => ({ id: r.id, jobId: r.jobId, owner: r.owner, vehicle: r.vehicle, due: r.due, overdue: String(r.due) < today }))
      .sort((a, b) => String(a.due).localeCompare(String(b.due))).slice(0, 100);
  });
  // done for the mechanic's list only: the driver's service book keeps its own copy until the driver clears it
  route('POST', '/api/reminders/:id/done', async (c) => {
    const u = requireUser(c, ['mechanic']);
    const r = await store.get('reminders', c.params.id);
    if (!r || r.mechanicId !== u.id) throw new HttpError(404, 'not_found');
    if (!r.mechDoneAt) await store.update('reminders', r.id, { mechDoneAt: new Date().toISOString() });
    return { ok: true };
  });

  // Fleet dashboard: per-vehicle spend and a whole-fleet summary.
  route('GET', '/api/fleet', async (c) => {
    const u = requireUser(c);
    const b = await vehicleBook(u);
    return { totals: b.totals,
      vehicles: b.vehicles.map((v) => ({ reg: v.reg, model: v.model, spend: v.spend, services: v.services, lastAt: v.lastAt })),
      unassignedSpend: b.entries.filter((e) => e.kind === 'repair' && e.vehicle && !b.vehicles.some((v) => vmatch(v, e.vehicle))).reduce((s, e) => s + (e.amount || 0), 0) };
  });

  // ---------------------------------------------------- WhatsApp webhook ----
  // Meta verifies the endpoint once when the app is set up, then posts every inbound message.
  // Free-text replies only reach us inside the 24 h service window; this endpoint records
  // inbound activity and honours STOP/START opt-outs (Marketing Messages rule).
  route('GET', '/api/whatsapp/webhook', async (c) => {
    const p = c.url.searchParams;
    const want = process.env.WHATSAPP_VERIFY_TOKEN;
    if (!want || p.get('hub.mode') !== 'subscribe' || p.get('hub.verify_token') !== want) throw new HttpError(403, 'verification_failed');
    return { __raw: p.get('hub.challenge') || '', __type: 'text/plain; charset=utf-8' };
  });

  route('POST', '/api/whatsapp/webhook', async (c) => {
    for (const entry of (c.body.entry || [])) {
      for (const ch of (entry.changes || [])) {
        const val = ch.value || {};
        // Delivery receipts for messages we sent (sent/delivered/read/failed) — kept for debugging sends.
        for (const s of (val.statuses || [])) {
          await store.add('wa_status', { id: String(s.id || 'na') + ':' + String(s.status || 'x'), wamid: s.id, status: s.status, to: s.recipient_id, at: new Date().toISOString(), err: (s.errors && s.errors[0]) || null });
        }
        for (const m of (val.messages || [])) {
          const phone = String((m.from || '').replace(/[^0-9]/g, '')).replace(/^91/, '');
          if (phone) await store.kvSet('wa:last:' + phone, { at: m.timestamp || new Date().toISOString(), kind: m.type || 'text' });
          const text = String(((m.text && m.text.body) || '').trim().toUpperCase());
          if (text === 'STOP' || text === 'START') {
            const u = (await store.list('users', 5000)).find((x) => x.phone === phone);
            if (u) await store.update('users', u.id, { waOptOut: text === 'STOP' });
          }
        }
      }
    }
    return { ok: true }; // Meta retries anything that is not a 200
  });

  // Admin console: the last WhatsApp messages the platform produced (demo mode + real sends log here via wa_outbox).
  route('GET', '/api/whatsapp/outbox', async (c) => {
    requireUser(c, ['admin', 'accountant']);
    const rows = await store.list('wa_outbox', 100);
    const statuses = await store.list('wa_status', 100);
    return { count: rows.length, messages: rows.slice(-100).reverse(), statuses: statuses.slice(-100).reverse() };
  });

  route('GET', '/api/jobs/:id', async (c) => {
    const u = requireUser(c);
    const j = await settleDue('job', await expireJob(await store.get('jobs', c.params.id)));
    if (!j) throw new HttpError(404, 'not_found');
    return jobView(j, u);
  });

  route('POST', '/api/jobs/:id/accept', async (c) => {
    const u = requireUser(c, ['mechanic']);
    if (!u.approved) throw new HttpError(403, 'not_approved');
    const j0 = await expireJob(await store.get('jobs', c.params.id)); // a stale page cannot take a request that has run out
    if (!j0) throw new HttpError(404, 'not_found');
    if (j0.mechanicId === u.id && ACTIVE_JOB.includes(j0.status) && j0.status !== 'requested') return jobView(j0, u); // a second tap from the winner: his job, not an error
    if (j0.status === 'cancelled' && j0.cancelReason === 'expired') throw new HttpError(409, 'job_expired');
    if (['cancelled', 'completed'].includes(j0.status)) throw new HttpError(409, 'bad_transition');
    if (j0.status !== 'requested') throw new HttpError(409, 'already_taken');
    // only one mechanic can win, even if two tap at the same moment
    if (!(await store.claim('jobaccept:' + j0.id, 6 * 3600))) throw new HttpError(409, 'already_taken');
    const j = await store.get('jobs', j0.id);
    if (j.status !== 'requested') { await store.kvDel('jobaccept:' + j.id); throw new HttpError(409, 'already_taken'); }
    const up = await store.update('jobs', j.id, { status: 'accepted', mechanicId: u.id, acceptedAt: now(), mechanicLoc: u.loc || null, timeline: tl(j, 'accepted', u.id) });
    await store.kvPush('jobs-of:' + u.id, j.id);
    const v = await jobView(up, u);
    push.notify(j.customerId, 'accepted', { name: u.name, eta: v.eta || '' }, '#/job/' + j.id);
    return v;
  });

  route('POST', '/api/jobs/:id/status', async (c) => {
    const u = requireUser(c);
    const j = await store.get('jobs', c.params.id);
    if (!j) throw new HttpError(404, 'not_found');
    const to = str(c.body.status, 20);
    let patch;
    if (u.id === j.mechanicId) {
      if (to === 'released' && ['accepted', 'en_route', 'arrived'].includes(j.status)) {
        await store.kvDel('jobaccept:' + j.id);
        patch = { status: 'requested', mechanicId: null, mechanicLoc: null, trail: [], timeline: tl(j, 'released', u.id) };
      } else if (MECH_NEXT[j.status] === to) {
        patch = { status: to, timeline: tl(j, to, u.id) };
      }
    } else if (u.id === j.customerId && to === 'cancelled' && ['requested', 'accepted', 'en_route'].includes(j.status)) {
      patch = { status: 'cancelled', cancelReason: str(c.body.reason, 120), timeline: tl(j, 'cancelled', u.id) };
    } else if (u.id === j.customerId && to === 'cancelled' && j.status === 'arrived') {
      // the mechanic came but nothing was done yet: the customer may still cancel, and says why
      const reason = str(c.body.reason, 200); need(reason, 'reason_required');
      patch = { status: 'cancelled', cancelReason: reason, issue: { by: u.id, reason, at: now(), stage: 'arrived' }, timeline: tl(j, 'cancelled', u.id) };
    } else if (u.id === j.customerId && to === 'issue' && ['working', 'billed'].includes(j.status)) {
      // work has started: the job stays as it is and staff look at it (they can cancel it)
      const reason = str(c.body.reason, 200); need(reason, 'reason_required');
      if (j.issue && !j.issue.closed) throw new HttpError(409, 'issue_open');
      patch = { issue: { by: u.id, reason, at: now(), stage: j.status }, timeline: tl(j, 'issue', u.id) };
    } else if (u.role === 'admin' && to === 'cancelled' && ACTIVE_JOB.includes(j.status)) {
      // only staff cancel a job with a bill: what was still due is written off, and money already paid shows as a refund owed
      const reason = str(c.body.reason, 100); need(reason, 'reason_required');
      patch = { status: 'cancelled', cancelReason: 'admin: ' + reason, timeline: tl(j, 'cancelled', u.id) };
      if (j.bill) patch.writeOff = { amount: dueOf('job', j) + (j.pendingAmount || 0) + (j.claimedAmount || 0), reason, by: u.id, at: now() };
    } else if ((u.role === 'admin' || u.role === 'accountant') && to === 'issue_closed' && j.issue && !j.issue.closed) {
      // staff looked at the driver's report: closed with what was done, shown to both sides
      const note = str(c.body.reason, 200); need(note, 'reason_required');
      patch = { issue: { ...j.issue, closed: true, closedAt: now(), closedBy: u.id, note }, timeline: tl(j, 'issue_closed', u.id) };
    }
    if (!patch) throw new HttpError(409, 'bad_transition');
    const kind = { arrived: 'arrived', requested: 'released', cancelled: 'cancelled' }[patch.status];
    if (to === 'issue') { for (const a of (await store.list('users', 5000)).filter((x) => x.role === 'admin')) push.notify(a.id, 'jobIssue', { id: j.id }, '#/job/' + j.id); }
    if (kind === 'cancelled') push.notify(u.id === j.customerId ? j.mechanicId : j.customerId, 'cancelled', {}, '#/job/' + j.id);
    else if (kind) push.notify(j.customerId, kind, { name: u.name }, '#/job/' + j.id);
    return jobView(await store.update('jobs', j.id, patch), u);
  });

  route('POST', '/api/jobs/:id/location', async (c) => {
    const u = requireUser(c);
    limit('loc:' + u.id, 40, 60000);
    const j = await store.get('jobs', c.params.id);
    if (!j) throw new HttpError(404, 'not_found');
    if (!ACTIVE_JOB.includes(j.status)) throw new HttpError(409, 'tracking_stopped');
    const l = geo.loc(c.body);
    need(l, 'bad_location');
    let patch;
    if (u.id === j.customerId) patch = { customerLoc: l };
    else if (u.id === j.mechanicId) {
      patch = { mechanicLoc: l, trail: [...(j.trail || []), { lat: l.lat, lng: l.lng, at: l.at }].slice(-40) };
      await store.update('users', u.id, { loc: l, locAt: l.at });
    } else throw new HttpError(403, 'forbidden');
    return jobView(await store.update('jobs', j.id, patch), u);
  });

  route('POST', '/api/jobs/:id/bill', async (c) => {
    const u = requireUser(c, ['mechanic']);
    const j0 = await store.get('jobs', c.params.id);
    if (!j0 || j0.mechanicId !== u.id) throw new HttpError(404, 'not_found');
    return withLock(moneyKey('job', j0.id), async () => {
    const j = await store.get('jobs', j0.id);
    if (!['arrived', 'working', 'billed'].includes(j.status)) throw new HttpError(409, 'bad_transition');
    if ((j.paidAmount || 0) > 0 || (j.pendingAmount || 0) > 0 || (j.claimedAmount || 0) > 0) throw new HttpError(409, 'already_paid');
    if (Array.isArray(c.body.items) && c.body.items.length > 20) throw new HttpError(400, 'too_many_items'); // never cut a bill silently
    const items = (Array.isArray(c.body.items) ? c.body.items : []).map((it) => {
      const label = str(it && it.label, 80); const qty = intIn(it && it.qty, 1, 50); const price = intIn(it && it.price, 0, 200000);
      need(label && qty && price != null, 'bad_item');
      const code = it.catalogueCode ? str(it.catalogueCode, 20) : null;
      if (code) need(catalogue.get(code), 'unknown_part');
      // a stocked part the line was picked as: its name can be shown in the reader's language while the line still says it
      const partId = typeof it.partId === 'string' && KB.PARTS.some((p) => p.id === it.partId) ? it.partId : null;
      return { label, qty, price, catalogueCode: code, ...(partId ? { partId } : {}) };
    });
    const labour = intIn(c.body.labour || 0, 0, 200000);
    need(labour != null, 'bad_labour');
    const total = labour + items.reduce((a, it) => a + it.qty * it.price, 0);
    need(total > 0, 'empty_bill');
    const bill = { items, labour, total, createdAt: now() };
    const fee = await growth.feeFor(u, j, bill);
    push.notify(j.customerId, 'billed', { total: total.toLocaleString('en-IN') }, '#/job/' + j.id);
    return jobView(await store.update('jobs', j.id, { bill, fee, status: 'billed', timeline: tl(j, 'billed', u.id) }), u);
    });
  });

  // ------------------------------------------------------------- payments ----
  route('POST', '/api/payments/razorpay/order', async (c) => {
    const u = requireUser(c);
    if (!pay.enabled()) throw new HttpError(503, 'online_payments_off');
    const { type, row } = await loadCtx(c.body.contextType, c.body.contextId);
    if (!row) throw new HttpError(404, 'not_found');
    if (row.customerId !== u.id && u.role !== 'admin') throw new HttpError(403, 'forbidden');
    if (type === 'order' && ['awaiting_store', 'quoting', 'no_store', 'cancelled'].includes(row.status)) throw new HttpError(409, 'not_ready'); // no store has taken it yet
    const due = dueOf(type, row);
    need(due > 0, 'nothing_due'); // the amount comes from our bill, never from the browser
    const id = await store.nextId('PAY');
    const rz = await pay.createOrder({ amountRupees: due, receipt: id, notes: { contextType: type, contextId: row.id, paymentId: id } });
    await store.add('payments', { id, contextType: type, contextId: row.id, payerId: row.customerId, amount: due, method: 'razorpay', status: 'created', razorpayOrderId: rz.id, createdAt: now() });
    await store.kvSet('rzp:' + rz.id, id);
    return { keyId: pay.keyId(), orderId: rz.id, amount: due * 100, currency: 'INR', paymentId: id, name: 'Gaadi Mitra', description: `${type === 'job' ? 'Repair' : 'Parts order'} ${row.id}`, prefill: { name: u.name, contact: u.phone } };
  });

  // the browser and Razorpay's webhook may both report the same capture: the lock and the status make it count once.
  // A capture that lands after the job or order was cancelled still counts as paid, so it shows as a refund owed.
  async function markCaptured(p0, extra) {
    return withLock(moneyKey(p0.contextType, p0.contextId), async () => {
      const p = (await store.get('payments', p0.id)) || p0;
      if (p.status === 'captured') return p;
      // marketplace: confirm with Razorpay that the money is captured, then place the orders, and only then mark the payment,
      // so a failure part-way leaves it uncaptured here and the webhook's retry finishes the work
      if (p.contextType === 'market') { const seen = await store.update('payments', p.id, extra || {}); await market.onCaptured(seen); return store.update('payments', p.id, { status: 'captured', capturedAt: now() }); }
      const up = await store.update('payments', p.id, { status: 'captured', capturedAt: now(), ...extra });
      if (p.contextType === 'plan') { await growth.activatePlan(p.payerId, p.contextId, p.amount); return up; }
      const row = await recomputeMoney(p.contextType, p.contextId);
      if (row && !CLOSED[p.contextType].includes(row.status)) push.notify(p.contextType === 'job' ? row.mechanicId : (ownerOf(row) || row.riderId), 'paid', { amount: p.amount.toLocaleString('en-IN') }, p.contextType === 'job' ? '#/job/' + row.id : '#/shop');
      return up;
    });
  }

  route('POST', '/api/payments/razorpay/verify', async (c) => {
    const u = requireUser(c);
    const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = c.body;
    if (!pay.verifyCheckout(str(oid, 60), str(pid, 60), str(sig, 200))) throw new HttpError(400, 'bad_signature');
    const payId = await store.kvGet('rzp:' + oid);
    const p = payId && await store.get('payments', payId);
    if (!p) throw new HttpError(404, 'not_found');
    if (p.payerId !== u.id && u.role !== 'admin') throw new HttpError(403, 'forbidden');
    return { payment: await markCaptured(p, { razorpayPaymentId: str(pid, 60) }) };
  });

  // Razorpay calls this; the signature on the raw body proves it really came from Razorpay.
  route('POST', '/api/payments/razorpay/webhook', async (c) => {
    if (!pay.verifyWebhook(c.raw || '', c.req.headers['x-razorpay-signature'])) throw new HttpError(400, 'bad_signature');
    let ev;
    try { ev = JSON.parse(c.raw); } catch (e) { throw new HttpError(400, 'bad_json'); }
    if (ev && /^refund\./.test(ev.event || '')) { const rf = ev.payload && ev.payload.refund && ev.payload.refund.entity; return { ok: true, handled: await market.onRefundEvent(ev.event, rf) }; }
    const ent = ev && ev.payload && ev.payload.payment && ev.payload.payment.entity;
    if (!ent || !ent.order_id) return { ignored: true };
    const payId = await store.kvGet('rzp:' + ent.order_id);
    const p = payId && await store.get('payments', payId);
    if (!p) return { ignored: true };
    if (ev.event === 'payment.captured' || ev.event === 'order.paid') {
      if (Math.round(ent.amount) !== p.amount * 100) throw new HttpError(400, 'amount_mismatch');
      await markCaptured(p, { razorpayPaymentId: str(ent.id, 60), payMethod: str(ent.method, 20) });
    } else if (ev.event === 'payment.failed') {
      await withLock(moneyKey(p.contextType, p.contextId), async () => {
        const cur = await store.get('payments', p.id);
        if (cur && cur.status === 'created') await store.update('payments', p.id, { status: 'failed', failReason: str(ent.error_description, 120) });
      });
    }
    return { ok: true };
  });

  // Cash, direct UPI to the mechanic's own QR, bank transfer or cheque, collected outside the app.
  route('POST', '/api/payments/offline', async (c) => {
    const u = requireUser(c);
    const { type, row: row0 } = await loadCtx(c.body.contextType, c.body.contextId);
    if (!row0) throw new HttpError(404, 'not_found');
    // a customer who paid by UPI to the partner's own ID says so with the UTR: it counts once the partner confirms it.
    // Everything else is recorded by the receiving partner or staff, and the payer confirms it (or it counts after the dispute window).
    const selfUpi = row0.customerId === u.id && c.body.method === 'upi_direct';
    const canRecord = selfUpi || (type === 'job' && row0.mechanicId === u.id) || (type === 'order' && (row0.riderId === u.id || ownerOf(row0) === u.id))
      || u.role === 'admin' || u.role === 'accountant';
    if (!canRecord) throw new HttpError(403, 'forbidden');
    // a rider takes money only at the door, once the parts are with them
    if (type === 'order' && u.id === row0.riderId && u.role === 'rider' && row0.status !== 'out_for_delivery') throw new HttpError(409, 'collect_at_door');
    need(pay.OFFLINE_METHODS.includes(c.body.method), 'bad_method');
    const reference = str(c.body.reference, 60);
    const ref = String(reference || '').replace(/\s+/g, '');
    if (selfUpi) need(/^\d{12}$/.test(ref) || ref.length >= 6, 'bad_utr'); // a 12-digit UPI reference, or at least 6 characters from the app
    const reqKey = c.body.requestId ? `payreq:${u.id}:${str(c.body.requestId, 60)}` : null;
    return withLock(moneyKey(type, row0.id), async () => {
      if (reqKey) { const done = await store.kvGet(reqKey); if (done) return [201, await store.get('payments', done)]; } // a repeated tap
      if (selfUpi) {
        const same = (await store.list('payments', 5000)).find((x) => x.method === 'upi_direct' && x.reference && String(x.reference).replace(/\s+/g, '') === ref && !['void'].includes(x.status));
        if (same) { if (same.contextId === row0.id && same.payerId === u.id) return [201, same]; throw new HttpError(409, 'utr_used'); }
      }
      const row = await store.get(type === 'job' ? 'jobs' : 'orders', row0.id);
      if (CLOSED[type].includes(row.status)) throw new HttpError(409, type === 'job' ? 'job_closed' : 'order_closed');
      if (type === 'job' && row.status !== 'billed') throw new HttpError(409, 'not_billed');
      const due = dueOf(type, row);
      need(due > 0, 'nothing_due');
      const amount = intIn(c.body.amount, 1, due);
      need(amount, 'bad_amount');
      const p = await store.add('payments', {
        id: await store.nextId('PAY'), contextType: type, contextId: row.id, payerId: row.customerId, amount, method: c.body.method,
        reference, status: selfUpi ? 'claimed' : 'recorded', recordedBy: u.id, recordedRole: u.role, createdAt: now(),
        payeeId: type === 'job' ? row.mechanicId : ownerOf(row), // the person the money goes to: they see it and confirm a direct UPI
        disputeUntil: selfUpi ? null : new Date(Date.now() + DISPUTE_DAYS() * 86400000).toISOString(),
      });
      if (reqKey) await store.kvSet(reqKey, p.id, 86400);
      await recomputeMoney(type, row.id);
      if (selfUpi) push.notify(type === 'job' ? row.mechanicId : ownerOf(row), 'upiClaim', { amount: amount.toLocaleString('en-IN') }, type === 'job' ? '#/job/' + row.id : '#/order/' + row.id);
      return [201, p];
    });
  });

  // The payer confirms (or disputes) a payment someone else recorded for them.
  route('POST', '/api/payments/:id/:action', async (c) => {
    const u = requireUser(c);
    const p = await store.get('payments', c.params.id);
    if (!p) throw new HttpError(404, 'not_found');
    if (c.params.action === 'reconcile') {
      requireUser(c, ['accountant']);
      if (p.status === 'disputed') throw new HttpError(409, 'resolve_dispute_first');
      return store.update('payments', p.id, { reconciled: true, reconciledBy: u.id, reconciledAt: now() });
    }
    const action = c.params.action;
    if (!['resolve', 'confirm', 'dispute', 'received', 'not_received'].includes(action) || !['job', 'order'].includes(p.contextType)) throw new HttpError(404, 'not_found');
    const url = p.contextType === 'job' ? '#/job/' + p.contextId : '#/order/' + p.contextId;
    const amt = { amount: Number(p.amount).toLocaleString('en-IN') };
    // one change at a time per job or order, and a repeated tap gets the same answer instead of counting twice
    return withLock(moneyKey(p.contextType, p.contextId), async () => {
      const cur = await store.get('payments', p.id);
      if (action === 'resolve') {
        // staff decide a dispute: the money was handed over (counts) or it was not (stays off the bill)
        requireUser(c, ['accountant']);
        if (cur.status !== 'disputed') { if (cur.resolvedAt) return cur; throw new HttpError(409, 'bad_transition'); }
        const valid = c.body.valid === true;
        const up = await store.update('payments', cur.id, { status: valid ? 'confirmed' : 'void', resolvedBy: u.id, resolvedAt: now(), resolution: str(c.body.note, 200) });
        await recomputeMoney(cur.contextType, cur.contextId); // the job stays disputed while any other payment on it still is
        push.notify(cur.recordedBy, valid ? 'payUpheld' : 'payVoided', amt, url);
        if (cur.recordedBy !== cur.payerId) push.notify(cur.payerId, valid ? 'payUpheld' : 'payVoided', amt, url);
        return up;
      }
      if (action === 'received' || action === 'not_received') {
        // the person the money was sent to says whether it arrived (a direct UPI the payer reported)
        const { row } = await loadCtx(cur.contextType, cur.contextId);
        const to = row && (cur.contextType === 'job' ? row.mechanicId : ownerOf(row));
        if (u.id !== to && !['admin', 'accountant'].includes(u.role)) throw new HttpError(403, 'forbidden');
        if (!isClaim(cur)) { if ((action === 'received' && cur.status === 'confirmed') || (action === 'not_received' && cur.status === 'disputed')) return cur; throw new HttpError(409, 'bad_transition'); }
        if (action === 'received') {
          const up = await store.update('payments', cur.id, { status: 'confirmed', confirmedAt: now(), confirmedBy: u.id });
          await recomputeMoney(cur.contextType, cur.contextId);
          push.notify(cur.payerId, 'upiConfirmed', amt, url);
          return up;
        }
        const note = str(c.body.note, 200); need(note, 'reason_required');
        const up = await store.update('payments', cur.id, { status: 'disputed', disputeNote: note, disputedAt: now(), disputedBy: u.id });
        await recomputeMoney(cur.contextType, cur.contextId);
        push.notify(cur.payerId, 'upiNotReceived', amt, url);
        return up;
      }
      if (cur.payerId !== u.id) throw new HttpError(403, 'forbidden');
      if (action === 'confirm') {
        if (cur.status === 'confirmed') return cur;
        if (cur.status !== 'recorded' || isClaim(cur)) throw new HttpError(409, 'bad_transition');
        const up = await store.update('payments', cur.id, { status: 'confirmed', confirmedAt: now() });
        await recomputeMoney(cur.contextType, cur.contextId); // the repair finishes here, not when the cash was recorded
        return up;
      }
      // dispute: the recorded amount stops counting until staff decide; the payer says why
      if (cur.status === 'disputed') return cur;
      if (cur.status !== 'recorded' || isClaim(cur)) throw new HttpError(409, 'bad_transition');
      if (cur.disputeUntil && Date.parse(cur.disputeUntil) < Date.now()) throw new HttpError(409, 'dispute_closed');
      const note = str(c.body.note, 200); need(note, 'reason_required');
      const up = await store.update('payments', cur.id, { status: 'disputed', disputeNote: note, disputedAt: now() });
      await recomputeMoney(cur.contextType, cur.contextId);
      push.notify(cur.recordedBy, 'payDisputed', amt, url);
      return up;
    });
  });

  route('GET', '/api/payments', async (c) => {
    const u = requireUser(c);
    const all = await store.list('payments', 2000);
    const staff = u.role === 'admin' || u.role === 'accountant';
    const status = c.url.searchParams.get('status');
    return all.filter((p) => (staff || p.payerId === u.id || p.recordedBy === u.id || p.payeeId === u.id) && (!status || p.status === status)).slice(0, 500);
  });

  // ------------------------------------------------------- accountant ledger ----
  // Every payment, filtered and paged on the server, with totals worked out over the whole filtered range (not a page).
  const LEDGER_IN = ['captured', 'confirmed', 'recorded']; // money that came in and can be matched against the bank
  const ledgerFilter = (q) => {
    const day = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const f = { from: day(q.from), to: day(q.to), method: str(q.method, 30) || null, state: str(q.state, 30) || null, reconciled: q.reconciled === '1' || q.reconciled === true ? true : q.reconciled === '0' || q.reconciled === false ? false : null };
    const match = (p) => {
      const d = String(p.createdAt || '').slice(0, 10);
      if ((f.from && d < f.from) || (f.to && d > f.to)) return false;
      if (f.method && p.method !== f.method) return false;
      if (f.state && p.status !== f.state) return false;
      if (f.reconciled === true && !p.reconciled) return false;
      if (f.reconciled === false && (p.reconciled || !LEDGER_IN.includes(p.status))) return false; // "not reconciled" = still to match
      return true;
    };
    return { f, match };
  };
  const newestFirst = (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.id).localeCompare(String(a.id));
  const toReconcile = (p) => LEDGER_IN.includes(p.status) && !p.reconciled;
  // "Reconcile all" matches a settlement report: gateway payments by default. Cash and direct UPI have no such report, so
  // they are bulk-reconciled only when the filter is that one method (the accountant is checking that cash book or statement).
  const GATEWAY = ['razorpay', 'credit_partner'];
  const bulkable = (f) => (p) => GATEWAY.includes(p.method) || (!!f.method && p.method === f.method);
  const byMethodOf = (rows) => rows.reduce((m, p) => { const k = p.method || 'other'; m[k] = m[k] || { count: 0, amount: 0 }; m[k].count += 1; m[k].amount += p.amount || 0; return m; }, {});
  route('GET', '/api/admin/ledger', async (c) => {
    requireUser(c, ['accountant']);
    const q = Object.fromEntries(c.url.searchParams.entries());
    const { f, match } = ledgerFilter(q);
    const rows = (await store.list('payments', 100000)).filter((p) => p.status !== 'created' && match(p)).sort(newestFirst);
    const inRange = (x, k) => { const d = String(x[k] || x.createdAt || '').slice(0, 10); return (!f.from || d >= f.from) && (!f.to || d <= f.to); };
    const fees = (await store.list('fees', 100000)).filter((x) => inRange(x, 'createdAt')).reduce((a, x) => a + (x.amount || 0), 0);
    const paidOut = (await store.list('payouts', 100000)).filter((x) => x.status === 'paid' && inRange(x, 'paidAt')).reduce((a, x) => a + (x.amount || 0), 0);
    const open = rows.filter(toReconcile);
    const totals = { count: rows.length, received: rows.filter((p) => LEDGER_IN.includes(p.status)).reduce((a, p) => a + p.amount, 0), fees, paidOut,
      unreconciledCount: open.length, unreconciledAmount: open.reduce((a, p) => a + p.amount, 0),
      disputed: rows.filter((p) => p.status === 'disputed').reduce((a, p) => a + p.amount, 0), reversed: rows.filter((p) => p.status === 'reversed').reduce((a, p) => a + p.amount, 0),
      byMethod: rows.filter((p) => LEDGER_IN.includes(p.status)).reduce((m, p) => { m[p.method] = (m[p.method] || 0) + p.amount; return m; }, {}) };
    // what "Reconcile all" would touch, and the open rows it leaves for a per-method pass
    const bulkRows = open.filter(bulkable(f)); const leftRows = open.filter((p) => !bulkable(f)(p));
    totals.bulk = { count: bulkRows.length, amount: bulkRows.reduce((a, p) => a + p.amount, 0), byMethod: byMethodOf(bulkRows), gatewayOnly: !f.method };
    totals.bulkLeft = { count: leftRows.length, byMethod: byMethodOf(leftRows) };
    // keyset paging (createdAt|id of the last row seen), so new payments never shift a page
    const limitN = Math.min(200, Math.max(1, Number(q.limit) || 40));
    const cur = str(q.cursor, 80); let start = 0;
    if (cur) { const [at, id] = cur.split('|'); start = rows.findIndex((p) => newestFirst({ createdAt: at, id }, p) < 0); if (start < 0) start = rows.length; }
    const page = rows.slice(start, start + limitN);
    const last = page[page.length - 1];
    return { rows: page, nextCursor: start + limitN < rows.length && last ? `${last.createdAt}|${last.id}` : null, totals,
      methods: [...new Set(rows.map((p) => p.method).filter(Boolean))], states: [...new Set(rows.map((p) => p.status))] };
  });
  // Reconcile every open payment the filter matches (or the ids given). The screen sends the count it showed;
  // if the set changed meanwhile nothing is written and the fresh count comes back.
  route('POST', '/api/admin/ledger/reconcile', async (c) => {
    const u = requireUser(c, ['accountant']);
    limit('ledgerrec:' + u.id, 30, 3600000);
    const ids = Array.isArray(c.body.ids) ? c.body.ids.slice(0, 5000).map((x) => str(x, 30)) : null;
    const { f, match } = ledgerFilter(c.body.filter || {});
    const all = await store.list('payments', 100000);
    const target = all.filter((p) => toReconcile(p) && (ids ? ids.includes(p.id) : match(p)) && bulkable(f)(p));
    const expect = Number.isInteger(c.body.expectedCount) ? c.body.expectedCount : null;
    if (expect !== null && expect !== target.length) throw Object.assign(new HttpError(409, 'ledger_changed'), { extra: { count: target.length } });
    for (const p of target) await store.update('payments', p.id, { reconciled: true, reconciledBy: u.id, reconciledAt: now() });
    return { reconciled: target.length, amount: target.reduce((a, p) => a + p.amount, 0), byMethod: byMethodOf(target) };
  });

  route('GET', '/api/payments.csv', async (c) => {
    requireUser(c, ['accountant']);
    // exactly the rows the ledger screen shows for the same filters (dates, method, state, reconciled), newest first:
    // the whole table is read and filtered before anything is cut, so the file holds every matching payment
    const { match } = ledgerFilter(Object.fromEntries(c.url.searchParams.entries()));
    const rows = (await store.list('payments', 100000)).filter((p) => p.status !== 'created' && match(p)).sort(newestFirst);
    const cols = ['id', 'createdAt', 'contextType', 'contextId', 'payerId', 'amount', 'method', 'payMethod', 'status', 'reference', 'razorpayOrderId', 'razorpayPaymentId', 'recordedBy', 'reconciled'];
    const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return { __raw: [cols.join(','), ...rows.map((r) => cols.map((k) => cell(r[k])).join(','))].join('\n'), __type: 'text/csv; charset=utf-8' };
  });

  // -------------------------------------------------------------- ratings ----
  route('POST', '/api/ratings', async (c) => {
    const u = requireUser(c);
    limit('rate:' + u.id, 30, 3600000);
    const { type, row } = await loadCtx(c.body.contextType, c.body.contextId);
    if (!row) throw new HttpError(404, 'not_found');
    const done = type === 'job' ? row.status === 'completed' : row.status === 'delivered';
    if (!done) throw new HttpError(409, 'not_finished');
    const people = participants(type, row);
    const to = str(c.body.toUserId, 20);
    if (!people.includes(u.id) || !people.includes(to) || to === u.id) throw new HttpError(403, 'forbidden');
    const stars = intIn(c.body.stars, 1, 5);
    need(stars, 'bad_stars');
    if (!(await store.claim(`rated:${type}:${row.id}:${u.id}:${to}`, 10 * 365 * 86400))) throw new HttpError(409, 'already_rated');
    const target = await userById(to);
    const r = await store.add('ratings', {
      id: await store.nextId('RT'), contextType: type, contextId: row.id, fromUserId: u.id, fromRole: u.role, toUserId: to, toRole: target.role,
      stars, comment: str(c.body.comment, 300), tags: (Array.isArray(c.body.tags) ? c.body.tags : []).slice(0, 5).map((t) => str(t, 24)), createdAt: now(),
    });
    await store.update('users', to, { ratingSum: (target.ratingSum || 0) + stars, ratingCount: (target.ratingCount || 0) + 1 });
    await growth.refreshReputation(to);
    return [201, r];
  });

  // ---------------------------------------------------------------- orders ----
  /*
   * How an order finds a store (no open haggling):
   *   priced part    -> offered to ONE store at a time: the hub warehouse first, then the nearest partner
   *                     store. Each has OFFER_MINUTES to accept; if not, it cascades to the next.
   *   catalogue part -> (no list price) quote request to up to 3 nearby stores. Each quotes once, a fixed
   *                     price and delivery time, within QUOTE_MINUTES. The customer picks one.
   */
  const OFFER_MIN = Number(process.env.OFFER_MINUTES || 10);
  const QUOTE_MIN = Number(process.env.QUOTE_MINUTES || 15);
  const minutes = (m) => new Date(Date.now() + m * 60000).toISOString();

  /** Stores that can deliver to a location: inside their delivery radius, any warehouse, or (legacy) no location set. */
  async function storesFor(deliveryLoc, excludeOwner) {
    const all = (await allStores()).filter((s) => s.approved && !s.blocked && s.ownerId !== excludeOwner);
    return all.map((s) => ({ s, km: geo.km(deliveryLoc, s.loc) }))
      // a store that never set a static location cannot prove it is in range, so it does not get requests
      .filter((x) => !deliveryLoc || x.s.isWarehouse || (x.s.loc && x.km != null && x.km <= x.s.radiusKm))
      .sort((a, b) => (b.s.isWarehouse ? 1 : 0) - (a.s.isWarehouse ? 1 : 0) || (a.km ?? 999) - (b.km ?? 999));
  }

  /**
   * One cart, one owner. For each store that can deliver, lines it lacks are taken whole from the nearest store of the
   * same owner within NEARBY_KM (a transfer). Ranked warehouse first, then km to the customer + TRANSFER_PENALTY_KM per transfer.
   * Returns {candidates: [{storeId, ownerId, km, transfers: [{code, qty, from}]}], problems: [{code, name, qty}]}.
   */
  async function planCart(lines, deliveryLoc, excludeOwner) {
    const deliverable = await storesFor(deliveryLoc, excludeOwner);
    const everyStore = (await allStores()).filter((s) => s.approved && !s.blocked);
    const stock = new Map();
    const st = async (id) => { if (!stock.has(id)) stock.set(id, await ops.stockOf(id)); return stock.get(id); };
    const has = (m, l) => !(l.code in m) || m[l.code] >= l.qty;
    const candidates = []; let best = null;
    for (const { s, km } of deliverable) {
      const mine = await st(s.id); const transfers = []; const missing = [];
      for (const l of lines) {
        if (has(mine, l)) continue;
        const sibs = everyStore.filter((x) => x.ownerId === s.ownerId && x.id !== s.id && s.loc && x.loc)
          .map((x) => ({ x, d: geo.km(s.loc, x.loc) })).filter((y) => y.d != null && y.d <= NEARBY_KM()).sort((a, b) => a.d - b.d);
        let from = null;
        for (const y of sibs) if (has(await st(y.x.id), l)) { from = y.x; break; }
        if (from) transfers.push({ code: l.code, name: l.name, qty: l.qty, from: from.id, fromName: from.name });
        else missing.push(l);
      }
      if (!missing.length) candidates.push({ storeId: s.id, ownerId: s.ownerId, warehouse: s.isWarehouse, km, transfers, score: (km ?? 999) + TRANSFER_PENALTY_KM() * transfers.length });
      else if (!best || missing.length < best.length) best = missing;
    }
    candidates.sort((a, b) => (b.warehouse ? 1 : 0) - (a.warehouse ? 1 : 0) || a.score - b.score);
    const problems = candidates.length ? [] : (best || lines).map((l) => ({ code: l.code, name: l.name, qty: l.qty }));
    return { candidates, problems };
  }
  const candOf = (x) => (typeof x === 'string' ? { storeId: x, ownerId: x, transfers: [] } : x); // orders from before branches stored plain ids

  /** Moves an order on when a store's time runs out. Called on every read and by a sweeper. */
  async function settle(o) {
    const t = Date.now();
    if (o.status === 'awaiting_store' && o.offer && Date.parse(o.offer.expiresAt) < t) return nextOffer(o, 'expired');
    if (o.status === 'quoting' && Date.parse(o.quoteDeadline) < t) {
      const quotes = o.quotes.map((q) => (q.status === 'pending' ? { ...q, status: 'expired' } : q));
      const any = quotes.some((q) => q.status === 'quoted');
      if (any) { if (!o.quotesClosed) return store.update('orders', o.id, { quotes, quotesClosed: true }); return o; }
      push.notify(o.customerId, 'noStore', { part: o.part.slice(0, 40) }, '#/orders');
      return store.update('orders', o.id, { quotes, status: 'no_store', timeline: tl(o, 'no_store') });
    }
    return o;
  }
  async function nextOffer(o, why) {
    const tried = [...(o.tried || []), ...(o.offer ? [{ shopId: o.offer.shopId, ownerId: ownerOf(o.offer), result: why }] : [])];
    const next = (o.candidates || []).map(candOf).find((x) => !tried.some((y) => y.shopId === x.storeId));
    if (!next) {
      push.notify(o.customerId, 'noStore', { part: o.part.slice(0, 40) }, '#/orders');
      return store.update('orders', o.id, { status: 'no_store', offer: null, tried, timeline: tl(o, 'no_store') });
    }
    push.notify(next.ownerId, 'storeOffer', { part: o.part.slice(0, 50), qty: o.qty, min: OFFER_MIN }, '#/shop');
    return store.update('orders', o.id, { offer: { shopId: next.storeId, ownerId: next.ownerId, transfers: next.transfers || [], at: now(), expiresAt: minutes(OFFER_MIN) }, tried });
  }
  if (!process.env.NO_SWEEPER) {
    const sweep = setInterval(async () => {
      try { for (const o of await store.list('orders', 500)) if (['awaiting_store', 'quoting'].includes(o.status)) await settle(o); } catch (e) { /* storage hiccup: next round */ }
    }, 30000);
    if (sweep.unref) sweep.unref();
  }

  const moneyIn = (o) => (o.paidAmount || 0) + (o.pendingAmount || 0) + (o.claimedAmount || 0) > 0;
  const involved = (o, u) => o.customerId === u.id || o.riderId === u.id || ownerOf(o) === u.id
    || (o.offer && ownerOf(o.offer) === u.id) || (o.quotes || []).some((q) => ownerOf(q) === u.id);

  // A cart's name for any screen: the first part (by its known id, so Hindi screens can name it) and how many more.
  // `part` stays as stored ("Clutch plate + 2 more"); screens format "+ 2 और" / "+ 2 more" themselves.
  const partSumOf = (o) => { const ls = ops.linesOf(o); const l = ls[0] || {}; return { first: l.name || o.part, firstId: l.partId || l.code || o.partId || null, more: Math.max(0, ls.length - 1) }; };
  async function orderView(o0, u) {
    const o = await settle(o0);
    const staff = ['admin', 'accountant'].includes(u.role);
    if (!involved(o, u) && !staff) throw new HttpError(403, 'forbidden');
    const [cust, rider, shopS] = await Promise.all([userById(o.customerId), userById(o.riderId), storeById(o.shopId)]);
    const live = ORDER_OPEN.includes(o.status);
    const dist = geo.km(o.deliveryLoc, o.riderLoc);
    const people = participants('order', o);
    const rated = await Promise.all(people.filter((p) => p !== u.id).map(async (p) => ((await store.kvGet(`rated:order:${o.id}:${u.id}:${p}`)) ? p : null)));
    const isCustomer = u.id === o.customerId;
    const isOwner = ownerOf(o) === u.id;
    const shopOwner = shopS ? await userById(shopS.ownerId) : null;
    const isRider = !!o.riderId && u.id === o.riderId;
    const ownerU = shopOwner;
    const shopPub = async (id) => { const s = await storeById(id); return s ? { ...storePub(s, geo.km(o.deliveryLoc, s.loc)), rating: undefined } : null; };
    // a store sees only its own quote; the customer sees all of them
    const quotes = await Promise.all((o.quotes || []).filter((q) => isCustomer || staff || ownerOf(q) === u.id)
      .map(async (q) => ({ ...q, total: q.unitPrice ? q.unitPrice * o.qty : null, shop: await shopPub(q.shopId) })));
    const offerMine = !!(o.offer && ownerOf(o.offer) === u.id);
    return {
      ...o, candidates: undefined, quotes, due: dueOf('order', o), lines: ops.linesOf(o), partSum: partSumOf(o),
      // the exact drop point: the customer and staff always; the store and the rider only while they are delivering it.
      // A store that only quoted, or anyone after delivery, sees the rough area.
      deliveryLoc: isCustomer || staff || (live && (isOwner || (isRider && o.status !== 'packed'))) ? o.deliveryLoc : geo.approx(o.deliveryLoc),
      riderLoc: staff || live ? o.riderLoc : undefined,
      // transfers are the owner's business: the customer only sees that parts are on their way to the store
      transfers: isOwner || staff ? o.transfers : undefined,
      offer: o.offer ? { ...o.offer, transfers: offerMine || staff ? o.offer.transfers : undefined, mine: offerMine, shop: isCustomer || staff || offerMine ? await shopPub(o.offer.shopId) : undefined } : null,
      customer: cust ? { ...auth.publicUser(cust), phone: ((isRider && o.status === 'out_for_delivery') || (isOwner && live)) || staff ? cust.phone : undefined } : null,
      rider: rider ? { ...auth.publicUser(rider), phone: ((isCustomer || isOwner) && live) || staff ? rider.phone : undefined, vehicleNo: rider.vehicleNo || undefined } : null,
      shop: shopS ? { ...auth.publicUser(ownerU), ...storePub(shopS), id: shopS.id, warehouse: shopS.isWarehouse } : null,
      km: isRider && o.status === 'packed' ? null : dist, eta: o.status === 'out_for_delivery' ? geo.etaMinutes(dist) : null,
      directions: (isRider || (o.selfDelivery && isOwner)) && live ? geo.directionsUrl(isRider && o.status === 'packed' && shopS ? shopS.loc : o.deliveryLoc) : null,
      // the rider's pickup: the store's spot and phone, only while the trip is on
      pickup: (isRider || staff) && shopS ? { name: shopS.name, loc: shopS.loc, address: shopS.address || shopS.city, phone: live && ownerU ? ownerU.phone : undefined, km: o.status === 'packed' ? geo.km(o.riderLoc, shopS.loc) : null } : undefined,
      riderSearch: (isOwner || staff) && o.riderSearch ? { at: o.riderSearch.at, expiresAt: o.riderSearch.expiresAt, open: searchOpen(o) } : undefined,
      riderPayAtAccept: staff ? o.riderPayAtAccept : undefined, releasedBy: staff ? o.releasedBy : undefined, handedOverBy: staff ? o.handedOverBy : undefined,
      riderPay: isRider || staff ? o.riderPay : undefined, riderKm: (isRider && o.status !== 'packed') || staff ? o.riderKm : undefined,
      rated: rated.filter(Boolean), online: pay.enabled(),
      deliveryCode: isCustomer && o.status === 'out_for_delivery' ? o.deliveryCode : undefined,
      // a delivery that stopped after pickup: the customer sees why, not the rider's note or the cash; the rider also gets the
      // way back to the store while the store decides
      deliveryProblem: o.deliveryProblem ? (isOwner || isRider || staff ? o.deliveryProblem : { reason: o.deliveryProblem.reason, at: o.deliveryProblem.at, decided: o.deliveryProblem.decided || null }) : null,
      deliveryProblems: isOwner || staff ? o.deliveryProblems : undefined,
      returnDirections: isRider && live && o.deliveryProblem && !o.deliveryProblem.decided && shopS ? geo.directionsUrl(shopS.loc) : undefined,
      // after delivery the customer may pay the shop directly by UPI and record it with the UTR
      payUpi: isCustomer && o.status === 'delivered' && dueOf('order', o) > 0 && shopOwner && shopOwner.upi ? { upi: shopOwner.upi, name: shopOwner.name, amount: dueOf('order', o) } : null,
      returnOpen: o.status === 'delivered' && !(o.ret && o.ret.status !== 'rejected') && Date.now() - Date.parse(o.deliveredAt || o.createdAt) <= ops.cfg().returnDays * 86400000,
      returnUntil: o.status === 'delivered' ? new Date(Date.parse(o.deliveredAt || o.createdAt) + ops.cfg().returnDays * 86400000).toISOString() : null,
      invoiceNo: o.invoice ? o.invoice.no : null, invoiceKind: o.invoice ? o.invoice.kind || 'tax' : null,
      // money paid for an order no store could serve, or that was cancelled, goes back: staff see it on the order
      refundOwed: refundOwedOf('order', o), refunds: (o.refunds || []).map((x) => ({ amount: x.amount, reference: x.reference, at: x.at })), refunded: o.refunded || 0,
      // what this viewer may do about cancelling, worked out here so every screen shows the same choices
      canCancel: (isOwner || u.role === 'admin') ? ['awaiting_store', 'quoting', 'placed', 'packed', 'no_store'].includes(o.status)
        : isCustomer && ['awaiting_store', 'quoting', 'placed', 'no_store'].includes(o.status) && !moneyIn(o),
      canRequestCancel: isCustomer && !(o.cancelRequest && !o.cancelRequest.decided) && (['placed', 'packed'].includes(o.status) || (['awaiting_store', 'quoting'].includes(o.status) && moneyIn(o))),
      canDecideCancel: !!(o.cancelRequest && !o.cancelRequest.decided) && (isOwner || u.role === 'admin'),
      // where an approved return goes back: the delivering store's name and address, for the customer only
      returnTo: isCustomer && o.ret && o.ret.status === 'approved' && shopS ? { name: shopS.name, address: shopS.address || shopS.city || null } : undefined,
      overdue: !!o.deliveryDate && ORDER_OPEN.includes(o.status) && o.deliveryDate < new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10),
    };
  }

  route('POST', '/api/orders', async (c) => {
    const u = requireUser(c);
    limit('order:' + u.id, 30, 3600000);
    if (str(c.body.state, 40) !== KB.ORDER_STATE) throw new HttpError(409, 'not_serviceable');
    // a cart: items [{partId | catalogueCode, qty}]; a single-item body still works
    const raw = Array.isArray(c.body.items) && c.body.items.length ? c.body.items.slice(0, 20) : [{ partId: c.body.partId, catalogueCode: c.body.catalogueCode, qty: c.body.qty }];
    const lines = [];
    for (const it of raw) {
      const part = it && it.partId ? KB.PARTS.find((p) => p.id === str(it.partId, 40)) : null;
      const cat = it && !part && it.catalogueCode ? catalogue.get(str(it.catalogueCode, 20)) : null;
      need(part || cat, 'unknown_part');
      const qty = intIn(it.qty, 1, 50); need(qty, 'bad_quantity');
      const code = part ? part.id : cat.code;
      const same = lines.find((l) => l.code === code);
      if (same) { same.qty = Math.min(50, same.qty + qty); same.total = same.unitPrice != null ? same.unitPrice * same.qty : null; continue; }
      lines.push(part ? { code, partId: part.id, name: part.en, qty, unitPrice: part.price, total: part.price * qty }
        : { code, catalogueCode: cat.code, name: [cat.name, cat.spec].filter(Boolean).join(' ').slice(0, 120), qty,
          ...(cat.price ? { unitPrice: cat.price.total, total: cat.price.total * qty, listPrice: cat.price.list, discountPct: cat.price.discountPct, netPrice: cat.price.base, gstRate: cat.price.gstRate, hsn: cat.price.hsn } : { unitPrice: null, total: null }) });
    }
    const unpriced = lines.filter((l) => l.unitPrice == null);
    if (unpriced.length && lines.length > 1) {
      // stores quote one part at a time: an unpriced part is ordered on its own
      throw Object.assign(new HttpError(409, 'order_separately'), { extra: { lines: unpriced.map((l) => ({ code: l.code, name: l.name, qty: l.qty })) } });
    }
    const delivery = ['today', 'tomorrow', 'dayafter'].includes(c.body.delivery) ? c.body.delivery : 'tomorrow';
    const deliveryLoc = geo.loc(c.body.loc) || u.loc || null;
    const one = lines.length === 1 ? lines[0] : null;
    const qtyAll = lines.reduce((a, l) => a + l.qty, 0);
    const summary = one ? one.name : `${lines[0].name.slice(0, 60)} + ${lines.length - 1} more`;
    // the day it is due, as a date in India (a word like "tomorrow" means nothing a day later), and where the drop point came from
    const deliveryDate = new Date(Date.now() + 5.5 * 3600000 + { today: 0, tomorrow: 1, dayafter: 2 }[delivery] * 86400000).toISOString().slice(0, 10);
    const deliveryLocFrom = geo.loc(c.body.loc) ? 'device' : deliveryLoc ? 'saved' : null;
    const base = { id: await store.nextId('GM'), customerId: u.id, qty: qtyAll, part: summary, lines, vehicle: str(c.body.vehicle, 60), delivery, deliveryDate, deliveryLocFrom, state: KB.ORDER_STATE, deliveryLoc, paidAmount: 0, createdAt: now(), ...(c.body.source === 'agent' ? { source: 'agent' } : {}) };
    if (one) Object.assign(base, { stockCode: one.code, partId: one.partId, catalogueCode: one.catalogueCode, listPrice: one.listPrice, discountPct: one.discountPct, netPrice: one.netPrice, gstRate: one.gstRate, hsn: one.hsn });
    let order;
    if (one && one.unitPrice == null) {
      // quote request to up to 3 nearby owners (one quote per owner, from their nearest store)
      const seen = new Set(); const pick = [];
      for (const x of await storesFor(deliveryLoc, u.id)) { if (!seen.has(x.s.ownerId) && pick.length < 3) { seen.add(x.s.ownerId); pick.push(x); } }
      order = { ...base, mode: 'quotes', unitPrice: null, total: null,
        status: pick.length ? 'quoting' : 'no_store', quoteDeadline: minutes(QUOTE_MIN), quotes: pick.map((x) => ({ shopId: x.s.id, ownerId: x.s.ownerId, status: 'pending' })) };
      pick.forEach((x) => push.notify(x.s.ownerId, 'quoteReq', { part: order.part.slice(0, 50), qty: one.qty, min: QUOTE_MIN }, '#/shop'));
    } else {
      const k = ops.cfg();
      const itemsTotal = lines.reduce((a, l) => a + l.total, 0);
      // small orders: the minimum and the delivery fee apply once to the whole cart
      if (itemsTotal < k.minOrder) throw Object.assign(new HttpError(409, 'below_minimum'), { extra: { min: k.minOrder } });
      const plan = await planCart(lines, deliveryLoc, u.id);
      if (!plan.candidates.length && lines.length > 1) {
        // nobody can serve the whole cart: name the lines so the customer can drop them or order them separately
        throw Object.assign(new HttpError(409, 'cart_not_coverable'), { extra: { lines: plan.problems } });
      }
      const deliveryFee = ops.deliveryFeeFor(itemsTotal);
      order = { ...base, mode: 'direct', unitPrice: one ? one.unitPrice : null, itemsTotal, deliveryFee, total: itemsTotal + deliveryFee,
        status: plan.candidates.length ? 'awaiting_store' : 'no_store', candidates: plan.candidates, tried: [], offer: null, problems: plan.problems.length ? plan.problems : undefined };
    }
    order.timeline = [{ s: order.status, at: now() }];
    await store.add('orders', order);
    const placed = order.mode === 'direct' && order.status === 'awaiting_store' ? await nextOffer(order, null) : order;
    if (deps.onOrder) deps.onOrder(placed);
    return [201, await orderView(placed, u)];
  });

  route('GET', '/api/orders/mine', async (c) => {
    const u = requireUser(c);
    const rows = (await store.list('orders', 2000)).filter((o) => o.customerId === u.id || o.riderId === u.id).slice(0, 40);
    return Promise.all(rows.map(async (o) => orderView(await settleDue('order', o), u)));
  });

  // A store's sales at a glance (all of its orders, not a page of them), for the warehouse's Sales tab.
  route('GET', '/api/shop/sales', async (c) => {
    const u = requireUser(c, ['shop']);
    const mine = (await store.list('orders', 100000)).filter((o) => ownerOf(o) === u.id);
    const ist = (iso) => new Date(Date.parse(iso || 0) + 5.5 * 3600000).toISOString(); // dates as people in India read them
    const today = ist(new Date().toISOString()).slice(0, 10); const month = today.slice(0, 7);
    const sold = mine.filter((o) => ['placed', 'packed', 'out_for_delivery', 'delivered'].includes(o.status) && o.total);
    const at = (o) => ist(o.acceptedAt || o.createdAt);
    const sum = (list) => ({ orders: list.length, amount: list.reduce((a, o) => a + (o.total || 0), 0), paid: list.reduce((a, o) => a + (o.paidAmount || 0), 0) });
    return {
      today: sum(sold.filter((o) => at(o).slice(0, 10) === today)), month: sum(sold.filter((o) => at(o).slice(0, 7) === month)),
      deliveredMonth: mine.filter((o) => o.status === 'delivered' && ist(o.deliveredAt || o.createdAt).slice(0, 7) === month).length,
      open: mine.filter((o) => ['placed', 'packed', 'out_for_delivery'].includes(o.status)).length,
      due: sold.reduce((a, o) => a + dueOf('order', o), 0),
    };
  });

  route('GET', '/api/orders/queue', async (c) => {
    const u = requireUser(c, ['shop']);
    const rows = (await store.list('orders', 2000)).filter((o) => u.role === 'admin' || involved(o, u)).slice(0, 150);
    return Promise.all(rows.map((o) => orderView(o, u)));
  });

  route('GET', '/api/orders/:id', async (c) => {
    const u = requireUser(c);
    const o = await settleDue('order', await store.get('orders', c.params.id));
    if (!o) throw new HttpError(404, 'not_found');
    return orderView(o, u);
  });

  route('GET', '/api/riders', async (c) => {
    requireUser(c, ['shop']);
    return (await store.list('users', 5000)).filter((x) => x.role === 'rider' && x.approved && !x.blocked && !x.deleted).map(auth.publicUser);
  });

  // ---------------------------------------------------------------- riders ----
  // Like a ride-hailing app: a packed order is offered to online riders near the store and the first to accept gets it.
  // The rider goes to the store, picks up (the customer's code is created then) and delivers. One trip at a time.
  const RIDER_KM = () => Number(process.env.RIDER_KM || 10);
  const RIDER_SEARCH_MIN = () => Number(process.env.RIDER_SEARCH_MINUTES || 5);
  const onTrip = (o) => !!o.riderId && ['packed', 'out_for_delivery'].includes(o.status);
  const DELIVERY_PROBLEMS = ['not_reachable', 'refused', 'wrong_address', 'no_code', 'vehicle'];
  const dpOpen = (o) => !!(o.deliveryProblem && !o.deliveryProblem.decided);
  const searchOpen = (o) => !!(o.status === 'packed' && !o.riderId && !o.selfDelivery && o.riderSearch && Date.parse(o.riderSearch.expiresAt) > Date.now());
  const newSearch = (skips) => ({ at: now(), expiresAt: new Date(Date.now() + RIDER_SEARCH_MIN() * 60000).toISOString(), skips: skips || [] });
  const tripKm = (s, o) => (s && s.loc && o.deliveryLoc ? geo.km(s.loc, o.deliveryLoc) : 0) || 0;
  async function ridersNear(s, except) {
    if (!s || !s.loc) return [];
    const fresh = Date.now() - 30 * 60000;
    const busy = new Set((await store.list('orders', 2000)).filter(onTrip).map((o) => o.riderId));
    return (await store.list('users', 5000))
      .filter((x) => x.role === 'rider' && x.online && x.approved && !x.blocked && !x.deleted && x.loc && Date.parse(x.locAt || 0) > fresh && !busy.has(x.id) && !(except || []).includes(x.id))
      .map((x) => ({ u: x, km: geo.km(s.loc, x.loc) }))
      .filter((x) => x.km != null && x.km <= RIDER_KM())
      .sort((a, b) => a.km - b.km);
  }
  async function callRiders(o) {
    const s = await storeById(o.shopId);
    const near = await ridersNear(s, o.riderSearch ? o.riderSearch.skips : []);
    const pay = geo.riderPay(tripKm(s, o));
    near.slice(0, 10).forEach((x) => push.notify(x.u.id, 'riderOffer', { store: s.name.slice(0, 40), pay, km: x.km }, '#/deliveries'));
    return near.length;
  }

  route('POST', '/api/rider/status', async (c) => {
    const u = requireUser(c, ['rider']);
    const l = geo.loc(c.body);
    const online = !!c.body.online;
    need(!online || l || u.loc, 'location_required');
    if (online && !u.approved) throw new HttpError(403, 'not_approved');
    return me(await store.update('users', u.id, { online, loc: l || u.loc, locAt: l ? now() : u.locAt }));
  });

  route('GET', '/api/rider/offers', async (c) => {
    const u = requireUser(c, ['rider']);
    if (!u.approved || !u.online) return [];
    const orders = await store.list('orders', 2000);
    if (orders.some((o) => onTrip(o) && o.riderId === u.id)) return [];
    if (!u.loc || !(Date.parse(u.locAt || 0) > Date.now() - 30 * 60000)) return []; // no recent position, no offers
    const here = u.loc; // kept fresh by the rider's heartbeat and trips, so no position travels in a URL
    const out = [];
    for (const o of orders.filter(searchOpen)) {
      if (o.riderSearch.skips.includes(u.id)) continue;
      const s = await storeById(o.shopId);
      if (!s || !s.loc) continue;
      const toStore = geo.km(here, s.loc);
      if (toStore == null || toStore > RIDER_KM()) continue;
      const trip = tripKm(s, o);
      // the customer's exact spot is shown only after accepting
      out.push({ id: o.id, part: o.part, partSum: partSumOf(o), qty: o.qty, items: ops.linesOf(o).length, pay: geo.riderPay(trip), cash: dueOf('order', o), expiresAt: o.riderSearch.expiresAt,
        pickup: { name: s.name, km: toStore, eta: geo.etaMinutes(toStore), approx: geo.approx(s.loc) }, drop: { km: trip, approx: geo.approx(o.deliveryLoc) } });
    }
    return out.sort((a, b) => a.pickup.km - b.pickup.km).slice(0, 10);
  });

  route('POST', '/api/orders/:id/rider-accept', async (c) => {
    const u = requireUser(c, ['rider']);
    if (!u.approved) throw new HttpError(403, 'not_approved');
    if (!u.online) throw new HttpError(409, 'go_online');
    const o0 = await store.get('orders', c.params.id);
    if (!o0) throw new HttpError(404, 'not_found');
    if (!searchOpen(o0) || o0.riderSearch.skips.includes(u.id)) throw new HttpError(409, 'trip_taken');
    // the same distance rule as the offer list: an order id alone is not enough to take a trip
    const s = await storeById(o0.shopId);
    const fresh = u.locAt && Date.parse(u.locAt) > Date.now() - 30 * 60000;
    const away = s && s.loc && u.loc && fresh ? geo.km(u.loc, s.loc) : null;
    if (away == null || away > RIDER_KM()) throw new HttpError(409, 'too_far');
    if ((await store.list('orders', 2000)).some((o) => onTrip(o) && o.riderId === u.id)) throw new HttpError(409, 'finish_current_trip');
    // only one rider can win, even if two tap at the same moment (the store's own dispatch takes the same lock)
    if (!(await store.claim(`rideraccept:${o0.id}:${o0.riderSearch.at}`, 6 * 3600))) throw new HttpError(409, 'trip_taken');
    const o = await store.get('orders', o0.id);
    if (!searchOpen(o)) { if (!o.riderId && !o.selfDelivery) await store.kvDel(`rideraccept:${o0.id}:${o0.riderSearch.at}`); throw new HttpError(409, 'trip_taken'); }
    const trip = tripKm(s, o);
    const up = await store.update('orders', o.id, { riderId: u.id, riderStage: 'to_store', riderAcceptedAt: now(), riderPay: geo.riderPay(trip), riderPayAtAccept: geo.riderPay(trip), riderKm: trip, riderSearch: null, riderLoc: u.loc || null, timeline: tl(o, 'rider_assigned', u.id) });
    push.notify(ownerOf(o), 'riderAccepted', { name: u.name, part: o.part.slice(0, 40) }, '#/shop');
    return orderView(up, u);
  });

  route('POST', '/api/orders/:id/rider-skip', async (c) => {
    const u = requireUser(c, ['rider']);
    const o = await store.get('orders', c.params.id);
    if (o && searchOpen(o) && !o.riderSearch.skips.includes(u.id)) await store.update('orders', o.id, { riderSearch: { ...o.riderSearch, skips: [...o.riderSearch.skips, u.id] } });
    return { ok: true };
  });

  // The store asks again (the first search timed out, or nobody was online).
  route('POST', '/api/orders/:id/find-rider', async (c) => {
    const u = requireUser(c, ['shop']);
    const o = await store.get('orders', c.params.id);
    if (!o || (ownerOf(o) !== u.id && u.role !== 'admin')) throw new HttpError(404, 'not_found');
    if (o.status !== 'packed' || o.riderId || o.selfDelivery) throw new HttpError(409, 'bad_transition');
    if (searchOpen(o)) throw new HttpError(409, 'search_open'); // a new search would change the accept lock mid-search
    limit('findrider:' + o.id, 12, 3600000);
    // riders who skipped or gave this trip back are not asked again
    const up = await store.update('orders', o.id, { riderSearch: newSearch(o.riderSearch ? o.riderSearch.skips : []) });
    return { ...(await orderView(up, u)), ridersNearby: await callRiders(up) };
  });

  route('GET', '/api/rider/summary', async (c) => {
    const u = requireUser(c, ['rider']);
    const orders = await store.list('orders', 5000);
    const done = orders.filter((o) => o.riderId === u.id && o.status === 'delivered');
    const at = (o) => o.deliveredAt || o.createdAt;
    const day = (iso) => new Date(Date.parse(iso) + 330 * 60000).toISOString().slice(0, 10); // India time: "today" starts at midnight IST
    const today = day(now()); const weekAgo = Date.now() - 7 * 86400000;
    const pick = (rows) => ({ trips: rows.length, earned: rows.reduce((a, o) => a + (o.riderPay || 0), 0), km: Math.round(rows.reduce((a, o) => a + (o.riderKm || 0), 0) * 10) / 10 });
    // cash taken at the door belongs to the store until the store confirms the rider handed it over
    const e = await growth.riderEarnings(u);
    return {
      online: !!u.online, approved: !!u.approved, vehicleNo: u.vehicleNo || '', balance: e.balance, cashHeld: e.cashHeld, cashByStore: e.cashByStore,
      today: pick(done.filter((o) => day(at(o)) === today)), week: pick(done.filter((o) => Date.parse(at(o)) > weekAgo)),
      recent: done.slice(0, 8).map((o) => ({ id: o.id, part: o.part, partSum: partSumOf(o), pay: o.riderPay || 0, km: o.riderKm || null, at: at(o) })),
    };
  });

  // The store that holds the offer accepts or passes it on.
  route('POST', '/api/orders/:id/offer', async (c) => {
    const u = requireUser(c, ['shop']);
    let o = await store.get('orders', c.params.id);
    if (!o) throw new HttpError(404, 'not_found');
    o = await settle(o);
    if (o.status !== 'awaiting_store' || !o.offer || (ownerOf(o.offer) !== u.id && u.role !== 'admin')) throw new HttpError(409, 'offer_gone');
    if (c.body.action === 'accept') {
      const storeId = o.offer.shopId; const transfers = o.offer.transfers || [];
      const fromOf = (code) => (transfers.find((t) => t.code === code) || {}).from || null;
      const lines = ops.linesOf(o).map((l) => ({ ...l, from: fromOf(l.code) }));
      const alloc = lines.map((l) => ({ storeId: l.from || storeId, code: l.code, qty: l.qty, reason: l.from ? 'transfer' : 'sale' }));
      // all or nothing: if any line is short (at the store or the sibling it tops up from), the next store gets the offer
      const r = await ops.reserveCart(alloc, { orderId: o.id, by: u.id });
      if (!r.ok) { await nextOffer(o, 'out_of_stock'); return { passed: true, reason: 'out_of_stock' }; }
      const s = await storeById(storeId);
      const up = await store.update('orders', o.id, {
        reserved: true, status: 'placed', shopId: storeId, ownerId: ownerOf(o.offer), lines, alloc, transfers, transferPending: transfers.length > 0,
        offer: null, acceptedAt: now(), tried: [...(o.tried || []), { shopId: storeId, ownerId: ownerOf(o.offer), result: 'accepted' }], timeline: tl(o, 'placed', u.id),
      });
      push.notify(o.customerId, 'storeAccepted', { name: s ? s.name : u.name, part: o.part.slice(0, 40) }, '#/orders');
      return orderView(up, u);
    }
    if (c.body.action === 'decline') { await nextOffer(o, 'declined'); return { passed: true }; } // the store no longer sees the order
    throw new HttpError(400, 'bad_action');
  });

  // A store answers a quote request: one fixed price and delivery time, or a pass.
  route('POST', '/api/orders/:id/quote', async (c) => {
    const u = requireUser(c, ['shop']);
    let o = await store.get('orders', c.params.id);
    if (!o) throw new HttpError(404, 'not_found');
    o = await settle(o);
    const q = (o.quotes || []).find((x) => ownerOf(x) === u.id);
    if (o.status !== 'quoting' || !q || q.status !== 'pending') throw new HttpError(409, 'quote_closed');
    let patch;
    if (c.body.decline) patch = { status: 'declined', at: now() };
    else {
      const unitPrice = intIn(c.body.unitPrice, 1, 200000);
      const etaHours = intIn(c.body.etaHours, 1, 96);
      need(unitPrice, 'bad_price'); need(etaHours, 'bad_eta');
      patch = { status: 'quoted', unitPrice, etaHours, note: str(c.body.note, 80), at: now() };
    }
    const quotes = o.quotes.map((x) => (x === q ? { ...x, ...patch } : x));
    const up = await store.update('orders', o.id, { quotes });
    if (patch.status === 'quoted') push.notify(o.customerId, 'quoteIn', { name: u.name, total: (patch.unitPrice * o.qty).toLocaleString('en-IN') }, '#/orders');
    if (quotes.every((x) => x.status !== 'pending') && !quotes.some((x) => x.status === 'quoted')) return orderView(await store.update('orders', o.id, { status: 'no_store', timeline: tl(o, 'no_store') }), u);
    return orderView(up, u);
  });

  // The customer picks one quote. The others are told they were not chosen.
  route('POST', '/api/orders/:id/choose', async (c) => {
    const u = requireUser(c);
    const o = await store.get('orders', c.params.id);
    if (!o || o.customerId !== u.id) throw new HttpError(404, 'not_found');
    if (o.status !== 'quoting') throw new HttpError(409, 'bad_transition');
    const q = o.quotes.find((x) => x.shopId === str(c.body.shopId, 20) && x.status === 'quoted');
    need(q, 'bad_quote');
    const quotes = o.quotes.map((x) => (x.shopId === q.shopId ? { ...x, status: 'won' } : x.status === 'quoted' ? { ...x, status: 'lost' } : x));
    const alloc = [{ storeId: q.shopId, code: o.stockCode, qty: o.qty, reason: 'sale' }];
    if (!(await ops.reserveCart(alloc, { orderId: o.id, by: u.id })).ok) throw new HttpError(409, 'out_of_stock');
    const itemsTotal = q.unitPrice * o.qty; const deliveryFee = ops.deliveryFeeFor(itemsTotal);
    const lines = ops.linesOf(o).map((l) => ({ ...l, unitPrice: q.unitPrice, total: itemsTotal }));
    const up = await store.update('orders', o.id, { reserved: true, quotes, shopId: q.shopId, ownerId: ownerOf(q), lines, alloc, unitPrice: q.unitPrice, itemsTotal, deliveryFee, total: itemsTotal + deliveryFee, etaHours: q.etaHours, status: 'placed', acceptedAt: now(), timeline: tl(o, 'placed', u.id) });
    push.notify(ownerOf(q), 'quoteWon', { part: o.part.slice(0, 40), total: (q.unitPrice * o.qty).toLocaleString('en-IN') }, '#/shop');
    if (deps.onOrderPlacedFromQuote) deps.onOrderPlacedFromQuote(up);
    return orderView(up, u);
  });

  // A cancel waits for any payment being saved on the same order, so money recorded at that instant is never missed.
  route('POST', '/api/orders/:id/status', (c) => (str(c.body.status, 20) === 'cancelled' ? withLock(moneyKey('order', c.params.id), () => orderStatus(c)) : orderStatus(c)));
  async function orderStatus(c) {
    const u = requireUser(c);
    const o = await store.get('orders', c.params.id);
    if (!o) throw new HttpError(404, 'not_found');
    const to = str(c.body.status, 20);
    let patch;
    const mine = u.role === 'admin' || (u.role === 'shop' && ownerOf(o) === u.id);
    if (mine && o.status === 'placed' && to === 'packed') {
      // a cart topped up from a sibling store waits until those parts are physically at the delivering store
      if (o.transferPending) throw Object.assign(new HttpError(409, 'transfers_pending'), { extra: { transfers: o.transfers } });
      patch = { status: 'packed', riderSearch: newSearch([]) }; // nearby riders are asked straight away
    }
    else if (mine && o.status === 'packed' && o.riderId && o.riderStage === 'at_store' && to === 'out_for_delivery') {
      // the store hands the parts to the rider at its counter: only then does the customer get the code
      const r = await userById(o.riderId);
      const deliveryCode = String(crypto.randomInt(1000, 10000));
      patch = { status: 'out_for_delivery', riderStage: null, pickedUpAt: now(), handedOverBy: u.id, selfDelivery: false, deliveryCode };
      push.notify(o.customerId, 'dispatched', { name: r ? r.name : '', code: deliveryCode }, '#/orders');
    }
    else if (mine && o.status === 'packed' && to === 'rider_assigned') {
      // the store picks a rider it knows: the same trip as an accepted offer (to the store, "at the store", handed over
      // at the counter, and only then the customer's code)
      if (o.riderId || o.selfDelivery) throw new HttpError(409, 'rider_assigned');
      const rider = await userById(str(c.body.riderId, 20));
      need(rider && rider.role === 'rider' && rider.approved && !rider.blocked && !rider.deleted, 'bad_rider');
      if ((await store.list('orders', 2000)).some((x) => onTrip(x) && x.riderId === rider.id)) throw new HttpError(409, 'rider_busy');
      const s = await storeById(o.shopId); const trip = tripKm(s, o);
      if (searchOpen(o) && !(await store.claim(`rideraccept:${o.id}:${o.riderSearch.at}`, 6 * 3600))) throw new HttpError(409, 'rider_assigned');
      patch = { riderId: rider.id, riderStage: 'to_store', riderAcceptedAt: now(), riderAssignedBy: u.id, riderPay: geo.riderPay(trip), riderPayAtAccept: geo.riderPay(trip), riderKm: trip, riderSearch: null, riderLoc: rider.loc || null };
      push.notify(rider.id, 'assignedPickup', { store: s ? s.name : u.name, part: o.part.slice(0, 40) }, '#/deliveries');
    }
    else if (mine && o.status === 'packed' && to === 'out_for_delivery') {
      if (o.riderId) throw new HttpError(409, 'rider_assigned'); // a rider accepted and is on the way to the store
      // while riders are being asked, the store takes the same lock a rider takes to accept, so only one side wins
      const lock = async () => { if (searchOpen(o) && !(await store.claim(`rideraccept:${o.id}:${o.riderSearch.at}`, 6 * 3600))) throw new HttpError(409, 'rider_assigned'); };
      // proof of delivery: only the customer sees this code and gives it to whoever hands over the parts
      const deliveryCode = String(crypto.randomInt(1000, 10000));
      if (c.body.self === true) {
        const s = await storeById(o.shopId);
        await lock();
        patch = { status: 'out_for_delivery', riderId: null, selfDelivery: true, riderSearch: null, deliveryCode };
        push.notify(o.customerId, 'dispatched', { name: s ? s.name : u.name, code: deliveryCode }, '#/orders');
      } else {
        const rider = await userById(str(c.body.riderId, 20));
        need(rider && rider.role === 'rider' && rider.approved && !rider.blocked, 'bad_rider');
        if ((await store.list('orders', 2000)).some((x) => onTrip(x) && x.riderId === rider.id)) throw new HttpError(409, 'rider_busy');
        const trip = tripKm(await storeById(o.shopId), o);
        await lock();
        // the store said the rider is at its counter now ("Rider is here: hand over now"): a handover, recorded as one
        patch = { status: 'out_for_delivery', riderId: rider.id, selfDelivery: false, riderSearch: null, riderPay: geo.riderPay(trip), riderPayAtAccept: geo.riderPay(trip), riderKm: trip, pickedUpAt: now(), deliveryCode,
          riderAssignedBy: u.id, riderAcceptedAt: now(), riderAtStoreAt: now(), handedOverBy: u.id };
        push.notify(rider.id, 'assigned', { part: o.part.slice(0, 60) }, '#/deliveries');
        push.notify(o.customerId, 'dispatched', { name: rider.name, code: deliveryCode }, '#/orders');
      }
    } else if (u.id === o.riderId && o.status === 'packed' && o.riderStage === 'to_store' && to === 'at_store') {
      patch = { riderStage: 'at_store', riderAtStoreAt: now() };
      push.notify(ownerOf(o), 'riderAtStore', { name: u.name }, '#/shop');
    } else if (o.riderId && to === 'released' && ((o.status === 'packed' && (u.id === o.riderId || u.role === 'admin' || (mine && (o.riderStage === 'to_store'
        || Date.parse(o.riderAtStoreAt || 0) < Date.now() - Number(process.env.RIDER_COUNTER_MINUTES || 15) * 60000))))
      || (u.role === 'admin' && o.status === 'out_for_delivery'))) {
      // before pickup the rider can give the trip back, and the store can drop a rider who is not coming (or who said
      // "at the store" 15 minutes ago and still has not collected); after pickup only staff can take it back, cancelling the code
      if (u.id === o.riderId) limit('release:' + u.id, 5, 3600000);
      const skips = [...((o.riderSearch && o.riderSearch.skips) || []), o.riderId];
      patch = { status: 'packed', riderId: null, riderStage: null, riderPay: null, riderPayAtAccept: null, riderKm: null, riderAcceptedAt: null, riderLoc: null, pickedUpAt: null, deliveryCode: null, riderSearch: newSearch(skips), releasedBy: u.id };
      if (dpOpen(o)) patch.deliveryProblem = { ...o.deliveryProblem, decided: 'released', decidedAt: now(), decidedBy: u.id };
      push.notify(u.id === o.riderId ? ownerOf(o) : o.riderId, 'riderReleased', {}, u.id === o.riderId ? '#/shop' : '#/deliveries');
    } else if ((u.id === o.riderId || (o.selfDelivery && mine)) && o.status === 'out_for_delivery' && to === 'delivery_problem') {
      // after pickup the parts are in someone's hands: whoever carries them says what went wrong; the store or staff decide
      // next (try again with a new code, or take the parts back). Until then the rider is told to bring them back.
      if (dpOpen(o)) throw new HttpError(409, 'problem_open');
      const reason = str(c.body.reason, 20); need(DELIVERY_PROBLEMS.includes(reason), 'bad_reason');
      limit('dproblem:' + o.id, 6, 3600000);
      // cash this rider took at the door for this order and has not handed in yet: it goes back to the store with the parts
      const cash = u.id === o.riderId ? (await store.list('payments', 5000)).filter((p) => p.contextType === 'order' && p.contextId === o.id && p.recordedBy === u.id && p.recordedRole === 'rider'
        && !['razorpay', 'credit_partner'].includes(p.method) && ['recorded', 'confirmed', 'disputed'].includes(p.status) && !p.handedOverAt).reduce((a, p) => a + p.amount, 0) : 0;
      patch = { deliveryProblem: { reason, note: str(c.body.note, 200) || null, at: now(), by: u.id, cash }, deliveryProblems: [...(o.deliveryProblems || []), ...(o.deliveryProblem ? [o.deliveryProblem] : [])].slice(-5) };
      const ws = pushLib.DELIVERY_WHY.store[reason]; const wc = pushLib.DELIVERY_WHY.customer[reason];
      const staffIds = (await store.list('users', 5000)).filter((x) => x.role === 'admin').map((x) => x.id);
      push.notify([...(o.selfDelivery ? [] : [ownerOf(o)]), ...staffIds], 'deliveryProblem', { id: o.id, why_hi: ws.hi, why_en: ws.en }, '#/shop');
      push.notify(o.customerId, 'deliveryProblemCust', { why_hi: wc.hi, why_en: wc.en }, '#/order/' + o.id);
    } else if (mine && o.status === 'out_for_delivery' && dpOpen(o) && to === 'delivery_retry') {
      // the customer is reachable again (or the address is sorted): the same carrier tries again with a fresh code
      limit('dretry:' + o.id, 5, 3600000);
      const deliveryCode = String(crypto.randomInt(1000, 10000));
      const r = o.riderId ? await userById(o.riderId) : null; const s = await storeById(o.shopId);
      patch = { deliveryCode, deliveryProblem: { ...o.deliveryProblem, decided: 'retry', decidedAt: now(), decidedBy: u.id } };
      push.notify(o.customerId, 'dispatched', { name: r ? r.name : s ? s.name : u.name, code: deliveryCode }, '#/orders');
      if (o.riderId) push.notify(o.riderId, 'deliveryRetry', {}, '#/deliveries');
    } else if (mine && o.status === 'out_for_delivery' && dpOpen(o) && to === 'returned_to_store') {
      // the parts are back on the store's counter: the order closes, the stock comes back, and money paid becomes a refund
      // owed (staff see it). Cash the rider took is handed in through "Cash from riders", like any other.
      const reason = str(c.body.reason, 200); need(reason, 'reason_required');
      patch = { status: 'cancelled', cancelledBy: u.role === 'admin' ? 'staff' : 'store', cancelReason: reason, deliveryCode: null, returnedAt: now(),
        deliveryProblem: { ...o.deliveryProblem, decided: 'returned', decidedAt: now(), decidedBy: u.id } };
      if (o.reserved && o.shopId) {
        for (const a of (o.alloc || [{ storeId: o.shopId, code: o.stockCode, qty: o.qty }])) await ops.addBack(a.storeId, a.code, a.qty, { reason: 'cancel', orderId: o.id, by: u.id });
        patch.reserved = false;
      }
      push.notify(o.customerId, 'storeCancelled', { part: String(o.part || '').slice(0, 40), reason }, '#/orders');
      if (o.riderId) push.notify(o.riderId, 'deliveryClosed', {}, '#/deliveries');
    } else if ((u.id === o.riderId || (o.selfDelivery && mine)) && o.status === 'out_for_delivery' && to === 'delivered') {
      if (o.deliveryCode) {
        limit('dcode:' + o.id, 5, 3600000);
        if (!crypto.timingSafeEqual(Buffer.from(String(c.body.code || '').trim().padEnd(4).slice(0, 4)), Buffer.from(o.deliveryCode))) throw new HttpError(400, 'bad_delivery_code');
      }
      // cash on delivery is recorded before the parts are handed over, so every delivered order is paid or on credit
      if (unpaidAtDoor(o) > 0) throw Object.assign(new HttpError(409, 'collect_payment'), { extra: { due: unpaidAtDoor(o) } });
      patch = { status: 'delivered', deliveredAt: now(), deliveryCode: null, deliveredBy: { method: o.deliveryCode ? 'code' : 'none', at: now() } };
      if (dpOpen(o)) patch.deliveryProblem = { ...o.deliveryProblem, decided: 'delivered', decidedAt: now() };
      push.notify(o.customerId, 'delivered', { part: o.part.slice(0, 60) }, '#/orders');
    } else if (to === 'cancelled' && ((u.id === o.customerId && ['awaiting_store', 'quoting', 'placed', 'no_store'].includes(o.status) && !moneyIn(o))
        || (mine && ['awaiting_store', 'quoting', 'placed', 'packed', 'no_store'].includes(o.status)))) {
      // before the parts leave with a rider: the customer while nothing is paid, or the store / staff who cannot fulfil it
      // (with a reason once accepted). Money already paid becomes a refund owed, which staff see and pay back.
      patch = { status: 'cancelled', offer: null };
      if (mine && u.id !== o.customerId) {
        const reason = str(c.body.reason, 200) || (o.cancelRequest && !o.cancelRequest.decided ? o.cancelRequest.reason : null);
        if (['placed', 'packed'].includes(o.status)) need(reason, 'reason_required');
        patch.cancelledBy = u.role === 'admin' ? 'staff' : 'store'; patch.cancelReason = reason || null;
        push.notify(o.customerId, 'storeCancelled', { part: String(o.part || '').slice(0, 40), reason: patch.cancelReason || '' }, '#/orders');
      }
      if (o.cancelRequest && !o.cancelRequest.decided) patch.cancelRequest = { ...o.cancelRequest, decided: 'approved', decidedAt: now(), decidedBy: u.id };
      if (o.riderId) { // the rider is told and the trip is gone
        push.notify(o.riderId, 'tripCancelled', {}, '#/deliveries');
        Object.assign(patch, { riderId: null, riderStage: null, riderSearch: null, riderPay: null, riderPayAtAccept: null, riderKm: null, riderAcceptedAt: null, deliveryCode: null });
      } else if (o.riderSearch) patch.riderSearch = null;
      if (o.reserved && o.shopId) {
        const alloc = o.alloc || [{ storeId: o.shopId, code: o.stockCode, qty: o.qty }];
        for (const a of alloc) await ops.addBack(a.storeId, a.code, a.qty, { reason: 'cancel', orderId: o.id, by: u.id });
        patch.reserved = false;
      }
    }
    else if (u.id === o.customerId && to === 'cancel_request' && (['placed', 'packed'].includes(o.status) || (['awaiting_store', 'quoting'].includes(o.status) && moneyIn(o))) && !(o.cancelRequest && !o.cancelRequest.decided)) {
      // accepted (or paid): the customer asks, the store or staff decide
      const reason = str(c.body.reason, 200); need(reason, 'reason_required');
      patch = { cancelRequest: { by: u.id, reason, at: now() } };
      if (ownerOf(o)) push.notify(ownerOf(o), 'cancelRequest', { part: String(o.part || '').slice(0, 40), reason }, '#/order/' + o.id);
    } else if (mine && to === 'cancel_declined' && o.cancelRequest && !o.cancelRequest.decided) {
      const note = str(c.body.reason, 200); need(note, 'reason_required');
      patch = { cancelRequest: { ...o.cancelRequest, decided: 'declined', note, decidedAt: now(), decidedBy: u.id } };
      push.notify(o.customerId, 'cancelDeclined', { part: String(o.part || '').slice(0, 40), reason: note }, '#/order/' + o.id);
    }
    if (!patch) throw new HttpError(409, 'bad_transition');
    patch.timeline = tl(o, patch.status || to, u.id);
    const wasOpen = searchOpen(o); const wasStatus = o.status; // read before the update: the file store hands back the same object it changes
    const releasedBy = o.riderId;
    const up = await store.update('orders', o.id, patch);
    if (searchOpen(up) && !wasOpen) await callRiders(up);
    if (up.status === 'delivered' && wasStatus !== 'delivered') await ops.issueInvoice(up);
    if (deps.onOrderStatus) deps.onOrderStatus(up);
    if (to === 'released' && u.id === releasedBy) return { id: up.id, status: up.status, released: true }; // no longer theirs to see
    return orderView(up, u);
  }

  // The delivering store confirms that parts moved from its sibling stores have arrived; packing can start.
  route('POST', '/api/orders/:id/transfers-arrived', async (c) => {
    const u = requireUser(c, ['shop']);
    const o = await store.get('orders', c.params.id);
    if (!o || (ownerOf(o) !== u.id && u.role !== 'admin')) throw new HttpError(404, 'not_found');
    if (o.status !== 'placed' || !o.transferPending) throw new HttpError(409, 'bad_transition');
    // only someone working in the delivering store can say the parts are on its counter
    if (u.role !== 'admin' && (await activeStore(c, u)).id !== o.shopId) throw new HttpError(403, 'wrong_store');
    return orderView(await store.update('orders', o.id, { transferPending: false, transfersArrivedAt: now(), transfersConfirmedBy: u.id }), u);
  });

  route('POST', '/api/orders/:id/location', async (c) => {
    const u = requireUser(c);
    limit('loc:' + u.id, 40, 60000);
    const o = await store.get('orders', c.params.id);
    if (!o) throw new HttpError(404, 'not_found');
    const l = geo.loc(c.body);
    need(l, 'bad_location');
    if (u.id === o.riderId && ['packed', 'out_for_delivery'].includes(o.status)) {
      await store.update('users', u.id, { loc: l, locAt: now() });
      return orderView(await store.update('orders', o.id, { riderLoc: l }), u);
    }
    if (o.selfDelivery && o.status === 'out_for_delivery' && (u.role === 'admin' || (u.role === 'shop' && ownerOf(o) === u.id))) return orderView(await store.update('orders', o.id, { riderLoc: l }), u);
    if (u.id === o.customerId && ORDER_OPEN.includes(o.status)) {
      const patch = { deliveryLoc: l };
      // a rider is already on it: pay follows the real trip, but a moved pin can add at most 2 km of pay
      if (o.riderId) {
        const trip = tripKm(await storeById(o.shopId), { deliveryLoc: l });
        const cap = (o.riderPayAtAccept || o.riderPay || geo.riderPay(0)) + Math.round(Number(process.env.RIDER_PER_KM_RS || 8) * 2);
        Object.assign(patch, { riderKm: trip, riderPay: Math.min(geo.riderPay(trip), cap) });
      }
      return orderView(await store.update('orders', o.id, patch), u);
    }
    throw new HttpError(409, 'tracking_stopped');
  });

  // ----------------------------------------------------------------- admin ----
  route('GET', '/api/admin/users', async (c) => {
    requireUser(c, ['admin']);
    const sp = c.url.searchParams;
    const role = sp.get('role');
    const all = (await store.list('users', 5000)).filter((x) => !role || x.role === role);
    // without q / f / offset / limit: the whole list, as the dashboard counts it; with them, one page of people
    if (!['q', 'f', 'offset', 'limit'].some((k) => sp.has(k))) return all.map((x) => ({ ...me(x), blocked: !!x.blocked, createdAt: x.createdAt }));
    const q = str(sp.get('q'), 60).toLowerCase(); const f = sp.get('f') || 'all';
    need(['all', 'waiting'].includes(f), 'bad_filter');
    const offset = sp.has('offset') ? intIn(sp.get('offset'), 0, 100000) : 0; const limit = sp.has('limit') ? intIn(sp.get('limit'), 1, 100) : 30;
    need(offset != null && limit != null, 'bad_page');
    const list = all.filter((x) => x.phone && (f !== 'waiting' || (['mechanic', 'shop', 'rider'].includes(x.role) && !x.approved && !x.blocked))
      && (!q || String(x.name || '').toLowerCase().includes(q) || String(x.phone).includes(q)));
    const items = list.slice(offset, offset + limit).map((x) => ({ ...me(x), blocked: !!x.blocked, createdAt: x.createdAt }));
    return { items, total: list.length, offset, more: offset + items.length < list.length };
  });

  route('POST', '/api/admin/users/:id', async (c) => {
    const a = requireUser(c, ['admin']);
    const x = await userById(c.params.id);
    if (!x) throw new HttpError(404, 'not_found');
    const patch = {};
    if (c.body.role !== undefined) { need(auth.ROLES.includes(c.body.role), 'bad_role'); patch.role = c.body.role; }
    if (c.body.approved !== undefined) patch.approved = !!c.body.approved;
    if (c.body.isWarehouse !== undefined) patch.isWarehouse = !!c.body.isWarehouse;
    if (c.body.blocked !== undefined) { need(x.id !== a.id, 'cannot_block_self'); patch.blocked = !!c.body.blocked; if (patch.blocked) patch.online = false; }
    if (patch.blocked) { const sl = await store.get('sellers', x.id); if (sl && sl.status === 'approved') await store.update('sellers', x.id, { status: 'suspended', reason: 'account_blocked' }); } // a blocked account's shop closes with it
    return me(await store.update('users', x.id, patch));
  });

  // Owner dashboard: business numbers for the last 14 days.
  route('GET', '/api/admin/kpis', async (c) => {
    requireUser(c, ['admin', 'accountant']);
    const [jobs, orders, payments, users] = await Promise.all([store.list('jobs', 5000), store.list('orders', 5000), store.list('payments', 5000), store.list('users', 5000)]);
    const day = (iso) => String(iso || '').slice(0, 10);
    const days = [...Array(14)].map((_, i) => new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10));
    const got = payments.filter((p) => ['captured', 'confirmed', 'recorded'].includes(p.status));
    const series = days.map((d) => ({ day: d, jobs: jobs.filter((j) => day(j.createdAt) === d).length, gmv: got.filter((p) => day(p.createdAt) === d).reduce((a, p) => a + p.amount, 0), orders: orders.filter((o) => day(o.createdAt) === d).length }));
    const accept = jobs.filter((j) => j.acceptedAt && j.createdAt).map((j) => Math.abs(Date.parse(j.acceptedAt) - Date.parse(j.createdAt)) / 60000).filter((m) => m < 120);
    const mechs = users.filter((u) => u.role === 'mechanic' && !u.deleted);
    const gmv = got.reduce((a, p) => a + p.amount, 0);
    const parts = got.filter((p) => p.contextType === 'order').reduce((a, p) => a + p.amount, 0);
    const plans = got.filter((p) => p.contextType === 'plan').reduce((a, p) => a + p.amount, 0);
    const feeRevenue = (await store.list('fees', 5000)).reduce((a, f) => a + f.amount, 0);
    const creditPays = got.filter((p) => p.method === 'credit_partner');
    const creditVolume = creditPays.reduce((a, p) => a + p.amount, 0); const creditCost = creditPays.reduce((a, p) => a + (p.partnerFee || 0), 0);
    const byShop = {};
    orders.filter((o) => o.shopId && o.status !== 'cancelled').forEach((o) => { const k = ownerOf(o); byShop[k] = (byShop[k] || 0) + (o.total || 0); });
    const shops = users.filter((u) => u.role === 'shop' && !u.deleted).map((u) => ({ name: u.name, warehouse: !!u.isWarehouse, sales: byShop[u.id] || 0 })).sort((a, b) => b.sales - a.sales);
    const top = mechs.map((u) => ({ name: u.name, jobs: jobs.filter((j) => j.mechanicId === u.id && j.status === 'completed').length, rating: u.ratingCount ? Math.round(u.ratingSum / u.ratingCount * 10) / 10 : null }))
      .sort((a, b) => b.jobs - a.jobs).slice(0, 5);
    return {
      gmv, partsGmv: parts, repairGmv: gmv - parts - plans, planRevenue: plans, feeRevenue, creditVolume, creditCost, jobs: jobs.length, completed: jobs.filter((j) => j.status === 'completed').length,
      activeJobs: jobs.filter((j) => ACTIVE_JOB.includes(j.status)).length, onlineMechanics: mechs.filter((u) => u.online).length, mechanics: mechs.length,
      medianAcceptMin: accept.length ? Math.round(accept.sort((a, b) => a - b)[Math.floor(accept.length / 2)] * 10) / 10 : null,
      avgRating: mechs.filter((u) => u.ratingCount).length ? Math.round(mechs.reduce((a, u) => a + (u.ratingSum || 0), 0) / Math.max(1, mechs.reduce((a, u) => a + (u.ratingCount || 0), 0)) * 10) / 10 : null,
      onlineShare: got.length ? Math.round(got.filter((p) => p.method === 'razorpay').length / got.length * 100) : 0,
      openOrders: orders.filter((o) => ORDER_OPEN.includes(o.status)).length, series, shops, top,
    };
  });

  route('GET', '/api/admin/jobs', async (c) => {
    const u = requireUser(c, ['admin', 'accountant']);
    const sp = c.url.searchParams;
    if (!['q', 'status', 'offset', 'limit'].some((k) => sp.has(k))) return Promise.all((await store.list('jobs', 200)).map((j) => jobView(j, u)));
    // one page of jobs, newest first: by status ("open" = any live one), and by id, problem, vehicle or a person's name or number
    const q = str(sp.get('q'), 60).toLowerCase(); const status = sp.get('status') || '';
    need(!status || status === 'open' || [...ACTIVE_JOB, 'completed', 'cancelled'].includes(status), 'bad_status');
    const offset = sp.has('offset') ? intIn(sp.get('offset'), 0, 100000) : 0; const limit = sp.has('limit') ? intIn(sp.get('limit'), 1, 100) : 30;
    need(offset != null && limit != null, 'bad_page');
    let jobs = (await store.list('jobs', 5000)).filter((j) => !status || (status === 'open' ? ACTIVE_JOB.includes(j.status) : j.status === status));
    if (q) {
      const people = new Map((await store.list('users', 5000)).map((x) => [x.id, x]));
      const text = (j) => [j.id, j.problem, j.vehicle, j.vehicleReg, ...[people.get(j.customerId), people.get(j.mechanicId)].filter(Boolean).flatMap((x) => [x.name, x.phone])]
        .filter((v) => typeof v === 'string').join(' ').toLowerCase();
      jobs = jobs.filter((j) => text(j).includes(q));
    }
    const page = jobs.slice(offset, offset + limit);
    return { items: await Promise.all(page.map((j) => jobView(j, u))), total: jobs.length, offset, more: offset + page.length < jobs.length };
  });

  // What staff must act on: a driver's open problem report on a job, money paid for an order that never came, and
  // (admins only, they give plans) people asking for an AI plan while online payment is off.
  const owedOf = (o) => refundOwedOf('order', o);
  route('GET', '/api/admin/attention', async (c) => {
    const u = requireUser(c, ['admin', 'accountant']);
    const [jobs, orders, users] = await Promise.all([store.list('jobs', 1000), store.list('orders', 1000), u.role === 'admin' ? store.list('users', 5000) : []]);
    const issues = await Promise.all(jobs.filter((j) => j.issue && !j.issue.closed).slice(0, 50).map((j) => jobView(j, u)));
    const owed = orders.filter((o) => owedOf(o) > 0).slice(0, 50);
    const jobsOwed = jobs.filter((j) => refundOwedOf('job', j) > 0).slice(0, 50); // a cancelled job that had been paid for
    const names = new Map(await Promise.all([...new Set([...owed, ...jobsOwed].map((o) => o.customerId))].map(async (id) => [id, ((await userById(id)) || {}).name || ''])));
    const plans = growth ? growth.PLANS : {};
    return {
      issues,
      refunds: [
        ...owed.map((o) => ({ kind: 'order', id: o.id, status: o.status, part: o.part, qty: o.qty, customer: names.get(o.customerId) || '', paid: o.paidAmount || 0, refunded: o.refunded || 0, owed: owedOf(o), createdAt: o.createdAt })),
        ...jobsOwed.map((j) => ({ kind: 'job', id: j.id, status: j.status, part: j.problem, qty: 1, customer: names.get(j.customerId) || '', paid: j.paidAmount || 0, refunded: j.refunded || 0, owed: refundOwedOf('job', j), createdAt: j.createdAt })),
      ],
      planRequests: users.filter((x) => x.planRequest && plans[x.planRequest.planId] && !x.blocked && !x.deleted)
        .sort((a, b) => String(b.planRequest.at).localeCompare(String(a.planRequest.at))).slice(0, 50)
        .map((x) => { const p = plans[x.planRequest.planId]; return { userId: x.id, name: x.name || '', phone: x.phone || '', role: x.role, planId: p.id, plan: { en: p.en, hi: p.hi }, price: p.price, at: x.planRequest.at }; }),
    };
  });
  // The same hand refund for a repair job that was paid for and then cancelled.
  route('POST', '/api/admin/jobs/:id/refund', async (c) => {
    const u = requireUser(c, ['admin', 'accountant']);
    const j0 = await store.get('jobs', c.params.id);
    if (!j0) throw new HttpError(404, 'not_found');
    return withLock(moneyKey('job', j0.id), async () => {
      const j = await store.get('jobs', j0.id);
      const reference = str(c.body.reference, 60); need(reference, 'reference_required_for_manual_refund');
      if ((j.refunds || []).some((x) => x.reference === reference)) return j;
      const owed = refundOwedOf('job', j);
      if (owed <= 0) throw new HttpError(409, 'nothing_due');
      const amount = Number.isInteger(c.body.amount) ? c.body.amount : owed;
      need(amount >= 1 && amount <= owed, 'bad_amount');
      const up = await store.update('jobs', j.id, { refunded: (j.refunded || 0) + amount, refunds: [...(j.refunds || []), { amount, reference, by: u.id, at: now() }] });
      push.notify(j.customerId, 'refunded', { amount: amount.toLocaleString('en-IN') }, '#/job/' + j.id);
      return up;
    });
  });
  // A refund for an order that never came, made by hand (cash, UPI, bank) or in the Razorpay dashboard: staff record it here.
  route('POST', '/api/admin/orders/:id/refund', async (c) => {
    const u = requireUser(c, ['admin', 'accountant']);
    const o0 = await store.get('orders', c.params.id);
    if (!o0) throw new HttpError(404, 'not_found');
    // one refund at a time per order; the same reference twice is the same refund (a repeated tap), never a second one
    return withLock(moneyKey('order', o0.id), async () => {
      const o = await store.get('orders', o0.id);
      const reference = str(c.body.reference, 60); need(reference, 'reference_required_for_manual_refund');
      const same = (o.refunds || []).find((x) => x.reference === reference);
      if (same) return o;
      const owed = owedOf(o);
      if (owed <= 0) throw new HttpError(409, 'nothing_due');
      const amount = Number.isInteger(c.body.amount) ? c.body.amount : owed;
      need(amount >= 1 && amount <= owed, 'bad_amount');
      const refunds = [...(o.refunds || []), { amount, reference, by: u.id, at: now() }];
      const up = await store.update('orders', o.id, { refunded: (o.refunded || 0) + amount, refunds });
      push.notify(o.customerId, 'refunded', { amount: amount.toLocaleString('en-IN') }, '#/order/' + o.id);
      return up;
    });
  });

  route('GET', '/api/admin/ratings', async (c) => {
    requireUser(c, ['admin']);
    return store.list('ratings', 300);
  });

  route('POST', '/api/admin/ratings/:id/hide', async (c) => {
    requireUser(c, ['admin']);
    const r = await store.update('ratings', c.params.id, { hidden: c.body.hidden !== false });
    if (!r) throw new HttpError(404, 'not_found');
    return r;
  });

  growth = registerGrowth(route, { store, HttpError, need, str, limit, requireUser, intIn, userById, push, now, pay, auth, geo, KB, jobView, ACTIVE_JOB, tl, phoneOf });
  ops = registerOps(route, { store, HttpError, need, str, limit, requireUser, intIn, userById, push, now, catalogue, KB, pay, tl, activeStore, storeById });
  market = registerMarket(route, { store, HttpError, need, str, limit, requireUser, intIn, userById, push, now, pay, withLock });
  registerCredit(route, { store, HttpError, need, str, limit, requireUser, loadCtx, dueOf, applyPayment, push, now, ACTIVE_JOB });
  return growth;
};
