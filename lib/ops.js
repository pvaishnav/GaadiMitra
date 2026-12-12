'use strict';
/*
 * Order operations: stock, minimum order and delivery fee, returns and refunds, GST invoices.
 *  - Stock is optional per store and per part: a part with no stock figure is treated as always available;
 *    once a store enters a number, orders for more than that skip the store.
 *  - Returns cover wrong fit, damage and "not as described" (the customer is not charged), and "not needed"
 *    (a restocking fee applies). Wrong-fit returns by catalogue code feed back into fitment quality.
 *  - Invoices are for orders the Gaadi Mitra warehouse sold. A partner store issues its own invoice.
 *    Tax treatment (HSN, delivery charge, place of supply) must be confirmed by your CA.
 */
const log = require('./log');
const llm = require('./llm');
const L = require('../public/shared/lang.js');
const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : Number(process.env[k]));
const cfg = () => ({ minOrder: env('MIN_ORDER_RS', 200), deliveryFee: env('DELIVERY_FEE_RS', 40), freeAbove: env('FREE_DELIVERY_ABOVE_RS', 1000), returnDays: env('RETURN_DAYS', 7), restockPct: env('RESTOCK_FEE_PCT', 10) });
const FAULT = ['wrong_fit', 'damaged', 'not_as_described']; // the customer is not charged for these
const REASONS = [...FAULT, 'not_needed'];
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const gst = require('./gst');
const fyOf = (d) => { const x = new Date(d); const y = x.getUTCFullYear() + (x.getUTCMonth() >= 3 ? 0 : -1); return `${String(y).slice(2)}-${String(y + 1).slice(2)}`; };

function deliveryFeeFor(itemsTotal) { const k = cfg(); return itemsTotal >= k.freeAbove ? 0 : k.deliveryFee; }

/** The lines of an order. Orders from before multi-item carts carry one item in top-level fields. */
function linesOf(o) {
  if (Array.isArray(o.lines) && o.lines.length) return o.lines;
  return [{ code: o.stockCode || o.catalogueCode || o.partId || null, partId: o.partId, catalogueCode: o.catalogueCode, name: o.part, qty: o.qty, unitPrice: o.unitPrice,
    total: o.itemsTotal != null ? o.itemsTotal : o.total, listPrice: o.listPrice, discountPct: o.discountPct, netPrice: o.netPrice, gstRate: o.gstRate, hsn: o.hsn, from: o.shopId }];
}
const ownerOf = (row) => row.ownerId || row.shopId;

