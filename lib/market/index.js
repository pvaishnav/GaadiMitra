'use strict';
/*
 * The marketplace: any approved seller lists car, bike and commercial-vehicle parts and accessories; buyers anywhere
 * in India search, filter by their vehicle, and check out one cart that may hold several sellers' goods.
 *
 *   Sellers      apply (business, GSTIN, pickup address, bank/UPI) -> admin approves -> list products
 *   Listings     draft -> pending (admin review) -> live | rejected; live <-> paused. Changing what a listing says
 *                (title, pictures, fitment...) sends it back to review; price and stock change at once.
 *   Checkout     one cart -> one group -> one order per seller (its own invoice, courier and payout), one payment
 *                for all (Razorpay) or cash on delivery. Stock is reserved at checkout and given back on cancel.
 *   Orders       pending_payment -> placed -> accepted -> shipped -> delivered; cancelled; rto (returned by courier)
 *   Money        see money.js. Sellers are paid by the accountant from the payout report once the return window ends.
 *
 * Docs: docs/MARKETPLACE.md
 */
const tax = require('./taxonomy');
const ctl = require('./catalog');
const money = require('./money');
const ship = require('./shipping');
const gst = require('../gst');
const { safeEqual } = require('../security');
const log = require('../log');

const num = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && v >= 0 ? v : d; };
const cfg = () => ({
  codMax: num('MARKET_COD_MAX_RS', 5000),
  minOrder: num('MARKET_MIN_ORDER_RS', 99),
  payMinutes: num('MARKET_PAY_MINUTES', 30),
  acceptHours: num('MARKET_ACCEPT_HOURS', 48),
  returnDays: num('MARKET_RETURN_DAYS', 7),
  restockPct: num('MARKET_RESTOCK_FEE_PCT', 10),
});
const enabled = () => process.env.MARKETPLACE_ENABLED !== '0';

const OPEN = ['pending_payment', 'placed', 'accepted'];
const RETURN_REASONS = ['wrong_fit', 'damaged', 'not_as_described', 'missing_parts', 'changed_mind'];
const CONTENT_FIELDS = ['title', 'brand', 'partNo', 'category', 'sub', 'description', 'highlights', 'specs', 'condition', 'universal', 'fitment', 'images', 'origin', 'gstRate', 'hsn',
  'oemNumbers', 'crossRefs', 'partType', 'positions', 'attrs', 'compliance', 'conditionNote'];
const IMG = { '/9j/': 'image/jpeg', iVBORw0KGgo: 'image/png', UklGR: 'image/webp' };
const MAX_IMG = 1.5 * 1024 * 1024;

