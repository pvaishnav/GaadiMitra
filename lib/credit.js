'use strict';
/*
 * Credit and EMI through a regulated lending partner. Gaadi Mitra is NOT a lender: it shows the partner's
 * offers, collects the buyer's consent, and passes the application on (an "LSP" in RBI's Digital Lending
 * Directions, 2025). The partner (a bank or NBFC) decides, discloses the Key Fact Statement, lends,
 * and collects repayment directly from the borrower. We carry no credit risk and promise no default cover.
 *
 * Two ways to offer it, both supported:
 *   1. Razorpay Checkout already shows EMI, cardless EMI and Pay Later once they are enabled on your account
 *      (nothing to build: set CREDIT_CHECKOUT_NOTE=1 to tell customers).
 *   2. A partner adapter for credit that fits garages and parts buying (this file). `sandbox` is built in
 *      for demos and tests; a real partner needs one small adapter with the same three functions.
 *
 * Money: the partner pays Gaadi Mitra the full bill, less any "no-cost EMI" subvention that WE agreed to pay.
 * The mechanic or store is settled as for any online payment. The borrower repays the partner, not us.
 */
const crypto = require('crypto');
const log = require('./log');

const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : Number(process.env[k]));
const limits = () => ({ min: env('CREDIT_MIN_RS', 1000), max: env('CREDIT_MAX_RS', 100000), maxSubventionPct: env('CREDIT_MAX_SUBVENTION_PCT', 3) });
const providerName = () => (process.env.CREDIT_PROVIDER || (process.env.DEMO_MODE === '1' ? 'sandbox' : '')).toLowerCase();
const enabled = () => providerName() === 'sandbox' || (providerName() && ADAPTERS[providerName()]);