module.exports = function register(route, h) {
  const { store, HttpError, need, str, limit, requireUser, intIn, userById, push, now, catalogue, KB, pay, tl, activeStore, storeById } = h;
  const lock = new Map(); // single server: stock changes run one at a time (a database transaction does this when you scale out)
  const withLock = async (key, fn) => { const prev = lock.get(key) || Promise.resolve(); const run = prev.then(fn, fn); lock.set(key, run.catch(() => {})); return run; };
  const STOCK = 'stock'; // one lock for all stores, so a cart that touches several of an owner's stores is reserved atomically

  // ------------------------------------------------------------------ stock ----
  // Each store (main store = the owner's user id, branches = ST-… ids) has its own map {code: qty}. No figure = not tracked = available.
  const stockOf = async (storeId) => (await store.kvGet('stock:' + storeId)) || {};
  const nameOf = (code) => { const c = catalogue.get(code); if (c) return [c.name, c.spec].filter(Boolean).join(' '); const p = KB.PARTS.find((x) => x.id === code); return p ? p.en : code; };
  // the Hindi name of a known part (KB parts have one; catalogue items keep their trade names), for Hindi screens
  const hiOf = (code) => { const p = KB.PARTS.find((x) => x.id === code); return p && p.hi ? p.hi : null; };
  const LEDGER_MAX = 500;
  async function ledger(storeId, entries) {
    if (!entries.length) return;
    const cur = (await store.kvGet('ledger:' + storeId)) || [];
    await store.kvSet('ledger:' + storeId, [...entries.map((e) => ({ at: now(), ...e })), ...cur].slice(0, LEDGER_MAX));
  }
  const has = (st, code, qty) => !(code in st) || st[code] >= qty;

  /** Stores that can supply qty of a part: stores with no figure for it, or enough stock. */
  async function inStock(stores, code, qty) {
    const out = [];
    for (const x of stores) { if (has(await stockOf(x.s.id), code, qty)) out.push(x); }
    return out;
  }

  /**
   * Reserves a whole cart: allocs = [{storeId, code, qty, reason}]. All or nothing: if any line cannot be taken,
   * the lines already taken go back (logged as "rollback"). Returns {ok, short} where short is the code that failed.
   */
  const reserveCart = (allocs, meta = {}) => withLock(STOCK, async () => {
    const taken = [];
    try {
      for (const a of allocs) {
        const st = await stockOf(a.storeId);
        if (!(a.code in st)) continue;
        if (st[a.code] < a.qty) throw Object.assign(new Error('short'), { short: a.code });
        st[a.code] -= a.qty; await store.kvSet('stock:' + a.storeId, st); taken.push(a);
        await ledger(a.storeId, [{ code: a.code, delta: -a.qty, after: st[a.code], reason: a.reason || 'sale', orderId: meta.orderId || null, by: meta.by || null }]);
      }
      return { ok: true };
    } catch (e) {
      for (const a of taken.reverse()) {
        const st = await stockOf(a.storeId); st[a.code] += a.qty; await store.kvSet('stock:' + a.storeId, st);
        await ledger(a.storeId, [{ code: a.code, delta: a.qty, after: st[a.code], reason: 'rollback', orderId: meta.orderId || null, by: meta.by || null }]);
      }
      if (e.short) return { ok: false, short: e.short };
      throw e;
    }
  });
  const reserve = async (storeId, code, qty, meta) => (await reserveCart([{ storeId, code, qty }], meta)).ok;
  const addBack = (storeId, code, qty, meta = {}) => withLock(STOCK, async () => {
    const st = await stockOf(storeId);
    if (!(code in st)) return;
    st[code] += qty; await store.kvSet('stock:' + storeId, st);
    await ledger(storeId, [{ code, delta: qty, after: st[code], reason: meta.reason || 'cancel', orderId: meta.orderId || null, by: meta.by || null }]);
  });

  const validCode = (c) => !!(catalogue.get(c) || KB.PARTS.some((p) => p.id === c));
  // Parts outside the catalogue get a CU- code once the shopkeeper confirms the name (spoken inventory).
  const CUSTOM_RE = /^CU-[A-Z0-9][A-Z0-9-]{0,14}$/;
  const customNamesOf = (storeId) => store.kvGet('customnames:' + storeId).then((m) => m || {});
  route('GET', '/api/shop/stock', async (c) => {
    const u = requireUser(c, ['shop']);
    const s = await activeStore(c, u);
    const [st, cn] = [await stockOf(s.id), await customNamesOf(s.id)];
    return Object.entries(st).map(([code, qty]) => ({ code, qty, name: cn[code] || nameOf(code), nameHi: cn[code] ? null : hiOf(code), custom: CUSTOM_RE.test(code) })).sort((a, b) => a.qty - b.qty).slice(0, 300);
  });
  route('POST', '/api/shop/stock', async (c) => {
    const u = requireUser(c, ['shop']);
    limit('stock:' + u.id, 60, 3600000);
    const s = await activeStore(c, u);
    const rows = Array.isArray(c.body.rows) ? c.body.rows.slice(0, 500) : [{ code: c.body.code, qty: c.body.qty }];
    return withLock(STOCK, async () => {
      const st = await stockOf(s.id); const cn = await customNamesOf(s.id);
      // A preview is made for one store from the counts it showed. If the shopkeeper switched stores since, or the
      // count moved underneath (a sale, another phone), nothing is written: the fresh counts come back to re-preview.
      const forStore = str(c.body.storeId, 20);
      const conflicts = {};
      const codeOf = (r) => { const g = str(r && r.code, 20); return validCode(g) ? g : validCode(g.toUpperCase()) ? g.toUpperCase() : g.toUpperCase().replace(/[\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').slice(0, 17); };
      for (const r of rows) {
        if (!r || !Object.prototype.hasOwnProperty.call(r, 'expected')) continue;
        const code = codeOf(r); const cur = code in st ? st[code] : null;
        if ((r.expected == null ? null : Number(r.expected)) !== cur) conflicts[code] = cur;
      }
      if ((forStore && forStore !== s.id) || Object.keys(conflicts).length) {
        const current = {}; for (const r of rows) { const code = codeOf(r); if (code) current[code] = code in st ? st[code] : null; }
        throw Object.assign(new HttpError(409, 'stock_changed'), { extra: { storeId: s.id, current } });
      }
      let n = 0; const bad = []; const entries = [];
      for (const r of rows) {
        const given = str(r && r.code, 20);
        const raw = validCode(given) ? given : validCode(given.toUpperCase()) ? given.toUpperCase() : null;
        const cu = raw ? null : String(given || '').toUpperCase().replace(/[\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').slice(0, 17);
        const code = raw || (cu && CUSTOM_RE.test(cu) ? cu : null);
        if (!code) { bad.push(given); continue; }
        if (!raw) { // a new part needs a name for the shopkeeper's ledger and lists
          const nm = String(r.name == null ? '' : r.name).replace(/\s+/g, ' ').trim().slice(0, 40);
          if (!nm) { bad.push(given); continue; }
          cn[code] = nm;
        }
        // "add 2" / "remove 3" change the count the store has now, whatever it is by the time this arrives
        if (r.op === 'add' || r.op === 'remove') {
          const d = intIn(r.delta, 0, 100000); if (d === null) { bad.push(code); continue; }
          const was = st[code] || 0; const q = r.op === 'add' ? Math.min(100000, was + d) : Math.max(0, was - d);
          if (!(code in st) || q !== was) entries.push({ code, delta: q - was, after: q, reason: 'count', by: u.id });
          st[code] = q; n++; continue;
        }
        if (r.qty === null || r.qty === '' || r.qty === undefined) { // no figure = not tracked
          if (code in st) entries.push({ code, delta: -st[code], after: null, reason: 'untrack', by: u.id });
          delete st[code]; n++; continue;
        }
        const q = intIn(r.qty, 0, 100000); if (q === null) { bad.push(code); continue; }
        if (st[code] !== q) entries.push({ code, delta: q - (st[code] || 0), after: q, reason: 'count', by: u.id });
        st[code] = q; n++;
      }
      await store.kvSet('stock:' + s.id, st);
      await store.kvSet('customnames:' + s.id, cn);
      await ledger(s.id, entries);
      return { saved: n, rejected: bad.slice(0, 20) };
    });
  });
  route('GET', '/api/shop/ledger', async (c) => {
    const u = requireUser(c, ['shop']);
    const s = await activeStore(c, u);
    const code = str(c.url.searchParams.get('code'), 20);
    const cn = await customNamesOf(s.id);
    return ((await store.kvGet('ledger:' + s.id)) || []).filter((e) => !code || e.code === code).slice(0, 200).map((e) => ({ ...e, name: cn[e.code] || nameOf(e.code), nameHi: cn[e.code] ? null : hiOf(e.code) }));
  });

  // ------------------------------------------------- spoken / typed inventory ----
  // "बत्तरी 12 जोड़ो" / "2 filters kam" -> { action, qty, candidates } for the shopkeeper to confirm.
  const REMOVE_RE = /(कम\s*(कर|करो|करदो|दो|डाल|डालो)|घटा[ओ]?\b|घटाओ|हटा[ओ]?\b|nikal|hata\s?do|hatao|remove|less|minus|kam)/i;
  const SET_RE = /(कुल|total|balance|abhi|kitne|कितने|set|count)/i;
  const ADD_RE = /(जोड़|जोड|जोड़दो|add|daal|डाल|daalo|lagao|lagao)/i;
  const words = (s) => String(s || '').toLowerCase().replace(/[.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim();
  /** Very light English stemming so "filters" also finds "air filter". */
  const stem = (w) => (w.length > 3 && w.endsWith('es') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
  // the same letters however they were typed or heard: one Unicode form, and the nuqta dropped (फ़िल्टर = फिल्टर)
  const fold = (s) => words(String(s || '').normalize('NFC').replace(/\u093c/g, ''));
  // Pack sizes and grades are part of a part's name, never a count: 15W40, 12V, 20L, 65Ah, 500ml, BS6 / BS-IV
  const SPEC_RE = /(^| )(\d+ ?w ?-? ?\d+|\d+(?:\.\d+)? ?(?:v|volt|l|ltr|litre|liter|ah|kg|ml|mm|cc|amp|hp|kw)|bs ?-? ?(?:\d|iii|iv|vi))(?= |$)/g;
  // "kar do", "de do", "jod do": the "do" there means "give", not two
  const GIVE_DO = /(^| )(kar|kr|karo|de|dal|daal|jod|jodo|rakh|hata|nikal|kam|कर|दे|डाल|जोड|रख|हटा|निकाल)( do)(?= |$)/g;
  const EN_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
  /**
   * How many, from what was said or typed: Devanagari digits and Hindi / English number words count; a part's own name
   * and its specs (15W40, 12V) do not. null when no count was said.
   */
  function qtyFrom(text, names) {
    let n = ' ' + L.normalize(text).replace(/\u093c/g, '') + ' ';
    n = n.replace(GIVE_DO, '$1$2 ');
    for (const nm of names || []) {
      const w = L.normalize(nm).replace(/\u093c/g, '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
      if (w) n = n.split(' ' + w + ' ').join(' ');
    }
    n = (' ' + n.trim() + ' ').replace(SPEC_RE, '$1 ').replace(SPEC_RE, '$1 ');
    const toks = n.split(/\s+/).filter(Boolean);
    const digit = toks.find((t) => /^\d{1,6}$/.test(t));
    if (digit) return Math.min(100000, parseInt(digit, 10));
    const said = L.parseAmount(toks.join(' '));
    if (Number.isInteger(said) && said > 0) return Math.min(100000, said);
    const en = toks.map((t) => EN_NUM[t]).find(Boolean);
    return en || null;
  }

  /** Best-known code in the text, if the shopkeeper read out a catalogue code ("ci 40 9751"). */
  function codeGuess(text) {
    const t = String(text || '').toUpperCase();
    const tries = [];
    const m = t.match(/\b([A-Z]{2})\s*[- ]?\s*(\d{1,3})\s*[- ]?\s*(\d{3,5})\b/);
    if (m) tries.push(`${m[1]}-${m[2]}-${m[3]}`, `${m[1]}${m[2]}${m[3]}`);
    const m2 = t.match(/\b(CI|PL)[\s-]*(\d{3,5})\b/);
    if (m2) tries.push(`${m2[1]}-${m2[2]}`);
    for (const g of tries) if (validCode(g)) return g;
    return null;
  }

  /** Fuzzy match against the predefined KB parts (94) by english/hindi name and aliases. */
  function kbMatches(q) {
    const byCode = new Map();
    for (const v of [fold(q), fold(L.normalize(q))]) for (const x of kbMatchesOne(v)) if (!byCode.has(x.code) || byCode.get(x.code).score < x.score) byCode.set(x.code, x);
    return [...byCode.values()].sort((a, b) => b.score - a.score);
  }
  function kbMatchesOne(q) {
    const nq = words(q);
    if (!nq) return [];
    const qt = nq.split(' ').filter((w) => w.length > 2);
    const out = [];
    for (const p of KB.PARTS) {
      const names = [p.en, p.hi, ...(p.aliases || [])].filter(Boolean).map(fold);
      let score = 0;
      for (const n of names) {
        if (!n) continue;
        if (n === nq) score = Math.max(score, 100);
        else if (nq.includes(n)) score = Math.max(score, 85);
        else if (n.includes(nq)) score = Math.max(score, 80);
        else {
          const nt = new Set(n.split(' ').map(stem));
          const hit = qt.map(stem).filter((w) => nt.has(w) || n.includes(w) || n.includes(stem(w))).length;
          if (hit) score = Math.max(score, 40 + Math.round((hit / qt.length) * 30));
        }
      }
      if (score >= 40) out.push({ code: p.id, name: p.en, nameHi: p.hi || null, score, source: 'kb' });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /** A CU- code for a part the catalogue does not know yet; the shopkeeper confirms its name at save time. */
  const customCode = (part) => 'CU-' + (String(part || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 14) || 'PART');
  const titleCase = (s) => String(s || '').split(/[_\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

  /** One parsed op -> confirmable candidates: known code first, then fuzzy KB/catalogue, then a new part. */
  function resolveOp(op) {
    const seen = new Map();
    const add = (x) => { if (!seen.has(x.code)) seen.set(x.code, x); };
    if (op.code) {
      const c = validCode(op.code) ? op.code : validCode(op.code.toUpperCase()) ? op.code.toUpperCase() : null; // catalogue codes are upper, KB ids lower
      if (c) add({ code: c, name: nameOf(c), nameHi: hiOf(c), score: 100, source: 'kb' });
    }
    if (!seen.size && op.part) {
      for (const x of kbMatches(op.part).slice(0, 3)) add(x);
      if (!seen.size) for (const x of catalogue.search(op.part.replace(/_/g, ' '), null, { limit: 3 })) add({ code: x.code, name: [x.name, x.spec].filter(Boolean).join(' '), score: 70, source: 'catalogue' });
    }
    let custom = false;
    if (!seen.size) {
      add({ code: customCode(op.part), name: titleCase(op.part) || op.part, score: 60, source: 'custom', custom: true });
      custom = true;
    }
    return { action: op.action, qty: op.qty, candidates: [...seen.values()].slice(0, 4), custom };
  }

  route('POST', '/api/shop/stock/match', async (c) => {
    const u = requireUser(c, ['shop']);
    limit('stockmatch:' + u.id, 200, 3600000);
    const text = str(c.body.text, 200) || '';
    if (!text.trim()) throw new HttpError(400, 'empty_text');
    // The LLM is the primary parser: it handles several parts in one utterance, typos and any Indian
    // language. The regex matcher below stays as the fallback when no key is set or the call fails.
    if (llm.inventoryReady()) {
      try {
        const ops = (await llm.parseInventory(text, KB.PARTS)).map(resolveOp);
        return { text, source: 'llm', ops, action: ops[0].action, qty: ops[0].qty, candidates: ops.flatMap((o) => o.candidates).slice(0, 6) };
      } catch (e) {
        log('warn', 'llm stock parse failed, falling back to regex', { err: String(e.message || e).slice(0, 120) });
      }
    }
    const action = REMOVE_RE.test(text) ? 'remove' : SET_RE.test(text) ? 'set' : ADD_RE.test(text) ? 'add' : 'add';
    const cleaned = words(text.replace(REMOVE_RE, ' ').replace(SET_RE, ' ').replace(ADD_RE, ' '));
    const seen = new Map();
    const add = (x) => { if (!seen.has(x.code)) seen.set(x.code, x); };
    const direct = codeGuess(cleaned) || codeGuess(text);
    // A spoken code ("ci 40 9751") must not lend its digits to the quantity: "add 2" still means 2.
    const withoutCode = direct ? String(text).replace(new RegExp(direct.split('-').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]*'), 'i'), ' ') : String(text);
    if (direct) add({ code: direct, name: nameOf(direct), nameHi: hiOf(direct), score: 100, source: 'code' });
    const kb = kbMatches(cleaned);
    for (const x of kb.slice(0, 4)) add(x);
    // the best part's own names (and aliases) leave the text before the count is read: "Engine oil 15W40 2" is 2, not 15
    const top = kb[0] && KB.PARTS.find((p) => p.id === kb[0].code);
    const qty = qtyFrom(withoutCode, top ? [top.en, top.hi, ...(top.aliases || [])] : []);
    const roman = L.normalize(cleaned); const stemmed = roman.split(' ').map(stem).join(' ');
    for (const x of [...catalogue.search(cleaned, null, { limit: 5 }), ...(roman === cleaned ? [] : catalogue.search(roman, null, { limit: 3 })), ...(stemmed === roman ? [] : catalogue.search(stemmed, null, { limit: 3 }))]) add({ code: x.code, name: [x.name, x.spec].filter(Boolean).join(' '), score: 70, source: 'catalogue' });
    const candidates = [...seen.values()].slice(0, 6);
    return { text, source: 'regex', ops: [{ action, qty, candidates }], action, qty, candidates };
  });

  /** What happened to this part lately: ledger moves and recent orders, so a double count is caught. */
  route('GET', '/api/shop/stock/last', async (c) => {
    const u = requireUser(c, ['shop']);
    const s = await activeStore(c, u);
    const code = str(c.url.searchParams.get('code'), 20);
    need(validCode(code) || CUSTOM_RE.test(code), 'bad_code'); // a not-yet-saved custom part just shows no history
    const led = ((await store.kvGet('ledger:' + s.id)) || []).filter((e) => e.code === code).slice(0, 5)
      .map((e) => ({ at: e.at, reason: e.reason, delta: e.delta, after: e.after, orderId: e.orderId }));
    const orders = (await store.list('orders', 400)).filter((o) =>
      (o.shopId === s.id || (o.offer && o.offer.shopId === s.id)) &&
      linesOf(o).some((l) => l.code === code)).slice(0, 5)
      .map((o) => ({ id: o.id, status: o.status, at: o.createdAt, qty: linesOf(o).filter((l) => l.code === code).reduce((n, l) => n + (Number(l.qty) || 0), 0) }));
    const st = await stockOf(s.id);
    return { current: code in st ? st[code] : null, storeId: s.id, ledger: led, orders };
  });

  // ---------------------------------------------------------------- returns ----
  const refundFor = (o, rec) => {
    const k = cfg(); const lines = linesOf(o); const line = lines.find((l) => l.code === rec.code) || lines[0];
    const per = line.unitPrice != null ? line.unitPrice : (line.total || 0) / line.qty; const items = Math.round(per * rec.qty);
    const whole = lines.length === 1 && rec.qty === line.qty; // the delivery fee comes back only when the whole order goes back
    const gross = FAULT.includes(rec.reason) ? items + (whole ? (o.deliveryFee || 0) : 0) : Math.round(items * (1 - k.restockPct / 100));
    return Math.max(0, Math.min(gross, (o.paidAmount || 0) + (o.pendingAmount || 0) - (o.refunded || 0))); // cash the store recorded is with the store
  };

  route('POST', '/api/orders/:id/return', async (c) => {
    const u = requireUser(c);
    limit('return:' + u.id, 10, 86400000);
    const o = await store.get('orders', c.params.id);
    if (!o || o.customerId !== u.id) throw new HttpError(404, 'not_found');
    if (o.status !== 'delivered') throw new HttpError(409, 'not_delivered');
    if (Date.now() - Date.parse(o.deliveredAt || o.createdAt) > cfg().returnDays * 86400000) throw new HttpError(409, 'return_closed');
    if (o.ret && !['rejected'].includes(o.ret.status)) throw new HttpError(409, 'return_exists');
    const reason = REASONS.includes(c.body.reason) ? c.body.reason : null; need(reason, 'bad_reason');
    const lines = linesOf(o);
    const line = c.body.code ? lines.find((l) => l.code === str(c.body.code, 20)) : lines.length === 1 ? lines[0] : null;
    need(line, 'pick_line'); // a cart with several lines: say which part is going back
    const qty = intIn(c.body.qty || line.qty, 1, line.qty); need(qty, 'bad_quantity');
    const rec = { id: await store.nextId('RET'), orderId: o.id, customerId: u.id, shopId: o.shopId, ownerId: ownerOf(o), code: line.code, part: line.name || o.part, vehicle: o.vehicle || '', qty, reason, note: str(c.body.note, 300), status: 'requested', createdAt: now() };
    rec.refundDue = refundFor(o, rec);
    await store.add('returns', rec);
    await store.update('orders', o.id, { ret: { id: rec.id, status: 'requested', reason, qty, code: rec.code, part: rec.part, refundDue: rec.refundDue } });
    push.notify(ownerOf(o), 'returnReq', { part: rec.part.slice(0, 40) }, '#/shop');
    return [201, rec];
  });

  const mayManage = (u, r) => u.role === 'admin' || (u.role === 'shop' && ownerOf(r) === u.id);
  const setRet = (r, patch) => store.update('orders', r.orderId, { ret: { id: r.id, status: patch.status, reason: r.reason, qty: r.qty, code: r.code, part: r.part, refundDue: r.refundDue, refunded: patch.refunded || r.refunded || 0 } });

  route('GET', '/api/returns', async (c) => {
    const u = requireUser(c);
    const rows = await store.list('returns', 3000);
    const out = rows.filter((r) => u.role === 'admin' || u.role === 'accountant' || r.customerId === u.id || (u.role === 'shop' && ownerOf(r) === u.id)).slice(-100).reverse();
    if (!['admin', 'accountant'].includes(u.role)) return out;
    // staff refund by hand: show the customer's own UPI ID when they saved one
    return Promise.all(out.map(async (r) => { const cu = await userById(r.customerId); return { ...r, customerUpi: (cu && cu.upi) || null }; }));
  });

  route('POST', '/api/returns/:id/decide', async (c) => {
    const u = requireUser(c);
    const r = await store.get('returns', c.params.id);
    if (!r || !mayManage(u, r)) throw new HttpError(404, 'not_found');
    if (r.status !== 'requested') throw new HttpError(409, 'bad_transition');
    const action = c.body.action === 'approve' ? 'approved' : c.body.action === 'reject' ? 'rejected' : null; need(action, 'bad_action');
    const note = str(c.body.note, 200); if (action === 'rejected') need(note, 'note_required');
    const up = await store.update('returns', r.id, { status: action, decisionNote: note, decidedAt: now(), decidedBy: u.id });
    await setRet(up, up);
    push.notify(r.customerId, action === 'approved' ? 'returnApproved' : 'returnRejected', { part: r.part.slice(0, 40), note: note || '' }, '#/orders');
    return up;
  });

  route('POST', '/api/returns/:id/received', async (c) => {
    const u = requireUser(c);
    const r = await store.get('returns', c.params.id);
    if (!r || !mayManage(u, r)) throw new HttpError(404, 'not_found');
    if (r.status !== 'approved') throw new HttpError(409, 'bad_transition');
    // two steps: the part is physically back (this), then the store says whether it can be sold again (/condition).
    // A caller that already knows the condition may send it here as before.
    const decided = typeof c.body.resellable === 'boolean';
    const resellable = decided ? c.body.resellable : null;
    if (resellable && r.code) await addBack(r.shopId, r.code, r.qty, { reason: 'return', orderId: r.orderId, by: u.id });
    const up = await store.update('returns', r.id, { status: 'received', resellable, receivedAt: now(), receivedBy: u.id });
    await setRet(up, up);
    return up;
  });

  route('POST', '/api/returns/:id/condition', async (c) => {
    const u = requireUser(c);
    const r = await store.get('returns', c.params.id);
    if (!r || !mayManage(u, r)) throw new HttpError(404, 'not_found');
    if (!['received', 'refunded'].includes(r.status) || typeof r.resellable === 'boolean') throw new HttpError(409, 'bad_transition');
    need(typeof c.body.resellable === 'boolean', 'bad_condition');
    if (c.body.resellable && r.code) await addBack(r.shopId, r.code, r.qty, { reason: 'return', orderId: r.orderId, by: u.id });
    return store.update('returns', r.id, { resellable: c.body.resellable, conditionAt: now(), conditionBy: u.id });
  });

  route('POST', '/api/returns/:id/refund', async (c) => {
    const u = requireUser(c, ['admin', 'accountant']);
    const r = await store.get('returns', c.params.id);
    if (!r) throw new HttpError(404, 'not_found');
    if (r.status !== 'received') throw new HttpError(409, 'bad_transition');
    const o = await store.get('orders', r.orderId);
    const amount = refundFor(o, r);
    let reference = str(c.body.reference, 60);
    // plan first, move money second: work out what Razorpay can return and what must be refunded by hand
    const pays = (await store.list('payments', 5000)).filter((p) => p.contextType === 'order' && p.contextId === o.id && p.status === 'captured' && p.method === 'razorpay' && p.razorpayPaymentId);
    const plan = []; let left = amount;
    for (const p of pays) { if (left <= 0) break; const part = Math.min(left, p.amount); plan.push({ p, part }); left -= part; }
    if (left > 0) need(reference, 'reference_required_for_manual_refund'); // cash, direct UPI and lender-paid money is refunded by hand
    // a short lock stops two clicks refunding at once; finished Razorpay parts are saved one by one so a retry never refunds them again
    if (!(await store.claim('refund:' + r.id, 120))) throw new HttpError(409, 'refund_in_progress');
    // the lock is held until the refund is saved, and the state is read again inside it: a second tap cannot refund twice
    try {
      const cur = await store.get('returns', r.id);
      if (cur.status !== 'received') throw new HttpError(409, 'bad_transition');
      const done = [...(cur.refundParts || [])];
      for (const { p, part } of plan) {
        if (done.some((d) => d.paymentId === p.id)) continue;
        let rf;
        try { rf = await pay.refund(p.razorpayPaymentId, part, { returnId: r.id }); }
        catch (e) {
          log('warn', 'refund failed', { err: e.message, returnId: r.id });
          await store.update('returns', r.id, { refundParts: done, refundError: 'Razorpay refused part of the refund. Try again, or refund by hand.', refundErrorAt: now() });
          throw Object.assign(new HttpError(502, 'refund_failed'), { extra: { refunded: done.reduce((a, d) => a + d.amount, 0) } });
        }
        done.push({ paymentId: p.id, amount: part, ref: rf.id, at: now() });
        await store.update('returns', r.id, { refundParts: done });
      }
      const method = amount <= 0 ? 'none' : done.length && left <= 0 ? 'razorpay' : done.length ? 'razorpay+manual' : 'manual';
      const up = await store.update('returns', r.id, { status: 'refunded', refundAmount: amount, refundMethod: method, refundParts: done, refundError: null, refundReference: reference, refundedAt: now(), refundedBy: u.id });
      const fresh = await store.get('orders', o.id);
      await store.update('orders', o.id, { refunded: (fresh.refunded || 0) + amount, ret: { id: r.id, status: 'refunded', reason: r.reason, qty: r.qty, code: r.code, part: r.part, refundDue: r.refundDue, refunded: amount } });
      push.notify(r.customerId, 'refunded', { amount: amount.toLocaleString('en-IN') }, '#/orders');
      return up;
    } finally { await store.kvDel('refund:' + r.id); }
  });

  route('GET', '/api/admin/returns/report', async (c) => {
    requireUser(c, ['admin', 'accountant']);
    const [rets, orders] = await Promise.all([store.list('returns', 5000), store.list('orders', 5000)]);
    const delivered = orders.filter((o) => o.status === 'delivered').length;
    const byReason = {}; const byCode = {};
    rets.forEach((r) => { byReason[r.reason] = (byReason[r.reason] || 0) + 1; if (r.reason === 'wrong_fit' && r.code) { const x = byCode[r.code] || (byCode[r.code] = { code: r.code, part: r.part, count: 0, vehicles: {} }); x.count++; if (r.vehicle) x.vehicles[r.vehicle] = (x.vehicles[r.vehicle] || 0) + 1; } });
    return { returns: rets.length, delivered, returnRate: delivered ? Math.round((rets.length / delivered) * 1000) / 10 : 0, refunded: rets.reduce((a, r) => a + (r.refundAmount || 0), 0), byReason,
      wrongFit: Object.values(byCode).sort((a, b) => b.count - a.count).slice(0, 15) };
  });

  // --------------------------------------------------------------- invoices ----
  // A sale document is written into the order when it is delivered: the number, the seller, the buyer and the place
  // of supply, so it never changes later (or when a person's data is erased).
  // A delivered order gets its sale document once, numbered in its seller's own consecutive series for the
  // financial year. The warehouse sells as Gaadi Mitra (a GST tax invoice, series GM/…). A partner store sells in its
  // own name: with a GSTIN it issues its own tax invoice (series INV-<store>/…); without one, a plain bill of sale
  // with no GST on it (series BILL-<store>/…), since an unregistered seller cannot charge GST.
  async function issueInvoice(o0) {
    let o = o0;
    if (o.invoice && o.invoice.seller) return o;
    const owner = await userById(ownerOf(o));
    if (!owner || o.status !== 'delivered') return o;
    const e = process.env;
    const wh = !!owner.isWarehouse;
    const branch = await storeById(o.shopId);
    const sellerGstin = wh ? ((branch && branch.gstin) || e.SELLER_GSTIN || null) : ((branch && branch.gstin) || owner.gstin || null);
    const kind = wh || sellerGstin ? 'tax' : 'bill';
    if (!o.invoice) {
      const fy = fyOf(o.deliveredAt || now());
      if (await store.claim('invoice:' + o.id, 20 * 365 * 86400)) {
        // GST invoice numbers must be consecutive within a financial year: a counter of its own, not the shared id counter
        const series = wh ? 'GM' : `${kind === 'tax' ? 'INV' : 'BILL'}-${String(owner.id).replace(/^U-?/, '')}`;
        const key = wh ? 'invseq:' + fy : `invseq:${owner.id}:${kind}:${fy}`;
        const seq = await withLock('invoice-seq', async () => { const n = ((await store.kvGet(key)) || 0) + 1; await store.kvSet(key, n); return n; });
        o = await store.update('orders', o.id, { invoice: { no: `${series}/${fy}/${String(seq).padStart(5, '0')}`, date: o.deliveredAt || now(), kind } });
      } else o = await store.get('orders', o.id);
    }
    if (o.invoice.seller) return o;
    const buyer = await userById(o.customerId);
    const from = gst.sellerState({ gstin: sellerGstin, state: (branch && branch.state) || owner.state });
    const buyerGstin = buyer && buyer.gstin && gst.GSTIN.test(buyer.gstin) ? buyer.gstin : null;
    const pos = gst.placeOfSupply({ buyerGstin, deliveryState: o.state });
    const seller = wh
      ? { name: e.SELLER_NAME || owner.name, address: (branch && !branch.main && branch.address) || e.SELLER_ADDRESS || 'Raipur, Chhattisgarh', store: branch && !branch.main ? branch.name : null, gstin: sellerGstin, state: from }
      : { name: branch ? branch.name : owner.name, address: (branch && branch.address) || owner.address || (branch && branch.city) || owner.city || '', store: null, gstin: sellerGstin, state: from };
    return store.update('orders', o.id, { invoice: { ...o.invoice, kind: o.invoice.kind || kind, seller, buyer: { name: buyer ? buyer.name : '', gstin: buyerGstin }, placeOfSupply: pos, interstate: from !== pos } });
  }

  // Every label in Hindi and English (the item names stay as billed). The English text is kept whole, so it reads
  // the same for a GST officer, and the Hindi sits before it.
  const bi = (hi, en) => `<span lang="hi">${hi}</span> / ${en}`;
  route('GET', '/api/orders/:id/invoice', async (c) => {
    const u = requireUser(c);
    let o = await store.get('orders', c.params.id);
    if (!o) throw new HttpError(404, 'not_found');
    const staff = ['admin', 'accountant'].includes(u.role);
    if (!staff && o.customerId !== u.id && ownerOf(o) !== u.id) throw new HttpError(403, 'forbidden');
    if (o.status !== 'delivered' || !o.shopId) throw new HttpError(409, 'not_delivered');
    o = await issueInvoice(o); // older deliveries get theirs on first view
    if (!o.invoice || !o.invoice.seller) throw new HttpError(409, 'not_delivered');
    const inv = o.invoice; const S = inv.seller; const B = inv.buyer; const inter = inv.interstate;
    const date = esc(new Date(inv.date).toLocaleDateString('en-IN'));
    const sold = `<h2>${bi('विक्रेता', 'Sold by')}</h2><p><b>${esc(S.name)}</b>${S.address ? '<br>' + esc(S.address) : ''}${S.store ? '<br>' + bi('दुकान', 'Store') + ': ' + esc(S.store) : ''}`;
    const billedTo = `<h2>${bi('ख़रीदार', 'Billed to')}</h2><p><b>${esc(B.name)}</b><br>`;
    const paidLine = `${bi('भुगतान', 'Amount paid')}: ${inr(o.paidAmount || 0)}${o.refunded ? ' · ' + bi('लौटाया', 'Refunded') + ': ' + inr(o.refunded) : ''}.`;
    const tail = `<button type="button" data-print class="noprint">${bi('प्रिंट करें या PDF में सेव करें', 'Print or save as PDF')}</button></main><script src="/invoice.js"></script></body></html>`;
    if (inv.kind === 'bill') {
      // an unregistered store: a plain bill of sale, no tax columns and no GST charged
      const rows = linesOf(o).map((l) => ({ l, amount: l.total != null ? l.total : (l.unitPrice || 0) * l.qty }));
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bill ${esc(inv.no)}</title><link rel="stylesheet" href="/invoice.css"></head><body><main class="inv">
<header><div><h1>${bi('बिल', 'Bill')}</h1><p class="muted">${bi('बिक्री का बिल', 'Bill of sale')}</p></div><div class="r"><b>${esc(inv.no)}</b><br>${date}</div></header>
<section class="two"><div>${sold}<br>${bi('GST में पंजीकृत नहीं', 'Not registered for GST')}</p></div>
<div>${billedTo}${bi('ऑर्डर', 'Order')} ${esc(o.id)}</p></div></section>
<table><thead><tr><th>${bi('सामान', 'Item')}</th><th class="r">${bi('मात्रा', 'Qty')}</th><th class="r">${bi('रकम', 'Amount')}</th></tr></thead><tbody>
${rows.map((r) => `<tr><td>${esc(r.l.name)}${r.l.catalogueCode ? '<br><span class="muted">' + esc(r.l.catalogueCode) + '</span>' : ''}</td><td class="r">${r.l.qty}</td><td class="r">${inr(r.amount)}</td></tr>`).join('')}
${o.deliveryFee ? `<tr><td>${bi('डिलीवरी शुल्क', 'Delivery charge')}</td><td class="r">1</td><td class="r">${inr(o.deliveryFee)}</td></tr>` : ''}
</tbody><tfoot><tr><td colspan="2" class="r"><b>${bi('कुल', 'Total')}</b></td><td class="r"><b>${inr(o.total)}</b></td></tr></tfoot></table>
<p class="muted">${bi('विक्रेता GST में पंजीकृत नहीं है, इसलिए इस बिल पर GST नहीं लिया गया।', 'The seller is not registered for GST, so no GST is charged on this bill.')} ${paidLine}</p>
${tail}`;
      return { __raw: html, __type: 'text/html; charset=utf-8' };
    }
    const rows = linesOf(o).map((l) => {
      const rate = l.gstRate != null ? l.gstRate : 0.18;
      const items = l.total != null ? l.total : (l.unitPrice || 0) * l.qty;
      const taxable = l.netPrice != null ? l.netPrice * l.qty : Math.round(items / (1 + rate));
      return { l, rate, items, taxable, ...gst.split(items - taxable, inter) };
    });
    const rates = [...new Set(rows.map((r) => r.rate))]; const rate = rates.length === 1 ? rates[0] : 0.18;
    const pct = (r) => Math.round(r * 10000) / 100;
    const head = (name) => `${name}${rates.length === 1 ? ' ' + pct(inter ? rate : rate / 2) + '%' : ''}`;
    const fee = o.deliveryFee ? (() => { const t = Math.round((o.deliveryFee - o.deliveryFee / 1.18) * 100) / 100; return { taxable: o.deliveryFee - t, ...gst.split(t, inter) }; })() : null;
    const taxCells = (r) => (inter ? `<td class="r">${inr(r.igst)}</td>` : `<td class="r">${inr(r.cgst)}</td><td class="r">${inr(r.sgst)}</td>`);
    const total = o.total;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ${esc(inv.no)}</title><link rel="stylesheet" href="/invoice.css"></head><body><main class="inv">
<header><div><h1>${bi('कर बीजक', 'Tax invoice')}</h1><p class="muted">${bi('प्राप्तकर्ता के लिए मूल प्रति', 'Original for recipient')}</p></div><div class="r"><b>${esc(inv.no)}</b><br>${date}</div></header>
<section class="two"><div>${sold}<br>GSTIN: ${S.gstin ? esc(S.gstin) : bi('नहीं दिया', 'not set')}<br>${bi('राज्य', 'State')}: ${esc(gst.label(S.state))}</p></div>
<div>${billedTo}${B.gstin ? 'GSTIN: ' + esc(B.gstin) : bi('अपंजीकृत ख़रीदार', 'Unregistered buyer')}<br>${bi('आपूर्ति का स्थान', 'Place of supply')}: ${esc(gst.label(inv.placeOfSupply))}<br>${bi('ऑर्डर', 'Order')} ${esc(o.id)}</p></div></section>
<table><thead><tr><th>${bi('सामान', 'Item')}</th><th>HSN</th><th class="r">${bi('मात्रा', 'Qty')}</th><th class="r">${bi('कर योग्य मूल्य', 'Taxable value')}</th>${inter ? `<th class="r">${head('IGST')}</th>` : `<th class="r">${head('CGST')}</th><th class="r">${head('SGST')}</th>`}<th class="r">${bi('रकम', 'Amount')}</th></tr></thead><tbody>
${rows.map((r) => `<tr><td>${esc(r.l.name)}${r.l.catalogueCode ? '<br><span class="muted">' + esc(r.l.catalogueCode) + '</span>' : ''}${rates.length > 1 ? '<br><span class="muted">GST ' + pct(r.rate) + '%</span>' : ''}</td><td>${esc(r.l.hsn || '')}</td><td class="r">${r.l.qty}</td><td class="r">${inr(r.taxable)}</td>${taxCells(r)}<td class="r">${inr(r.items)}</td></tr>`).join('')}
${fee ? `<tr><td>${bi('डिलीवरी शुल्क (18% GST सहित)', 'Delivery charge (incl. GST 18%)')}</td><td></td><td class="r">1</td><td class="r">${inr(fee.taxable)}</td>${taxCells(fee)}<td class="r">${inr(o.deliveryFee)}</td></tr>` : ''}
</tbody><tfoot><tr><td colspan="${inter ? 5 : 6}" class="r"><b>${bi('कुल', 'Total')}</b></td><td class="r"><b>${inr(total)}</b></td></tr></tfoot></table>
${rows.filter((r) => r.l.listPrice).map((r) => `<p class="muted">${esc(r.l.name)}: ${bi(`सूची मूल्य ${inr(r.l.listPrice)} प्रति नग, ${r.l.discountPct || 0}% छूट घटाकर, GST अलग`, `list price ${inr(r.l.listPrice)} per piece, less ${r.l.discountPct || 0}% discount, plus GST.`)}</p>`).join('')}
<p class="muted">${inter ? bi('अंतर-राज्य आपूर्ति: IGST लगा।', 'Inter-state supply: IGST charged.') : bi('राज्य के भीतर आपूर्ति: CGST और SGST लगा।', 'Intra-state supply: CGST and SGST charged.')} ${paidLine} ${bi('यह कंप्यूटर से बना बीजक है।', 'This is a computer-generated invoice.')}</p>
${tail}`;
    return { __raw: html, __type: 'text/html; charset=utf-8' };
  });

  return { inStock, reserve, reserveCart, addBack, stockOf, deliveryFeeFor, cfg, nameOf, linesOf, issueInvoice };
};
module.exports.cfg = cfg;
module.exports.deliveryFeeFor = deliveryFeeFor;
module.exports.linesOf = linesOf;
