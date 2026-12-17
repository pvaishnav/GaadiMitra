'use strict';
/*
 * Catalogue rules for vehicle parts: part numbers and cross-references, structured attributes per kind of part,
 * finer fitment (variant, fuel, engine, position), the compliance details Indian law asks of goods sold online, and the
 * search helpers (part-number normalisation, Hindi/Hinglish synonyms, typo tolerance, suggestions).
 * Legal points are the common case; have your lawyer/CA confirm them for your goods (see docs/MARKETPLACE.md).
 */

/** "CI-28 5415", "ci285415" and "CI 28-5415" are one part number. */
const normPart = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// What the part is relative to the vehicle maker. "Genuine" (the vehicle maker's own) and "OEM" (made by the maker's
// supplier, in its own box) are claims about a brand: a seller making them attests an authorisation that admins check.
const PART_TYPES = ['genuine', 'oem', 'aftermarket', 'universal'];
const FUELS = ['petrol', 'diesel', 'cng', 'lpg', 'electric', 'hybrid'];
const POSITIONS = ['front', 'rear', 'left', 'right', 'upper', 'lower', 'inner', 'outer'];
const CONDITIONS = ['new', 'refurbished', 'used'];

/*
 * Structured attributes per subcategory: the facts buyers filter on. type: enum (fixed values), num (with unit), text.
 * `key` attributes are required before a listing can be sent for review.
 */
