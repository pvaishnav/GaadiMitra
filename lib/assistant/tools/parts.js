'use strict';
/*
 * Parts: what can be ordered for this vehicle, and whether an order is valid before it is shown for confirmation.
 * Two kinds: stocked parts (lib/kb.js PARTS without a catalogue family: fixed warehouse price, light commercial vehicles)
 * and catalogue parts (lib/catalogue.js: fitment per model, list price − discount + GST, or quoted by stores).
 * The orders API checks stock, price and the minimum order but not fit, so fit is checked here.
 */
const KB = require('../../kb');
const engine = require('../../engine');
const catalogue = require('../../catalogue');
const ops = require('../../ops');
const L = require('../../../public/shared/lang.js');
const { T, vehicleKind } = require('./common');

const titleCase = (s) => String(s || '').toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const BS_OF = (s) => { const m = String(s || '').match(/\bbs[\s-]?(vi|iv|iii|[3-6])\b/i); return m ? ({ vi: '6', iv: '4', iii: '3' }[m[1].toLowerCase()] || m[1]) : null; };
const FUEL_OF = (t) => { const x = String(t || ''); const d = /\b(?:diesel|dicor|crdi|crde)\b/i.test(x); const sp = /\b(?:petrol|cng|lpg|gasoline)\b/i.test(x); return d && !sp ? 'diesel' : sp && !d ? 'spark' : null; };

/** The variant said decides between look-alike parts: a BS6 vehicle gets BS6 parts first and never BS4-only ones; no diesel part for CNG. */
function variantFirst(list, vehicle) {
  const bs = BS_OF(vehicle); const fuel = FUEL_OF(vehicle);
  const bsOf = (p) => BS_OF(`${p.name} ${p.spec || ''}`.replace(/bs[\s-]?(\d)/gi, 'bs$1'));
  const fit = list.filter((p) => !fuel || !FUEL_OF(`${p.name} ${p.spec || ''}`) || FUEL_OF(`${p.name} ${p.spec || ''}`) === fuel);
  if (!bs) return fit;
  return fit.filter((p) => !bsOf(p) || bsOf(p) === bs).sort((a, b) => (bsOf(b) === bs) - (bsOf(a) === bs));
}

/** How a catalogue part fits a vehicle, from its own text. */
function fitFor(item, vid) {
  const f = catalogue.FIT[vid]; if (!f) return null;
  const text = `${item.name} ${item.spec || ''} ${item.fitsText || ''}`.toUpperCase().replace(/\s+/g, ' ');
  return f.exact.test(text) ? 'exact' : f.related && f.related.test(text) ? 'related' : null;
}

const stockedRow = (p) => ({ code: p.id, name: p.en, name_hi: p.hi, stocked: true, price_inr: p.price, price_note: 'fixed warehouse price incl. GST' });
const catalogueRow = (p) => ({ code: p.code, name: titleCase(p.name), spec: T(p.spec, 80) || undefined, fit: p.fit || null,
  price_inr: p.price ? p.price.total : null, list_price_inr: p.price ? p.price.list : undefined, price_note: p.price ? `list − ${p.price.discountPct}% + ${Math.round(p.price.gstRate * 100)}% GST` : 'stores quote this part' });

/** Citation for a part. */
const partSource = (row, item) => (row.stocked
  ? { id: `part:${row.code}`, kind: 'part', title: `${row.name} — warehouse stock`, note: `Fixed price ₹${row.price_inr}` }
  : { id: `part:${row.code}`, kind: 'part', title: `${row.name}${row.spec ? ' ' + row.spec : ''} (${row.code})`,
    note: `CI catalogue${item && item.page ? ` p.${item.page}` : ''}${row.price_inr ? `; price list Oct 2026: ₹${row.price_inr} incl. GST` : '; price on request'}` });

/** search_parts: stocked parts (light commercial vehicles) and catalogue parts that fit, best first. */
function searchParts(query, vehicleText) {
  const q = T(query, 80); const veh = vehicleKind(vehicleText, q);
  if (veh.kind === 'small') return { parts: [], vehicle: null, note: 'Two-wheelers and cars: the app has no parts for them. Suggest a nearby garage or shop.' };
  if (veh.kind !== 'cv') return { parts: [], vehicle: null, note: 'The vehicle is not known or not in the catalogue. Ask which vehicle (make and model) first.' };
  const stocked = veh.cls === 'light' ? engine.matchParts(L.stripVehicle(L.normalize(q), L.detectVehicle(veh.name))).matches.map(stockedRow) : [];
  const seen = new Set(); const items = [];
  for (const p of [...catalogue.search(q, veh.id, { limit: 10 }), ...catalogue.forPartName(q, veh.id, { limit: 10 })]) {
    if (seen.has(p.code) || !(p.fit === 'exact' || p.fit === 'related')) continue;
    seen.add(p.code); items.push(p);
  }
  const cat = variantFirst(items, vehicleText).slice(0, 8);
  const rows = [...stocked, ...cat.map(catalogueRow)].slice(0, 8);
  const byCode = new Map(cat.map((p) => [p.code, p]));
  return {
    vehicle: { name: veh.name, said: T(vehicleText, 60) || undefined },
    parts: rows,
    sources: rows.map((r) => partSource(r, byCode.get(r.code))),
    note: rows.length ? undefined : 'Nothing in stock or in the catalogue matched. Try another name for the part (e.g. "brake shoe" for "liner"), or say a store can quote it.',
  };
}