module.exports = function register(route, deps) {
  const { store, HttpError, need, str, limit, requireUser, intIn, userById, push, now, pay, withLock } = deps;
  const ms = (iso) => Date.parse(iso || 0) || 0;
  const err = (status, code, extra) => { const e = new HttpError(status, code); if (extra) e.extra = extra; return e; };
  const isStaff = (u) => u && (u.role === 'admin' || u.role === 'accountant');
  const requireAdmin = (c) => requireUser(c, ['admin']);
  const requireMoney = (c) => requireUser(c, ['admin', 'accountant']);
  const tl = (row, s, by, note) => [...(row.timeline || []), { s, at: now(), by: by || null, ...(note ? { note } : {}) }];
  const money2 = (v) => (Number.isInteger(v) ? v : null);
  const fyOf = (d) => { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${String(y).slice(2)}-${String(y + 1).slice(2)}`; };
  const guard = (c) => { if (!enabled()) throw err(503, 'marketplace_off'); return c; };
  const r = (method, p, h) => route(method, p, (c) => h(guard(c)));

  // ------------------------------------------------------------- sellers ----
  const sellerOf = (uid) => store.get('sellers', uid);
  async function requireSeller(c, { approved = true } = {}) {
    const u = requireUser(c);
    const s = await sellerOf(u.id);
    if (!s) throw err(403, 'not_a_seller');
    if (approved && s.status !== 'approved') throw err(403, 'seller_not_approved', { status: s.status });
    return { u, s };
  }
  const mask = (acct) => (acct ? 'XXXX' + String(acct).slice(-4) : null);
  const sellerView = (s, full) => (s ? {
    id: s.id, displayName: s.displayName, business: s.business, city: s.pickup && s.pickup.city, state: s.state, stateName: gst.STATES[s.state] || null, rating: s.rating || null, since: s.createdAt, status: s.status,
    freeShipAbove: s.freeShipAbove || null, returnDays: s.returnDays,
    ...(full ? { business: s.business, gstin: s.gstin, pan: s.pan, pickup: s.pickup, bank: s.bank ? { ...s.bank, account: full === 'money' ? s.bank.account : mask(s.bank.account) } : null, upi: s.upi, reason: s.reason || null, kycStatus: s.kycStatus, rev: s.rev || 0, entityType: s.entityType || null, enrolmentId: s.enrolmentId || null } : {}),
  } : null);

  function cleanAddress(b, needPhone = true) {
    const a = {
      name: str(b.name, 60), phone: String(b.phone || '').replace(/\D/g, '').slice(-10), line1: str(b.line1, 120), line2: str(b.line2, 120),
      city: str(b.city, 60), state: str(b.state, 60), pin: String(b.pin || '').trim(),
    };
    need(a.name && a.line1 && a.city, 'address_incomplete');
    need(gst.codeOfName(a.state), 'bad_state');
    need(ship.PIN.test(a.pin), 'bad_pin');
    if (needPhone) need(/^[6-9]\d{9}$/.test(a.phone), 'bad_phone');
    return a;
  }

  r('GET', '/api/market/seller/profile', async (c) => {
    const u = requireUser(c);
    return { seller: sellerView(await sellerOf(u.id), true), kycStatus: (u.kyc && u.kyc.status) || 'none' };
  });

  r('POST', '/api/market/seller/profile', async (c) => {
    const u = requireUser(c);
    if (u.role !== 'shop') throw err(403, 'sellers_are_shops'); // sellers sign in as a parts shop (partner sign-in), which also has KYC
    limit('mkseller:' + u.id, 20, 3600000);
    const b = c.body; const old = await sellerOf(u.id);
    const gstin = str(b.gstin, 15).toUpperCase();
    need(!gstin || gst.GSTIN.test(gstin), 'bad_gstin');
    const pan = str(b.pan, 10).toUpperCase();
    need(!pan || /^[A-Z]{5}\d{4}[A-Z]$/.test(pan), 'bad_pan');
    need(gstin || pan, 'gstin_or_pan_required'); // the TCS and TDS returns need one of them
    if (gstin) need(!pan || pan === gstin.slice(2, 12), 'pan_gstin_mismatch'); // the PAN inside a GSTIN is the taxpayer
    const entityType = str(b.entityType, 12);
    need(['individual', 'huf', 'firm', 'llp', 'company', 'other'].includes(entityType), 'entity_type_required'); // decides the TDS treatment
    // a seller without GSTIN may sell through an e-commerce operator only with a GST enrolment ID (unregistered intra-state suppliers)
    const enrolmentId = str(b.enrolmentId, 20).toUpperCase();
    if (!gstin) {
      if (process.env.MARKET_UNREGISTERED_SELLERS !== '1') throw err(409, 'gstin_required'); // off until the team verifies enrolments on the GST portal
      need(/^[A-Z0-9]{10,20}$/.test(enrolmentId), 'enrolment_id_required');
    }
    const pickup = cleanAddress(b.pickup || {});
    const bank = b.bank && (b.bank.account || b.bank.ifsc) ? { name: str(b.bank.name, 80), account: String(b.bank.account || '').replace(/\D/g, ''), ifsc: str(b.bank.ifsc, 11).toUpperCase() } : (old && old.bank) || null;
    if (bank && b.bank && b.bank.account) need(/^\d{9,18}$/.test(bank.account) && /^[A-Z]{4}0[A-Z\d]{6}$/.test(bank.ifsc) && bank.name, 'bad_bank');
    const upi = str(b.upi, 60);
    need(!upi || /^[\w.-]{2,}@[a-z]{2,}$/i.test(upi), 'bad_upi');
    need(bank || upi, 'payout_account_required');
    const row = {
      id: u.id, userId: u.id, entityType, enrolmentId: gstin ? null : enrolmentId, business: str(b.business, 100), displayName: str(b.displayName, 60) || str(b.business, 60), gstin: gstin || null, pan: gstin ? gstin.slice(2, 12) : pan,
      state: gst.codeOfGstin(gstin) || gst.codeOfName(pickup.state), pickup, bank, upi: upi || null,
      freeShipAbove: b.freeShipAbove === null || b.freeShipAbove === '' ? null : intIn(b.freeShipAbove, 0, 100000),
      returnDays: Math.max(cfg().returnDays, intIn(b.returnDays, 0, 30) ?? 0), acceptedTerms: !!b.acceptTerms || !!(old && old.acceptedTerms), // returns may be longer than the platform's, never shorter
    };
    need(row.business && row.displayName, 'business_required');
    need(row.acceptedTerms, 'accept_terms');
    if (gstin) need(gst.codeOfGstin(gstin) === gst.codeOfName(pickup.state), 'gstin_state_mismatch'); // ships from the GSTIN's state
    // identity or money details changed: back to review
    // identity, tax registration, pickup origin or payout account changed: back to review (and the courier pickup is registered again)
    const sensitive = !old || ['business', 'gstin', 'pan', 'entityType', 'enrolmentId'].some((k) => old[k] !== row[k]) || JSON.stringify(old.bank) !== JSON.stringify(row.bank) || old.upi !== row.upi || JSON.stringify(old.pickup) !== JSON.stringify(row.pickup);
    const status = old && !sensitive ? old.status : (old && old.status === 'suspended' ? 'suspended' : 'pending');
    // every save is a new revision; an admin approves the revision they looked at, never a later one
    return withLock('mkseller:' + u.id, async () => {
      const cur = await sellerOf(u.id);
      const patch = { ...row, status, rev: ((cur && cur.rev) || 0) + 1, ...(sensitive ? { pickupNickname: null } : {}) };
      dropCache();
      const out = cur ? await store.update('sellers', u.id, patch) : await store.add('sellers', { ...patch, createdAt: now(), rating: null, payoutTo: null });
      return { seller: sellerView(out, true) };
    });
  });

  // ------------------------------------------------------------- media ----
  r('POST', '/api/market/seller/media', async (c) => {
    const { u } = await requireSeller(c, { approved: false });
    limit('mkmedia:' + u.id, 120, 3600000);
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(c.body.dataUrl || ''));
    need(m, 'bad_image');
    const b64 = m[2];
    const kind = Object.keys(IMG).find((k) => b64.startsWith(k));
    need(kind && IMG[kind] === m[1], 'bad_image'); // the bytes must be what the label says
    need(b64.length * 0.75 <= MAX_IMG, 'image_too_large');
    const id = await store.nextId('IMG');
    const priv = c.body.purpose === 'document'; // brand letters and other papers: only the seller and staff see them
    await store.add('media', { id, ownerId: u.id, mime: m[1], b64, private: priv, createdAt: now() });
    return { id, url: '/api/market/media/' + id };
  });

  r('GET', '/api/market/media/:id', async (c) => {
    const m = await store.get('media', str(c.params.id, 30));
    if (!m) throw err(404, 'not_found');
    if (m.private) {
      const u = c.user;
      if (!u || (u.id !== m.ownerId && !isStaff(u))) throw err(404, 'not_found');
      return { __raw: Buffer.from(m.b64, 'base64'), __type: m.mime, __headers: { 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline' } };
    }
    return { __raw: Buffer.from(m.b64, 'base64'), __type: m.mime, __headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } };
  });

  // ------------------------------------------------------------- listings ----
  /** Photos must be the seller's own public uploads, and the brand letter the seller's own private one. */
  async function checkMedia(sellerId, data) {
    for (const id of data.images || []) { const m = await store.get('media', id); if (!m || m.ownerId !== sellerId || m.private) throw err(400, 'bad_image'); }
    const doc = data.compliance && data.compliance.brandAuthDoc;
    if (doc) { const m = await store.get('media', doc); if (!m || m.ownerId !== sellerId || !m.private) throw err(400, 'bad_document'); }
    return data;
  }
  function cleanListing(b, old) {
    const cat = tax.category(str(b.category, 30));
    need(cat, 'bad_category');
    const sub = str(b.sub, 30) || null;
    need(tax.validSub(cat.id, sub), 'bad_subcategory');
    const price = money2(b.price); const mrp = b.mrp == null || b.mrp === '' ? price : money2(b.mrp);
    need(price >= 1 && price <= 500000, 'bad_price');
    need(mrp >= price && mrp <= 1000000, 'price_above_mrp'); // selling above MRP is not allowed in India
    const gstRate = b.gstRate == null ? cat.gst : Number(b.gstRate);
    need(tax.GST_RATES.includes(gstRate), 'bad_gst_rate');
    const hsn = str(b.hsn, 8) || cat.hsn;
    need(/^\d{4,8}$/.test(hsn), 'bad_hsn');
    const universal = !!b.universal;
    const fitment = (Array.isArray(b.fitment) ? b.fitment : []).slice(0, 80).map((f) => ({
      type: str(f.type, 10), make: str(f.make, 40) || null, model: str(f.model, 40) || null,
      yearFrom: intIn(f.yearFrom, 1980, 2100), yearTo: intIn(f.yearTo, 1980, 2100),
      fuel: ctl.FUELS.includes(f.fuel) ? f.fuel : null, variant: str(f.variant, 40) || null, engine: str(f.engine, 40) || null, // e.g. VXi / 1.2 K12M
    }));
    fitment.forEach((f) => { need(tax.validVehicle(f.type, f.make, f.model), 'bad_fitment'); need(!f.yearFrom || !f.yearTo || f.yearFrom <= f.yearTo, 'bad_fitment_years'); });
    // part identity: the maker's own number, the vehicle makers' (OEM) numbers it replaces, and other brands' equivalents
    const oemNumbers = [...new Set((Array.isArray(b.oemNumbers) ? b.oemNumbers : String(b.oemNumbers || '').split(/[,;\n]/)).map((x) => str(String(x), 40)).filter((x) => ctl.normPart(x).length >= 3))].slice(0, 30);
    const crossRefs = (Array.isArray(b.crossRefs) ? b.crossRefs : []).map((x) => ({ brand: str(x.brand, 40), partNo: str(x.partNo, 40) })).filter((x) => x.brand && ctl.normPart(x.partNo).length >= 3).slice(0, 30);
    const partType = ctl.PART_TYPES.includes(b.partType) ? b.partType : 'aftermarket';
    const positions = (Array.isArray(b.positions) ? b.positions : []).filter((x) => ctl.POSITIONS.includes(x)).slice(0, 4);
    const { attrs, bad: badAttrs } = ctl.cleanAttrs(sub, b.attrs || {}, false);
    need(!badAttrs.length, 'bad_attribute');
    const { compliance } = ctl.cleanCompliance(sub, b.compliance || {}, false);
    if (sub === 'batteries' && attrs.chemistry === 'lithium-ion') compliance.hazmat = 'battery-lithium';
    if (ctl.measure(compliance.netQty)) compliance.unitPrice = ctl.unitPriceOf(money2(b.price), compliance.netQty); // worked out, never typed
    if (b.condition && b.condition !== 'new' && ctl.NEW_ONLY.includes(sub)) throw err(400, 'new_only_part'); // safety-critical: new only
    need(universal || fitment.length, 'fitment_required');
    const images = (Array.isArray(b.images) ? b.images : []).map((x) => str(x, 30)).filter((x) => /^IMG-\d+$/.test(x)).slice(0, 8);
    const specs = {};
    Object.entries(b.specs && typeof b.specs === 'object' ? b.specs : {}).slice(0, 20).forEach(([k, v]) => { const kk = str(k, 40); const vv = str(String(v), 120); if (kk && vv) specs[kk] = vv; });
    const dims = b.dims || {};
    const out = {
      title: str(b.title, 140), brand: str(b.brand, 60), partNo: str(b.partNo, 40), sku: str(b.sku, 40), category: cat.id, sub,
      description: str(b.description, 4000), highlights: (Array.isArray(b.highlights) ? b.highlights : []).map((x) => str(x, 160)).filter(Boolean).slice(0, 8),
      specs, condition: ['new', 'refurbished', 'used'].includes(b.condition) ? b.condition : 'new', price, mrp, gstRate, hsn,
      stock: intIn(b.stock, 0, 100000) ?? (old ? old.stock : 0), weightKg: Math.min(50, Math.max(0.05, Number(b.weightKg) || 0.5)),
      dims: { l: intIn(dims.l, 1, 200) || 20, b: intIn(dims.b, 1, 200) || 15, h: intIn(dims.h, 1, 200) || 10 },
      universal, fitment: universal ? [] : fitment, images, warrantyMonths: intIn(b.warrantyMonths, 0, 120) || 0,
      returnable: b.returnable !== false, origin: str(b.origin, 40) || (old && old.origin) || '',
      oemNumbers, crossRefs, partType, positions, attrs, compliance, conditionNote: str(b.conditionNote, 300),
    };
    need(out.title.length >= 8, 'title_too_short');
    need(out.brand, 'brand_required');
    return out;
  }
  /** What a listing must have before anyone reviews it: key attributes, the legal declarations, a BIS licence where one
   *  is required, an attested authorisation for genuine/OEM claims, and a note on what a used or refurbished part is like. */
  function reviewReady(l) {
    const missing = [
      ...ctl.cleanAttrs(l.sub, l.attrs || {}, true).missing.map((x) => 'attr:' + x),
      ...ctl.cleanCompliance(l.sub, l.compliance || {}, true, l.condition || 'new', l.origin).missing.map((x) => 'compliance:' + x),
    ];
    if (['genuine', 'oem'].includes(l.partType) && !(l.compliance && l.compliance.brandAuth && l.compliance.brandAuthDoc)) missing.push('compliance:brandAuth');
    if (l.condition !== 'new' && (l.conditionNote || '').length < 15) missing.push('conditionNote');
    if (!l.partNo && l.partType !== 'universal' && !['accessories', 'care', 'oils'].includes(l.category)) missing.push('partNo'); // parts are bought by number
    if (!(l.images || []).length) missing.push('images');
    if (missing.length) throw err(409, 'listing_incomplete', { missing });
  }
  const groupKey = (l) => (l.partNo ? [l.brand.toLowerCase().trim(), ctl.normPart(l.partNo), l.condition || 'new', l.partType || 'aftermarket'].join('|') : null); // one product, many sellers: new and used never mix
  const searchText = (l) => ctl.indexOf(l, (tax.category(l.category) || {}).en).text + ' ' + [l.partNo, l.sku, ...(l.oemNumbers || [])].filter(Boolean).join(' ').toLowerCase();
  const thumb = (l) => (l.images && l.images[0] ? '/api/market/media/' + l.images[0] : null);
  const listingCard = (l) => ({ id: l.id, title: l.title, brand: l.brand, partNo: l.partNo || null, partType: l.partType || 'aftermarket', condition: l.condition, size: ctl.tyreSize(l.attrs), price: l.price, mrp: l.mrp, off: l.mrp > l.price ? Math.round((1 - l.price / l.mrp) * 100) : 0, image: thumb(l), rating: l.rating || null, inStock: l.stock > 0, category: l.category, universal: !!l.universal, sellerId: l.sellerId });
  const listingFull = (l) => ({ ...listingCard(l), partNo: l.partNo, sub: l.sub, description: l.description, highlights: l.highlights, specs: l.specs, condition: l.condition, gstRate: l.gstRate, hsn: l.hsn, stock: Math.min(l.stock, 10), images: (l.images || []).map((i) => '/api/market/media/' + i), fitment: l.fitment, weightKg: l.weightKg, warrantyMonths: l.warrantyMonths, returnable: l.returnable, origin: l.origin || null, sold: l.sold || 0,
    oemNumbers: l.oemNumbers || [], crossRefs: l.crossRefs || [], positions: l.positions || [], attrs: l.attrs || {}, conditionNote: l.conditionNote || '',
    // the declarations the Legal Metrology rules ask an online listing to show, and the BIS licence where it applies
    declarations: l.compliance ? { manufacturer: l.compliance.manufacturer, packer: l.compliance.packer, importer: l.compliance.importer, netQty: l.compliance.netQty, mfgDate: l.compliance.mfgDate, consumerCare: l.compliance.consumerCare, bisLicence: l.compliance.bisLicence, hazmat: l.compliance.hazmat, unitPrice: l.compliance.unitPrice || null } : null });
  const listingOwn = (l) => ({ ...listingFull(l), compliance: l.compliance || null, stock: l.stock, imageIds: l.images, sku: l.sku, dims: l.dims, status: l.status, reason: l.reason || null, mrp: l.mrp, createdAt: l.createdAt, updatedAt: l.updatedAt });

  // the live catalogue, kept in memory for a short while so search does not hit the database on each key press
  let liveCache = null; let liveAt = 0;
  const liveTtl = () => num('MARKET_SEARCH_CACHE_MS', 15000);
  async function liveListings() {
    if (liveCache && Date.now() - liveAt < liveTtl()) return liveCache;
    const ok = new Set((await store.find('sellers', { status: 'approved' }, 20000)).map((x) => x.id)); // a seller under review or suspended is not shown
    liveCache = (await store.find('listings', { status: 'live' }, 50000)).filter((l) => ok.has(l.sellerId) && !(l.condition && l.condition !== 'new' && ctl.NEW_ONLY.includes(l.sub))).map((l) => ({ ...l, _t: searchText(l), _ix: ctl.indexOf(l, (tax.category(l.category) || {}).en), _g: groupKey(l) }));
    liveAt = Date.now();
    return liveCache;
  }
  const dropCache = () => { liveCache = null; };

  r('GET', '/api/market/seller/listings', async (c) => {
    const { s } = await requireSeller(c, { approved: false });
    const st = str(c.url.searchParams.get('status'), 12);
    const rows = await store.find('listings', st ? { sellerId: s.id, status: st } : { sellerId: s.id }, 5000);
    return { items: rows.map(listingOwn) };
  });

  r('POST', '/api/market/seller/listings', async (c) => {
    const { u, s } = await requireSeller(c, { approved: false });
    limit('mklist:' + u.id, 200, 86400000);
    const data = await checkMedia(s.id, cleanListing(c.body));
    const submit = c.body.submit !== false && s.status === 'approved';
    if (submit) reviewReady(data);
    const id = await store.nextId('LS');
    const row = await store.add('listings', { id, sellerId: s.id, ...data, status: submit ? 'pending' : 'draft', sold: 0, rating: null, createdAt: now() });
    return [201, { listing: listingOwn(row) }];
  });

  /*
   * Bulk upload from a spreadsheet saved as CSV (first row = column names, up to 500 rows). Columns: sku, title, brand,
   * partNo, oemNumbers (separated by ;), category, sub, partType, condition, price, mrp, gstRate, hsn, stock, weightKg,
   * universal (yes/no), fitment (type|make|model|yearFrom|yearTo|fuel|variant, rows separated by ;), attr.<id>,
   * manufacturer, manufacturerAddress, importer, netQty, mfgDate (YYYY-MM), consumerCare, bisLicence, hazmat, origin,
   * warrantyMonths, description. Rows with a known sku update that listing (price and stock at once, content back to
   * review); new rows become drafts, which the seller completes (photos) and sends for review. Each bad row is reported.
   */
  r('POST', '/api/market/seller/listings/bulk', async (c) => {
    const { u, s } = await requireSeller(c, { approved: false });
    limit('mkbulk:' + u.id, 20, 86400000);
    let rows; try { rows = ctl.parseCsv(String(c.body.csv || '')); } catch (e) { throw err(400, 'csv_bad', { line: e.line }); }
    need(rows.length >= 2, 'csv_empty');
    need(rows.length <= 501, 'csv_too_long');
    const head = rows[0].map((h) => h.trim());
    const mine = await store.find('listings', { sellerId: s.id }, 20000);
    const bySku = new Map(mine.filter((l) => l.sku && l.status !== 'deleted').map((l) => [l.sku.toLowerCase(), l]));
    const report = []; let created = 0; let updated = 0;
    for (let i = 1; i < rows.length; i++) {
      const v = Object.fromEntries(head.map((h, k) => [h, (rows[i][k] || '').trim()]));
      try {
        for (const col of ['price', 'mrp', 'stock', 'weightKg', 'gstRate', 'warrantyMonths']) if (v[col] && !/^\d+(\.\d+)?$/.test(v[col])) throw err(400, 'bad_number', { column: col }); // never dropped silently
        const attrs = {}; Object.keys(v).filter((k) => k.startsWith('attr.')).forEach((k) => { if (v[k] !== '') attrs[k.slice(5)] = v[k]; });
        const fitment = (v.fitment || '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const [type, make, model, yearFrom, yearTo, fuel, variant] = x.split('|').map((y) => (y || '').trim()); return { type, make, model, yearFrom, yearTo, fuel, variant }; });
        const body = {
          sku: v.sku, title: v.title, brand: v.brand, partNo: v.partNo, oemNumbers: (v.oemNumbers || '').split(';'), category: v.category, sub: v.sub || null,
          partType: v.partType || 'aftermarket', condition: v.condition || 'new', price: Number(v.price), mrp: v.mrp ? Number(v.mrp) : undefined, gstRate: v.gstRate ? Number(v.gstRate) : undefined,
          hsn: v.hsn || undefined, stock: Number(v.stock || 0), weightKg: Number(v.weightKg || 0.5), universal: /^(yes|y|1|true)$/i.test(v.universal || ''), fitment, attrs,
          compliance: { manufacturer: { name: v.manufacturer, address: v.manufacturerAddress }, importer: v.importer ? { name: v.importer, address: v.importerAddress || '' } : null, netQty: v.netQty, mfgDate: v.mfgDate, unitPrice: v.unitPrice, consumerCare: v.consumerCare, bisLicence: v.bisLicence, hazmat: v.hazmat || undefined },
          origin: v.origin, warrantyMonths: Number(v.warrantyMonths || 0), description: v.description,
        };
        const prune = (o) => { if (o && typeof o === 'object' && !Array.isArray(o)) { for (const k of Object.keys(o)) { const x = prune(o[k]); if (x === undefined || x === '' || x === null || (Array.isArray(x) && !x.filter((y) => y !== '').length) || (typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length) || Number.isNaN(x)) delete o[k]; else o[k] = x; } } return o; };
        const old = v.sku && bySku.get(v.sku.toLowerCase());
        if (old) { // an update: blank cells keep what is stored
          prune(body);
          const fromCell = { price: 'price', stock: 'stock', weightKg: 'weightKg', warrantyMonths: 'warrantyMonths', universal: 'universal', fitment: 'fitment', partType: 'partType', condition: 'condition' };
          Object.entries(fromCell).forEach(([field, col]) => { if (!v[col]) delete body[field]; });
        }
        if (old) {
          await withLock('mkstock:' + old.id, async () => {
            const cur = await store.get('listings', old.id);
            const data = { ...cleanListing({ ...cur, ...body, attrs: { ...(cur.attrs || {}), ...(body.attrs || {}) }, compliance: { ...(cur.compliance || {}), ...(body.compliance || {}) }, images: cur.images }, cur), images: cur.images };
            const changed = CONTENT_FIELDS.some((k) => JSON.stringify(cur[k]) !== JSON.stringify(data[k]));
            const status = changed && ['live', 'paused', 'rejected'].includes(cur.status) ? 'pending' : cur.status;
            if (status === 'pending') reviewReady(data);
            await store.update('listings', cur.id, { ...data, status });
          });
          updated++; report.push({ row: i + 1, sku: v.sku, ok: true, id: old.id, action: 'updated' });
        } else {
          const data = await checkMedia(s.id, cleanListing(body));
          const id = await store.nextId('LS');
          await store.add('listings', { id, sellerId: s.id, ...data, status: 'draft', sold: 0, rating: null, createdAt: now() });
          if (data.sku) bySku.set(data.sku.toLowerCase(), { id, sku: data.sku });
          created++; report.push({ row: i + 1, sku: v.sku, ok: true, id, action: 'draft' });
        }
      } catch (e) {
        report.push({ row: i + 1, sku: v.sku || null, ok: false, error: e.code || e.message, ...(e.extra || {}) });
      }
    }
    dropCache();
    return { created, updated, failed: report.filter((x) => !x.ok).length, report };
  });

  r('POST', '/api/market/seller/listings/:id', async (c) => {
    const { s } = await requireSeller(c, { approved: false });
    const id = str(c.params.id, 30);
    const first = await store.get('listings', id);
    if (!first || first.sellerId !== s.id) throw err(404, 'not_found');
    // every write to a listing, checkout's stock moves included, runs under the listing's lock: no lost stock updates
    return withLock('mkstock:' + id, async () => {
    const old = { ...(await store.get('listings', id)) };
    const b = c.body;
    if (b.action) {
      const to = { pause: 'paused', resume: 'live', submit: 'pending', delete: 'deleted' }[b.action];
      need(to, 'bad_action');
      if (to === 'live') { need(old.status === 'paused', 'not_paused'); if (s.status !== 'approved') throw err(403, 'seller_not_approved'); }
      if (to === 'paused') need(old.status === 'live', 'not_live');
      if (to === 'pending') { need(['draft', 'rejected'].includes(old.status), 'bad_state'); need(s.status === 'approved', 'seller_not_approved'); reviewReady(old); }
      dropCache();
      return { listing: listingOwn(await store.update('listings', old.id, { status: to, ...(to === 'pending' ? { reason: null } : {}) })) };
    }
    if (b.price !== undefined && Object.keys(b).every((k) => ['price', 'mrp', 'stock'].includes(k))) { // quick edit stays live
      const price = b.price === undefined ? old.price : money2(b.price); const mrp = b.mrp === undefined ? old.mrp : money2(b.mrp);
      need(price >= 1 && price <= 500000, 'bad_price'); need(mrp >= price, 'price_above_mrp');
      const stock = b.stock === undefined ? old.stock : intIn(b.stock, 0, 100000); need(stock !== null, 'bad_stock');
      dropCache();
      const comp = old.compliance && ctl.measure(old.compliance.netQty) ? { compliance: { ...old.compliance, unitPrice: ctl.unitPriceOf(price, old.compliance.netQty) } } : {}; // the unit price follows the price
      return { listing: listingOwn(await store.update('listings', old.id, { price, mrp, stock, ...comp })) };
    }
    if (Object.keys(b).length === 1 && b.stock !== undefined) {
      const stock = intIn(b.stock, 0, 100000); need(stock !== null, 'bad_stock');
      dropCache();
      return { listing: listingOwn(await store.update('listings', old.id, { stock })) };
    }
    const data = await checkMedia(s.id, { ...cleanListing({ ...old, ...b }, old), stock: old.stock }); // stock changes only through the quick edit, never from a stale form
    const changed = CONTENT_FIELDS.some((k) => JSON.stringify(old[k]) !== JSON.stringify(data[k]));
    const status = changed && ['live', 'paused', 'rejected'].includes(old.status) ? 'pending' : old.status;
    const review = status === 'pending' && old.status !== 'pending'; // the file store hands back the live row, so read it before updating
    if (status === 'pending') reviewReady({ ...old, ...data });
    dropCache();
    return { listing: listingOwn(await store.update('listings', old.id, { ...data, status, ...(status === 'pending' ? { reason: null } : {}) })), review };
  });
  });

  // ------------------------------------------------------------- browse ----
  r('GET', '/api/market/meta', async () => ({ ...tax.meta(), cod: cfg().codMax > 0 ? { max: cfg().codMax } : null, minOrder: cfg().minOrder, onlinePay: pay.enabled(), courier: ship.live() ? 'shiprocket' : 'sandbox',
    // Consumer Protection (E-Commerce) Rules, 2020: the grievance officer's contact is shown to buyers
    grievance: process.env.GRIEVANCE_OFFICER_NAME ? { name: process.env.GRIEVANCE_OFFICER_NAME, email: process.env.GRIEVANCE_OFFICER_EMAIL || null, phone: process.env.GRIEVANCE_OFFICER_PHONE || null } : null }));
  r('GET', '/api/market/vehicles', async (c) => {
    const t = str(c.url.searchParams.get('type'), 10); const make = str(c.url.searchParams.get('make'), 40);
    need(tax.MAKES[t], 'bad_type');
    return make ? { models: tax.modelsOf(t, make) } : { makes: tax.makesOf(t) };
  });

  /*
   * Search: words (with Hindi/Hinglish synonyms, one typo allowed on longer words, prefixes while typing) or a part
   * number in any spacing, matching the maker's number, OEM numbers and cross-references. Filters: vehicle (type, make,
   * model, year, fuel, variant), category, brand, price, rating, stock, part type, condition, position and the
   * attributes of the chosen subcategory (a.<id>=value, or a.<id>=min..max for numbers). The same part (brand + part
   * number) from several sellers is one result, with the best offer shown and the number of sellers.
   */
  r('GET', '/api/market/search', async (c) => {
    const p = c.url.searchParams;
    const q = str(p.get('q'), 100);
    const pq = ctl.parseQuery(q);
    const cat = str(p.get('cat'), 30); const sub = str(p.get('sub'), 30); const brand = str(p.get('brand'), 60).toLowerCase();
    const v = { type: str(p.get('vtype'), 10) || null, make: str(p.get('make'), 40) || null, model: str(p.get('model'), 40) || null, year: intIn(p.get('year'), 1980, 2100),
      fuel: ctl.FUELS.includes(p.get('fuel')) ? p.get('fuel') : null, variant: str(p.get('variant'), 40) || null, engine: str(p.get('engine'), 40) || null };
    const min = intIn(p.get('min'), 0, 1000000); const max = intIn(p.get('max'), 0, 1000000);
    const minRating = Number(p.get('rating')) || 0; const inStock = p.get('instock') === '1';
    const seller = str(p.get('seller'), 30);
    const partType = ctl.PART_TYPES.includes(p.get('ptype')) ? p.get('ptype') : null;
    const condition = ['new', 'refurbished', 'used'].includes(p.get('cond')) ? p.get('cond') : null;
    const position = ctl.POSITIONS.includes(p.get('pos')) ? p.get('pos') : null;
    const attrWant = [];
    for (const [k, val] of p.entries()) {
      if (!k.startsWith('a.')) continue;
      const def = ctl.attrsOf(sub).find((a) => a.id === k.slice(2));
      if (!def || !val) continue;
      const range = /^(-?[\d.]*)\.\.(-?[\d.]*)$/.exec(val);
      attrWant.push({ def, val: String(val).slice(0, 40), lo: range && range[1] !== '' ? Number(range[1]) : null, hi: range && range[2] !== '' ? Number(range[2]) : null, range: !!range });
    }
    const group = p.get('group') !== '0';
    const sort = str(p.get('sort'), 12) || (q ? 'relevance' : 'popular');
    const page = Math.max(0, intIn(p.get('page'), 0, 1000) || 0); const size = 24;
    const all = await liveListings();
    const facets = { brands: new Map(), categories: new Map(), partTypes: new Map(), attrs: {} };
    const attrFacet = (id, val) => { facets.attrs[id] = facets.attrs[id] || new Map(); facets.attrs[id].set(String(val), (facets.attrs[id].get(String(val)) || 0) + 1); };
    let hits = [];
    for (const l of all) {
      if (cat && l.category !== cat) continue;
      if (sub && l.sub !== sub) continue;
      if (seller && l.sellerId !== seller) continue;
      if (!tax.fits(l, v)) continue;
      const score = ctl.scoreOf(l._ix, l, pq);
      if (!score) continue;
      facets.categories.set(l.category, (facets.categories.get(l.category) || 0) + 1);
      if (brand && l.brand.toLowerCase() !== brand) continue;
      if (min !== null && l.price < min) continue;
      if (max !== null && max > 0 && l.price > max) continue;
      if (minRating && !(l.rating && l.rating.avg >= minRating)) continue;
      if (inStock && l.stock <= 0) continue;
      if (condition && l.condition !== condition) continue;
      if (position && !(l.positions || []).includes(position)) continue;
      const attrs = l.attrs || {};
      if (attrWant.some((w) => {
        const have = attrs[w.def.id];
        if (have === undefined) return true;
        if (w.range) return (w.lo !== null && have < w.lo) || (w.hi !== null && have > w.hi);
        return String(have).toLowerCase() !== w.val.toLowerCase();
      })) continue;
      facets.partTypes.set(l.partType || 'aftermarket', (facets.partTypes.get(l.partType || 'aftermarket') || 0) + 1);
      if (partType && (l.partType || 'aftermarket') !== partType) continue;
      facets.brands.set(l.brand, (facets.brands.get(l.brand) || 0) + 1);
      if (sub) for (const a of ctl.attrsOf(sub)) if (attrs[a.id] !== undefined) attrFacet(a.id, attrs[a.id]);
      hits.push({ l, score: score + (l.stock > 0 ? 0.5 : 0) + (l.rating ? l.rating.avg / 10 : 0) });
    }
    // one result per product: the in-stock, cheapest offer, carrying how many sellers have it and from what price
    if (group) {
      const best = new Map(); const solo = [];
      for (const h of hits) {
        if (!h.l._g) { solo.push(h); continue; }
        const cur = best.get(h.l._g);
        const better = !cur || (h.l.stock > 0) > (cur.l.stock > 0) || ((h.l.stock > 0) === (cur.l.stock > 0) && h.l.price < cur.l.price);
        const offers = (cur ? cur.offers : 0) + 1; const from = Math.min(cur ? cur.from : Infinity, h.l.price);
        best.set(h.l._g, better ? { ...h, offers, from, score: Math.max(h.score, cur ? cur.score : 0) } : { ...cur, offers, from });
      }
      hits = [...solo, ...best.values()];
    }
    const by = {
      relevance: (a, b) => b.score - a.score,
      popular: (a, b) => (b.l.sold || 0) - (a.l.sold || 0) || b.score - a.score,
      price_asc: (a, b) => a.l.price - b.l.price, price_desc: (a, b) => b.l.price - a.l.price,
      rating: (a, b) => ((b.l.rating && b.l.rating.avg) || 0) - ((a.l.rating && a.l.rating.avg) || 0),
      newest: (a, b) => String(b.l.createdAt).localeCompare(String(a.l.createdAt)),
    }[sort] || ((a, b) => b.score - a.score);
    hits = hits.sort(by);
    const sellers = new Map();
    const items = await Promise.all(hits.slice(page * size, page * size + size).map(async (h) => {
      const l = h.l;
      if (!sellers.has(l.sellerId)) sellers.set(l.sellerId, sellerOf(l.sellerId));
      const s = await sellers.get(l.sellerId);
      return { ...listingCard(l), seller: s ? s.displayName : null, offers: h.offers || 1, fromPrice: h.from || l.price, partMatch: !!(pq.whole && l._ix.parts.includes(pq.whole)) };
    }));
    const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => ({ id: k, n }));
    return {
      items, total: hits.length, page, more: (page + 1) * size < hits.length,
      facets: { brands: top(facets.brands), categories: top(facets.categories), partTypes: top(facets.partTypes), attrs: Object.fromEntries(Object.entries(facets.attrs).map(([k, m]) => [k, top(m)])) },
      vehicle: v.type ? v : null,
    };
  });

  // As-you-type suggestions: part numbers, products, brands, vehicle models and categories that start with what was typed.
  r('GET', '/api/market/suggest', async (c) => {
    const q = str(c.url.searchParams.get('q'), 60).toLowerCase();
    if (q.length < 2) return { items: [] };
    const nq = ctl.normPart(q);
    const out = []; const seen = new Set();
    const add = (kind, label, extra) => { const k = kind + ':' + label.toLowerCase(); if (!seen.has(k) && out.length < 10) { seen.add(k); out.push({ kind, label, ...extra }); } };
    const all = await liveListings();
    if (nq.length >= 3) for (const l of all) { const hit = l._ix.parts.find((x) => x.startsWith(nq)); if (hit) add('part', l.partNo || hit, { brand: l.brand, id: l.id, title: l.title }); }
    for (const l of all) if (l.title.toLowerCase().includes(q)) add('product', l.title, { id: l.id });
    for (const l of all) if (l.brand.toLowerCase().startsWith(q)) add('brand', l.brand);
    for (const t of Object.keys(tax.MAKES)) for (const mk of tax.makesOf(t)) for (const md of tax.modelsOf(t, mk)) if ((mk + ' ' + md).toLowerCase().includes(q) || md.toLowerCase().startsWith(q)) add('vehicle', mk + ' ' + md, { type: t, make: mk, model: md });
    for (const g of ctl.SYNONYMS) if (g.some((w) => w.startsWith(q))) add('term', g[g.length > 2 ? 2 : 0] || g[0]);
    return { items: out };
  });

  r('GET', '/api/market/listings/:id', async (c) => {
    const l = await store.get('listings', str(c.params.id, 30));
    const u = c.user; const s = l && await sellerOf(l.sellerId);
    const own = l && u && (u.id === l.sellerId || u.role === 'admin');
    if (!l || (!own && (l.status !== 'live' || !s || s.status !== 'approved'))) throw err(404, 'not_found');
    const reviews = (await store.find('mk_reviews', { listingId: l.id, hidden: false }, 20)).map(reviewView);
    // the same part from other sellers, and other brands' parts that replace the same OEM number
    const all = await liveListings();
    const g = groupKey(l);
    const mine = new Set([l.partNo, ...(l.oemNumbers || []), ...(l.crossRefs || []).map((x) => x.partNo)].map(ctl.normPart).filter((x) => x.length >= 3));
    const offers = []; const alternatives = [];
    for (const x of all) {
      if (x.id === l.id) continue;
      if (g && x._g === g) { const xs = await sellerOf(x.sellerId); offers.push({ id: x.id, price: x.price, inStock: x.stock > 0, condition: x.condition, seller: xs ? xs.displayName : null, sellerRating: xs ? xs.rating : null, city: xs && xs.pickup ? xs.pickup.city : null }); }
      else if (mine.size && x._ix.parts.some((pn) => mine.has(pn)) && alternatives.length < 12) alternatives.push(listingCard(x));
    }
    offers.sort((a2, b2) => (b2.inStock - a2.inStock) || (a2.price - b2.price));
    // does it fit the buyer's vehicle (sent as the same query parameters search takes), and on which row?
    const qp = c.url.searchParams;
    const v = qp.get('vtype') ? { type: str(qp.get('vtype'), 10), make: str(qp.get('make'), 40) || null, model: str(qp.get('model'), 40) || null, year: intIn(qp.get('year'), 1980, 2100), fuel: ctl.FUELS.includes(qp.get('fuel')) ? qp.get('fuel') : null, variant: str(qp.get('variant'), 40) || null } : null;
    const fit = v ? tax.fitRow(l, v) : undefined;
    return { listing: own ? listingOwn(l) : listingFull(l), seller: sellerView(s), reviews, offers: offers.slice(0, 20), alternatives, fit: v ? (fit ? { fits: true, row: fit } : { fits: false }) : null };
  });

  r('GET', '/api/market/sellers/:id', async (c) => {
    const s = await sellerOf(str(c.params.id, 30));
    if (!s || s.status !== 'approved') throw err(404, 'not_found');
    const all = (await liveListings()).filter((l) => l.sellerId === s.id);
    return { seller: sellerView(s), listings: all.slice(0, 60).map(listingCard), count: all.length };
  });

  // ------------------------------------------------------------- wishlist ----
  r('GET', '/api/market/wishlist', async (c) => {
    const u = requireUser(c);
    const ids = (await store.kvGet('mkwish:' + u.id)) || [];
    const rows = (await Promise.all(ids.map((id) => store.get('listings', id)))).filter((l) => l && l.status === 'live');
    return { items: rows.map(listingCard) };
  });
  r('POST', '/api/market/wishlist', async (c) => {
    const u = requireUser(c);
    const id = str(c.body.listingId, 30);
    const ids = ((await store.kvGet('mkwish:' + u.id)) || []).filter((x) => x !== id);
    if (c.body.on !== false) { const l = await store.get('listings', id); need(l && l.status === 'live', 'not_found'); ids.unshift(id); }
    await store.kvSet('mkwish:' + u.id, ids.slice(0, 200));
    return { ids: ids.slice(0, 200) };
  });

  // ------------------------------------------------------------- addresses ----
  r('GET', '/api/market/addresses', async (c) => {
    const u = requireUser(c);
    return { items: (await store.find('addresses', { userId: u.id }, 20)).filter((a) => !a.deleted) };
  });
  r('POST', '/api/market/addresses', async (c) => {
    const u = requireUser(c);
    limit('mkaddr:' + u.id, 30, 3600000);
    const a = cleanAddress(c.body);
    const gstin = str(c.body.gstin, 15).toUpperCase();
    need(!gstin || gst.GSTIN.test(gstin), 'bad_gstin');
    const id = str(c.body.id, 30);
    if (id) {
      const old = await store.get('addresses', id);
      if (!old || old.userId !== u.id) throw err(404, 'not_found');
      return { address: await store.update('addresses', id, { ...a, gstin: gstin || null }) };
    }
    const mine = (await store.find('addresses', { userId: u.id }, 50)).filter((x) => !x.deleted);
    need(mine.length < 10, 'too_many_addresses');
    return [201, { address: await store.add('addresses', { id: await store.nextId('AD'), userId: u.id, ...a, gstin: gstin || null, createdAt: now() }) }];
  });
  r('POST', '/api/market/addresses/:id/delete', async (c) => {
    const u = requireUser(c);
    const a = await store.get('addresses', str(c.params.id, 30));
    if (!a || a.userId !== u.id) throw err(404, 'not_found');
    await store.update('addresses', a.id, { deleted: true });
    return { ok: true };
  });

  // ------------------------------------------------------------- cart ----
  const cartKey = (u) => 'mkcart:' + u.id;
  async function cartView(u) {
    const lines = (await store.kvGet(cartKey(u))) || [];
    const out = [];
    for (const ln of lines) {
      const l = await store.get('listings', ln.listingId);
      const s = l && await sellerOf(l.sellerId);
      const ok = l && l.status === 'live' && s && s.status === 'approved';
      out.push({ listingId: ln.listingId, qty: ln.qty, ...(l ? { ...listingCard(l), seller: s ? s.displayName : null, stock: l.stock } : {}), available: !!ok && l.stock >= ln.qty, problem: !ok ? 'unavailable' : (l.stock < ln.qty ? 'low_stock' : null) });
    }
    return { lines: out, itemsTotal: out.filter((x) => x.available).reduce((s, x) => s + x.price * x.qty, 0), count: out.reduce((s, x) => s + x.qty, 0) };
  }
  r('GET', '/api/market/cart', async (c) => cartView(requireUser(c)));
  r('POST', '/api/market/cart', async (c) => {
    const u = requireUser(c);
    const id = str(c.body.listingId, 30); const qty = intIn(c.body.qty, 0, 50);
    need(id && qty !== null, 'bad_request');
    let lines = (await store.kvGet(cartKey(u))) || [];
    if (qty > 0) {
      const l = await store.get('listings', id);
      need(l && l.status === 'live', 'unavailable');
      if (l.sellerId === u.id) throw err(409, 'own_listing');
      const i = lines.findIndex((x) => x.listingId === id);
      const q = c.body.add ? (i >= 0 ? lines[i].qty : 0) + qty : qty;
      if (q > l.stock) throw err(409, 'low_stock', { stock: l.stock });
      if (i >= 0) lines[i].qty = Math.min(50, q); else { need(lines.length < 30, 'cart_full'); lines.push({ listingId: id, qty: Math.min(50, q) }); }
    } else lines = lines.filter((x) => x.listingId !== id);
    await store.kvSet(cartKey(u), lines, 60 * 86400);
    return cartView(u);
  });

  /** The cart as one order per seller with delivery and tax; refuses lines that are not available. */
  async function plan(u, address, payMethod) {
    const lines = (await store.kvGet(cartKey(u))) || [];
    if (!lines.length) throw err(409, 'cart_empty');
    const bySeller = new Map(); const problems = [];
    for (const ln of lines) {
      const l = await store.get('listings', ln.listingId);
      const s = l && await sellerOf(l.sellerId);
      if (!l || l.status !== 'live' || !s || s.status !== 'approved' || (!s.gstin && process.env.MARKET_UNREGISTERED_SELLERS !== '1')) { problems.push({ listingId: ln.listingId, problem: 'unavailable' }); continue; }
      if (l.stock < ln.qty) { problems.push({ listingId: l.id, problem: 'low_stock', stock: l.stock }); continue; }
      if (!bySeller.has(s.id)) bySeller.set(s.id, { seller: s, items: [] });
      const cat = tax.category(l.category);
      bySeller.get(s.id).items.push({ listingId: l.id, title: l.title, brand: l.brand, partNo: l.partNo, sku: l.sku, price: l.price, mrp: l.mrp, qty: ln.qty, gstRate: l.gstRate, hsn: l.hsn, commissionPct: cat ? cat.commissionPct : 10, image: thumb(l), weightKg: l.weightKg, dims: l.dims, returnable: l.returnable, hazmat: (l.compliance && l.compliance.hazmat) || 'none' });
    }
    if (problems.length) throw err(409, 'cart_changed', { problems });
    const orders = [];
    for (const { seller, items } of bySeller.values()) {
      const weightKg = Math.round(items.reduce((s, i) => s + i.weightKg * i.qty, 0) * 100) / 100;
      const dims = items.reduce((d, i) => ({ l: Math.max(d.l, i.dims.l), b: Math.max(d.b, i.dims.b), h: d.h + i.dims.h * i.qty }), { l: 1, b: 1, h: 0 });
      const surface = items.some((i) => i.hazmat && i.hazmat !== 'none'); // batteries, fluids and aerosols cannot fly
      const rate = await ship.rate({ fromPin: seller.pickup.pin, toPin: address.pin, weightKg, cod: payMethod === 'cod', surface });
      if (!rate) throw err(409, 'pin_not_served', { sellerId: seller.id, seller: seller.displayName });
      const itemsTotal = items.reduce((s, i) => s + i.price * i.qty, 0);
      const free = seller.freeShipAbove != null && itemsTotal >= seller.freeShipAbove;
      const shippingFee = free ? 0 : rate.fee;
      const sellerState = seller.state || gst.codeOfName(seller.pickup.state);
      const pos = gst.placeOfSupply({ buyerGstin: address.gstin, deliveryState: address.state });
      const interstate = sellerState !== pos;
      // a seller without GSTIN (PAN only) may sell only inside their own state, charges no GST and issues a bill of supply
      const registered = !!seller.gstin;
      if (!registered && interstate) throw err(409, 'seller_in_state_only', { sellerId: seller.id, seller: seller.displayName });
      if (!registered) items.forEach((i) => { i.gstRate = 0; });
      const t = money.totals(items, shippingFee, interstate);
      orders.push({
        registered, seller, sellerSnap: { business: seller.business, gstin: seller.gstin || null, pan: seller.pan || null, pickup: seller.pickup, state: sellerState, pickupNickname: seller.pickupNickname || null }, items: items.map(({ dims: _d, weightKg: _w, ...i }) => i), lines: t.lines, itemsTotal, shippingFee, shippingCost: rate.fee, total: t.total,
        tax: { taxable: t.taxable, gst: t.gst, cgst: t.cgst, sgst: t.sgst, igst: t.igst, shipRate: t.shipRate, shipTaxable: t.shipTaxable, shipGst: t.shipGst },
        interstate, sellerState, pos, weightKg, dims: { l: dims.l, b: dims.b, h: Math.min(200, Math.max(1, dims.h)) }, courierId: rate.courierId, courier: rate.courier, etdDays: rate.etdDays, surface,
      });
    }
    const total = orders.reduce((s, o) => s + o.total, 0);
    return { orders, total, itemsTotal: orders.reduce((s, o) => s + o.itemsTotal, 0), shipping: orders.reduce((s, o) => s + o.shippingFee, 0) };
  }
  const planView = (p) => ({
    total: p.total, itemsTotal: p.itemsTotal, shipping: p.shipping,
    orders: p.orders.map((o) => ({ seller: sellerView(o.seller), items: o.items, itemsTotal: o.itemsTotal, shippingFee: o.shippingFee, total: o.total, gst: o.tax.gst, interstate: o.interstate, etdDays: o.etdDays })),
  });
  async function addressOf(u, id) {
    const a = await store.get('addresses', str(id, 30));
    if (!a || a.userId !== u.id || a.deleted) throw err(404, 'address_not_found');
    return a;
  }

  r('POST', '/api/market/quote', async (c) => {
    const u = requireUser(c);
    const a = await addressOf(u, c.body.addressId);
    const payMethod = c.body.payMethod === 'cod' || !pay.enabled() ? 'cod' : 'online'; // the courier charges extra for cash on delivery
    const p = await plan(u, a, payMethod);
    const codOk = cfg().codMax > 0 && p.total <= cfg().codMax;
    return { ...planView(p), payMethod, cod: codOk, onlinePay: pay.enabled() };
  });

  // Stock moves one listing at a time under its own lock, so two buyers cannot take the last unit. A checkout's units are
  // taken as a hold written in the same update as the stock (listing.holds[groupId]), so if the server dies mid-checkout the
  // sweep can give back exactly what that checkout took, and nothing else.
  async function takeStock(items, groupId) {
    for (const i of [...items].sort((a, b) => a.listingId.localeCompare(b.listingId))) {
      await withLock('mkstock:' + i.listingId, async () => {
        const l = await store.get('listings', i.listingId);
        if (!l || l.status !== 'live' || l.stock < i.qty) throw err(409, 'cart_changed', { problems: [{ listingId: i.listingId, problem: 'low_stock', stock: l ? l.stock : 0 }] });
        const holds = { ...(l.holds || {}) }; holds[groupId] = (holds[groupId] || 0) + i.qty;
        await store.update('listings', l.id, { stock: l.stock - i.qty, holds });
      });
    }
    dropCache();
  }
  /** Ends a checkout's holds: kept as sold (restore false) once its orders exist, or given back (restore true). Safe to repeat. */
  async function endHolds(groupId, items, restore) {
    for (const lid of [...new Set(items.map((i) => i.listingId))]) {
      await withLock('mkstock:' + lid, async () => {
        const l = await store.get('listings', lid);
        const q = l && l.holds && l.holds[groupId];
        if (!q) return;
        const holds = { ...l.holds }; delete holds[groupId];
        await store.update('listings', l.id, { holds, ...(restore ? { stock: l.stock + q } : {}) });
      });
    }
    dropCache();
  }
  /** Puts units back. With a key (one per cause: a cancellation, a return), the credit is written in the same update as
   *  the stock (listing.credits[key]), so a retry never adds the same units twice. */
  async function giveStock(items, key) {
    for (const i of items) {
      await withLock('mkstock:' + i.listingId, async () => {
        const l = await store.get('listings', i.listingId);
        if (!l) return;
        if (key && l.credits && l.credits[key]) return;
        const credits = key ? Object.fromEntries([...Object.entries(l.credits || {}).slice(-300), [key, i.qty]]) : l.credits;
        await store.update('listings', l.id, { stock: l.stock + i.qty, ...(key ? { credits } : {}) });
      });
    }
    dropCache();
  }
  /** Splits whole rupees over weights so the parts add up exactly (largest remainder). */
  function allocate(total, weights) {
    const sum = weights.reduce((s, w) => s + w, 0) || 1;
    const raw = weights.map((w) => (total * w) / sum);
    const out = raw.map(Math.floor);
    let left = total - out.reduce((s, x) => s + x, 0);
    raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i] += 1; left -= 1; } });
    return out;
  }
  const cartSig = (lines) => JSON.stringify((lines || []).map((x) => [x.listingId, x.qty]));

  // One checkout per buyer at a time, and a repeated request (double tap, retry after a timeout) with the same
  // idempotency key gets the first answer back instead of a second order. Courier rates are fetched before the lock;
  // inside it the cart must still be the one that was priced.
  r('POST', '/api/market/checkout', async (c) => {
    const u = requireUser(c);
    limit('mkcheckout:' + u.id, 20, 3600000);
    sweep().catch((e) => log('error', 'market sweep failed', { err: e.message })); // cleanup never holds up the person's request
    const idem = str(c.body.idemKey, 64);
    need(!idem || /^[\w-]{8,64}$/.test(idem), 'bad_request');
    const payMethod = c.body.payMethod === 'cod' ? 'cod' : 'online';
    if (payMethod === 'online' && !pay.enabled()) throw err(503, 'online_payments_off');
    const a = await addressOf(u, c.body.addressId);
    const sig = cartSig(await store.kvGet(cartKey(u)));
    const replay = async () => { // the same request may have just been placed by a twin running alongside
      if (!idem) return null;
      const seen = await store.kvGet(`mkidem:${u.id}:${idem}`);
      if (seen && await committed(seen.groupId)) return seen;
      const g = (await store.find('mk_groups', { buyerId: u.id, idemKey: idem }, 5)).find((x) => x.out && x.status !== 'reserving' && x.status !== 'cancelled');
      return g ? g.out : null;
    };
    // a committed checkout whose run stopped before tidying up: end its holds and take only its own lines out of the cart
    const tidy = async (out) => {
      const g = await store.get('mk_groups', out.groupId);
      if (!g || g.tidied) return;
      await endHolds(g.id, g.items || [], false);
      const bought = new Map((g.items || []).map((i) => [i.listingId, i.qty]));
      const lines = ((await store.kvGet(cartKey(u))) || []).filter((x) => !(bought.has(x.listingId) && x.qty === bought.get(x.listingId)));
      await store.kvSet(cartKey(u), lines, 60 * 86400);
      await store.update('mk_groups', g.id, { tidied: true });
    };
    if (idem) { const seen = await withLock('mkcheckout:' + u.id, async () => { const x = await replay(); if (x) await tidy(x); return x; }); if (seen) return [201, seen]; }
    let p;
    try { p = await plan(u, a, payMethod); } catch (e) { const seen = await withLock('mkcheckout:' + u.id, replay); if (seen) { await withLock('mkcheckout:' + u.id, () => tidy(seen)); return [201, seen]; } throw e; }
    if (c.body.expectTotal !== undefined && c.body.expectTotal !== p.total) throw err(409, 'total_changed', { total: p.total }); // the buyer saw another number
    if (p.itemsTotal < cfg().minOrder) throw err(409, 'below_min_order', { min: cfg().minOrder });
    if (payMethod === 'cod' && (cfg().codMax <= 0 || p.total > cfg().codMax)) throw err(409, 'cod_not_allowed', { max: cfg().codMax });
    return withLock('mkcheckout:' + u.id, async () => {
      const seen = await replay(); // committed already (a twin, or a run that stopped before answering)
      if (seen) { await tidy(seen); return [201, seen]; }
      if (cartSig(await store.kvGet(cartKey(u))) !== sig) throw err(409, 'cart_changed', { problems: [] });
      const allItems = p.orders.flatMap((o) => o.items);
      const groupId = await store.nextId('MG');
      const at = now();
      // the group is written first, as "reserving": the sweep finishes or undoes a checkout that never got further
      await store.add('mk_groups', { id: groupId, buyerId: u.id, idemKey: idem || null, orderIds: [], items: allItems.map((i) => ({ listingId: i.listingId, qty: i.qty })), total: p.total, payMethod, status: 'reserving', createdAt: at });
      const orderIds = [];
      try {
        await takeStock(allItems, groupId);
        const exp = new Date(Date.now() + cfg().payMinutes * 60000).toISOString();
        const address = { name: a.name, phone: a.phone, line1: a.line1, line2: a.line2, city: a.city, state: a.state, pin: a.pin };
        for (const o of p.orders) {
          const id = await store.nextId('MO');
          const status = 'reserving'; // invisible to sellers until the whole checkout is committed
          await store.add('mk_orders', {
            id, groupId, buyerId: u.id, sellerId: o.seller.id, status, payMethod, paid: false, registered: o.registered, items: o.items, lines: o.lines, itemsTotal: o.itemsTotal, shippingFee: o.shippingFee, shippingCost: o.shippingCost,
            total: o.total, tax: o.tax, interstate: o.interstate, sellerState: o.sellerState, pos: o.pos, address, buyerGstin: a.gstin || null, weightKg: o.weightKg, dims: o.dims,
            invoiceSeller: o.sellerSnap, courierId: o.courierId, courier: o.courier, etdDays: o.etdDays, refunded: 0, refundedLines: {}, returnedQty: {}, timeline: [{ s: status, at, by: u.id }], createdAt: at, ...(payMethod === 'online' ? { expiresAt: exp } : {}),
          });
          orderIds.push(id);
        }
        await store.update('mk_groups', groupId, { orderIds });
        let out = { groupId, orderIds, total: p.total, payMethod };
        if (payMethod === 'online') {
          const payId = await store.nextId('PAY');
          const rz = await pay.createOrder({ amountRupees: p.total, receipt: payId, notes: { contextType: 'market', contextId: groupId, paymentId: payId } });
          await store.add('payments', { id: payId, contextType: 'market', contextId: groupId, payerId: u.id, amount: p.total, method: 'razorpay', status: 'created', razorpayOrderId: rz.id, createdAt: at });
          await store.kvSet('rzp:' + rz.id, payId);
          out = { ...out, razorpay: rzCheckout(u, rz.id, p.total, payId, groupId), expiresAt: exp };
        }
        const live = payMethod === 'cod' ? 'placed' : 'pending_payment';
        // the commit point, one atomic write: the orders become visible, the group stands, and a retry with this key gets this answer
        await store.batch([
          ...orderIds.map((id) => ({ op: 'update', table: 'mk_orders', id, patch: { status: live, timeline: [{ s: live, at, by: u.id }] }, expect: { status: 'reserving' } })),
          { op: 'update', table: 'mk_groups', id: groupId, patch: { status: live, out }, expect: { status: 'reserving' } },
          ...(idem ? [{ op: 'kvSet', k: `mkidem:${u.id}:${idem}`, val: out, ttl: 86400 }] : []),
        ]);
        await tidy(out);
        if (payMethod === 'cod') await notifySellers(orderIds);
        return [201, out];
      } catch (e) {
        log('warn', 'market checkout failed', { buyer: u.id, group: groupId, err: e.message });
        await undoCheckout(groupId).catch((e2) => log('error', 'checkout undo failed: the sweep will retry', { group: groupId, err: e2.message }));
        if (e instanceof HttpError) throw e;
        throw err(502, 'payment_setup_failed');
      }
    });
  });
  const committed = async (gid) => { const g = await store.get('mk_groups', gid); return !!g && g.status !== 'reserving' && g.status !== 'cancelled'; };
  /** Undoes a checkout that did not finish: its orders cancelled, its held stock given back. Repeatable. */
  async function undoCheckout(groupId) {
    const g = await store.get('mk_groups', groupId);
    if (!g || g.status !== 'reserving') return;
    for (const o of await store.find('mk_orders', { groupId }, 50)) await store.update('mk_orders', o.id, { status: 'cancelled', cancelReason: 'checkout_failed', expiresAt: null });
    await endHolds(groupId, g.items || [], true);
    await store.update('mk_groups', groupId, { status: 'cancelled' });
  }
  const rzCheckout = (u, orderId, amount, paymentId, groupId) => ({ keyId: pay.keyId(), orderId, amount: amount * 100, currency: 'INR', paymentId, name: 'Gaadi Mitra', description: 'Order ' + groupId, prefill: { name: u.name, contact: u.phone } });

  // pay again for a checkout whose first payment failed or was closed, while its orders are still held
  r('POST', '/api/market/groups/:id/pay', async (c) => {
    const u = requireUser(c);
    if (!pay.enabled()) throw err(503, 'online_payments_off');
    limit('mkrepay:' + u.id, 20, 3600000);
    const g = await store.get('mk_groups', str(c.params.id, 30));
    if (!g || g.buyerId !== u.id) throw err(404, 'not_found');
    return withLock('money:market:' + g.id, async () => {
      const orders = (await Promise.all(g.orderIds.map((id) => store.get('mk_orders', id)))).filter((o) => o && o.status === 'pending_payment' && ms(o.expiresAt) > Date.now());
      if (!orders.length) throw err(409, 'payment_window_over');
      if ((await store.get('mk_groups', g.id)).paymentId) throw err(409, 'already_paid');
      const amount = orders.reduce((s, o) => s + o.total, 0);
      if (amount !== g.total) throw err(409, 'payment_window_over'); // part of the checkout expired: start a new checkout
      const payId = await store.nextId('PAY');
      const rz = await pay.createOrder({ amountRupees: amount, receipt: payId, notes: { contextType: 'market', contextId: g.id, paymentId: payId } }).catch(() => { throw err(502, 'payment_setup_failed'); });
      await store.add('payments', { id: payId, contextType: 'market', contextId: g.id, payerId: u.id, amount, method: 'razorpay', status: 'created', razorpayOrderId: rz.id, createdAt: now() });
      await store.kvSet('rzp:' + rz.id, payId);
      return { razorpay: rzCheckout(u, rz.id, amount, payId, g.id) };
    });
  });

  async function notifySellers(orderIds) {
    for (const id of orderIds) {
      const o = await store.get('mk_orders', id);
      if (o) push.notify(o.sellerId, 'mkOrder', { id: o.id, n: o.items.reduce((s, i) => s + i.qty, 0), total: o.total.toLocaleString('en-IN') }, '#/sell/orders');
    }
  }

  /** The money is really captured at Razorpay, for this amount, in rupees: an authorized payment is captured here. */
  async function confirmCapture(p) {
    const pid = p.razorpayPaymentId;
    if (!pid) throw err(409, 'payment_not_captured');
    let rp = await pay.fetchPayment(pid);
    if (rp.order_id && rp.order_id !== p.razorpayOrderId) throw err(409, 'payment_mismatch');
    if (rp.currency !== 'INR' || Math.round(rp.amount) !== p.amount * 100) throw err(409, 'payment_mismatch');
    if (rp.status === 'authorized') rp = await pay.capture(pid, p.amount);
    if (rp.status !== 'captured') throw err(409, 'payment_not_captured');
  }

  /**
   * Razorpay took the group's payment (platform.js markCaptured calls this inside the payment lock, before it marks the
   * payment captured). Safe to run again: orders already placed are left alone, so a failed run is finished by the retry.
   * One policy for late money: while an order still holds its stock (pending_payment, even past its time) it is placed;
   * once it was cancelled, the money goes back.
   */
  async function onCaptured(p) {
    const g = await store.get('mk_groups', p.contextId);
    if (!g) return;
    await confirmCapture(p);
    if (g.paymentId && g.paymentId !== p.id) { // a second payment for the same checkout (paid again after a slow first one): give it all back
      await refundPayment(p, p.amount, 'duplicate_payment');
      return;
    }
    if (!g.paymentId) await store.update('mk_groups', g.id, { status: 'paid', paymentId: p.id });
    const placed = [];
    for (const id of g.orderIds) {
      await withLock('mkorder:' + id, async () => {
        const o = await store.get('mk_orders', id);
        if (!o || o.paid) return;
        if (o.status === 'pending_payment') {
          await store.update('mk_orders', id, { status: 'placed', paid: true, paymentId: p.id, expiresAt: null, timeline: tl(o, 'placed', null, 'paid') });
          placed.push(id);
        } else if (o.status === 'cancelled') {
          await store.update('mk_orders', id, { paid: true, paymentId: p.id, todo: [...(o.todo || []), { kind: 'refund', key: 'late:' + id, amount: o.total, why: 'paid_after_expiry' }], hasTodo: true });
          await runTodo(id);
        }
      });
    }
    await notifySellers(placed);
  }

  // ------------------------------------------------------------- refunds ----
  /*
   * A refund is written down first (status "requesting"), then asked of Razorpay, then updated: pending (accepted, money on
   * its way) -> processed (Razorpay's refund webhook), or due (nothing to refund online: cash on delivery, or Razorpay
   * refused; the accountant pays it by hand with a reference). A "requesting" refund older than 10 minutes means the server
   * stopped mid-call: the sweep marks it due for the accountant to check against Razorpay, never asks twice by itself.
   */
  const UNRESOLVED = ['requesting', 'checking', 'pending', 'external']; // a refund whose outcome is not known yet (external: staff confirm)
  const unresolved = (refunds) => (refunds || []).some((x) => UNRESOLVED.includes(x.status));
  const owed = (refunds) => (refunds || []).filter((x) => x.status === 'due').reduce((s, x) => s + x.amount, 0);
  async function rzRefund(paymentRow, amount, notes) {
    if (!paymentRow || !paymentRow.razorpayPaymentId || !pay.enabled()) return { status: 'due' };
    try {
      const rf = await pay.refund(paymentRow.razorpayPaymentId, amount, notes);
      return { status: rf.status === 'processed' ? 'processed' : (rf.status === 'failed' ? 'due' : 'pending'), razorpayRefundId: rf.id };
    } catch (e) {
      log('warn', 'market refund failed', { ...notes, err: e.message });
      return { status: e.refused ? 'due' : 'checking' }; // refused: pay by hand. No answer: Razorpay may have taken it; find out first
    }
  }
  async function refundPayment(p, amount, why) {
    await withLock('money:market:payment:' + p.id, async () => {
      const fresh = await store.get('payments', p.id);
      if (!fresh || fresh.refundStatus) return; // asked once already
      await store.update('payments', p.id, { refundedAmount: amount, refundWhy: why, refundStatus: 'requesting', refundAt: now() });
      const r1 = await rzRefund(fresh, amount, { payment: p.id, entry: 'dup:' + p.id, why });
      if (r1.razorpayRefundId) await store.kvSet('rzrf:' + r1.razorpayRefundId, { payment: p.id });
      await store.update('payments', p.id, { refundStatus: r1.status, razorpayRefundId: r1.razorpayRefundId || null, refundDue: r1.status === 'due' ? amount : 0 });
      if (r1.razorpayRefundId) await applyEarly(r1.razorpayRefundId, { payment: p.id });
    });
  }
  async function capturedPayment(o) {
    if (!o.paymentId) return null;
    const p = await store.get('payments', o.paymentId);
    return p && p.razorpayPaymentId ? p : null;
  }
  async function creditNoteNo(o) {
    const fy = fyOf(new Date());
    const n = await store.kvIncr(`mkcn:${o.sellerId}:${fy}`, 1);
    return `CN-${String(o.invoiceNo || '').split('/')[0]}/${fy}/${String(n).padStart(5, '0')}`;
  }
  /** The tax inside a refund, line by line at each line's own rate: named line amounts first, the rest spread over the
   *  remaining lines and delivery in proportion to what they cost. */
  function creditSplit(o, amt, lineRefunds) {
    const parts = [];
    let rest = amt;
    Object.entries(lineRefunds || {}).forEach(([lid, v]) => { const l = o.lines.find((x) => x.listingId === lid); if (l && v > 0) { parts.push({ amount: v, rate: l.gstRate }); rest -= v; } });
    if (rest > 0) {
      const pool = [...o.lines.map((l) => ({ amount: l.total, rate: l.gstRate })), ...(o.shippingFee ? [{ amount: o.shippingFee, rate: o.tax.shipRate }] : [])];
      const base = pool.reduce((s, x) => s + x.amount, 0) || 1;
      let given = 0;
      pool.forEach((x, i) => { const a = i === pool.length - 1 ? money.r2(rest - given) : money.r2(rest * x.amount / base); given = money.r2(given + a); if (a > 0) parts.push({ amount: a, rate: x.rate }); });
    }
    const t = parts.map((x) => money.inclusive(x.amount, x.rate));
    return { taxable: money.r2(t.reduce((s, x) => s + x.taxable, 0)), gst: money.r2(t.reduce((s, x) => s + x.gst, 0)) };
  }
  /** Gives `amount` back to the buyer of order `id` (call under the order's lock). Only money the buyer actually paid is
   *  refunded: online, or cash on delivery once the courier collected it (owed by hand until the remittance is reconciled). */
  async function refundOrder(id, amount, why, lineRefunds, key) {
    const o = await store.get('mk_orders', id);
    if (o && key && (o.refunds || []).some((x) => x.key === key)) return o; // this refund was already written down
    const buyerPaid = o && (o.paid || (o.payMethod === 'cod' && o.deliveredAt));
    if (!o || amount <= 0 || !buyerPaid) return o;
    const afterPayout = !!o.payoutId; // the seller was already paid: the accountant refunds by hand and recovers it from the seller
    const amt = Math.min(amount, o.total - (o.refunded || 0));
    if (amt <= 0) return o;
    const refundedLines = { ...(o.refundedLines || {}) };
    Object.entries(lineRefunds || {}).forEach(([k, v]) => { refundedLines[k] = (refundedLines[k] || 0) + v; });
    const online = o.payMethod === 'online' && !afterPayout;
    const entry = { id: await store.nextId('RF'), key: key || null, amount: amt, why, at: now(), status: online ? 'requesting' : 'due', ...(afterPayout ? { note: 'after payout: recover from seller ' + o.payoutId } : {}) };
    const cn = o.invoiceNo && o.registered !== false ? { no: await creditNoteNo(o), at: now(), amount: amt, ...creditSplit(o, amt, lineRefunds), interstate: o.interstate, against: o.invoiceNo } : null;
    const refunds = [...(o.refunds || []), entry];
    await store.update('mk_orders', o.id, { refunded: (o.refunded || 0) + amt, refundedLines, refunds, refundDue: owed(refunds), hasRequesting: online || unresolved(refunds), ...(cn ? { creditNotes: [...(o.creditNotes || []), cn] } : {}) });
    if (!online) return store.get('mk_orders', o.id);
    const r1 = await rzRefund(await capturedPayment(o), amt, { order: o.id, entry: entry.id, why });
    if (r1.razorpayRefundId) await store.kvSet('rzrf:' + r1.razorpayRefundId, { order: o.id, entry: entry.id });
    const cur = await store.get('mk_orders', o.id);
    const after = (cur.refunds || []).map((x) => (x.id === entry.id ? { ...x, status: r1.status, razorpayRefundId: r1.razorpayRefundId || null } : x));
    await store.update('mk_orders', o.id, { refunds: after, refundDue: owed(after), hasRequesting: unresolved(after) });
    if (r1.razorpayRefundId) await applyEarly(r1.razorpayRefundId, { order: o.id, entry: entry.id }); // we hold the order's lock already
    return store.get('mk_orders', o.id);
  }
  /** Razorpay's refund.processed / refund.failed webhook events (platform.js passes them on). Repeats change nothing. */
  // An event can beat our own record of the refund id (Razorpay answers, its webhook fires, we have not saved yet): it is kept
  // and applied when the record is written. Applying takes no lock of its own (callers hold the right one), and the kept event
  // is deleted only after its outcome is saved. "processed" is final: nothing moves a refund out of it.
  const refundStatusOf = (event) => (event === 'refund.processed' ? 'processed' : (event === 'refund.failed' ? 'due' : null));
  async function setOrderRefund(orderId, entryId, status) {
    const o = await store.get('mk_orders', orderId);
    if (!o) return;
    const refunds = (o.refunds || []).map((x) => (x.id === entryId && x.status !== 'processed' && !x.ref ? { ...x, status } : x));
    await store.update('mk_orders', o.id, { refunds, refundDue: owed(refunds), hasRequesting: unresolved(refunds) });
  }
  async function setPaymentRefund(paymentId, status) {
    const p = await store.get('payments', paymentId);
    if (p && p.refundStatus !== 'processed' && !p.refundRef && p.refundStatus !== status) await store.update('payments', p.id, { refundStatus: status, refundDue: status === 'due' ? p.refundedAmount : 0 });
  }
  async function applyEarly(rfId, ref) {
    const ev = await store.kvGet('rzrf-early:' + rfId);
    const status = ev && refundStatusOf(ev);
    if (!status) return;
    if (ref.payment) await setPaymentRefund(ref.payment, status); else await setOrderRefund(ref.order, ref.entry, status);
    await store.kvDel('rzrf-early:' + rfId);
  }
  /** Razorpay's refund.processed / refund.failed webhook events (platform.js passes them on). Repeats change nothing. */
  async function onRefundEvent(event, ent) {
    const status = refundStatusOf(event);
    const ref = ent && ent.id && await store.kvGet('rzrf:' + ent.id);
    if (!ref) { if (ent && ent.id && status) await store.kvSet('rzrf-early:' + ent.id, event, 7 * 86400); return false; }
    if (!status) return true;
    if (ref.payment) await withLock('money:market:payment:' + ref.payment, () => setPaymentRefund(ref.payment, status));
    else await withLock('mkorder:' + ref.order, () => setOrderRefund(ref.order, ref.entry, status));
    return true;
  }

  // ------------------------------------------------------------- obligations ----
  /** Carries out an order's outstanding obligations (call under the order's lock). Each one is keyed, so doing it twice
   *  changes nothing, and it is struck off only after its effect is saved. */
  async function runTodo(id) {
    let o = await store.get('mk_orders', id);
    for (const t of [...((o && o.todo) || [])]) {
      if (t.kind === 'stock') await giveStock(t.items, t.key);
      else if (t.kind === 'refund') await refundOrder(id, t.amount, t.why, t.lines, t.key);
      else if (t.kind === 'close-return') await closeReturn(id, t.returnId, t.by);
      else if (t.kind === 'cancel-booking') { const ok = await ship.cancelShipment({ ...o.shipment, ref: id }).catch(() => false); if (!ok) { log('warn', 'courier booking not cancelled', { order: id }); continue; } } // stays on the list for the sweep
      o = await store.get('mk_orders', id);
      const todo = (o.todo || []).filter((x) => !(x.kind === t.kind && x.key === t.key));
      o = await store.update('mk_orders', id, { todo, hasTodo: todo.length > 0 });
    }
    return o;
  }
  async function closeReturn(orderId, returnId, by) {
    const rt = await store.get('mk_returns', returnId);
    if (rt && rt.status !== 'refunded') await store.update('mk_returns', returnId, { status: 'refunded' });
    const cur = await store.get('mk_orders', orderId);
    if (cur.returnId !== returnId) return;
    const all = cur.items.every((i) => ((cur.returnedQty || {})[i.listingId] || 0) >= i.qty);
    await store.update('mk_orders', orderId, { returnId: null, ...(all ? { status: 'returned', timeline: tl(cur, 'returned', by) } : {}) });
  }

  // ------------------------------------------------------------- cancel / sweep ----
  /** Cancels an open order: stock back, money back. Takes the order's lock; callers that touch the payment hold the group's
   *  money lock first. `still(order)` is checked inside the lock, so a sweep never cancels an order that moved on meanwhile. */
  async function cancelOrder(id, why, by, still) {
    return withLock('mkorder:' + id, async () => {
      const fresh = await store.get('mk_orders', id);
      if (!fresh || !OPEN.includes(fresh.status) || (still && !still(fresh))) return fresh;
      const was = fresh.status;
      // the status and what it still owes (stock back, money back) are written together; runTodo pays the debts, the sweep finishes them after a crash
      const todo = [{ kind: 'stock', key: 'cancel:' + id, items: fresh.items }, ...(fresh.paid ? [{ kind: 'refund', key: 'cancel:' + id, amount: fresh.total, why }] : []),
        ...(fresh.shipment && fresh.shipment.attempted && !fresh.shipment.self ? [{ kind: 'cancel-booking', key: 'cancel:' + id }] : [])]; // a courier booked but not yet shipped is called off
      await store.update('mk_orders', id, { status: 'cancelled', cancelReason: why, expiresAt: null, timeline: tl(fresh, 'cancelled', by, why), todo: [...(fresh.todo || []), ...todo], hasTodo: true });
      const up = await runTodo(id);
      if (by !== fresh.buyerId) push.notify(fresh.buyerId, 'mkCancelled', { id }, '#/market/orders');
      if (by !== fresh.sellerId && was !== 'pending_payment') push.notify(fresh.sellerId, 'mkCancelled', { id }, '#/sell/orders');
      return up;
    });
  }

  // Cleanup when someone next looks (at most every MARKET_SWEEP_MS across servers): unpaid orders past their time, orders no
  // seller accepted, checkouts that died half-way, refunds and payouts a stopped server left unfinished.
  let lastSweep = 0;
  async function sweep(force) {
    if (!force && Date.now() - lastSweep < num('MARKET_SWEEP_MS', 30000)) return;
    lastSweep = Date.now();
    if (!(await store.claim('mksweep', Math.max(1, Math.floor(num('MARKET_SWEEP_MS', 30000) / 1000) - 5)))) return;
    const t = Date.now(); const stale = 10 * 60000;
    if (!(await store.kvGet('mkmig:wipers'))) { // "Glass & wipers" split in two: wiper listings move to their own subcategory
      for (const l of await store.find('listings', { sub: 'glass' }, 5000)) {
        // a wiper by its title; anything else under glass without a BIS licence goes back to the seller with the reason
        if (/wiper/i.test(l.title) && !/glass|windshield|windscreen/i.test(l.title)) await withLock('mkstock:' + l.id, () => store.update('listings', l.id, { sub: 'wipers' }));
      }
      await store.kvSet('mkmig:wipers', 1); dropCache();
    }
    if (!(await store.kvGet('mkmig:glassbis'))) { // automotive glass needs a BIS licence: listings without one go back to the seller
      for (const l of await store.find('listings', { sub: 'glass' }, 5000)) {
        if (!(l.compliance && l.compliance.bisLicence) && ['live', 'paused', 'pending'].includes(l.status)) await withLock('mkstock:' + l.id, () => store.update('listings', l.id, { status: 'rejected', reason: 'glass_needs_bis' }));
      }
      await store.kvSet('mkmig:glassbis', 1); dropCache();
    }
    if (!(await store.kvGet('mkmig:newonly'))) { // used/refurbished safety-critical parts listed before the rule leave the shop
      for (const l of (await store.list('listings', 50000)).filter((x) => ['live', 'paused', 'pending'].includes(x.status))) if (l.condition && l.condition !== 'new' && ctl.NEW_ONLY.includes(l.sub)) await withLock('mkstock:' + l.id, () => store.update('listings', l.id, { status: 'rejected', reason: 'new_only_part' }));
      await store.kvSet('mkmig:newonly', 1); dropCache();
    }
    const safe = (what, fn) => fn().catch((e) => log('error', 'market sweep step failed', { what, err: e.message })); // one stuck item never blocks the rest
    const expired = (o) => o.status === 'pending_payment' && ms(o.expiresAt) && ms(o.expiresAt) < Date.now();
    for (const o of await store.find('mk_orders', { status: 'pending_payment' }, 2000)) {
      if (expired(o)) await safe('money:market:' + o.groupId, () => withLock('money:market:' + o.groupId, () => cancelOrder(o.id, 'not_paid', null, expired)));
    }
    const unaccepted = (o) => o.status === 'placed' && ms(o.createdAt) + cfg().acceptHours * 3600000 < Date.now();
    for (const o of await store.find('mk_orders', { status: 'placed' }, 2000)) {
      if (unaccepted(o)) await safe('money:market:' + o.groupId, () => withLock('money:market:' + o.groupId, () => cancelOrder(o.id, 'seller_did_not_accept', null, unaccepted)));
    }
    for (const g of await store.find('mk_groups', { status: 'reserving' }, 500)) {
      if (ms(g.createdAt) + stale < t) await safe('mkcheckout:' + g.buyerId, () => withLock('mkcheckout:' + g.buyerId, () => undoCheckout(g.id)));
    }
    for (const o of await store.find('mk_orders', { hasTodo: true }, 1000)) {
      if (ms(o.updatedAt || o.createdAt) + 2 * 60000 < t) await safe('mkorder:' + o.id, () => withLock('mkorder:' + o.id, () => runTodo(o.id)));
    }
    // a refund asked of Razorpay by a server that stopped before it heard back: the accountant checks it in Razorpay (never asked twice automatically)
    // a refund Razorpay accepted but never reported back on for a day: ask Razorpay where it stands
    for (const o of (await store.find('mk_orders', { hasRequesting: true }, 2000)).filter((x) => (x.refunds || []).some((y) => y.status === 'pending' && ms(y.at) + 86400000 < t))) {
      await safe('mkorder:' + o.id, () => withLock('mkorder:' + o.id, async () => {
        const cur = await store.get('mk_orders', o.id);
        const p = await capturedPayment(cur);
        for (const y of (cur.refunds || []).filter((z) => z.status === 'pending' && z.razorpayRefundId && ms(z.at) + 86400000 < t)) {
          const rf = p && await pay.fetchRefund(p.razorpayPaymentId, y.razorpayRefundId).catch(() => null);
          if (rf && (rf.status === 'processed' || rf.status === 'failed')) await setOrderRefund(cur.id, y.id, rf.status === 'processed' ? 'processed' : 'due');
        }
      }));
    }
    for (const o of (await store.find('mk_orders', { hasRequesting: true }, 2000)).filter((x) => (x.refunds || []).some((y) => ['requesting', 'checking'].includes(y.status) && ms(y.at) + stale < t))) {
      await safe('mkorder:' + o.id, () => withLock('mkorder:' + o.id, async () => {
        const cur = await store.get('mk_orders', o.id);
        const p = await capturedPayment(cur);
        const atRzp = p && pay.enabled() ? await pay.listRefunds(p.razorpayPaymentId).catch(() => null) : [];
        if (atRzp === null) return; // Razorpay did not answer: try again next sweep, never guess
        const refunds = []; const usedHere = new Set((cur.refunds || []).map((y) => y.candidate).filter(Boolean));
        for (const y of cur.refunds || []) {
          if (!['requesting', 'checking'].includes(y.status) || ms(y.at) + stale >= t) { refunds.push(y); continue; }
          const hit = atRzp.find((r) => r.notes && r.notes.entry === y.id);
          // a refund at Razorpay that none of our records claims (no entry note we know, no id we saved) and that covers this amount
          const claimed = async (r) => !!(r.notes && r.notes.entry) || !!(await store.kvGet('rzrf:' + r.id));
          const free = []; for (const r of atRzp) if (r.status !== 'failed' && !(await claimed(r))) free.push(r);
          const match = free.find((r) => Number(r.amount) === y.amount * 100 && !usedHere.has(r.id));
          if (match) usedHere.add(match.id); // one Razorpay refund can stand for one of our refunds only
          const outside = !!match;
          if (hit) { await store.kvSet('rzrf:' + hit.id, { order: cur.id, entry: y.id }); refunds.push({ ...y, razorpayRefundId: hit.id, status: hit.status === 'processed' ? 'processed' : (hit.status === 'failed' ? 'due' : 'pending') }); } else if (outside) refunds.push({ ...y, status: 'external', candidate: match.id, note: 'a refund of this amount exists at Razorpay without our reference (dashboard?): confirm it, do not pay again' }); else if (ms(y.at) + 60 * 60000 < t) refunds.push({ ...y, status: 'due', note: 'not found at Razorpay: pay by hand' }); else refunds.push(y);
        }
        await store.update('mk_orders', o.id, { refunds, refundDue: owed(refunds), hasRequesting: unresolved(refunds) });
      }));
    }
    for (const p of (await store.find('payments', { contextType: 'market', refundStatus: 'pending' }, 500)).filter((x) => ms(x.refundAt) + 86400000 < t && x.razorpayRefundId)) {
      await safe('money:market:payment:' + p.id, () => withLock('money:market:payment:' + p.id, async () => {
        const rf = await pay.fetchRefund(p.razorpayPaymentId, p.razorpayRefundId).catch(() => null);
        if (rf && (rf.status === 'processed' || rf.status === 'failed')) await setPaymentRefund(p.id, rf.status === 'processed' ? 'processed' : 'due');
      }));
    }
    for (const p of [...await store.find('payments', { contextType: 'market', refundStatus: 'requesting' }, 500), ...await store.find('payments', { contextType: 'market', refundStatus: 'checking' }, 500)].filter((x) => ms(x.refundAt) + stale < t)) {
      await safe('money:market:payment:' + p.id, () => withLock('money:market:payment:' + p.id, async () => {
        const cur = await store.get('payments', p.id); // checked again under the lock: a webhook may have settled it meanwhile
        if (!cur || !['requesting', 'checking'].includes(cur.refundStatus)) return;
        const atRzp = await pay.listRefunds(cur.razorpayPaymentId).catch(() => null);
        if (atRzp === null) return;
        const hit = atRzp.find((r) => r.notes && r.notes.entry === 'dup:' + cur.id);
        const already = atRzp.filter((r) => r.status !== 'failed').reduce((a2, r) => a2 + Number(r.amount || 0), 0) >= cur.amount * 100; // a duplicate payment is refunded whole
        if (hit) { await store.kvSet('rzrf:' + hit.id, { payment: cur.id }); await store.update('payments', cur.id, { razorpayRefundId: hit.id, refundStatus: hit.status === 'processed' ? 'processed' : (hit.status === 'failed' ? 'due' : 'pending'), refundDue: hit.status === 'failed' ? cur.refundedAmount : 0 }); } else if (already) await store.update('payments', p.id, { refundStatus: 'processed', refundDue: 0, refundRef: 'refunded at Razorpay outside the app' }); else if (ms(cur.refundAt) + 60 * 60000 < Date.now()) await store.update('payments', p.id, { refundStatus: 'due', refundDue: cur.refundedAmount });
      }));
    }
    for (const p of [...await store.find('mk_payouts', { status: 'allocating' }, 200), ...await store.find('mk_payouts', { status: 'voiding' }, 200)]) {
      if (p.status === 'voiding' || ms(p.createdAt) + stale < t) await safe('mkpayout:' + p.sellerId, () => withLock('mkpayout:' + p.sellerId, () => voidPayout(p.id)));
    }
  }

  // ------------------------------------------------------------- orders ----
  const refundView = (x) => ({ id: x.id, amount: x.amount, why: x.why, at: x.at, status: x.status === 'done' ? 'processed' : (x.status === 'checking' || x.status === 'requesting' ? 'pending' : x.status), ref: x.ref || null, razorpayRefundId: x.razorpayRefundId || null, note: x.note || null });
  const CLOSED_FOR_CONTACT = ['delivered', 'cancelled', 'returned', 'rto'];
  const orderView = (o, who) => ({
    id: o.id, groupId: o.groupId, status: o.status, payMethod: o.payMethod, paid: !!o.paid, items: o.items, itemsTotal: o.itemsTotal, shippingFee: o.shippingFee, total: o.total,
    gst: o.tax.gst, address: who === 'seller' && CLOSED_FOR_CONTACT.includes(o.status) && !o.returnId ? { ...o.address, phone: null } : o.address, courier: o.shipment ? o.shipment.courier : o.courier, awb: o.shipment ? o.shipment.awb : null, etdDays: o.etdDays,
    invoiceNo: o.invoiceNo || null, timeline: o.timeline, createdAt: o.createdAt, deliveredAt: o.deliveredAt || null, expiresAt: o.expiresAt || null,
    refunded: o.refunded || 0, refunds: (o.refunds || []).map(refundView), returnOpen: !!o.returnId, returnedQty: o.returnedQty || {}, cancelReason: o.cancelReason || null,
    codStatus: o.payMethod === 'cod' ? (o.codRemittedAt ? 'remitted' : (o.status === 'delivered' || o.status === 'returned' ? 'with_courier' : 'due')) : null,
    ...(who === 'seller' || who === 'staff' ? { settlement: money.settle(o), labelUrl: o.shipment && /^https:\/\//i.test(o.shipment.labelUrl || '') ? o.shipment.labelUrl : null, weightKg: o.weightKg, dims: o.dims, payoutId: o.payoutId || null, buyerGstin: o.buyerGstin,
      bookingPending: !!(o.shipment && !o.shipment.awb), needsBooking: !!(o.shipment && o.shipment.awb && !o.shipment.self && !o.shipment.sandbox && (!o.shipment.pickupScheduled || !o.shipment.labelUrl)), rtoAt: o.rtoDeliveredAt || null, rtoClosed: !!o.rtoClosed } : {}),
    ...(who === 'staff' ? { buyerId: o.buyerId, sellerId: o.sellerId, refundDue: o.refundDue || 0, todo: (o.todo || []).map((x) => x.kind), courierCancelled: !!o.courierCancelled, externalRefund: (o.refunds || []).some((x) => x.status === 'external'), externals: (o.refunds || []).filter((x) => x.status === 'external').map((x) => ({ amount: x.amount, candidate: x.candidate })) } : {}),
  });
  async function orderFor(c) {
    const u = requireUser(c);
    const o = await store.get('mk_orders', str(c.params.id, 30));
    if (!o) throw err(404, 'not_found');
    const who = isStaff(u) ? 'staff' : (o.sellerId === u.id ? 'seller' : (o.buyerId === u.id ? 'buyer' : null));
    if (!who) throw err(404, 'not_found');
    return { u, o, who };
  }

  r('GET', '/api/market/orders/mine', async (c) => {
    const u = requireUser(c);
    await sweep().catch((e) => log('error', 'market sweep failed', { err: e.message })); // lists show the cleaned-up state; a failing step never fails the request
    const rows = (await store.find('mk_orders', { buyerId: u.id }, 200)).filter((o) => o.status !== 'reserving' && o.cancelReason !== 'checkout_failed').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { items: rows.map((o) => orderView(o, 'buyer')) };
  });
  r('GET', '/api/market/orders/:id', async (c) => { const { o, who } = await orderFor(c); return { order: orderView(o, who) }; });

  r('POST', '/api/market/orders/:id/cancel', async (c) => {
    const { u, o, who } = await orderFor(c);
    const ok = who === 'buyer' ? OPEN : (who === 'seller' ? ['placed', 'accepted'] : OPEN);
    const why = who === 'buyer' ? 'buyer_cancelled' : (who === 'seller' ? 'seller_cancelled' : (str(c.body.reason, 60) || 'cancelled_by_support'));
    return withLock('money:market:' + o.groupId, async () => {
      const cur = await store.get('mk_orders', o.id);
      if (!ok.includes(cur.status)) throw err(409, who === 'buyer' ? 'too_late_to_cancel' : 'bad_state');
      const up = await cancelOrder(o.id, why, u.id);
      if (up.status !== 'cancelled') throw err(409, 'too_late_to_cancel'); // it shipped meanwhile
      return { order: orderView(up, who) };
    });
  });

  r('GET', '/api/market/orders/:id/invoice', async (c) => {
    const { o } = await orderFor(c);
    if (!o.invoiceNo) throw err(409, 'invoice_after_dispatch');
    const s = o.invoiceSeller || await sellerOf(o.sellerId); // the seller as they were when the invoice was issued
    const bos = o.registered === false;
    return {
      invoice: {
        type: bos ? 'bill_of_supply' : 'tax_invoice', no: o.invoiceNo, date: o.invoicedAt, seller: { name: s.business || s.name, gstin: s.gstin || null, pan: s.gstin ? null : s.pan, address: (({ phone: _p, ...a }) => a)(s.pickup || s.address || {}), state: gst.label(o.sellerState) },
        buyer: { ...o.address, gstin: o.buyerGstin }, placeOfSupply: gst.label(o.pos), interstate: o.interstate, orderId: o.id,
        lines: o.lines.map((l) => ({ title: l.title, hsn: l.hsn, qty: l.qty, rate: l.price, gstRate: l.gstRate, taxable: l.taxable, gst: l.gst, total: l.total })),
        shipping: { amount: o.shippingFee, taxable: o.tax.shipTaxable, gst: o.tax.shipGst, gstRate: o.tax.shipRate },
        taxable: o.tax.taxable, cgst: o.tax.cgst, sgst: o.tax.sgst, igst: o.tax.igst, total: o.total,
        creditNotes: (o.creditNotes || []).map((n) => ({ no: n.no, at: n.at, amount: n.amount, taxable: n.taxable, gst: n.gst, interstate: n.interstate, against: n.against })),
        note: (bos ? 'Bill of supply: the seller is not registered for GST and charges no GST. ' : '') + 'Sold by ' + (s.business || s.name) + ' through Gaadi Mitra marketplace (e-commerce operator).',
      },
    };
  });

  // ------------------------------------------------------------- seller orders ----
  r('GET', '/api/market/seller/orders', async (c) => {
    const { s } = await requireSeller(c, { approved: false });
    await sweep().catch((e) => log('error', 'market sweep failed', { err: e.message })); // lists show the cleaned-up state; a failing step never fails the request
    const st = str(c.url.searchParams.get('status'), 20);
    const rows = (await store.find('mk_orders', st ? { sellerId: s.id, status: st } : { sellerId: s.id }, 1000)).filter((o) => o.status !== 'pending_payment' && o.status !== 'reserving' && o.cancelReason !== 'checkout_failed')
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { items: rows.slice(0, 200).map((o) => orderView(o, 'seller')) };
  });

  async function invoiceNo(s) {
    const fy = fyOf(new Date());
    const n = await store.kvIncr(`mkinv:${s.id}:${fy}`, 1);
    const prefix = (s.invoicePrefix || ('GM' + String(s.id).replace(/\W/g, '').slice(-4))).toUpperCase();
    return `${prefix}/${fy}/${String(n).padStart(5, '0')}`;
  }

  r('POST', '/api/market/seller/orders/:id/:action', async (c) => {
    const { u, s } = await requireSeller(c);
    const act = str(c.params.action, 20);
    const id = str(c.params.id, 30);
    return withLock('mkorder:' + id, async () => {
      const o = await store.get('mk_orders', id);
      if (!o || o.sellerId !== s.id) throw err(404, 'not_found');
      if (act === 'accept') {
        need(o.status === 'placed', 'bad_state');
        return { order: orderView(await store.update('mk_orders', o.id, { status: 'accepted', acceptedAt: now(), timeline: tl(o, 'accepted', u.id) }), 'seller') };
      }
      if (act === 'ship') {
        need(o.status === 'accepted', 'bad_state');
        const self = c.body.selfShip === true;
        if (self && o.payMethod === 'cod') throw err(409, 'cod_needs_platform_courier'); // the platform must collect and reconcile the cash
        let shipment;
        if (self) {
          const awb = str(c.body.awb, 40); const courier = str(c.body.courier, 60);
          need(awb && courier, 'awb_required');
          shipment = { awb, courier, self: true };
        } else {
          await store.update('mk_orders', o.id, { shipment: { ...(o.shipment || {}), attempted: true } }); // written before the courier is called, so a cancellation knows to call it off
          shipment = await ship.createShipment({ order: o, seller: s, address: o.address, prev: o.shipment }).catch((e) => { throw err(502, e.message || 'shipping_failed'); });
          shipment = { ...shipment, attempted: true };
          if (!shipment.awb) { // booked but no AWB yet: keep the booking, try again later
            await store.update('mk_orders', o.id, { shipment });
            throw err(409, 'awb_pending');
          }
        }
        if (!self) { // courier AWBs route tracking events; one AWB belongs to one order, never overwritten
          if (!(await store.claim('mkawb:' + shipment.awb, 5 * 365 * 86400, o.id)) && (await store.kvGet('mkawb:' + shipment.awb)) !== o.id) log('error', 'AWB already belongs to another order', { order: o.id });
        }
        const inv = o.invoiceNo || await invoiceNo(s);
        const invoiceSeller = o.invoiceSeller || { business: s.business, gstin: s.gstin, pan: s.pan, pickup: s.pickup };
        const up = await store.update('mk_orders', o.id, { status: 'shipped', shipment, shippedAt: now(), invoiceNo: inv, invoicedAt: o.invoicedAt || now(), invoiceSeller, ...(self ? { shippingCost: 0 } : {}), timeline: tl(o, 'shipped', u.id) });
        if (!self && (!shipment.pickupScheduled || !shipment.labelUrl)) log('warn', 'courier pickup or label pending', { order: o.id }); // the seller retries with finish-booking
        push.notify(o.buyerId, 'mkShipped', { id: o.id, courier: shipment.courier || '', awb: shipment.awb || '' }, '#/market/order/' + o.id);
        return { order: orderView(up, 'seller') };
      }
      if (act === 'finish-booking') { // the AWB exists but the pickup request or the label failed: try those again
        need(o.status === 'shipped' && o.shipment && !o.shipment.self, 'bad_state');
        const more = await ship.finishBooking(o.shipment).catch(() => { throw err(502, 'shipping_failed'); });
        return { order: orderView(await store.update('mk_orders', o.id, { shipment: { ...o.shipment, ...more } }), 'seller') };
      }
      if (act === 'delivered') { // self-shipped orders, and every order in sandbox courier mode
        need(o.status === 'shipped', 'bad_state');
        need((o.shipment && (o.shipment.self || o.shipment.sandbox)), 'courier_reports_delivery');
        return { order: orderView(await markDelivered(o, u.id), 'seller') };
      }
      if (act === 'rto-received') { // the parcel the courier brought back is with the seller: stock back if it can be sold again
        need(o.status === 'rto' && o.rtoDeliveredAt && !o.rtoClosed, 'bad_state');
        const resell = c.body.resellable !== false;
        await store.update('mk_orders', o.id, { rtoClosed: true, rtoResellable: resell, timeline: tl(o, 'rto_received', u.id), ...(resell ? { todo: [...(o.todo || []), { kind: 'stock', key: 'rto:' + o.id, items: o.items }], hasTodo: true } : {}) });
        return { order: orderView(await runTodo(o.id), 'seller') };
      }
      throw err(404, 'not_found');
    });
  });

  // delivery is not cash collection: a cash-on-delivery order counts as paid only once the courier's remittance is reconciled
  // the return deadline is fixed at delivery, so a later change to the seller's policy never reopens a settled order
  async function markDelivered(o, by) {
    const s = await sellerOf(o.sellerId);
    const days = Math.max(cfg().returnDays, (s && s.returnDays) || 0);
    const up = await store.update('mk_orders', o.id, { status: 'delivered', deliveredAt: now(), returnBy: new Date(Date.now() + days * 86400000).toISOString(), timeline: tl(o, 'delivered', by) });
    for (const i of o.items) await withLock('mkstock:' + i.listingId, async () => { const l = await store.get('listings', i.listingId); if (l) await store.update('listings', l.id, { sold: (l.sold || 0) + i.qty }); });
    push.notify(o.buyerId, 'mkDelivered', { id: o.id }, '#/market/order/' + o.id);
    return up;
  }

  // Shiprocket tracking webhook. Its header x-api-key must match SHIPROCKET_WEBHOOK_TOKEN. Each event is handled once, under the order's lock.
  route('POST', '/api/market/shipping/webhook', async (c) => {
    const want = process.env.SHIPROCKET_WEBHOOK_TOKEN;
    if (!want || !safeEqual(String(c.req.headers['x-api-key'] || ''), want)) throw err(401, 'bad_token');
    const awb = str(String(c.body.awb || ''), 40);
    const id = awb && await store.kvGet('mkawb:' + awb);
    if (!id) return { ignored: true };
    const s = ship.statusOf(c.body);
    const word = str(String(c.body.current_status || c.body.shipment_status || ''), 60);
    const evKey = `mkship:${awb}:${word}:${str(String(c.body.current_timestamp || c.body.scans_timestamp || ''), 30)}`;
    let dup = false;
    await withLock('mkorder:' + id, async () => {
      if (await store.kvGet(evKey)) { dup = true; return; } // checked under the lock and written only after the event was applied, so a failed run is retried
      const o = await store.get('mk_orders', id);
      if (!o || !o.shipment || o.shipment.self || o.shipment.awb !== awb) return; // only the platform courier's own shipment
      if (s === 'delivered' && o.status === 'shipped') await markDelivered(o, 'courier');
      else if ((s === 'rto_started' || s === 'rto_delivered') && o.status === 'shipped') await store.update('mk_orders', o.id, { status: 'rto', timeline: tl(o, 'rto', 'courier', word), ...(s === 'rto_delivered' ? { rtoDeliveredAt: now() } : {}) });
      else if (s === 'cancelled' && o.status === 'shipped') await store.update('mk_orders', o.id, { courierCancelled: true, timeline: tl(o, 'courier_cancelled', 'courier', word) }); // staff decide: back in stock or lost
      else if (s === 'rto_delivered' && o.status === 'rto' && !o.rtoDeliveredAt) await store.update('mk_orders', o.id, { rtoDeliveredAt: now(), timeline: tl(o, 'rto_delivered', 'courier') });
      else if (s) await store.update('mk_orders', o.id, { tracking: [...(o.tracking || []).slice(-30), { s: word, at: now() }] });
      const cur = await store.get('mk_orders', o.id);
      // back with the seller: the buyer gets the item price back (the delivery was used, so it is kept)
      if (cur.status === 'rto' && cur.rtoDeliveredAt && !cur.rtoRefunded) {
        const lines = Object.fromEntries(cur.lines.map((l) => [l.listingId, l.total])); // the item price, line by line; the delivery was used, so it is kept
        await store.update('mk_orders', cur.id, { rtoRefunded: true, todo: [...(cur.todo || []), { kind: 'refund', key: 'rto:' + cur.id, amount: cur.itemsTotal, why: 'returned_to_seller', lines }], hasTodo: true });
        await runTodo(cur.id);
      }
      await store.kvSet(evKey, 1, 30 * 86400);
    });
    return dup ? { duplicate: true } : { ok: true };
  });

  // ------------------------------------------------------------- returns ----
  r('POST', '/api/market/orders/:id/return', async (c) => {
    const { u, o: o0, who } = await orderFor(c);
    need(who === 'buyer', 'forbidden');
    limit('mkreturn:' + u.id, 10, 86400000);
    return withLock('mkorder:' + o0.id, async () => {
      const o = await store.get('mk_orders', o0.id);
      need(o.status === 'delivered', 'not_delivered');
      if (o.returnId) throw err(409, 'return_open');
      const until = ms(o.returnBy) || ms(o.deliveredAt) + cfg().returnDays * 86400000;
      if (until < Date.now()) throw err(409, 'return_window_over', { until: new Date(until).toISOString() });
      const reason = str(c.body.reason, 30); need(RETURN_REASONS.includes(reason), 'bad_reason');
      const done = o.returnedQty || {};
      const asked = Array.isArray(c.body.lines) ? c.body.lines : o.items.map((i) => ({ listingId: i.listingId, qty: i.qty - (done[i.listingId] || 0) })).filter((x) => x.qty > 0);
      const want = new Map(); // the same line twice counts once, added up
      asked.forEach((x) => { const lid = str(x.listingId, 30); const q = intIn(x.qty, 1, 50); need(lid && q, 'bad_lines'); want.set(lid, (want.get(lid) || 0) + q); });
      need(want.size, 'bad_lines');
      const lines = [...want.entries()].map(([lid, qty]) => {
        const it = o.items.find((i) => i.listingId === lid);
        need(it && qty <= it.qty - (done[lid] || 0), 'bad_lines'); // never more than was bought and not yet returned
        if (reason === 'changed_mind') need(it.returnable !== false, 'not_returnable');
        return { listingId: lid, qty, price: it.price, title: it.title };
      });
      const value = lines.reduce((sm, l) => sm + l.price * l.qty, 0);
      const fee = reason === 'changed_mind' ? Math.round(value * cfg().restockPct / 100) : 0;
      const id = await store.nextId('MR');
      const reserved = { ...done }; lines.forEach((l) => { reserved[l.listingId] = (reserved[l.listingId] || 0) + l.qty; });
      await store.batch([ // the request and its quantity reservation are one write
        { op: 'add', table: 'mk_returns', row: { id, orderId: o.id, buyerId: o.buyerId, sellerId: o.sellerId, reason, note: str(c.body.note, 300), lines, value, fee, refund: value - fee, status: 'requested', createdAt: now() } },
        { op: 'update', table: 'mk_orders', id: o.id, patch: { returnId: id, returnedQty: reserved }, expect: { status: 'delivered', returnId: null, payoutId: null } }, // never alongside a payout
      ]);
      push.notify(o.sellerId, 'mkReturn', { id: o.id, reason }, '#/sell/returns');
      return [201, { returnId: id, refund: value - fee, fee }];
    });
  });

  const returnView = (x) => ({ id: x.id, orderId: x.orderId, sellerId: x.sellerId, reason: x.reason, note: x.note, lines: x.lines, value: x.value, fee: x.fee, refund: x.refund, status: x.status, why: x.why || null, pickup: x.pickup || null, createdAt: x.createdAt });
  r('GET', '/api/market/returns', async (c) => {
    const u = requireUser(c);
    const s = await sellerOf(u.id);
    const order = str(c.url.searchParams.get('order'), 30);
    const rows = isStaff(u) ? await store.list('mk_returns', 500) : [...await store.find('mk_returns', { buyerId: u.id }, 200), ...(s ? await store.find('mk_returns', { sellerId: u.id }, 500) : [])];
    return { items: rows.filter((x) => !order || x.orderId === order).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(returnView) };
  });

  r('POST', '/api/market/returns/:id/:action', async (c) => {
    const u = requireUser(c);
    const act = str(c.params.action, 20);
    const rt0 = await store.get('mk_returns', str(c.params.id, 30));
    if (!rt0) throw err(404, 'not_found');
    if (rt0.sellerId !== u.id && !isStaff(u)) throw err(404, 'not_found');
    return withLock('mkorder:' + rt0.orderId, async () => {
      const rt = await store.get('mk_returns', rt0.id);
      const o = await store.get('mk_orders', rt.orderId);
      const release = () => { const q = { ...(o.returnedQty || {}) }; rt.lines.forEach((l) => { q[l.listingId] = Math.max(0, (q[l.listingId] || 0) - l.qty); }); return q; };
      if (['approve', 'reject', 'book-pickup'].includes(act) && o.returnId !== rt.id) throw err(409, 'bad_state'); // only the order's active return
      if (act === 'approve') {
        need(rt.status === 'requested', 'bad_state');
        const seller = await sellerOf(o.sellerId);
        const pickup = await ship.createReturn({ ret: rt, order: o, seller }).catch(() => null); // the buyer hands it to the courier
        return { return: returnView(await store.update('mk_returns', rt.id, { status: 'approved', decidedBy: u.id, decidedAt: now(), pickup, pickupFailed: !(pickup && pickup.awb) })) };
      }
      if (act === 'book-pickup') { // the reverse pickup failed when the return was approved: try again
        need(rt.status === 'approved' && !(rt.pickup && rt.pickup.awb), 'bad_state');
        const pickup = await ship.createReturn({ ret: rt, order: o, seller: await sellerOf(o.sellerId), prev: rt.pickup }).catch(() => { throw err(502, 'shipping_failed'); });
        return { return: returnView(await store.update('mk_returns', rt.id, { pickup, pickupFailed: !(pickup && pickup.awb) })) };
      }
      if (act === 'reject') {
        need(rt.status === 'requested', 'bad_state');
        const why = str(c.body.why, 200); need(why, 'reason_required');
        await store.batch([
          { op: 'update', table: 'mk_returns', id: rt.id, patch: { status: 'rejected', decidedBy: u.id, why }, expect: { status: 'requested' } },
          { op: 'update', table: 'mk_orders', id: o.id, patch: { returnId: null, returnedQty: release() }, expect: { returnId: rt.id } },
        ]);
        return { return: returnView(await store.get('mk_returns', rt.id)) };
      }
      if (act === 'received') { // the part is back with the seller: stock (if resellable), refund and closing are written down together, then done
        need(rt.status === 'approved' || rt.status === 'receiving', 'bad_state');
        if (rt.status === 'approved') {
          const resellable = c.body.resellable !== false;
          const amounts = allocate(rt.refund, rt.lines.map((l) => l.price * l.qty)); // exact: the line refunds add up to the refund
          const per = {}; rt.lines.forEach((l, k) => { per[l.listingId] = (per[l.listingId] || 0) + amounts[k]; });
          if (o.returnId !== rt.id) throw err(409, 'bad_state');
          const todo = [...(resellable ? [{ kind: 'stock', key: 'ret:' + rt.id, items: rt.lines }] : []), { kind: 'refund', key: 'ret:' + rt.id, amount: rt.refund, why: 'return:' + rt.reason, lines: per }, { kind: 'close-return', key: 'ret:' + rt.id, returnId: rt.id, by: u.id }];
          await store.batch([ // "receiving" and what it obliges (stock, refund, closing) are one write
            { op: 'update', table: 'mk_returns', id: rt.id, patch: { status: 'receiving', receivedAt: now(), resellable }, expect: { status: 'approved' } },
            { op: 'update', table: 'mk_orders', id: o.id, patch: { todo: [...(o.todo || []), ...todo], hasTodo: true }, expect: { returnId: rt.id } },
          ]);
        }
        await runTodo(o.id);
        return { return: returnView(await store.get('mk_returns', rt.id)) };
      }
      throw err(404, 'not_found');
    });
  });

  // refunds that could not go back automatically (cash on delivery, or a failed Razorpay refund)
  r('POST', '/api/market/admin/orders/:id/refund-done', async (c) => {
    const u = requireMoney(c);
    const id = str(c.params.id, 30);
    const ref = str(c.body.ref, 60); need(ref, 'ref_required');
    return withLock('mkorder:' + id, async () => {
      const o = await store.get('mk_orders', id);
      if (!o || !o.refundDue) throw err(404, 'nothing_due');
      if (o.payMethod === 'cod' && !o.codRemittedAt && o.status !== 'cancelled') throw err(409, 'cod_not_remitted'); // the cash must be with us before it is paid back
      const refunds = (o.refunds || []).map((x) => (x.status === 'due' ? { ...x, status: 'processed', ref, by: u.id, settledAt: now() } : x));
      return { order: orderView(await store.update('mk_orders', o.id, { refundDue: owed(refunds), refunds }), 'staff') };
    });
  });
  // a refund Razorpay already shows as done (refunded from its dashboard): staff confirm it, nothing is paid again
  r('POST', '/api/market/admin/orders/:id/refund-confirmed', async (c) => {
    const u = requireMoney(c);
    const id = str(c.params.id, 30);
    return withLock('mkorder:' + id, async () => {
      const o = await store.get('mk_orders', id);
      const rfId = str(c.body.razorpayRefundId, 40); const amount = intIn(c.body.amount, 1, 10000000);
      const e = (o && o.refunds || []).find((x) => x.status === 'external' && x.candidate === rfId && x.amount === amount);
      if (!e) throw err(409, 'refund_mismatch'); // the Razorpay refund id and amount must be the ones found
      if (!(await store.claim('rzrf:' + rfId, 10 * 365 * 86400, { order: o.id, entry: e.id }))) throw err(409, 'refund_already_attributed');
      const refunds = o.refunds.map((x) => (x.id === e.id ? { ...x, status: 'processed', razorpayRefundId: rfId, by: u.id, settledAt: now(), ref: 'confirmed at Razorpay' } : x));
      return { order: orderView(await store.update('mk_orders', o.id, { refunds, refundDue: owed(refunds), hasRequesting: unresolved(refunds) }), 'staff') };
    });
  });
  // duplicate payments whose automatic refund failed
  r('GET', '/api/market/admin/payment-refunds', async (c) => {
    requireMoney(c);
    return { items: (await store.find('payments', { contextType: 'market' }, 5000)).filter((p) => p.refundDue > 0).map((p) => ({ id: p.id, groupId: p.contextId, amount: p.refundDue, why: p.refundWhy, razorpayPaymentId: p.razorpayPaymentId, razorpayRefundId: p.razorpayRefundId || null })) };
  });
  r('POST', '/api/market/admin/payment-refunds/:id', async (c) => {
    const u = requireMoney(c);
    const ref = str(c.body.ref, 60); need(ref, 'ref_required');
    return withLock('money:market:payment:' + c.params.id, async () => {
      const p = await store.get('payments', str(c.params.id, 30));
      if (!p || p.contextType !== 'market' || !p.refundDue) throw err(404, 'nothing_due');
      await store.update('payments', p.id, { refundDue: 0, refundStatus: 'processed', refundRef: ref, refundBy: u.id });
      return { ok: true };
    });
  });
  // the courier remitted cash collected on delivery: only now is the order paid (and payable to the seller)
  r('POST', '/api/market/admin/orders/:id/cod-remitted', async (c) => {
    const u = requireMoney(c);
    const id = str(c.params.id, 30);
    const ref = str(c.body.ref, 60); need(ref, 'ref_required');
    return withLock('mkorder:' + id, async () => {
      const o = await store.get('mk_orders', id);
      if (!o || o.payMethod !== 'cod' || o.codRemittedAt || !['delivered', 'returned'].includes(o.status)) throw err(409, 'bad_state');
      return { order: orderView(await store.update('mk_orders', o.id, { paid: true, codRemittedAt: now(), codRef: ref, codBy: u.id }), 'staff') };
    });
  });

  // ------------------------------------------------------------- reviews ----
  const reviewView = (x) => ({ id: x.id, stars: x.stars, text: x.text, name: x.name, at: x.createdAt, verified: true });
  r('POST', '/api/market/reviews', async (c) => {
    const u = requireUser(c);
    limit('mkreview:' + u.id, 30, 86400000);
    const o = await store.get('mk_orders', str(c.body.orderId, 30));
    const lid = str(c.body.listingId, 30);
    if (!o || o.buyerId !== u.id || !['delivered', 'returned'].includes(o.status) || !o.items.some((i) => i.listingId === lid)) throw err(403, 'buy_first');
    const stars = intIn(c.body.stars, 1, 5); need(stars, 'bad_stars');
    if (!(await store.claim(`mkrev:${u.id}:${lid}`, 10 * 365 * 86400))) throw err(409, 'already_reviewed');
    const id = await store.nextId('RV');
    const row = await store.add('mk_reviews', { id, listingId: lid, sellerId: o.sellerId, orderId: o.id, buyerId: u.id, name: (u.name || 'Buyer').split(' ')[0], stars, text: str(c.body.text, 1000), hidden: false, createdAt: now() });
    await rerate(lid, o.sellerId);
    return [201, { review: reviewView(row) }];
  });
  async function rerate(lid, sellerId) {
    const avg = async (k, v) => { const all = await store.find('mk_reviews', { [k]: v, hidden: false }, 10000); return all.length ? { avg: Math.round(all.reduce((s, x) => s + x.stars, 0) / all.length * 10) / 10, n: all.length } : null; };
    const rl = await avg('listingId', lid);
    await withLock('mkstock:' + lid, () => store.update('listings', lid, { rating: rl }));
    await store.update('sellers', sellerId, { rating: await avg('sellerId', sellerId) });
    dropCache();
  }

  // ------------------------------------------------------------- admin ----
  r('GET', '/api/market/admin/sellers', async (c) => {
    requireAdmin(c);
    const st = str(c.url.searchParams.get('status'), 12);
    const rows = st ? await store.find('sellers', { status: st }, 1000) : await store.list('sellers', 1000);
    return { items: await Promise.all(rows.map(async (s) => { const u = await userById(s.userId); return { ...sellerView(s, true), phone: u && u.phone, kycStatus: (u && u.kyc && u.kyc.status) || 'none' }; })) };
  });
  r('POST', '/api/market/admin/sellers/:id', async (c) => {
    const a = requireAdmin(c);
    const s = await sellerOf(str(c.params.id, 30));
    if (!s) throw err(404, 'not_found');
    const to = { approve: 'approved', reject: 'rejected', suspend: 'suspended' }[str(c.body.action, 10)];
    need(to, 'bad_action');
    const patch = { status: to, reason: str(c.body.reason, 200) || null, decidedBy: a.id, decidedAt: now() };
    if (to !== 'approved') need(patch.reason, 'reason_required');
    const up = await withLock('mkseller:' + s.id, async () => {
      const cur = await sellerOf(s.id);
      if (c.body.rev !== undefined && c.body.rev !== cur.rev) throw err(409, 'seller_changed', { rev: cur.rev }); // the seller saved again since the admin looked
      if (to === 'approved') {
        const u = await userById(cur.userId); need(u && u.kyc && u.kyc.status === 'verified', 'kyc_not_verified');
        if (!cur.gstin && process.env.MARKET_UNREGISTERED_SELLERS !== '1') throw err(409, 'gstin_required');
        if (!cur.gstin) { // an unregistered seller: the admin attests the enrolment ID was checked on the GST portal for this PAN and state
          if (c.body.enrolmentVerified !== true) throw err(409, 'enrolment_unverified', { enrolmentId: cur.enrolmentId, pan: cur.pan, state: cur.state });
          patch.enrolmentCheck = { id: cur.enrolmentId, pan: cur.pan, state: cur.state, by: a.id, at: now() };
        }
        if (!cur.pickupNickname) { patch.pickupVer = (cur.pickupVer || 0) + 1; patch.pickupNickname = await ship.addPickup(cur, patch.pickupVer).catch(() => { throw err(502, 'courier_pickup_failed'); }); } // the courier must know where to collect from
        patch.payoutTo = cur.upi ? { upi: cur.upi } : { bank: cur.bank }; // payouts go only to the account an admin approved
      }
      return store.update('sellers', s.id, patch);
    });
    if (to === 'suspended') { // a suspended seller's listings leave the shop
      for (const l of await store.find('listings', { sellerId: s.id, status: 'live' }, 5000)) await withLock('mkstock:' + l.id, () => store.update('listings', l.id, { status: 'paused', reason: 'seller_suspended' }));
      dropCache();
    }
    push.notify(s.id, 'mkSeller', { state: to }, '#/sell');
    return { seller: sellerView(up, true) };
  });

  r('GET', '/api/market/admin/listings', async (c) => {
    requireAdmin(c);
    const st = str(c.url.searchParams.get('status'), 12) || 'pending';
    const q = str(c.url.searchParams.get('q'), 60).toLowerCase();
    const rows = (await store.find('listings', { status: st }, 2000)).filter((l) => !q || searchText(l).includes(q) || l.id.toLowerCase() === q).slice(0, 300);
    return { items: await Promise.all(rows.map(async (l) => ({ ...listingOwn(l), usualGst: (tax.category(l.category) || {}).gst, seller: sellerView(await sellerOf(l.sellerId)) }))) };
  });
  r('POST', '/api/market/admin/listings/:id', async (c) => {
    requireAdmin(c);
    const id = str(c.params.id, 30);
    const act = str(c.body.action, 10);
    const to = { approve: 'live', reject: 'rejected', takedown: 'rejected' }[act];
    need(to, 'bad_action');
    const reason = str(c.body.reason, 200);
    if (to === 'rejected') need(reason, 'reason_required');
    return withLock('mkstock:' + id, async () => {
      const l = await store.get('listings', id);
      if (!l) throw err(404, 'not_found');
      if (act === 'approve') {
        need(l.status === 'pending', 'bad_state'); const sl = await sellerOf(l.sellerId); if (!sl || sl.status !== 'approved') throw err(409, 'seller_not_approved');
        const cat = tax.category(l.category);
        if (['genuine', 'oem'].includes(l.partType) && c.body.confirmBrand !== true) throw err(409, 'brand_auth_unchecked', { doc: l.compliance && l.compliance.brandAuthDoc }); // an admin looks at the authorisation letter
        if (cat && l.gstRate !== cat.gst && c.body.confirmTax !== true) throw err(409, 'tax_rate_unusual', { usual: cat.gst, rate: l.gstRate, hsn: l.hsn }); // a rate off the category's needs an admin's yes
      }
      if (act === 'takedown') need(['live', 'paused'].includes(l.status), 'bad_state');
      const up = await store.update('listings', l.id, { status: to, reason: reason || null, reviewedAt: now() });
      dropCache();
      push.notify(l.sellerId, 'mkListing', { state: to === 'live' ? 'approved' : 'rejected', title: l.title }, '#/sell/listings');
      return { listing: listingOwn(up) };
    });
  });

  r('GET', '/api/market/admin/orders', async (c) => {
    requireMoney(c);
    const p = c.url.searchParams;
    const st = str(p.get('status'), 20);
    const rows = st ? await store.find('mk_orders', { status: st }, 2000) : await store.list('mk_orders', 1000);
    const want = str(p.get('need'), 12); // refund | cod | shipped | stuck (work the sweep keeps failing at, e.g. a courier that will not cancel)
    const keep = (o) => (want === 'stuck' ? ((o.hasTodo && ms(o.updatedAt) + 3600000 < Date.now()) || o.courierCancelled || (o.refunds || []).some((x) => x.status === 'external')) : want === 'refund' ? o.refundDue > 0 : want === 'cod' ? (o.payMethod === 'cod' && !o.codRemittedAt && ['delivered', 'returned'].includes(o.status)) : want === 'shipped' ? o.status === 'shipped' : true);
    return { items: rows.filter((o) => o.status !== 'reserving' && o.cancelReason !== 'checkout_failed' && keep(o)).slice(0, 300).map((o) => orderView(o, 'staff')) };
  });
  // the courier cancelled a shipment after the AWB: staff record whether the parcel is back with the seller; the buyer is refunded either way
  r('POST', '/api/market/admin/orders/:id/courier-cancelled', async (c) => {
    const u = requireAdmin(c);
    const id = str(c.params.id, 30);
    const o0 = await store.get('mk_orders', id);
    if (!o0) throw err(404, 'not_found');
    return withLock('money:market:' + o0.groupId, () => withLock('mkorder:' + id, async () => {
      const o = await store.get('mk_orders', id);
      if (o.status !== 'shipped' || !o.courierCancelled) throw err(409, 'bad_state'); // only after the courier reported the cancellation
      const restock = c.body.restock === true;
      const todo = [...(restock ? [{ kind: 'stock', key: 'cancel:' + id, items: o.items }] : []), ...(o.paid ? [{ kind: 'refund', key: 'cancel:' + id, amount: o.total, why: 'courier_cancelled' }] : [])];
      await store.update('mk_orders', id, { status: 'cancelled', cancelReason: 'courier_cancelled', courierCancelled: false, timeline: tl(o, 'cancelled', u.id, restock ? 'courier cancelled, back in stock' : 'courier cancelled, parcel lost'), todo: [...(o.todo || []), ...todo], hasTodo: todo.length > 0 });
      push.notify(o.buyerId, 'mkCancelled', { id }, '#/market/order/' + id);
      return { order: orderView(await runTodo(id), 'staff') };
    }));
  });
  r('POST', '/api/market/admin/orders/:id/delivered', async (c) => {
    const u = requireAdmin(c);
    const id = str(c.params.id, 30);
    return withLock('mkorder:' + id, async () => {
      const o = await store.get('mk_orders', id);
      if (!o || o.status !== 'shipped') throw err(409, 'bad_state');
      return { order: orderView(await markDelivered(o, u.id), 'staff') };
    });
  });
  r('POST', '/api/market/admin/reviews/:id/hide', async (c) => {
    requireAdmin(c);
    const x = await store.get('mk_reviews', str(c.params.id, 30));
    if (!x) throw err(404, 'not_found');
    const up = await store.update('mk_reviews', x.id, { hidden: c.body.hidden !== false });
    await rerate(x.listingId, x.sellerId);
    return { review: up };
  });

  // ------------------------------------------------------------- payouts ----
  // An order is payable once: money received (online, or COD remitted), return window over, nothing open or owed, and not
  // already claimed by a payout. The claim (a key per order) is taken before the payout is written.
  const payClaim = (oid) => 'mkpayout-order:' + oid;
  async function dueFor(sellerId) {
    const s = await sellerOf(sellerId);
    const days = s && s.returnDays != null ? s.returnDays : cfg().returnDays;
    const rows = [...await store.find('mk_orders', { sellerId, status: 'delivered' }, 5000), ...await store.find('mk_orders', { sellerId, status: 'returned' }, 5000)];
    const out = [];
    for (const o of rows) {
      const until = ms(o.returnBy) || ms(o.deliveredAt) + days * 86400000;
      if (o.payoutId || o.returnId || o.refundDue || !o.paid || until >= Date.now()) continue;
      if (unresolved(o.refunds)) continue; // wait until every refund's outcome is known
      const held = await store.kvGet(payClaim(o.id));
      if (held) { const hp = await store.get('mk_payouts', held); if (!hp || hp.status !== 'void') continue; await store.releaseIf(payClaim(o.id), held); } // a void batch's leftover claim frees the order
      out.push(o);
    }
    return out;
  }
  /*
   * TDS 194-O for one taxpayer (the PAN: every shop account with it counts) and year, from finished payouts, so nothing
   * drifts: the year's liability rounded once, less what was deducted already. An individual/HUF with a PAN pays none while
   * the year stays within ₹5 lakh, and the batch that crosses it catches up on the whole year. Confirm with your CA.
   */
  const taxPanOf = (s) => (s && (s.pan || (s.gstin ? s.gstin.slice(2, 12) : null))) || null;
  async function applyTds(s, sum, fy) {
    // history follows the taxpayer each payout was posted under (taxPan, fixed at posting), never a shop's current PAN
    const pan = taxPanOf(s);
    const rows = (pan ? await store.find('mk_payouts', { taxPan: pan, fy }, 5000) : (await store.find('mk_payouts', { sellerId: s.id, fy }, 5000)).filter((x) => !x.taxPan))
      .filter((x) => x.status === 'pending' || x.status === 'paid');
    const yearGross = rows.reduce((a, x) => a + (x.breakdown.itemsTotal + x.breakdown.shippingFee), 0);
    const yearTds = rows.reduce((a, x) => a + (x.breakdown.tds || 0), 0);
    const wanted = money.tdsForBatch(s, yearGross, yearTds, (sum.itemsTotal || 0) + (sum.shippingFee || 0));
    sum.net = (sum.net || 0) + (sum.tds || 0) - wanted; sum.tds = wanted; sum.tdsExempt = wanted === 0;
    return sum;
  }
  const sumSettle = (orders) => orders.map(money.settle).reduce((a, x) => { Object.keys(x).forEach((k) => { a[k] = (a[k] || 0) + x[k]; }); return a; }, {});

  r('GET', '/api/market/admin/payouts/due', async (c) => {
    requireMoney(c);
    const sellers = await store.find('sellers', {}, 5000);
    const out = [];
    for (const s of sellers) { const due = await dueFor(s.id); if (due.length) out.push({ seller: { ...sellerView(s), payoutTo: s.payoutTo || null, status: s.status }, orders: due.length, ...await applyTds(s, sumSettle(due), fyOf(new Date())) }); }
    return { items: out };
  });
  r('POST', '/api/market/admin/payouts', async (c) => {
    const u = requireMoney(c);
    const sellerId = str(c.body.sellerId, 30);
    const s0 = await sellerOf(sellerId);
    const panKey = taxPanOf(s0) || sellerId;
    return withLock('mktds:' + panKey, () => withLock('mkpayout:' + sellerId, async () => { // one taxpayer's batches one at a time, for TDS
      const s = await sellerOf(sellerId);
      if (!s) throw err(404, 'not_found');
      if (s.status !== 'approved' || !s.payoutTo) throw err(409, 'seller_under_review'); // changed bank details wait for review
      // the payout row is written first ("allocating"), then each order is claimed for it, then it becomes payable. A run that
      // stopped half-way is voided by the sweep after 10 minutes, which releases exactly its own claims.
      const due = await dueFor(sellerId);
      if (!due.length) throw err(409, 'nothing_due');
      const id = await store.nextId('MP');
      await store.add('mk_payouts', { id, sellerId, orderIds: due.map((o) => o.id), status: 'allocating', to: s.payoutTo, createdBy: u.id, createdAt: now() });
      const mine = [];
      for (const o of due) if (await store.claim(payClaim(o.id), 20 * 365 * 86400, id)) mine.push(o);
      const sum = sumSettle(mine);
      const fy = fyOf(new Date());
      await applyTds(s, sum, fy);
      if (!mine.length || sum.net <= 0) { await voidPayout(id); throw err(409, 'nothing_due'); } // losses wait to be netted against later sales
      // fence: only a batch that is still this run's (not voided by recovery, every claim still ours) becomes payable
      // fenced in the final write itself: the batch applies only while it is still allocating and every claim is still this batch's
      try {
        await store.batch([
          { op: 'update', table: 'mk_payouts', id, patch: { orderIds: mine.map((o) => o.id), amount: sum.net, breakdown: sum, status: 'pending', fy, taxPan: taxPanOf(s) }, expect: { status: 'allocating' } },
          ...mine.map((o) => ({ op: 'kvExpect', k: payClaim(o.id), val: id })),
          // eligibility is checked again inside the transaction: still no return, no refund owed, nothing outstanding
          ...mine.map((o) => ({ op: 'update', table: 'mk_orders', id: o.id, patch: { payoutId: id }, expect: { payoutId: o.payoutId, returnId: null, refundDue: o.refundDue, hasTodo: o.hasTodo, hasRequesting: o.hasRequesting, status: o.status } })), // unchanged since it was found payable
        ]);
      } catch (e) { if (e.code === 'conflict') { await voidPayout(id); throw err(409, 'busy_try_again'); } throw e; }
      const row = await store.get('mk_payouts', id);
      return [201, { payout: row }];
    }));
  });
  // allocating -> voiding (conditional, so a committed batch is never touched) -> claims released -> void. A stop half-way
  // leaves "voiding", which the sweep finishes; releasing is idempotent.
  async function voidPayout(id) {
    const p = await store.get('mk_payouts', id);
    if (!p || !['allocating', 'voiding'].includes(p.status)) return;
    if (p.status === 'allocating') {
      try { await store.batch([{ op: 'update', table: 'mk_payouts', id, patch: { status: 'voiding' }, expect: { status: 'allocating' } }]); } catch (e) { if (e.code === 'conflict') return; throw e; }
    }
    for (const oid of p.orderIds || []) {
      await store.releaseIf(payClaim(oid), id);
      await withLock('mkorder:' + oid, async () => { const o = await store.get('mk_orders', oid); if (o && o.payoutId === id) await store.update('mk_orders', oid, { payoutId: null }); });
    }
    await store.batch([{ op: 'update', table: 'mk_payouts', id, patch: { status: 'void' }, expect: { status: 'voiding' } }]).catch(() => null);
  }
  r('GET', '/api/market/admin/payouts', async (c) => { requireMoney(c); return { items: (await store.list('mk_payouts', 500)).filter((p) => p.status === 'pending' || p.status === 'paid') }; });
  r('POST', '/api/market/admin/payouts/:id/paid', async (c) => {
    const u = requireMoney(c);
    const ref = str(c.body.ref, 60); need(ref, 'ref_required');
    return withLock('mkpayout:' + c.params.id, async () => {
      const p = await store.get('mk_payouts', str(c.params.id, 30));
      if (!p || p.status !== 'pending') throw err(409, 'bad_state');
      const up = await store.update('mk_payouts', p.id, { status: 'paid', ref, paidBy: u.id, paidAt: now(), audit: [...(p.audit || []), { s: 'paid', by: u.id, at: now(), ref }] });
      push.notify(p.sellerId, 'mkPayout', { amount: p.amount.toLocaleString('en-IN'), ref }, '#/sell/payouts');
      return { payout: up };
    });
  });
  r('GET', '/api/market/admin/payouts.csv', async (c) => {
    requireMoney(c);
    const esc = (v) => { const raw = String(v == null ? '' : v); const s = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; // no spreadsheet formulas, then quote
    const rows = (await store.list('mk_payouts', 5000)).filter((p) => p.status === 'pending' || p.status === 'paid'); // finished batches only
    const head = ['payout', 'seller', 'status', 'amount', 'items', 'shipping_fee', 'shipping_cost', 'commission', 'commission_gst', 'tcs', 'tds', 'upi', 'bank_account', 'ifsc', 'ref', 'created', 'paid'];
    const lines = rows.map((p) => [p.id, p.sellerId, p.status, p.amount, p.breakdown.itemsTotal, p.breakdown.shippingFee, p.breakdown.shippingCost, p.breakdown.commission, p.breakdown.commissionGst, p.breakdown.tcs, p.breakdown.tds,
      (p.to && p.to.upi) || '', p.to && p.to.bank ? p.to.bank.account : '', p.to && p.to.bank ? p.to.bank.ifsc : '', p.ref || '', p.createdAt, p.paidAt || ''].map(esc).join(','));
    return { __raw: [head.join(','), ...lines].join('\n'), __type: 'text/csv; charset=utf-8', __headers: { 'Content-Disposition': 'attachment; filename="payouts.csv"' } };
  });
  r('GET', '/api/market/seller/payouts', async (c) => {
    const { s } = await requireSeller(c, { approved: false });
    const due = await dueFor(s.id);
    const dueIds = new Set(due.map((o) => o.id));
    const pending = (await store.find('mk_orders', { sellerId: s.id, status: 'delivered' }, 5000)).filter((o) => !o.payoutId && !dueIds.has(o.id));
    const payouts = (await store.find('mk_payouts', { sellerId: s.id }, 200)).filter((p) => p.status === 'pending' || p.status === 'paid').map((p) => ({ ...p, to: p.to && p.to.bank ? { bank: { ...p.to.bank, account: mask(p.to.bank.account) } } : p.to }));
    return { payouts, due: { orders: due.length, ...(due.length ? await applyTds(s, sumSettle(due), fyOf(new Date())) : {}) }, inReturnWindow: { orders: pending.length, ...sumSettle(pending) } };
  });

  return { onCaptured, onRefundEvent, sweep, enabled };
};
module.exports.cfg = cfg;
module.exports.enabled = enabled;
