'use strict';
/*
 * Growth and money rules: platform fee with incentives, referrals, KYC, reputation, AI-diagnosis plans,
 * and the walk-in customer flow that keeps repeat work inside the app.
 *
 * FEE (on labour and parts the mechanic supplies; parts bought through us carry no fee, we earn on them):
 *   a customer the mechanic brought onto the app (onboarded) .... FEE_OWN_PCT   (default 3%)
 *   any other customer ....................................... FEE_BASE_PCT  (default 12%) minus discounts:
 *      KYC verified -2 | profile complete -1 | 1-2 / 3-5 / 6+ verified referrals -1 / -2 / -3
 *      5+ / 15+ customers onboarded -1 / -2 | rating 4.5+ with 10+ reviews -1        floor FEE_MIN_PCT (3%)
 */
const crypto = require('crypto');
const catalogue = require('./catalogue');
const rep = require('./reputation');
const llm = require('./llm');
const agent = require('./agent');
const stt = require('./stt');
const log = require('./log');

const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : Number(process.env[k]));
const cfg = () => ({
  base: env('FEE_BASE_PCT', 12), own: env('FEE_OWN_PCT', 3), min: env('FEE_MIN_PCT', 3),
  refBonus: env('REF_BONUS_RS', 50), refBonusMax: env('REF_BONUS_MAX_RS', 100), checkupCredit: env('CHECKUP_CREDIT_RS', 10), onboardBonus: env('ONBOARD_BONUS_RS', 50), onboardMinBill: env('ONBOARD_MIN_BILL_RS', 300),
  freeAi: env('AI_FREE_PER_MONTH', 3), warrantyDays: env('WARRANTY_DAYS', 15),
});

// Sample plans: change prices and quotas to taste (or set PLANS_JSON). A plan's quota is a pool for its whole period.
const PLANS = (() => {
  const d = {
    monthly: { id: 'monthly', price: 99, days: 30, quota: 20, hi: 'मासिक', en: 'Monthly' },
    quarterly: { id: 'quarterly', price: 249, days: 91, quota: 70, hi: 'तिमाही', en: 'Quarterly' },
    yearly: { id: 'yearly', price: 799, days: 365, quota: 300, hi: 'सालाना', en: 'Yearly' },
  };
  try { if (process.env.PLANS_JSON) return { ...d, ...JSON.parse(process.env.PLANS_JSON) }; } catch (e) { /* keep defaults */ }
  return d;
})();

const monthKey = () => new Date().toISOString().slice(0, 7);

/**
 * Reward for a referrer's Nth KYC-verified referral (same for every role):
 * 1-10 base (₹50), 11-20 1.1x, 21-30 1.2x ... 91-100 1.9x, then a flat REF_BONUS_MAX_RS (₹100) from the 101st.
 */
function refReward(n, base = cfg().refBonus, max = cfg().refBonusMax) {
  n = Math.max(1, Math.floor(Number(n) || 1));
  if (n > 100) return max;
  return Math.min(max, Math.round(base * (10 + Math.floor((n - 1) / 10)) / 10));
}
/** Where a referrer stands: the amount for the next verified referral and when it next goes up. */
function refTier(paid) {
  const n = (paid || 0) + 1;
  const nextAt = n > 100 ? null : n > 90 ? 101 : Math.ceil(n / 10) * 10 + 1;
  return { next: n, amount: refReward(n), multiplier: n > 100 ? Math.round((cfg().refBonusMax / cfg().refBonus) * 10) / 10 : (10 + Math.floor((n - 1) / 10)) / 10, nextAt, nextAmount: nextAt ? refReward(nextAt) : null };
}
const REWARD_FORMS = ['cash', 'credits', 'checks'];