const emi = (amount, months, aprPct) => {
  if (!aprPct) return Math.ceil(amount / months);
  const r = aprPct / 1200;
  return Math.ceil((amount * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
};

/*
 * Adapter contract. A real partner adapter implements the same three functions against the partner's API:
 *   offers({ amount, buyer })                    -> [{ id, lender, kind: 'no_cost' | 'standard', tenureMonths, emi, aprPct, subventionPct, kfsUrl }]
 *   apply({ applicationId, offer, amount, buyer, returnUrl }) -> { status: 'approved' | 'pending' | 'rejected', redirectUrl?, providerRef }
 *   (the partner then calls POST /api/credit/webhook, HMAC-signed with CREDIT_WEBHOOK_SECRET)
 */
const sandbox = {
  lender: 'Sandbox Finance (demo lender)',
  async offers({ amount }) {
    const lim = limits();
    const sub = Math.min(env('CREDIT_NOCOST_SUBVENTION_PCT', 2.5), lim.maxSubventionPct);
    const kfsUrl = '/privacy.html#kfs-sandbox';
    return [
      { id: 'nc3', lender: this.lender, kind: 'no_cost', tenureMonths: 3, emi: emi(amount, 3, 0), aprPct: 0, subventionPct: sub, kfsUrl },
      { id: 'st6', lender: this.lender, kind: 'standard', tenureMonths: 6, emi: emi(amount, 6, 24), aprPct: 24, subventionPct: 0, kfsUrl },
      { id: 'st12', lender: this.lender, kind: 'standard', tenureMonths: 12, emi: emi(amount, 12, 22), aprPct: 22, subventionPct: 0, kfsUrl },
    ];
  },
  async apply({ amount, buyer }) {
    // demo rule: approved up to the sandbox limit; phone numbers ending 0000 are declined, to test the decline path
    const limit = env('CREDIT_SANDBOX_LIMIT', 50000);
    if (amount > limit || /0000$/.test(buyer.phone || '')) return { status: 'rejected', providerRef: 'sbx_' + crypto.randomBytes(4).toString('hex') };
    return { status: 'approved', providerRef: 'sbx_' + crypto.randomBytes(4).toString('hex') };
  },
};
const ADAPTERS = { sandbox };
const adapter = () => ADAPTERS[providerName()] || null;

const sign = (raw) => crypto.createHmac('sha256', process.env.CREDIT_WEBHOOK_SECRET || '').update(raw).digest('hex');
const verifyWebhook = (raw, sig) => {
  if (!process.env.CREDIT_WEBHOOK_SECRET || !sig) return false;
  const a = Buffer.from(sign(raw)); const b = Buffer.from(String(sig));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

module.exports = function register(route, h) {
  const { store, HttpError, need, str, limit, requireUser, loadCtx, dueOf, applyPayment, push, now, ACTIVE_JOB } = h;

  const buyerOf = (u) => ({ id: u.id, name: u.name, phone: u.phone, kycVerified: !!(u.kyc && u.kyc.status === 'verified'), role: u.role });

  /** The bill the buyer wants to finance: from our own record, never from the browser. */
  async function financeable(u, body) {
    const { type, row } = await loadCtx(body.contextType, body.contextId);
    if (!row) throw new HttpError(404, 'not_found');
    if (row.customerId !== u.id) throw new HttpError(403, 'forbidden');
    const due = dueOf(type, row);
    const lim = limits();
    need(due > 0, 'nothing_due');
    if (type === 'job' && !['billed', 'completed'].includes(row.status) && !row.bill) throw new HttpError(409, 'not_billed');
    if (type === 'order' && (row.status === 'awaiting_store' || row.status === 'quoting' || row.status === 'cancelled' || row.status === 'no_store')) throw new HttpError(409, 'not_ready');
    if (due < lim.min || due > lim.max) throw Object.assign(new HttpError(409, 'amount_out_of_range'), { extra: { min: lim.min, max: lim.max } });
    return { type, row, due };
  }

  route('POST', '/api/credit/offers', async (c) => {
    const u = requireUser(c);
    if (!enabled()) throw new HttpError(503, 'credit_off');
    limit('creditq:' + u.id, 30, 3600000);
    const { due } = await financeable(u, c.body);
    const offers = await adapter().offers({ amount: due, buyer: buyerOf(u) });
    // each offer shows the lender, tenure, EMI, APR and a link to the Key Fact Statement before anything is signed
    return { amount: due, offers: offers.map((o) => ({ ...o, total: o.emi * o.tenureMonths, noCost: o.kind === 'no_cost' })), lender: offers[0] && offers[0].lender, consentText: `I agree to share my name, mobile number and this bill's amount with ${offers[0] ? offers[0].lender : 'the lender'} to check my eligibility. The lender, not Gaadi Mitra, decides and lends, and I repay the lender directly. I have read the Key Fact Statement.` };
  });

  route('POST', '/api/credit/apply', async (c) => {
    const u = requireUser(c);
    if (!enabled()) throw new HttpError(503, 'credit_off');
    limit('creditapply:' + u.id, 8, 3600000);
    need(c.body.consent === true, 'consent_required');
    const { type, row, due } = await financeable(u, c.body);
    const existing = (await store.list('credit', 2000)).find((x) => x.contextType === type && x.contextId === row.id && ['pending', 'approved', 'disbursed'].includes(x.status));
    if (existing) throw Object.assign(new HttpError(409, 'credit_in_progress'), { extra: { creditId: existing.id, status: existing.status } });
    const offers = await adapter().offers({ amount: due, buyer: buyerOf(u) });
    const offer = offers.find((o) => o.id === str(c.body.offerId, 20));
    need(offer, 'bad_offer');
    const id = await store.nextId('CR');
    const res = await adapter().apply({ applicationId: id, offer, amount: due, buyer: buyerOf(u) });
    const subvention = Math.round(due * (offer.subventionPct || 0) / 100);
    const rec = await store.add('credit', {
      id, contextType: type, contextId: row.id, userId: u.id, amount: due, offer: { id: offer.id, lender: offer.lender, kind: offer.kind, tenureMonths: offer.tenureMonths, emi: offer.emi, aprPct: offer.aprPct, subventionPct: offer.subventionPct, kfsUrl: offer.kfsUrl },
      subvention, consentAt: now(), status: res.status === 'rejected' ? 'rejected' : res.status === 'approved' ? 'approved' : 'pending', providerRef: res.providerRef || null, createdAt: now(),
    });
    // the sandbox lender pays out at once; a real partner sends the "disbursed" webhook when the money moves
    if (rec.status === 'approved' && providerName() === 'sandbox') await handleEvent(rec.id, 'disbursed');
    return [201, { id, status: (await store.get('credit', id)).status, redirectUrl: res.redirectUrl || null }];
  });

  route('GET', '/api/credit/mine', async (c) => {
    const u = requireUser(c);
    return (await store.list('credit', 2000)).filter((x) => x.userId === u.id).slice(-20).reverse();
  });

  /** approved / rejected / disbursed / cancelled from the lender. Safe to receive twice. */
  async function handleEvent(creditId, event, extra) {
    const rec = await store.get('credit', creditId);
    if (!rec) throw new HttpError(404, 'not_found');
    if (event === 'rejected' && rec.status === 'pending') return store.update('credit', rec.id, { status: 'rejected' });
    if (event === 'approved' && rec.status === 'pending') return store.update('credit', rec.id, { status: 'approved' });
    if (event === 'disbursed' && ['pending', 'approved'].includes(rec.status)) {
      if (!(await store.claim('creditpay:' + rec.id, 10 * 365 * 86400))) return rec;
      const { row } = await loadCtx(rec.contextType, rec.contextId);
      if (!row) return rec;
      const net = rec.amount - rec.subvention; // what the lender actually pays us; we owe the mechanic / store the full bill
      await store.add('payments', {
        id: await store.nextId('PAY'), contextType: rec.contextType, contextId: rec.contextId, payerId: rec.userId, amount: rec.amount, method: 'credit_partner',
        status: 'captured', creditId: rec.id, partnerFee: rec.subvention, partnerNet: net, reference: (extra && extra.providerRef) || rec.providerRef, capturedAt: now(), createdAt: now(),
      });
      const done = await applyPayment(rec.contextType, rec.contextId, rec.amount);
      if (done) push.notify(rec.contextType === 'job' ? done.mechanicId : (done.ownerId || done.shopId || done.riderId), 'paid', { amount: rec.amount.toLocaleString('en-IN') }, rec.contextType === 'job' ? '#/job/' + done.id : '#/shop');
      return store.update('credit', rec.id, { status: 'disbursed', disbursedAt: now() });
    }
    if (event === 'cancelled' && rec.status === 'disbursed') {
      // the borrower used the cooling-off right, or the lender reversed the loan: the payment is undone
      const pays = (await store.list('payments', 5000)).filter((p) => p.creditId === rec.id && p.status === 'captured');
      for (const p of pays) await store.update('payments', p.id, { status: 'reversed', reversedAt: now() });
      const table = rec.contextType === 'job' ? 'jobs' : 'orders';
      const row = await store.get(table, rec.contextId);
      if (row) {
        const patch = { paidAmount: Math.max(0, (row.paidAmount || 0) - rec.amount), paid: false };
        if (rec.contextType === 'job' && row.status === 'completed') patch.status = 'billed';
        await store.update(table, row.id, patch);
      }
      return store.update('credit', rec.id, { status: 'cancelled', cancelledAt: now() });
    }
    return rec;
  }

  route('POST', '/api/credit/webhook', async (c) => {
    if (!verifyWebhook(c.raw || '', c.req.headers['x-credit-signature'])) throw new HttpError(400, 'bad_signature');
    let ev; try { ev = JSON.parse(c.raw); } catch (e) { throw new HttpError(400, 'bad_json'); }
    need(ev && ['approved', 'rejected', 'disbursed', 'cancelled'].includes(ev.event) && typeof ev.applicationId === 'string', 'bad_event');
    await handleEvent(ev.applicationId.slice(0, 30), ev.event, { providerRef: typeof ev.providerRef === 'string' ? ev.providerRef.slice(0, 60) : undefined });
    return { ok: true };
  });

  route('GET', '/api/admin/credit', async (c) => {
    requireUser(c, ['admin', 'accountant']);
    const rows = await store.list('credit', 5000);
    const sum = (f) => rows.filter(f).reduce((a, x) => a + x.amount, 0);
    return {
      volume: sum((x) => x.status === 'disbursed'), subvention: rows.filter((x) => x.status === 'disbursed').reduce((a, x) => a + x.subvention, 0),
      applications: rows.length, approved: rows.filter((x) => ['approved', 'disbursed'].includes(x.status)).length, rejected: rows.filter((x) => x.status === 'rejected').length, cancelled: rows.filter((x) => x.status === 'cancelled').length,
      recent: rows.slice(-30).reverse(),
    };
  });

  return { handleEvent, enabled, limits };
};
module.exports.enabled = enabled;
module.exports.limits = limits;
module.exports.providerName = providerName;
module.exports.sign = sign;