const ATTRS = {
  tyres: [
    { id: 'width', en: 'Width (mm)', type: 'num', min: 60, max: 400, key: true },
    { id: 'aspect', en: 'Aspect ratio', type: 'num', min: 25, max: 100, key: true },
    { id: 'rim', en: 'Rim (inch)', type: 'num', min: 8, max: 24, key: true },
    { id: 'construction', en: 'Construction', type: 'enum', values: ['radial', 'bias'] },
    { id: 'tube', en: 'Tube', type: 'enum', values: ['tubeless', 'tube-type'], key: true },
    { id: 'loadIndex', en: 'Load index', type: 'num', min: 20, max: 160 },
    { id: 'speed', en: 'Speed rating', type: 'enum', values: ['J', 'K', 'L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'H', 'V', 'W', 'Y'] },
  ],
  tubes: [{ id: 'rim', en: 'Rim (inch)', type: 'num', min: 8, max: 24, key: true }, { id: 'valve', en: 'Valve', type: 'text' }],
  alloys: [{ id: 'rim', en: 'Rim (inch)', type: 'num', min: 10, max: 24, key: true }, { id: 'pcd', en: 'PCD (e.g. 4x100)', type: 'text', key: true }, { id: 'offset', en: 'Offset (ET)', type: 'num', min: -50, max: 80 }],
  batteries: [
    { id: 'capacityAh', en: 'Capacity (Ah)', type: 'num', min: 2, max: 250, key: true },
    { id: 'voltage', en: 'Voltage', type: 'enum', values: ['6', '12', '24', '48', '72'], key: true },
    { id: 'chemistry', en: 'Type', type: 'enum', values: ['lead-acid', 'smf', 'efb', 'agm', 'lithium-ion'], key: true },
    { id: 'terminal', en: 'Terminal layout', type: 'enum', values: ['left-positive', 'right-positive'] },
    { id: 'cca', en: 'Cold cranking amps', type: 'num', min: 0, max: 1500 },
  ],
  'engine-oil': [
    { id: 'viscosity', en: 'Viscosity (e.g. 10W-30)', type: 'text', key: true, pattern: '^\\d{1,2}W-\\d{2}$|^SAE ?\\d{2}$' },
    { id: 'base', en: 'Base', type: 'enum', values: ['mineral', 'semi-synthetic', 'synthetic'] },
    { id: 'spec', en: 'Spec (API/JASO/ACEA)', type: 'text' },
    { id: 'volumeL', en: 'Volume (litre)', type: 'num', min: 0.1, max: 210, key: true },
  ],
  coolant: [{ id: 'volumeL', en: 'Volume (litre)', type: 'num', min: 0.1, max: 210, key: true }, { id: 'premix', en: 'Ready to use', type: 'enum', values: ['yes', 'concentrate'] }],
  'brake-fluid': [{ id: 'dot', en: 'DOT grade', type: 'enum', values: ['DOT3', 'DOT4', 'DOT5.1'], key: true }, { id: 'volumeL', en: 'Volume (litre)', type: 'num', min: 0.05, max: 20, key: true }],
  lights: [
    { id: 'bulb', en: 'Bulb type', type: 'enum', values: ['H1', 'H3', 'H4', 'H7', 'H11', 'HB3', 'HB4', 'T10', 'P21W', 'other'], key: true },
    { id: 'tech', en: 'Technology', type: 'enum', values: ['halogen', 'led', 'hid'] },
    { id: 'watts', en: 'Power (W)', type: 'num', min: 1, max: 200 },
  ],
  pads: [{ id: 'axle', en: 'Axle', type: 'enum', values: ['front', 'rear'], key: true }, { id: 'material', en: 'Material', type: 'enum', values: ['organic', 'semi-metallic', 'ceramic'] }],
  discs: [{ id: 'axle', en: 'Axle', type: 'enum', values: ['front', 'rear'], key: true }, { id: 'diameterMm', en: 'Diameter (mm)', type: 'num', min: 150, max: 450 }],
  shocks: [{ id: 'axle', en: 'Axle', type: 'enum', values: ['front', 'rear'], key: true }, { id: 'kind', en: 'Type', type: 'enum', values: ['gas', 'oil'] }],
  clutch: [{ id: 'diameterMm', en: 'Plate diameter (mm)', type: 'num', min: 100, max: 450 }, { id: 'kit', en: 'Kit', type: 'enum', values: ['plate', 'plate+pressure', '3-piece'] }],
  filters: [{ id: 'filterType', en: 'Filter', type: 'enum', values: ['oil', 'air', 'fuel', 'cabin'], key: true }],
  ignition: [{ id: 'plugType', en: 'Plug type', type: 'enum', values: ['copper', 'platinum', 'iridium'] }, { id: 'thread', en: 'Thread (mm)', type: 'num', min: 8, max: 18 }],
  chain: [{ id: 'pitch', en: 'Chain (e.g. 428)', type: 'text', key: true }, { id: 'links', en: 'Links', type: 'num', min: 50, max: 200 }],
  helmets: [{ id: 'size', en: 'Size', type: 'enum', values: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], key: true }, { id: 'style', en: 'Style', type: 'enum', values: ['full-face', 'open-face', 'modular', 'half'] }],
  'seat-covers': [{ id: 'material', en: 'Material', type: 'enum', values: ['pu-leather', 'fabric', 'leatherette', 'other'] }, { id: 'seats', en: 'Seats covered', type: 'num', min: 1, max: 10 }],
};
const attrsOf = (sub) => ATTRS[sub] || [];

/** Cleans the attributes a seller entered against the subcategory's schema; `strict` requires every key attribute. */
function cleanAttrs(sub, raw, strict) {
  const out = {}; const missing = []; const bad = [];
  for (const a of attrsOf(sub)) {
    const v = raw && raw[a.id];
    if (v === undefined || v === null || v === '') { if (a.key) missing.push(a.id); continue; }
    if (a.type === 'num') { const n = Number(v); if (!Number.isFinite(n) || n < a.min || n > a.max) bad.push(a.id); else out[a.id] = Math.round(n * 100) / 100; }
    else if (a.type === 'enum') { const s = String(v).trim(); const hit = a.values.find((x) => x.toLowerCase() === s.toLowerCase()); if (!hit) bad.push(a.id); else out[a.id] = hit; }
    else { const s = String(v).trim().slice(0, 40); if (a.pattern && !new RegExp(a.pattern, 'i').test(s)) bad.push(a.id); else out[a.id] = s; }
  }
  return { attrs: out, missing: strict ? missing : [], bad };
}
/** Tyre size as people write it: 155/80 R13. */
const tyreSize = (a) => (a && a.width && a.aspect && a.rim ? `${a.width}/${a.aspect} R${a.rim}` : null);

/*
 * Compliance by law, for listings on an e-commerce platform:
 *  - Legal Metrology (Packaged Commodities) Rules, 2011, rule 6(10): for packaged goods the listing shows the name and
 *    address of the manufacturer (or packer / importer), the generic name, net quantity, month and year of manufacture
 *    (or import), MRP, consumer-care contact and country of origin.
 *  - BIS Quality Control Orders: some goods may be sold only with a BIS licence (ISI mark). The categories below are
 *    the common automotive ones (tyres and tubes, two-wheeler helmets, automotive safety glass); keep the list current.
 *  - Dangerous goods: lead-acid and lithium batteries, aerosols and flammable fluids cannot fly; they ship by surface.
 */
const BIS_REQUIRED = { tyres: 'IS 15633 (car) / IS 15627 (two-wheeler) / IS 15636 (truck & bus)', tubes: 'IS 13098', helmets: 'IS 4151', glass: 'IS 2553 (Part 2)' }; // the 'glass' subcategory is glass only (wipers have their own)
const HAZMAT = ['none', 'battery-lead-acid', 'battery-lithium', 'flammable-liquid', 'aerosol', 'corrosive'];
// the least a subcategory is: a seller may mark something more dangerous, never less
const DEFAULT_HAZMAT = { batteries: 'battery-lead-acid', // a lithium-ion battery (attrs.chemistry) is raised to battery-lithium in index.js
  'brake-fluid': 'flammable-liquid', 'engine-oil': 'flammable-liquid', coolant: 'none', cleaning: 'none' };
// BIS licence numbers: CM/L-xxxxxxx (product certification) or R-xxxxxxxx (CRS). Format only: admins check the portal.
// the marks that make sense for a kind of part (others fall back to its floor)
const ALLOWED_HAZMAT = { batteries: ['battery-lead-acid', 'battery-lithium'], 'brake-fluid': ['flammable-liquid', 'corrosive'], 'engine-oil': ['flammable-liquid'] };
const CIN_OR_IS = /^CM\/L-\d{7,10}$|^R-\d{7,10}$/i;

/** "3.5 L", "3.5L", "500ml", "1 kg" -> { qty, unit } in litres or kilograms; null for counted goods ("1 N", "1 set"). */
function measure(netQty) {
  const m = /^\s*(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(ml|l|ltr|litre|liter|g|gm|kg)\b/i.exec(String(netQty || '')); // "2x1L", "1,5 L"
  if (!m) return null;
  const n = (Number(m[1]) || 1) * Number(m[2].replace(',', '.')); const u = m[3].toLowerCase();
  return /^(ml)$/.test(u) ? { qty: n / 1000, unit: 'L' } : /^(l|ltr|litre|liter)$/.test(u) ? { qty: n, unit: 'L' } : u === 'kg' ? { qty: n, unit: 'kg' } : { qty: n / 1000, unit: 'kg' };
}
/** The unit sale price the rules ask for, worked out from the price (per litre or kg, or per 100 ml/g when under one). */
function unitPriceOf(price, netQty) {
  const m = measure(netQty);
  if (!m || !m.qty || !price) return null;
  return m.qty >= 1 ? `₹${(price / m.qty).toFixed(2)} per ${m.unit === 'L' ? 'litre' : 'kg'}` : `₹${(price / (m.qty * 10)).toFixed(2)} per 100 ${m.unit === 'L' ? 'ml' : 'g'}`;
}

function cleanCompliance(sub, raw, strict, condition, origin) {
  const c = raw || {};
  const party = (p) => (p && (p.name || p.address) ? { name: String(p.name || '').trim().slice(0, 100), address: String(p.address || '').trim().slice(0, 240) } : null);
  const out = {
    manufacturer: party(c.manufacturer), packer: party(c.packer), importer: party(c.importer),
    netQty: String(c.netQty || '').trim().slice(0, 40) || null, // "1 set (4 pads)", "3.5 L", "1 N"
    mfgDate: /^\d{4}-(0[1-9]|1[0-2])$/.test(String(c.mfgDate || '')) ? c.mfgDate : null, // month and year of manufacture / import
    consumerCare: String(c.consumerCare || '').trim().slice(0, 160) || null,
    bisLicence: String(c.bisLicence || '').trim().slice(0, 24).toUpperCase() || null,
    hazmat: (() => { const floor = DEFAULT_HAZMAT[sub] || 'none'; const ok = ALLOWED_HAZMAT[sub]; const want = HAZMAT.includes(c.hazmat) ? c.hazmat : floor; return (want === 'none' && floor !== 'none') || (ok && !ok.includes(want)) ? floor : want; })(), // only marks that fit the kind of part
    unitPrice: String(c.unitPrice || '').trim().slice(0, 40) || null, // Legal Metrology: price per unit (e.g. ₹457/L) for goods sold by measure
    brandAuth: c.brandAuth === true, // the seller attests it is authorised to sell this brand as genuine/OEM
    brandAuthDoc: /^IMG-\d+$/.test(String(c.brandAuthDoc || '')) ? c.brandAuthDoc : null,
  };
  const missing = [];
  if (strict && !origin) missing.push('origin');
  if (strict && condition === 'new') { // the packaged-goods declarations apply to new, packed goods; used parts carry a condition note instead
    if (measure(out.netQty) && !out.unitPrice) missing.push('unitPrice');
    if (!out.manufacturer || !out.manufacturer.name || !out.manufacturer.address) { if (!out.importer || !out.importer.name) missing.push('manufacturer'); }
    if (!out.netQty) missing.push('netQty');
    if (!out.mfgDate) missing.push('mfgDate');
    if (!out.consumerCare) missing.push('consumerCare');
  }
  if (strict && BIS_REQUIRED[sub] && !(out.bisLicence && CIN_OR_IS.test(out.bisLicence))) missing.push('bisLicence');
  return { compliance: out, missing };
}

// Words people type for the same part. Each group searches as one: any of its words finds listings with any other.
const SYNONYMS = [
  ['shocker', 'shock', 'shock absorber', 'damper', 'strut'],
  ['kamani', 'leaf spring', 'patti'],
  ['silencer', 'muffler', 'exhaust'],
  ['headlight', 'headlamp', 'head lamp', 'head light'],
  ['taillight', 'tail light', 'tail lamp', 'back light'],
  ['indicator', 'blinker', 'turn signal'],
  ['bonnet', 'hood'], ['dikki', 'boot', 'trunk', 'dicky'], ['windshield', 'windscreen', 'front glass'],
  ['wiper', 'wiper blade'], ['horn', 'bhopu'], ['mirror', 'shisha', 'rear view mirror', 'side mirror'],
  ['brake pad', 'brake pads', 'brake shoe', 'brake liner', 'liner'],
  ['rotor', 'brake disc'], ['clutch plate', 'clutch disc'], ['pressure plate', 'clutch cover'],
  ['bearing', 'barring'], ['gasket', 'packing'], ['radiator'], ['coolant', 'antifreeze', 'radiator water'],
  ['engine oil', 'motor oil', 'mobil oil'], ['battery', 'betri', 'baitri'],
  ['spark plug', 'sparkplug'], ['air filter', 'air cleaner'], ['fuel pump', 'petrol pump', 'diesel pump'],
  ['tyre', 'tire', 'tayar'], ['tube', 'tyre tube'], ['alloy', 'alloy wheel', 'alloy rim'],
  ['seat cover', 'seat covers'], ['mat', 'floor mat', 'footmat', 'foot mat'], ['bumper', 'bumper guard'],
  ['steering', 'steering rack'], ['tie rod', 'tie-rod end', 'rod end'], ['ball joint', 'balljoint'],
  ['chain sprocket', 'chain set', 'chain kit', 'sprocket'], ['self motor', 'starter', 'starter motor'],
  ['dynamo', 'alternator'], ['side stand'], ['helmet', 'topi'],
];
const synIndex = new Map();
SYNONYMS.forEach((g) => g.forEach((w) => synIndex.set(w, g)));

const tokens = (s) => String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Edit distance with an early stop, for typo tolerance on longer words. */
function within1(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; let j = 0; let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length === b.length && a[i] === b[j + 1] && a[i + 1] === b[j]) { i += 2; j += 2; continue; } // two letters swapped
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * Turns a query into terms. Phrases from the synonym list are matched first (so "brake pad" is one term), and each
 * term carries its alternatives. A term that looks like a part number (has a digit and is 4+ chars) also matches part
 * numbers with any spacing or dashes.
 */
function parseQuery(q) {
  let rest = ' ' + String(q || '').toLowerCase().replace(/\s+/g, ' ').trim() + ' ';
  const terms = [];
  const phrases = [...synIndex.keys()].filter((k) => k.includes(' ')).sort((a, b) => b.length - a.length);
  for (const p of phrases) { if (rest.includes(' ' + p + ' ')) { terms.push({ word: p, alts: synIndex.get(p) }); rest = rest.replace(' ' + p + ' ', ' '); } }
  let year = null;
  for (const w of tokens(rest)) {
    if (/^(19[89]\d|20\d\d)$/.test(w)) { year = Number(w); terms.push({ word: w, alts: [w], part: w, yearWord: true }); continue; } // a model year, or a part number that looks like one
    if (w.length < 2 && !/\d/.test(w)) continue;
    terms.push({ word: w, alts: synIndex.get(w) || [w], part: /\d/.test(w) && w.length >= 4 ? normPart(w) : null });
  }
  // a whole query like "CI 28 5415" is one part number too
  const whole = normPart(q);
  return { terms: terms.slice(0, 10), year, whole: /\d/.test(whole) && whole.length >= 4 ? whole : null };
}

/** Text and part numbers a listing is found by, prepared once when the catalogue is loaded. */
function indexOf(l, catName) {
  const fit = (l.fitment || []).flatMap((f) => [f.make, f.model, f.variant, f.engine]);
  const text = [l.title, l.brand, catName, l.sub, ...(l.highlights || []), ...fit, ...Object.values(l.attrs || {}).map(String), tyreSize(l.attrs)]
    .filter(Boolean).join(' ').toLowerCase();
  const parts = [l.partNo, l.sku, ...(l.oemNumbers || []), ...(l.crossRefs || []).map((x) => x.partNo)].map(normPart).filter((x) => x.length >= 3);
  return { text, words: new Set(tokens(text)), parts };
}

/** Score of one listing for parsed query terms: 0 = not a match. Part-number hits outrank everything. */
function scoreOf(ix, l, pq) {
  if (pq.whole && ix.parts.includes(pq.whole)) return 100 + (normPart(l.partNo) === pq.whole ? 10 : 0);
  if (!pq.terms.length) return 1;
  if (pq.year && !l.universal && (l.fitment || []).length && !ix.parts.includes(String(pq.year))) {
    // the year must hold on a row for the vehicle the query names (the model in "swift 2020" and the year on the same row)
    const words = new Set(pq.terms.filter((t) => !t.yearWord).map((t) => t.word));
    const named = (f) => [f.make, f.model, f.variant].some((x) => x && x.toLowerCase().split(/\s+/).some((p2) => words.has(p2)));
    const rows = (l.fitment || []).filter(named);
    const pool = rows.length ? rows : l.fitment;
    if (!pool.some((f) => (!f.yearFrom || pq.year >= f.yearFrom) && (!f.yearTo || pq.year <= f.yearTo))) return 0;
  }
  let score = 0;
  const title = l.title.toLowerCase(); const brand = l.brand.toLowerCase();
  for (const t of pq.terms) {
    let best = 0;
    if (t.part && ix.parts.some((p) => p === t.part || p.startsWith(t.part))) best = 12;
    for (const a of t.alts) {
      if (title.includes(a)) best = Math.max(best, a === t.word ? 4 : 3);
      else if (brand.includes(a)) best = Math.max(best, 3);
      else if (ix.text.includes(a)) best = Math.max(best, 2);
    }
    if (!best && t.word.length >= 5) { for (const w of ix.words) if (w.length >= 4 && within1(t.word, w)) { best = 1; break; } } // one typo
    if (!best && t.word.length >= 3) { for (const w of ix.words) if (w.startsWith(t.word)) { best = 1; break; } } // still typing
    if (t.yearWord) { if (best) score += best; continue; } // a year is checked against fitment above
    if (!best && /^\d+$/.test(t.word)) continue; // a bare number that is no part number here (a size, a capacity) is optional; letters+digits must match
    if (!best) return 0; // every word must match somewhere
    score += best;
  }
  return score;
}

/** Splits CSV text into rows of cells (quotes, escaped quotes and commas inside quotes handled). */
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  const s = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (q) throw Object.assign(new Error('csv_bad'), { line: rows.length + 1 }); // a quote never closed
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Safety-critical kinds of part that may be sold only new (a used brake or steering part has no way to prove its state). */
const NEW_ONLY = ['pads', 'discs', 'brake-hydraulics', 'steering', 'brake-fluid', 'tyres', 'tubes', 'helmets'];

module.exports = {
  NEW_ONLY, measure, unitPriceOf,
  normPart, PART_TYPES, FUELS, POSITIONS, CONDITIONS, ATTRS, attrsOf, cleanAttrs, tyreSize, BIS_REQUIRED, HAZMAT, DEFAULT_HAZMAT,
  cleanCompliance, SYNONYMS, parseQuery, indexOf, scoreOf, within1, parseCsv, tokens,
};