module.exports = function register(route, h) {
  const { store, HttpError, need, str, limit, requireUser, intIn, userById, push, now, pay, auth, geo, KB, jobView, ACTIVE_JOB, tl } = h;
  const C = () => cfg();

  // ------------------------------------------------------------ referral codes ----
  const codeFor = (id) => 'GM' + crypto.createHash('sha256').update('ref:' + id).digest('hex').slice(0, 6).toUpperCase();
  async function ensureRefCode(u) {
    if (u.refCode) return u;
    const code = codeFor(u.id);
    await store.kvSet('ref:' + code, u.id);
    return store.update('users', u.id, { refCode: code });
  }
  async function userByCode(code) {
    const c = str(code, 12).toUpperCase();
    if (!/^GM[0-9A-F]{6}$/.test(c)) return null;
    const id = await store.kvGet('ref:' + c);
    return id ? userById(id) : null;
  }

  // -------------------------------------------------------------- statistics ----
  async function stats(u) {
    const [users, jobs, orders] = await Promise.all([store.list('users', 5000), store.list('jobs', 5000), store.list('orders', 5000)]);
    const refs = users.filter((x) => x.referredBy === u.id);
    const verifiedRefs = refs.filter((x) => x.kyc && x.kyc.status === 'verified').length;
    const onboarded = users.filter((x) => x.onboardedBy === u.id && x.phoneVerified).length;
    const kycVerified = !!(u.kyc && u.kyc.status === 'verified');
    const profile = { mechanic: [u.name, (u.skills || []).length, u.loc, u.kind], shop: [u.name, u.loc, u.radiusKm, u.kind], rider: [u.name, u.kind, u.loc], customer: [u.name, (u.vehicles || []).length] }[u.role] || [u.name];
    const base = { kycVerified, verifiedRefs, onboarded, profileDone: profile.filter(Boolean).length, profileTotal: profile.length };
    if (u.role === 'mechanic') {
      const mine = jobs.filter((j) => j.mechanicId === u.id);
      const done = mine.filter((j) => j.status === 'completed').length;
      return { ...base, worked: done, attempted: done + mine.filter((j) => j.status === 'cancelled').length, refs: refs.length };
    }
    if (u.role === 'shop') {
      const mine = orders.filter((o) => (o.ownerId || o.shopId) === u.id);
      const done = mine.filter((o) => o.status === 'delivered').length;
      const passed = orders.reduce((a, o) => a + (o.tried || []).filter((t) => (t.ownerId || t.shopId) === u.id && ['declined', 'expired'].includes(t.result)).length, 0);
      return { ...base, worked: done, attempted: mine.filter((o) => o.status !== 'cancelled').length + passed, refs: refs.length };
    }
    if (u.role === 'rider') {
      const mine = orders.filter((o) => o.riderId === u.id);
      return { ...base, worked: mine.filter((o) => o.status === 'delivered').length, attempted: mine.length, refs: refs.length };
    }
    const mine = jobs.filter((j) => j.customerId === u.id);
    const paid = mine.filter((j) => j.status === 'completed').length;
    return { ...base, worked: paid, attempted: paid + mine.filter((j) => j.status === 'billed').length, refs: refs.length };
  }

  async function refreshReputation(userId) {
    const u = await userById(userId);
    if (!u || !['mechanic', 'shop', 'rider', 'customer'].includes(u.role)) return null;
    const r = rep.compute(u.role, await stats(u), u.ratingSum, u.ratingCount);
    await store.update('users', u.id, { rep: { points: r.points, app: r.app, overall: r.overall, tier: r.tier, at: now() } });
    return r;
  }

  // --------------------------------------------------------------------- fee ----
  /** Fee for one job bill. The mechanic sees the percentage and the reasons before and after billing. */
  async function feeFor(mech, job, bill) {
    const k = C();
    const cust = await userById(job.customerId);
    const catTotal = bill.items.filter((it) => it.catalogueCode).reduce((a, it) => a + it.qty * it.price, 0); // bought through us: no fee
    const base = Math.max(0, bill.total - catTotal);
    const reasons = [];
    let pct;
    if (cust && cust.onboardedBy === mech.id) { pct = k.own; reasons.push({ key: 'own_customer', off: k.base - k.own }); }
    else {
      const s = await stats(mech);
      pct = k.base;
      const take = (key, off) => { if (off > 0) { pct -= off; reasons.push({ key, off }); } };
      take('kyc', s.kycVerified ? 2 : 0);
      take('profile', s.profileDone >= s.profileTotal ? 1 : 0);
      take('referrals', s.verifiedRefs >= 6 ? 3 : s.verifiedRefs >= 3 ? 2 : s.verifiedRefs >= 1 ? 1 : 0);
      take('onboarded', s.onboarded >= 15 ? 2 : s.onboarded >= 5 ? 1 : 0);
      take('rating', (mech.ratingCount || 0) >= 10 && mech.ratingSum / mech.ratingCount >= 4.5 ? 1 : 0);
      pct = Math.max(k.min, pct);
    }
    return { pct, base, amount: Math.round(base * pct / 100), reasons, catalogueTotal: catTotal };
  }

  // ----------------------------------------------------------- wallet bonuses ----
  async function bonus(userId, kind, amount, refId) {
    if (!amount) return null;
    if (!(await store.claim(`bonus:${kind}:${refId}`, 20 * 365 * 86400))) return null;
    return store.add('wallet', { id: await store.nextId('WL'), userId, kind, amount, refId, createdAt: now() });
  }

  /** Called when a job is fully paid. */
  async function onCompleted(job) {
    try {
      const mech = await userById(job.mechanicId);
      if (!mech || !job.bill) return;
      const f = job.fee || await feeFor(mech, job, job.bill);
      if (await store.claim('fee:' + job.id, 20 * 365 * 86400)) {
        await store.add('fees', { id: await store.nextId('FE'), jobId: job.id, mechanicId: mech.id, billTotal: job.bill.total, feeBase: f.base, pct: f.pct, amount: f.amount, reasons: f.reasons, createdAt: now() });
        await store.update('jobs', job.id, { fee: f, warrantyUntil: new Date(Date.now() + C().warrantyDays * 86400000).toISOString() });
      }
      const cust = await userById(job.customerId);
      // the onboarding bonus needs a real customer: phone proven by OTP, and a payment the customer made or confirmed
      // (a cash entry only the mechanic recorded does not count), so fake customers do not earn it
      const confirmed = (await store.list('payments', 5000)).some((p) => p.contextType === 'job' && p.contextId === job.id && ['captured', 'confirmed'].includes(p.status));
      if (cust && cust.onboardedBy === mech.id && cust.phoneVerified && confirmed && job.bill.total >= C().onboardMinBill && cust.id !== mech.id) {
        await bonus(mech.id, 'onboard_customer', C().onboardBonus, cust.id);
      }
      await Promise.all([refreshReputation(mech.id), refreshReputation(job.customerId)]);
    } catch (e) { log('warn', 'completion hooks failed', { err: e.message }); }
  }

  // --------------------------------------------------------------------- KYC ----
  // Two ways in, both ending in kyc.status = 'verified':
  //   DigiLocker: OAuth with the user's consent, verified automatically from the eAadhaar (we keep name, DOB, last 4 only).
  //   Upload:     a photo of the ID (front, optional back) for manual review by an admin; the photos are deleted
  //               as soon as the admin decides. We never keep a full ID number or a DigiLocker token.
  const digilocker = require('./digilocker');
  const kycdocs = require('./kycdocs');
  const KYC_ROLES = ['mechanic', 'shop', 'rider'];
  const docMeta = (d) => ({ side: d.side, mime: d.mime, size: d.size, ...(d.deletedAt ? { deletedAt: d.deletedAt } : {}) });
  const kycView = (k) => (k ? { ...k, docs: (k.docs || []).map(docMeta) } : { status: 'none' });
  async function dropDocs(k) {
    const live = ((k && k.docs) || []).filter((d) => d.key);
    for (const d of live) { try { await kycdocs.remove(store, d); } catch (e) { log('warn', 'kyc doc delete failed', { err: e.message }); } }
    return ((k && k.docs) || []).map((d) => (d.key ? { ...docMeta(d), deletedAt: now() } : d));
  }
  function fileOf(v, field) {
    try { return kycdocs.parse(v); } catch (e) {
      throw Object.assign(new HttpError(e.message === 'file_too_large' ? 413 : 400, e.message), { extra: { field } });
    }
  }

  /** Pays the referrer once per verified referral, whichever way the KYC was verified. */
  async function payReferral(u) {
    if (!u.referredBy || u.referredBy === u.id) return null;
    const ref = await userById(u.referredBy);
    if (!ref) return null;
    if (!(await store.claim('bonus:referral_verified:' + u.id, 20 * 365 * 86400))) return null;
    let n = (ref.refPaid || 0) + 1;
    while (!(await store.claim(`refn:${ref.id}:${n}`, 20 * 365 * 86400))) n++; // the Nth slot is taken once, even under races
    const amount = refReward(n);
    const as = rewardAs(ref);
    await store.update('users', ref.id, { refPaid: Math.max(n, (await userById(ref.id)).refPaid || 0) });
    const got = await grantReward(ref.id, as, amount, 'referral_verified', u.id);
    push.notify(ref.id, 'referralOk', { name: u.name }, '#/rewards');
    await refreshReputation(ref.id);
    return { n, amount, ...got };
  }
  async function kycVerified(u) {
    await payReferral(u);
    await refreshReputation(u.id);
  }

  route('POST', '/api/kyc', async (c) => {
    const u = requireUser(c, KYC_ROLES);
    limit('kyc:' + u.id, 10, 3600000);
    if (u.kyc && u.kyc.status === 'verified') throw new HttpError(409, 'already_verified');
    const idType = ['aadhaar', 'pan', 'driving_licence', 'voter', 'gst'].includes(c.body.idType) ? c.body.idType : null;
    const last4 = str(c.body.idLast4, 4).toUpperCase();
    need(idType && /^[A-Z0-9]{4}$/.test(last4), 'bad_id');
    const legalName = str(c.body.legalName, 80); need(legalName.length >= 3, 'name_required');
    const address = str(c.body.address, 160); need(address.length >= 8, 'address_required');
    need(c.body.front, 'document_required');
    const front = fileOf(c.body.front, 'front');
    const back = c.body.back ? fileOf(c.body.back, 'back') : null;
    const old = await dropDocs(u.kyc); // a new submission replaces any photos still waiting
    const docs = [await kycdocs.save(store, u.id, 'front', front)];
    if (back) docs.push(await kycdocs.save(store, u.id, 'back', back));
    const kyc = { status: 'submitted', method: 'upload', idType, idLast4: last4, legalName, businessName: str(c.body.businessName, 80), address, city: str(c.body.city, 40), docs, submittedAt: now() };
    if (old.length) kyc.previousDocs = old.length;
    await store.update('users', u.id, { kyc });
    return { kyc: kycView(kyc) };
  });

  route('GET', '/api/kyc/digilocker/start', async (c) => {
    const u = requireUser(c, KYC_ROLES);
    if (!digilocker.enabled()) throw new HttpError(503, 'digilocker_not_configured');
    if (u.kyc && u.kyc.status === 'verified') throw new HttpError(409, 'already_verified');
    limit('dlstart:' + u.id, 10, 3600000);
    const a = digilocker.newAuth();
    await store.kvSet('dlstate:' + a.state, { uid: u.id, verifier: a.verifier }, 600); // one-time, 10 minutes
    return { url: digilocker.authorizeUrl(a), mock: digilocker.mock() };
  });

  // DigiLocker sends the browser here. Browsers get a redirect page back to the app; API callers get JSON.
  route('GET', '/api/kyc/digilocker/callback', async (c) => {
    const q = c.url.searchParams;
    const browser = /text\/html/.test(c.req.headers.accept || '');
    const finish = (code, status) => {
      if (browser) {
        const to = `/?kyc=${encodeURIComponent(code)}#/kyc`;
        return { __raw: `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${to}"><title>Gaadi Mitra</title><a href="${to}">Continue / आगे बढ़ें</a>`, __type: 'text/html; charset=utf-8' };
      }
      if (code !== 'ok') throw new HttpError(status || 400, code);
      return { ok: true };
    };
    const state = str(q.get('state'), 64);
    const st = state ? await store.kvGet('dlstate:' + state) : null;
    if (state) await store.kvDel('dlstate:' + state);
    if (!st) return finish('bad_state');
    if (q.get('error')) return finish('digilocker_denied');
    if (c.user && c.user.id !== st.uid && c.user.role !== 'admin') return finish('bad_state', 403);
    const u = await userById(st.uid);
    if (!u) return finish('not_found', 404);
    if (u.kyc && u.kyc.status === 'verified') return finish('already_verified', 409);
    let id;
    try { id = await digilocker.identity(str(q.get('code'), 200), st.verifier, { userId: u.id, name: (u.kyc && u.kyc.legalName) || u.name }); } catch (e) {
      log('warn', 'digilocker failed', { err: e.message });
      return finish('digilocker_failed', 502);
    }
    if (id.digilockerId) { // one DigiLocker account verifies one app account (stops self-referral farms)
      const owner = await store.kvGet('dlid:' + id.digilockerId);
      if (owner && owner !== u.id) return finish('digilocker_in_use', 409);
      await store.kvSet('dlid:' + id.digilockerId, u.id);
    }
    const prev = u.kyc || {};
    const docs = await dropDocs(prev);
    const kyc = {
      status: 'verified', method: 'digilocker', idType: 'aadhaar', idLast4: id.aadhaarLast4 || '', legalName: id.name, dob: id.dob,
      businessName: prev.businessName || '', address: prev.address || '', city: prev.city || '', docs, submittedAt: now(), decidedAt: now(),
    };
    await store.update('users', u.id, { kyc });
    await kycVerified(await userById(u.id));
    return finish('ok');
  });

  route('GET', '/api/admin/kyc', async (c) => {
    requireUser(c, ['admin']);
    return (await store.list('users', 5000)).filter((x) => x.kyc && x.kyc.status === 'submitted')
      .map((x) => ({ id: x.id, name: x.name, role: x.role, phone: x.phone, kyc: kycView(x.kyc), docs: (x.kyc.docs || []).filter((d) => d.key).map((d) => ({ side: d.side, mime: d.mime, url: `/api/admin/kyc/${x.id}/doc/${d.side}` })) }));
  });

  // The ID photo itself: admin only, never cached.
  route('GET', '/api/admin/kyc/:id/doc/:side', async (c) => {
    requireUser(c, ['admin']);
    const u = await userById(c.params.id);
    const d = u && u.kyc && (u.kyc.docs || []).find((x) => x.side === c.params.side && x.key);
    const f = d ? await kycdocs.read(store, d) : null;
    if (!f) throw new HttpError(404, 'not_found');
    return { __raw: f.buf, __type: f.mime };
  });

  route('POST', '/api/admin/kyc/:id', async (c) => {
    requireUser(c, ['admin']);
    const u = await userById(c.params.id);
    if (!u || !u.kyc) throw new HttpError(404, 'not_found');
    const action = c.body.action === 'verify' ? 'verified' : c.body.action === 'reject' ? 'rejected' : null;
    need(action, 'bad_action');
    const docs = await dropDocs(u.kyc); // decided: the photos go, only masked metadata stays
    await store.update('users', u.id, { kyc: { ...u.kyc, docs, status: action, note: str(c.body.note, 120), decidedAt: now() } });
    if (action === 'verified') await kycVerified(await userById(u.id));
    else await refreshReputation(u.id);
    return { ok: true };
  });

  // ------------------------------------------------- referral reward form + credits ----
  // cash: wallet bonus (paid out) | credits: in-app, not withdrawable, buys AI plans | checks: free AI check-ups
  async function grantReward(userId, as, amount, kind, refId) {
    const at = now();
    if (as === 'cash') {
      await store.add('wallet', { id: await store.nextId('WL'), userId, kind, amount, refId, createdAt: at });
      return { as, amount };
    }
    const u = await userById(userId);
    const per = Math.max(1, C().checkupCredit);
    const checks = as === 'checks' ? Math.floor(amount / per) : 0;
    const credits = amount - checks * per;
    const ai = checks ? { ...(u.ai || {}), bonusChecks: ((u.ai && u.ai.bonusChecks) || 0) + checks } : u.ai;
    const log2 = [{ at, kind, as, amount, checks, credits, refId }, ...(u.rewardLog || [])].slice(0, 20);
    await store.update('users', userId, { credits: (u.credits || 0) + credits, rewardLog: log2, ...(checks ? { ai } : {}) });
    return { as, amount, checks, credits };
  }

  route('POST', '/api/rewards/ref-reward-as', async (c) => {
    const u = requireUser(c);
    const as = str(c.body.as, 10); need(formsFor(u).includes(as), 'bad_reward_form');
    await store.update('users', u.id, { refRewardAs: as });
    return { as };
  });

  // Spend credits on an AI check-up plan (whole price in credits; prices and quotas are the plan's own).
  route('POST', '/api/plans/buy-with-credits', async (c) => {
    const u = requireUser(c);
    const p = PLANS[str(c.body.planId, 20)]; need(p, 'bad_plan');
    limit('buyplancr:' + u.id, 10, 3600000);
    if (!(await store.claim('crspend:' + u.id, 10))) throw new HttpError(429, 'rate_limited');
    try {
      const fresh = await userById(u.id);
      if ((fresh.credits || 0) < p.price) throw Object.assign(new HttpError(409, 'not_enough_credits'), { extra: { credits: fresh.credits || 0, price: p.price } });
      const log2 = [{ at: now(), kind: 'plan', as: 'credits', amount: -p.price, refId: p.id }, ...(fresh.rewardLog || [])].slice(0, 20);
      const left = fresh.credits - p.price;
      await store.update('users', u.id, { credits: left, rewardLog: log2 });
      await activatePlan(u.id, p.id, 0);
      return { ok: true, credits: left };
    } finally { await store.kvDel('crspend:' + u.id); }
  });

  // ------------------------------------------------------------ rewards page ----
  async function wallet(userId) {
    const rows = (await store.list('wallet', 5000)).filter((w) => w.userId === userId);
    return { bonus: rows.reduce((a, w) => a + w.amount, 0), items: rows.slice(-10).reverse() };
  }

  const payoutOf = (p) => p.userId || p.mechanicId;
  const sumPaid = (rows, id) => rows.filter((p) => payoutOf(p) === id && (!p.status || p.status === 'paid')).reduce((a, p) => a + p.amount, 0);
  const ONLINE = ['razorpay', 'credit_partner'];

  // A partner store: we collect online payments for its orders and owe them once the order is delivered, less refunds we made.
  async function shopEarnings(u) {
    const [orders, pays, rets, payouts] = await Promise.all([store.list('orders', 5000), store.list('payments', 5000), store.list('returns', 5000), store.list('payouts', 5000)]);
    const mine = orders.filter((o) => (o.ownerId || o.shopId) === u.id);
    const byId = new Map(mine.map((o) => [o.id, o]));
    const got = pays.filter((p) => p.contextType === 'order' && byId.has(p.contextId) && ONLINE.includes(p.method) && ['captured', 'confirmed'].includes(p.status));
    const online = got.filter((p) => byId.get(p.contextId).status === 'delivered').reduce((a, p) => a + p.amount, 0);
    const held = got.filter((p) => byId.get(p.contextId).status !== 'delivered').reduce((a, p) => a + p.amount, 0);
    const cash = pays.filter((p) => p.contextType === 'order' && byId.has(p.contextId) && !ONLINE.includes(p.method) && ['recorded', 'confirmed', 'reconciled'].includes(p.status)).reduce((a, p) => a + p.amount, 0);
    const refunds = rets.filter((r) => byId.has(r.orderId) && r.status === 'refunded').reduce((a, r) => a + (r.refundAmount || 0), 0);
    // a delivery done by one of our riders is paid from the store's money (the customer's delivery fee goes to the store)
    const riderCost = mine.filter((o) => o.status === 'delivered' && o.riderId && o.riderPay).reduce((a, o) => a + o.riderPay, 0);
    const paidOut = sumPaid(payouts, u.id);
    const w = await wallet(u.id);
    return { gross: online + cash, online, cash, held, refunds, riderCost, feeTotal: 0, bonus: w.bonus, paidOut, balance: online + w.bonus - refunds - riderCost - paidOut, bonusItems: w.items };
  }
  // A rider: trip pay for delivered orders plus bonuses, less payouts. Cash taken at the door belongs to the store,
  // so it is tracked apart until that store confirms the rider handed it over.
  // Money a rider took at the door, by any offline method: decided from the payment itself, so it stays with that
  // rider even if the order changes hands later. A disputed payment still counts until staff decide it.
  const cashOf = (pays, orders) => {
    const byId = new Map(orders.map((o) => [o.id, o]));
    return pays.filter((p) => p.contextType === 'order' && p.recordedRole === 'rider' && !ONLINE.includes(p.method) && ['recorded', 'confirmed', 'disputed'].includes(p.status) && byId.has(p.contextId))
      .map((p) => ({ p, o: byId.get(p.contextId) }));
  };
  async function riderEarnings(u) {
    const [orders, pays, payouts] = await Promise.all([store.list('orders', 5000), store.list('payments', 5000), store.list('payouts', 5000)]);
    const done = orders.filter((o) => o.riderId === u.id && o.status === 'delivered');
    const earned = done.reduce((a, o) => a + (o.riderPay || 0), 0);
    const cash = cashOf(pays, orders).filter((x) => x.p.recordedBy === u.id);
    const held = cash.filter((x) => !x.p.handedOverAt);
    const byOwner = new Map();
    for (const x of held) { const k = x.o.ownerId || x.o.shopId; byOwner.set(k, (byOwner.get(k) || 0) + x.p.amount); }
    // the store's number comes along, so the rider can call before going over to hand the cash in
    const cashByStore = await Promise.all([...byOwner].map(async ([id, amount]) => { const s = await userById(id); return { ownerId: id, name: s ? s.name : id, amount, phone: s && !s.deleted ? s.phone || null : null }; }));
    const paidOut = sumPaid(payouts, u.id);
    const w = await wallet(u.id);
    return { gross: earned, earned, trips: done.length, online: 0, cash: cash.reduce((a, x) => a + x.p.amount, 0), cashHeld: held.reduce((a, x) => a + x.p.amount, 0), cashByStore,
      feeTotal: 0, bonus: w.bonus, paidOut, balance: earned + w.bonus - paidOut, bonusItems: w.items };
  }
  const paysOut = (u) => u && !u.deleted && (u.role === 'mechanic' || u.role === 'rider' || (u.role === 'shop' && !u.isWarehouse));
  /** Cash rewards only for people we pay out to; a driver or a warehouse takes credits or free AI checks (cash would sit where nobody can withdraw it). */
  const formsFor = (u) => (paysOut(u) ? REWARD_FORMS : REWARD_FORMS.filter((f) => f !== 'cash'));
  const rewardAs = (u) => (formsFor(u).includes(u.refRewardAs) ? u.refRewardAs : paysOut(u) ? 'cash' : 'checks');
  const balanceOf = (u) => (u.role === 'shop' ? shopEarnings(u) : u.role === 'rider' ? riderEarnings(u) : earnings(u));
  const PAYOUT_MIN = () => Number(process.env.PAYOUT_MIN_RS) || 100;
  async function payoutView(u) {
    const rows = (await store.list('payouts', 5000)).filter((p) => payoutOf(p) === u.id);
    const e = await balanceOf(u);
    const open = rows.find((p) => p.status === 'requested') || null;
    const kycOk = !!(u.kyc && u.kyc.status === 'verified');
    return { balance: e.balance, available: Math.max(0, e.balance - (open ? open.amount : 0)), min: PAYOUT_MIN(), kycOk, upi: u.payoutUpi || '', open, history: rows.slice(-10).reverse(), cashHeld: e.cashHeld || 0 };
  }

  async function earnings(mech) {
    const [jobs, pays, fees, payouts] = await Promise.all([store.list('jobs', 5000), store.list('payments', 5000), store.list('fees', 5000), store.list('payouts', 5000)]);
    const mine = new Set(jobs.filter((j) => j.mechanicId === mech.id).map((j) => j.id));
    const got = pays.filter((p) => p.contextType === 'job' && mine.has(p.contextId) && ['captured', 'confirmed', 'recorded'].includes(p.status));
    const online = got.filter((p) => p.method === 'razorpay' || p.method === 'credit_partner').reduce((a, p) => a + p.amount, 0);
    const cash = got.filter((p) => p.method !== 'razorpay' && p.method !== 'credit_partner').reduce((a, p) => a + p.amount, 0);
    const feeTotal = fees.filter((f) => f.mechanicId === mech.id).reduce((a, f) => a + f.amount, 0);
    const paidOut = sumPaid(payouts, mech.id);
    const w = await wallet(mech.id);
    // we hold the online money: pay out online collections + bonuses, minus all fees (including those on cash jobs)
    return { gross: online + cash, online, cash, feeTotal, bonus: w.bonus, paidOut, balance: online + w.bonus - feeTotal - paidOut, bonusItems: w.items };
  }

  route('GET', '/api/rewards', async (c) => {
    let u = requireUser(c);
    u = await ensureRefCode(u);
    const s = await stats(u);
    const r = await refreshReputation(u.id);
    const k = C();
    const out = {
      role: u.role, refCode: u.refCode, kyc: kycView(u.kyc), reputation: r,
      kycOptions: { digilocker: digilocker.enabled(), maxFileMb: kycdocs.MAX_BYTES / 1048576, types: kycdocs.TYPES },
      referrals: { total: s.refs || 0, verified: s.verifiedRefs, onboardedCustomers: s.onboarded, paid: u.refPaid || 0 },
      refReward: { as: rewardAs(u), forms: formsFor(u), ...refTier(u.refPaid), checkupCredit: k.checkupCredit,
        tiers: [...Array.from({ length: 10 }, (_, i) => ({ from: i * 10 + 1, to: i * 10 + 10, amount: refReward(i * 10 + 1) })), { from: 101, to: null, amount: refReward(101) }] },
      credits: u.credits || 0, bonusChecks: (u.ai && u.ai.bonusChecks) || 0, rewardLog: (u.rewardLog || []).slice(0, 10),
      incentives: { base: k.base, own: k.own, min: k.min, refBonus: k.refBonus, refBonusMax: k.refBonusMax, onboardBonus: k.onboardBonus, onboardMinBill: k.onboardMinBill },
      wallet: await wallet(u.id),
    };
    if (u.role === 'mechanic') {
      out.earnings = await earnings(u);
      // the rate a platform-sourced customer would pay today
      out.feePct = (await feeFor(u, { customerId: null }, { items: [], total: 1000 })).pct;
      out.feeReasons = (await feeFor(u, { customerId: null }, { items: [], total: 1000 })).reasons;
    }
    if (u.role === 'shop' && !u.isWarehouse) out.shopEarnings = await shopEarnings(u);
    if (u.role === 'rider') out.riderEarnings = { ...(await riderEarnings(u)), bonusItems: undefined };
    if (paysOut(u)) out.payout = await payoutView(u);
    return out;
  });

  // The mechanic brings a customer onto the app. The customer's later jobs with this mechanic carry the low own-customer fee.
  route('POST', '/api/mechanic/customers', async (c) => {
    const u = requireUser(c, ['mechanic']);
    limit('addcust:' + u.id, 40, 86400000);
    const phone = h.phoneOf(c.body.phone); need(phone, 'bad_phone');
    const name = str(c.body.name, 60); need(name.length >= 2, 'name_required');
    if (phone === u.phone) throw new HttpError(400, 'own_number');
    const existing = await store.kvGet('phone:' + phone);
    if (existing) {
      const x = await userById(existing);
      return { existing: true, mine: !!x && x.onboardedBy === u.id };
    }
    const cust = await store.add('users', {
      id: await store.nextId('U'), phone, name, role: 'customer', approved: true, online: false, radiusKm: 15, skills: [], onboardedBy: u.id, phoneVerified: false,
      vehicles: c.body.vehicle ? [{ model: str(c.body.vehicle, 40), reg: str(c.body.reg, 15).toUpperCase() }] : [], ratingSum: 0, ratingCount: 0, createdAt: now(),
    });
    await store.kvSet('phone:' + phone, cust.id);
    return [201, { id: cust.id, name, phone, joinText: `${u.name} ने आपको Gaadi Mitra पर जोड़ा है। इस नंबर से लॉग इन करके अपने बिल और सर्विस का रिकॉर्ड देखिए।` }];
  });

  route('GET', '/api/mechanic/customers', async (c) => {
    const u = requireUser(c, ['mechanic']);
    return (await store.list('users', 5000)).filter((x) => x.onboardedBy === u.id).map((x) => ({ id: x.id, name: x.name, phone: x.phone, verified: !!x.phoneVerified, vehicles: x.vehicles || [] }));
  });

  // Bill a walk-in or repeat customer through the app: the job starts at "arrived", the customer signs in to see and pay the bill.
  route('POST', '/api/jobs/direct', async (c) => {
    const u = requireUser(c, ['mechanic']);
    limit('direct:' + u.id, 30, 86400000);
    if (!u.approved) throw new HttpError(403, 'not_approved');
    const phone = h.phoneOf(c.body.customerPhone); need(phone, 'bad_phone');
    if (phone === u.phone) throw new HttpError(400, 'own_number');
    const problem = str(c.body.problem, 300); need(problem, 'problem_required');
    const l = geo.loc(c.body.loc) || u.loc; need(l, 'location_required');
    let cid = await store.kvGet('phone:' + phone);
    let cust = cid ? await userById(cid) : null;
    if (cust && cust.role !== 'customer') throw new HttpError(409, 'not_a_customer');
    if (!cust) {
      const name = str(c.body.customerName, 60); need(name.length >= 2, 'name_required');
      cust = await store.add('users', { id: await store.nextId('U'), phone, name, role: 'customer', approved: true, online: false, radiusKm: 15, skills: [], onboardedBy: u.id, phoneVerified: false, vehicles: [], ratingSum: 0, ratingCount: 0, createdAt: now() });
      await store.kvSet('phone:' + phone, cust.id);
    }
    const busy = (await store.list('jobs', 1000)).find((j) => j.customerId === cust.id && ACTIVE_JOB.includes(j.status) && j.status !== 'billed'); // a visit waiting for payment does not block new work
    if (busy) throw Object.assign(new HttpError(409, 'active_job_exists'), { extra: { jobId: busy.id } });
    const stamp = now();
    const j = await store.add('jobs', {
      id: await store.nextId('JB'), customerId: cust.id, mechanicId: u.id, direct: true, problem, vehicle: str(c.body.vehicle, 60), symptomId: null, light: null, estimate: null,
      status: 'arrived', customerLoc: l, mechanicLoc: l, paidAmount: 0, createdAt: stamp, acceptedAt: stamp,
      timeline: [{ s: 'requested', at: stamp }, { s: 'accepted', at: stamp, by: u.id }, { s: 'arrived', at: stamp, by: u.id }],
    });
    await store.kvSet('jobaccept:' + j.id, u.id, 6 * 3600);
    await store.kvPush('jobs-of:' + u.id, j.id); await store.kvPush('jobs-of:' + cust.id, j.id);
    push.notify(cust.id, 'directJob', { name: u.name }, '#/job/' + j.id);
    return [201, await jobView(j, u)];
  });

  // -------------------------------------------------------- AI diagnosis + plans ----
  async function aiAllowance(u) {
    const k = C(); const ai = u.ai || {};
    const month = monthKey();
    const freeUsed = ai.freeMonth === month ? (ai.freeUsed || 0) : 0;
    const plan = ai.plan && Date.parse(ai.plan.expiresAt) > Date.now() ? ai.plan : null;
    const planLeft = plan ? Math.max(0, plan.quota - (plan.used || 0)) : 0;
    const freeLeft = Math.max(0, k.freeAi - freeUsed);
    const bonusLeft = Math.max(0, ai.bonusChecks || 0); // free check-ups earned as referral rewards; they never expire
    return { month, freeUsed, freeLeft, freeLimit: k.freeAi, plan, planLeft, bonusLeft, remaining: freeLeft + planLeft + bonusLeft };
  }
  async function aiConsume(u) {
    const a = await aiAllowance(u); const ai = { ...(u.ai || {}) };
    if (a.freeLeft > 0) { ai.freeMonth = a.month; ai.freeUsed = a.freeUsed + 1; } // use the free allowance first
    else if (a.planLeft > 0) ai.plan = { ...a.plan, used: (a.plan.used || 0) + 1 };
    else if (a.bonusLeft > 0) ai.bonusChecks = a.bonusLeft - 1;
    else return false;
    await store.update('users', u.id, { ai });
    return true;
  }

  async function activatePlan(userId, planId, amount) {
    const p = PLANS[planId]; const u = await userById(userId);
    if (!p || !u) return;
    const cur = u.ai && u.ai.plan && Date.parse(u.ai.plan.expiresAt) > Date.now() ? u.ai.plan : null;
    // buying again while a plan is running adds the quota and extends the end date
    const start = cur ? Date.parse(cur.expiresAt) : Date.now();
    const plan = { id: p.id, quota: (cur ? cur.quota - (cur.used || 0) : 0) + p.quota, used: 0, expiresAt: new Date(start + p.days * 86400000).toISOString(), paid: (cur ? cur.paid || 0 : 0) + (amount || 0) };
    await store.update('users', userId, { ai: { ...(u.ai || {}), plan } });
    push.notify(userId, 'planOn', { plan: p.en, n: p.quota }, '#/plans');
  }

  const planList = () => Object.values(PLANS).map((p) => ({ id: p.id, hi: p.hi, en: p.en, price: p.price, days: p.days, quota: p.quota, perCheck: Math.round((p.price / p.quota) * 10) / 10 }));

  route('GET', '/api/plans', async (c) => {
    const u = requireUser(c);
    const a = await aiAllowance(u);
    return { plans: planList(), ai: { enabled: llm.enabled(), remaining: a.remaining, freeLeft: a.freeLeft, freeLimit: a.freeLimit, bonusChecks: a.bonusLeft, credits: u.credits || 0, plan: a.plan ? { id: a.plan.id, left: a.planLeft, quota: a.plan.quota, expiresAt: a.plan.expiresAt } : null }, online: pay.enabled() };
  });

  route('POST', '/api/plans/buy', async (c) => {
    const u = requireUser(c);
    if (!pay.enabled()) throw new HttpError(503, 'online_payments_off');
    const p = PLANS[str(c.body.planId, 20)]; need(p, 'bad_plan');
    limit('buyplan:' + u.id, 10, 3600000);
    const id = await store.nextId('PAY');
    const rz = await pay.createOrder({ amountRupees: p.price, receipt: id, notes: { contextType: 'plan', contextId: p.id, paymentId: id } });
    await store.add('payments', { id, contextType: 'plan', contextId: p.id, payerId: u.id, amount: p.price, method: 'razorpay', status: 'created', razorpayOrderId: rz.id, createdAt: now() });
    await store.kvSet('rzp:' + rz.id, id);
    return { keyId: pay.keyId(), orderId: rz.id, amount: p.price * 100, currency: 'INR', paymentId: id, name: 'Gaadi Mitra', description: `AI check-ups: ${p.en}`, prefill: { name: u.name, contact: u.phone } };
  });

  route('POST', '/api/admin/users/:id/plan', async (c) => {
    requireUser(c, ['admin']);
    const p = PLANS[str(c.body.planId, 20)]; need(p, 'bad_plan');
    await activatePlan(c.params.id, p.id, 0);
    return { ok: true };
  });

  /** Validates the optional media of an AI check-up: { audio, images, kind }. Throws 400 bad_audio / bad_image / too_many_images. */
  function parseAiMedia(b) {
    const out = { audio: null, images: [], kind: null };
    if (b.audio != null && b.audio !== '') {
      need(typeof b.audio === 'string', 'bad_audio');
      const a64 = b.audio.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '');
      need(a64.length <= 3500000, 'bad_audio');
      const info = stt.inspectWav(Buffer.from(a64, 'base64'));
      const maxS = Number(process.env.AI_AUDIO_MAX_S || 60);
      need(info && info.seconds >= 0.3 && info.seconds <= maxS + 1, 'bad_audio');
      out.audio = a64; out.seconds = info.seconds;
    }
    if (b.images != null) {
      need(Array.isArray(b.images), 'bad_image');
      need(b.images.length <= 6, 'too_many_images');
      let total = 0;
      for (const v of b.images) {
        const im = llm.inspectImage(v, 1600000); need(im, 'bad_image');
        total += im.data.length; need(total <= 6000000, 'bad_image');
        out.images.push({ type: im.type, data: im.data });
      }
    }
    const k = str(b.mediaKind, 10);
    if (out.audio || out.images.length) out.kind = ['audio', 'video', 'photo'].includes(k) ? k : (out.images.length ? 'photo' : 'audio');
    return out;
  }

  // The chat agent: one turn per request, the conversation lives server-side (lib/agent.js). Free for now:
  // no check-up is used, only rate limits and a daily token budget protect the bill.
  route('POST', '/api/agent/turn', async (c) => {
    const u = requireUser(c);
    limit('agent:' + u.id, Number(process.env.AGENT_PER_HOUR || 30), 3600000);
    const said = str(c.body.text, 500);
    const media = parseAiMedia(c.body);
    // a spoken answer inside a chat (the chat mic): short speech, nothing else. It is dictation, not a sound to diagnose,
    // so it counts like /api/stt, not against the media allowance, and its words become the message
    const voiceReply = c.body.voice === true && !!str(c.body.sessionId, 30) && media.kind === 'audio' && !media.images.length && !said && media.seconds <= 16;
    if (voiceReply) limit('stt:' + c.ip, 40, 60000);
    else if (media.audio || media.images.length) limit('aimedia:' + u.id, Number(process.env.AI_MEDIA_PER_HOUR || 10), 3600000);
    need(said.length >= 1 || media.audio || media.images.length, 'problem_required'); // "आग", "2": any word counts
    if (!agent.enabled()) return { status: 'unavailable' };
    const lang = c.body.lang === 'en' ? 'en' : 'hi';
    let transcript = '';
    if (media.audio) {
      const ts = Date.now();
      try {
        const heard = await stt.transcribe(media.audio, lang);
        transcript = String(heard.text || '').trim().slice(0, 1200);
        log('info', 'agent stt', { sttMs: Date.now() - ts, provider: heard.provider || null, chars: transcript.length });
      } catch (e) { log('warn', 'agent stt failed', { err: e.message, sttMs: Date.now() - ts }); }
      // only an engine sound, no words: still worth sending when the model can hear the clip itself
      if (!transcript && said.length < 2 && !media.images.length && !agent.hearsAudio()) return { status: 'no_speech' };
      if (voiceReply && !transcript) return { status: 'no_speech' }; // dictation that heard nothing: ask again, do not send noise to the model
    }
    const heardAsText = voiceReply && transcript; // the words are the message: no transcript block, no clip to the model
    // the buttons this app version can run (an older app sends none and gets only call_mechanic / open_job)
    const clientActions = Array.isArray(c.body.actions) ? c.body.actions.slice(0, 20).map((a) => str(a, 30)).filter(Boolean) : undefined;
    const r = await agent.turn({ user: u, store, sessionId: str(c.body.sessionId, 30), chatId: str(c.body.chatId, 30), turnId: str(c.body.turnId, 40), text: heardAsText ? str(transcript, 500) : said, lang, vehicle: str(c.body.vehicle, 40), state: str(c.body.state, 40), jobId: str(c.body.jobId, 30),
      images: media.images, mediaKind: heardAsText ? undefined : media.kind, transcript: heardAsText ? '' : transcript, audio: heardAsText ? null : media.audio, clientActions });
    if (r.status === 'forbidden') throw new HttpError(403, 'forbidden');
    const input = { kind: media.kind || (said ? 'text' : null), transcript: transcript || null, images: media.images.length };
    if (r.diagnosis) r.diagnosis = { ...r.diagnosis, input }; // the card shows what was heard in the recording
    return { ...r, input: { kind: media.kind || (said ? 'text' : null), transcript: transcript || null, images: media.images.length } };
  });

  // "Was this helpful?" on the agent's final answer: the owner only, once per chat; the answer is copied from the saved chat
  route('POST', '/api/agent/feedback', async (c) => {
    const u = requireUser(c);
    limit('agentfb:' + u.id, 30, 3600000);
    need(typeof c.body.helpful === 'boolean', 'helpful_required');
    const r = await agent.feedback({ user: u, store, sessionId: str(c.body.sessionId, 30), turn: Number(c.body.turn), helpful: c.body.helpful, reason: str(c.body.reason, 20) });
    if (r.status === 'forbidden') throw new HttpError(403, 'forbidden');
    if (r.status === 'expired') throw new HttpError(404, 'chat_expired');
    if (r.status === 'not_final' || r.status === 'already_rated') throw new HttpError(409, r.status);
    return [201, r];
  });
  route('GET', '/api/admin/agent-feedback', async (c) => {
    requireUser(c, ['admin']);
    const rows = await agent.feedbackList(store, 200);
    return { count: rows.length, helpful: rows.filter((x) => x.helpful).length, rows };
  });

  // The AI path: for problems the rules did not recognise, or any check-up with a recording, video or photos.
  // Needs sign-in; uses the monthly free allowance, then a plan. Answers are tuned to the caller's role.
  route('POST', '/api/diagnose-ai', async (c) => {
    const u = requireUser(c);
    limit('ai:' + u.id, 20, 3600000);
    const said = str(c.body.text, 500);
    // optional media: one recording (16 kHz mono WAV, also the sound of a video) and up to 6 photos / video frames
    const media = parseAiMedia(c.body);
    if (media.audio || media.images.length) limit('aimedia:' + u.id, Number(process.env.AI_MEDIA_PER_HOUR || 10), 3600000);
    need(said.length >= 4 || media.audio || media.images.length, 'problem_required');
    if (!llm.enabled()) return { status: 'unavailable' };
    const a = await aiAllowance(u);
    if (a.remaining <= 0) return { status: 'quota', plans: planList(), ai: { freeLimit: a.freeLimit } };
    const lang = c.body.lang === 'en' ? 'en' : 'hi';
    const persona = u.role === 'mechanic' ? 'mechanic' : 'customer';
    let transcript = '';
    if (media.audio) {
      try { transcript = String((await stt.transcribe(media.audio, lang)).text || '').trim().slice(0, 1200); } catch (e) { log('warn', 'ai media stt failed', { err: e.message }); }
      if (!transcript && said.length < 4 && !media.images.length) return { status: 'no_speech' };
    }
    const L = require('../public/shared/lang.js');
    const found = L.detectVehicle(str(c.body.vehicle, 40)) || L.detectVehicle(said) || (transcript && L.detectVehicle(transcript));
    const vehicleName = found ? found.name : str(c.body.vehicle, 40);
    const r = await llm.diagnose({ text: said, vehicle: vehicleName, lang, norm: L.normalize(said), persona, transcript, images: media.images, mediaKind: media.kind }, store);
    if (!r.ok) return { status: r.reason === 'not_vehicle' ? 'not_vehicle' : 'unavailable' };
    await aiConsume(u); // charged once, only when an answer is delivered (whatever the input type)
    const v = r.result; const mech = persona === 'mechanic';
    const causes = v.causes.map((x) => ({ hi: x.hi, en: x.en, cost: llm.causeCost(x), parts: x.parts,
      ...(mech ? { checks: x.checks, fixSteps: x.fixSteps, timeHours: x.timeHours } : (x.checks.length ? { checks: x.checks.slice(0, 1) } : {})) }));
    // parts the model names that we can actually supply: matched to the catalogue, with list prices
    const seen = new Set(); const cat = [];
    for (const cause of v.causes) for (const p of cause.parts) {
      for (const m of catalogue.forPartName(p.name, found ? found.id : null, { limit: 2 })) if (!seen.has(m.code)) { seen.add(m.code); cat.push(m); }
      if (cat.length >= 4) break;
    }
    const after = await aiAllowance(await userById(u.id));
    const serviceable = str(c.body.state, 40) === KB.ORDER_STATE;
    return {
      status: v.stop ? 'danger' : 'ok', ai: true, provider: r.provider, confidence: v.confidence,
      symptom: { id: 'ai', hi: v.understood.hi || causes[0].hi, en: v.understood.en || causes[0].en },
      vehicle: found ? found.name : (vehicleName || null), light: v.light, causes, cost: causes[0].cost,
      advice: v.advice, garages: serviceable ? KB.GARAGES.slice(0, 2) : [], garagesSoon: !serviceable, suggestedParts: [], catalogue: cat.slice(0, 4), serviceable,
      remaining: after.remaining, lang,
      persona, safeToDrive: v.safeToDrive, urgency: v.urgency, nextStep: v.nextStep, mediaNotes: v.mediaNotes,
      ...(mech ? { pitfalls: v.pitfalls } : {}),
      input: { kind: media.kind || (said ? 'text' : null), transcript: transcript || null, images: media.images.length },
    };
  });

  // Photo → vehicle. A customer snaps 1-3 photos of their car; the model reads make/model, year, fuel and
  // colour to pre-fill the registration form. Falls back gracefully (identified:false) with no key or when
  // the model is unsure, so the owner can always type the details by hand.
  route('POST', '/api/vehicles/identify', async (c) => {
    const u = requireUser(c, ['customer', 'mechanic', 'shop']);
    limit('vid:' + u.id, 20, 3600000);
    need(Array.isArray(c.body.images) && c.body.images.length >= 1 && c.body.images.length <= 3, 'bad_image');
    const images = [];
    let total = 0;
    for (const v of c.body.images) {
      const im = llm.inspectImage(v, 1600000); need(im, 'bad_image');
      total += im.data.length; need(total <= 4000000, 'bad_image');
      images.push({ type: im.type, data: im.data });
    }
    if (!llm.inventoryReady()) return { identified: false, reason: 'unconfigured' }; // LLM_PARSE_KEY, or the chat's Google key (llm.parseCfg)
    let r;
    try { r = await llm.identifyVehicle(images); } catch (e) { log('warn', 'vehicle identify failed', { err: e.message }); r = { identified: false }; }
    if (!r || !r.identified) return { identified: false, suggestion: null };
    return { identified: true, suggestion: r.suggestion };
  });

  // Spoken problems get polished: the #/help mic posts its transcript here and the text box is replaced
  // with a cleaned one-liner. Always resolves — with no key, a bad payload or a model failure the
  // original text comes back so the form flow never blocks.
  route('POST', '/api/polish-problem', async (c) => {
    const u = requireUser(c, ['customer', 'mechanic', 'shop']);
    limit('polish:' + u.id, 30, 3600000);
    const text = str(c.body.text, 300).trim();
    need(text.length >= 3, 'bad_text');
    const lang = c.body.lang === 'hi' ? 'hi' : 'en';
    if (!process.env.LLM_PARSE_KEY) return { text, polished: false };
    try {
      const out = await llm.polishProblem(text, lang);
      return { text: out || text, polished: !!(out && out !== text) };
    } catch (e) { log('warn', 'polish problem failed', { err: e.message }); return { text, polished: false }; }
  });

  // ----------------------------------------------------------- admin money views ----
  // A mechanic or partner store asks for its balance to be sent to a UPI ID; staff pay it by hand and enter the UTR.
  route('POST', '/api/payouts/request', async (c) => {
    const u = requireUser(c, ['mechanic', 'shop', 'rider']);
    if (!paysOut(u)) throw new HttpError(403, 'forbidden');
    limit('payout:' + u.id, 5, 3600000);
    if (!(u.kyc && u.kyc.status === 'verified')) throw new HttpError(403, 'kyc_required');
    const upi = str(c.body.upi, 60).toLowerCase(); need(/^[a-z0-9._-]{2,}@[a-z][a-z0-9]{1,}$/.test(upi), 'bad_upi');
    const v = await payoutView(u);
    if (v.open) throw new HttpError(409, 'payout_pending');
    // a rider settles the stores' cash first, so nobody is paid out while holding someone else's money
    if (v.cashHeld > 0) throw Object.assign(new HttpError(409, 'hand_over_cash'), { extra: { amount: v.cashHeld } });
    const amount = intIn(c.body.amount, 1, 10000000); need(amount, 'bad_amount');
    if (amount < v.min) throw new HttpError(400, 'payout_below_min');
    if (amount > v.available) throw new HttpError(409, 'exceeds_balance');
    if (u.payoutUpi !== upi) await store.update('users', u.id, { payoutUpi: upi });
    const row = await store.add('payouts', { id: await store.nextId('PO'), userId: u.id, mechanicId: u.role === 'mechanic' ? u.id : undefined, role: u.role, amount, upi, status: 'requested', createdAt: now() });
    return [201, row];
  });

  route('GET', '/api/admin/settlements', async (c) => {
    requireUser(c, ['admin', 'accountant']);
    const people = (await store.list('users', 5000)).filter(paysOut);
    const payouts = await store.list('payouts', 5000);
    const out = [];
    for (const m of people) {
      const e = await balanceOf(m);
      const open = payouts.find((p) => payoutOf(p) === m.id && p.status === 'requested') || null;
      if (e.gross || e.bonus || e.feeTotal || e.balance || open) out.push({ id: m.id, name: m.name, role: m.role, ...e, bonusItems: undefined, request: open, upi: m.payoutUpi || '' });
    }
    return out.sort((a, b) => (b.request ? 1 : 0) - (a.request ? 1 : 0) || b.balance - a.balance);
  });
  route('POST', '/api/admin/settlements/:id', async (c) => {
    const staff = requireUser(c, ['admin', 'accountant']);
    const m = await userById(c.params.id); if (!paysOut(m)) throw new HttpError(404, 'not_found');
    const e = await balanceOf(m);
    const open = (await store.list('payouts', 5000)).find((p) => payoutOf(p) === m.id && p.status === 'requested');
    if (c.body.reject === true) {
      if (!open) throw new HttpError(404, 'not_found');
      const note = str(c.body.note, 200); need(note, 'note_required');
      const row = await store.update('payouts', open.id, { status: 'rejected', note, decidedBy: staff.id, decidedAt: now() });
      push.notify(m.id, 'payoutRejected', { amount: open.amount.toLocaleString('en-IN') }, '#/rewards');
      return row;
    }
    const amount = open ? open.amount : intIn(c.body.amount, 1, 10000000); need(amount, 'bad_amount');
    if (amount > e.balance) throw new HttpError(409, 'exceeds_balance');
    if (e.cashHeld > 0) throw Object.assign(new HttpError(409, 'hand_over_cash'), { extra: { amount: e.cashHeld } });
    const reference = str(c.body.reference, 60); need(reference, 'reference_required');
    const fields = { status: 'paid', reference, paidAt: now(), paidBy: staff.id };
    const row = open ? await store.update('payouts', open.id, fields)
      : await store.add('payouts', { id: await store.nextId('PO'), userId: m.id, mechanicId: m.role === 'mechanic' ? m.id : undefined, role: m.role, amount, upi: m.payoutUpi || '', createdAt: now(), ...fields });
    push.notify(m.id, 'payoutPaid', { amount: amount.toLocaleString('en-IN') }, '#/rewards');
    return [201, row];
  });

  // ------------------------------------------------------- cash from riders ----
  // The store says which rider handed over the cash they collected for its orders. Only the store can confirm it.
  async function cashFromRiders(ownerId) {
    const [orders, pays] = await Promise.all([store.list('orders', 5000), store.list('payments', 5000)]);
    const groups = new Map();
    for (const x of cashOf(pays, orders)) {
      if ((x.o.ownerId || x.o.shopId) !== ownerId || x.p.handedOverAt || x.p.status === 'disputed') continue;
      const g = groups.get(x.p.recordedBy) || { riderId: x.p.recordedBy, amount: 0, count: 0, since: x.p.createdAt, ids: [] };
      g.amount += x.p.amount; g.count += 1; g.ids.push(x.p.id); if (x.p.createdAt < g.since) g.since = x.p.createdAt;
      groups.set(g.riderId, g);
    }
    return Promise.all([...groups.values()].map(async (g) => { const r = await userById(g.riderId); return { ...g, name: r ? r.name : g.riderId, phone: r ? r.phone : undefined }; }));
  }
  route('GET', '/api/shop/rider-cash', async (c) => {
    const u = requireUser(c, ['shop']);
    return (await cashFromRiders(u.id)).map((g) => ({ ...g, ids: undefined }));
  });
  route('POST', '/api/shop/rider-cash/:riderId', async (c) => {
    const u = requireUser(c, ['shop']);
    const g = (await cashFromRiders(u.id)).find((x) => x.riderId === c.params.riderId);
    if (!g) throw new HttpError(404, 'not_found');
    // the store confirms the exact amount it is looking at: if more cash came in meanwhile, it checks again
    if (intIn(c.body.amount, 1, 10000000) !== g.amount) throw Object.assign(new HttpError(409, 'amount_changed'), { extra: { amount: g.amount } });
    for (const id of g.ids) await store.update('payments', id, { handedOverAt: now(), handedOverTo: u.id });
    push.notify(g.riderId, 'cashReceived', { amount: g.amount.toLocaleString('en-IN'), name: u.name.slice(0, 40) }, '#/deliveries');
    return { riderId: g.riderId, amount: g.amount, count: g.count };
  });
  // When a store never confirms (closed, unreachable), staff settle it by hand with a note, after checking with the store.
  route('POST', '/api/admin/rider-cash/:riderId', async (c) => {
    const staff = requireUser(c, ['admin', 'accountant']);
    const r = await userById(c.params.riderId);
    if (!r || r.role !== 'rider') throw new HttpError(404, 'not_found');
    const e = await riderEarnings(r);
    if (!e.cashHeld) throw new HttpError(404, 'not_found');
    if (intIn(c.body.amount, 1, 10000000) !== e.cashHeld) throw Object.assign(new HttpError(409, 'amount_changed'), { extra: { amount: e.cashHeld } });
    const note = str(c.body.note, 200); need(note, 'note_required');
    const [orders, pays] = await Promise.all([store.list('orders', 5000), store.list('payments', 5000)]);
    for (const x of cashOf(pays, orders)) if (x.p.recordedBy === r.id && !x.p.handedOverAt) await store.update('payments', x.p.id, { handedOverAt: now(), handedOverTo: staff.id, handoverNote: note });
    return { riderId: r.id, amount: e.cashHeld };
  });

  return { riderEarnings, feeFor, onCompleted, refreshReputation, activatePlan, ensureRefCode, userByCode, stats, PLANS, config: cfg, aiAllowance };
};
module.exports.refReward = refReward;
module.exports.refTier = refTier;