/**
 * A part code, checked against what can really be ordered for this vehicle.
 * @returns {{ part: { code, kind: 'part'|'catalogue', name, price, spec?, fit? } } | { error }}
 */
function checkPart(code, veh) {
  const c = T(code, 30);
  const p = c ? KB.PARTS.find((x) => x.id === c) : null;
  const k = c && !p ? catalogue.get(c) : null;
  if (!p && !k) return { error: `unknown part code "${c}": use a code from search_parts` };
  if (veh.kind === 'small') return { error: 'no part in the app fits a two-wheeler or a car' };
  if (veh.kind !== 'cv') return { error: 'the vehicle is not known: ask which vehicle before ordering' };
  if (p && !p.cat) {
    if (veh.cls !== 'light') return { error: `the fixed-price ${p.en} is for light pickups, not a ${veh.name}: use a catalogue part that fits (search_parts)` };
    return { part: { code: p.id, kind: 'part', name: p.en, name_hi: p.hi, price: p.price } };
  }
  const item = p ? catalogue.familyTop(p.cat, veh.id) : k;
  const fit = item ? fitFor(item, veh.id) : null;
  if (!fit) return { error: `${item ? titleCase(item.name) : c} does not fit the ${veh.name}: use a part with fit "exact" or "related"` };
  return { part: { code: item.code, kind: 'catalogue', name: titleCase(item.name), spec: T(item.spec, 60) || undefined, price: item.price ? item.price.total : null, fit } };
}

const DELIVERY = ['today', 'tomorrow', 'dayafter'];

/**
 * A parts order the assistant wants to place, checked like the orders API will check it (and for fit).
 * @returns {{ ok: boolean, error?, detail?, lines, itemsTotal, deliveryFee, total, quote, delivery, vehicle }}
 */
function validateOrder(args, ctx) {
  const a = args || {};
  const vehicle = T(a.vehicle, 60) || T(ctx.vehicle, 60);
  const veh = vehicleKind(vehicle);
  const base = { ok: false, lines: [], vehicle, delivery: DELIVERY.includes(a.delivery) ? a.delivery : 'tomorrow' };
  if (ctx.state !== KB.ORDER_STATE) return { ...base, error: 'not_serviceable', detail: `Parts are delivered only in ${KB.ORDER_STATE} for now (their state: ${ctx.state || 'not known'}). Suggest a nearby shop (find_nearby_help) instead.` };
  if (!(ctx.loc || (ctx.user && ctx.user.loc))) return { ...base, error: 'no_delivery_location', detail: 'No delivery location: ask the person to allow location in the app (or share it) and try again.' };
  const items = Array.isArray(a.items) ? a.items.slice(0, 10) : [];
  if (!items.length) return { ...base, error: 'no_items', detail: 'Name at least one part code from search_parts.' };
  const lines = [];
  for (const it of items) {
    const r = checkPart(it && it.code, veh);
    if (r.error) return { ...base, error: 'bad_part', detail: r.error };
    const qty = Math.max(1, Math.min(10, Math.round(Number(it.qty)) || 1));
    const same = lines.find((l) => l.code === r.part.code);
    if (same) { same.qty = Math.min(10, same.qty + qty); same.total = same.unitPrice != null ? same.unitPrice * same.qty : null; continue; }
    lines.push({ code: r.part.code, kind: r.part.kind, name: r.part.name, name_hi: r.part.name_hi, spec: r.part.spec, fit: r.part.fit, qty, unitPrice: r.part.price, total: r.part.price != null ? r.part.price * qty : null });
  }
  const unpriced = lines.filter((l) => l.unitPrice == null);
  if (unpriced.length && lines.length > 1) return { ...base, lines, error: 'order_separately', detail: `${unpriced.map((l) => l.name).join(', ')} has no fixed price: stores quote it, so it must be ordered on its own.` };
  if (unpriced.length) return { ...base, ok: true, lines, quote: true, itemsTotal: null, deliveryFee: null, total: null };
  const k = ops.cfg();
  const itemsTotal = lines.reduce((s, l) => s + l.total, 0);
  if (itemsTotal < k.minOrder) return { ...base, lines, itemsTotal, error: 'below_minimum', detail: `₹${itemsTotal} is under the ₹${k.minOrder} minimum order: add a part, raise the quantity if they need more, or suggest a local shop.` };
  const deliveryFee = ops.deliveryFeeFor(itemsTotal);
  return { ...base, ok: true, lines, quote: false, itemsTotal, deliveryFee, total: itemsTotal + deliveryFee };
}

/** The price of a part named in a diagnosis, when the app has it for this vehicle (the card shows one price, ours). */
function priceForName(name, vehicleText) {
  const veh = vehicleKind(vehicleText);
  if (veh.kind !== 'cv') return null;
  if (veh.cls === 'light') { const s = engine.matchParts(L.normalize(T(name, 80))).matches[0]; if (s) return { code: s.id, price: s.price, from: 'stock' }; }
  const m = variantFirst(catalogue.forPartName(T(name, 80), veh.id, { limit: 10 }), vehicleText).find((x) => x.fit === 'exact' && x.price && x.price.total);
  return m ? { code: m.code, price: m.price.total, from: 'list' } : null;
}

module.exports = { searchParts, checkPart, validateOrder, priceForName, variantFirst, partSource, DELIVERY };
