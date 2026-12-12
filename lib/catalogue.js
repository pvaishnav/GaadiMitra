'use strict';
/*
 * The CI parts catalogue (lib/catalogue.json, extracted from FULL_CATALOGUE_2025.pdf by
 * tools/extract_catalogue.py) and the rules that decide which parts fit which vehicle.
 *
 * Fit levels, strongest first:
 *   exact     - the card names this vehicle (for example "SUPER ACE", "407", "DOST")
 *   related   - the card names a close sibling (a Bolero SUV part for a Bolero Pickup)
 *   universal - the card says UNIVERSAL
 * A part whose card names no vehicle is never claimed to fit.
 *
 * Prices come from the supplier price list (lib/prices.json, made by tools/import_price_list.py): the
 * catalogue code's last block is the price-list part number (CI-28-5415 -> 5415). Price-list parts that
 * are not in the catalogue are added as PL-<part no>, so they can be found and ordered too.
 * Customer price = list price - 15% discount (PRICE_DISCOUNT_PCT), then + GST (extra).
 */
const data = require('./catalogue.json');
const L = require('../public/shared/lang.js');
const priceData = (() => { try { return require('./prices.json'); } catch (e) { return { items: {}, effective: null }; } })();

/**
 * Customer price for a price-list part number, or null if the list has none (TBC / on request).
 * The list price is shown struck through; the customer pays list - PRICE_DISCOUNT_PCT (default 15%)
 * (+ PRICE_MARKUP_PCT if set), plus GST, which is extra.
 */
function priceOf(partNo) {
  const v = partNo && priceData.items[partNo];
  if (!v || !v[0]) return null;
  const [list, unit, hsn, gstRate] = v;
  const pct = (name, def, max) => Math.min(max, Math.max(0, Number(process.env[name] === undefined || process.env[name] === '' ? def : process.env[name]) || 0));
  const discountPct = pct('PRICE_DISCOUNT_PCT', 15, 90);
  const markupPct = pct('PRICE_MARKUP_PCT', 0, 200);
  const base = Math.round(list * (1 + markupPct / 100) * (1 - discountPct / 100)); // price before GST
  return { list, discountPct, base, gstRate, gst: Math.round(base * gstRate), total: Math.round(base * (1 + gstRate)), unit, hsn: hsn ? String(hsn) : null };
}

// Patterns run on the card's upper-case text (name + spec + fitment).
const FIT = {
  ace: { exact: /\b(SUPER\s+)?ACE\b|\bACE[-\s]?(T|ZIP|GOLD|HT|EX|MEGA|DICOR)\b/ },
  t407: { exact: /\b407\b/ },
  t709: { exact: /\b709\b/ },
  leyland: { exact: /ASHOK\s+LEYLAND|\bLEYLAND\b|\bU\s?TRUCK\b|\bTUSKER\b|\bCOMET\b|\bTAURUS\b/ },
  dost: { exact: /\bDOST\b/ },
  eicher: { exact: /\bEICHER\b/ },
  bharatbenz: { exact: /BHARAT\s*BENZ/ },
  bolero: { exact: /(BOLERO|MAXX)\s*(MAXX\s*)?PICK\s*-?\s*UP|BOLERO\s+PIK/, related: /\bBOLERO\b/ },
  jeeto: { exact: /\bJEETO\b/ },
  eeco: { exact: /\bEECO\b/ },
  supro: { exact: /\bSUPRO\b|\bMAXXIMO\b/ },
  magic: { exact: /\bMAGIC\b/ },
  tempo: { exact: /\bTEMPO\b|\bTRAVELLER\b/ },
  ape: { exact: /\bAPE\b|\bPIAGGIO\b/ },
  bajaj: { exact: /\bBAJAJ\b|\bRE\s?(4S|COMPACT)\b|\bMAXIMA\b/ },
  truck: { exact: /\bTRUCKS?\b/ },
};
const UNIVERSAL = /\bUNIVERSAL\b/;
const RANK = { exact: 3, related: 2, universal: 1 };

// Clean up the few cards where page layout confused the extraction: stray pack sizes ("pcs.") and
// cross-references ("(CI - 9703)") are removed; cards whose text was printed twice are left out.
const clean = (t) => String(t || '').replace(/\(?\bCI\s*-\s*\d+\)?/gi, ' ').replace(/\b\d*\s*pcs\.?/gi, ' ').replace(/\s+/g, ' ').trim();
const doubled = (t) => { const w = t.split(' '); return w.length >= 4 && w.every((x, i) => i % 2 === 1 || x === w[i + 1]); };
const rows = data.items.map((x) => {
  let n = clean(x.n); let s = clean(x.s);
  if (!n) { n = s; s = ''; }
  return { ...x, n, s, f: clean(x.f) };
}).filter((x) => x.n && !doubled(x.n) && !/\bCI\s*-\s*-/i.test(x.s));
const partNoOf = (code) => String(code).split('-').pop().replace(/^0+/, '');
// price-list parts the catalogue does not have: searchable by their description
const inCatalogue = new Set(data.items.map((x) => partNoOf(x.c)));
Object.entries(priceData.items).forEach(([no, v]) => {
  if (inCatalogue.has(no) || !v[4]) return;
  rows.push({ c: 'PL-' + no.replace(/[^\w]/g, '-'), n: clean(v[4]), s: '', f: '', p: null, k: null, src: 'price_list', no });
});

const items = rows.map((x) => {
  const text = `${x.n} ${x.s} ${x.f}`.toUpperCase().replace(/\s+/g, ' ');
  const fits = {};
  Object.keys(FIT).forEach((v) => {
    if (FIT[v].exact.test(text)) fits[v] = 'exact';
    else if (FIT[v].related && FIT[v].related.test(text)) fits[v] = 'related';
  });
  return {
    code: x.c, name: x.n, spec: x.s, fitsText: x.f, page: x.p, pack: x.k, partNo: x.no || partNoOf(x.c), source: x.src || 'catalogue',
    text, fits, universal: UNIVERSAL.test(text),
    words: new Set(L.normalize(`${x.n} ${x.s} ${x.f}`).split(' ')),
    nameWords: new Set(L.normalize(x.n).split(' ')),
  };
});
const byCode = new Map(items.map((i) => [i.code, i]));
const VOCAB = new Set(); items.forEach((i) => i.words.forEach((w) => VOCAB.add(w)));

/** How a part fits a vehicle: 'exact' | 'related' | 'universal' | null. */
function fitOf(item, vehicleId) {
  if (vehicleId && item.fits[vehicleId]) return item.fits[vehicleId];
  if (item.universal) return 'universal';
  return null;
}

function pub(item, vehicleId) {
  return { code: item.code, name: item.name, spec: item.spec, fitsText: item.fitsText, page: item.page, pack: item.pack, fit: fitOf(item, vehicleId), price: priceOf(item.partNo), source: item.source };
}

// Words that say nothing about which part is meant.
const STOP = new Set(['ke', 'ki', 'ka', 'liye', 'chahiye', 'kal', 'tak', 'aaj', 'parso', 'mujhe', 'do', 'ek', 'hai', 'ho', 'the', 'for', 'a', 'an', 'of',
  'need', 'want', 'please', 'gaadi', 'vehicle', 'naya', 'new', 'wala', 'wali', 'mein', 'se', 'aur', 'and', 'part', 'parts', 'piece', 'nag', 'set', 'order']);

/**
 * Find catalogue parts for a spoken or typed request, optionally only those that fit a vehicle.
 * Scores words in the part name highest, then words in its description.
 */
function search(query, vehicleId, { limit = 6 } = {}) {
  const v = L.detectVehicle(query);
  // Only words the catalogue actually uses count; anything else ("bhai", "mera", "jaldi") is filler.
  const toks = [...new Set(L.normalize(L.stripVehicle(L.normalize(query), v)).split(' '))]
    .filter((t) => t && !STOP.has(t) && !/^\d+$/.test(t) && VOCAB.has(t));
  if (!toks.length) return [];
  const vid = vehicleId || (v && v.id) || null;
  const scored = [];
  for (const it of items) {
    // every meaningful word must be on the card, so "fuel tank cap" never returns an AdBlue tank cap
    if (!toks.every((t) => it.words.has(t))) continue;
    let name = 0;
    toks.forEach((t) => { if (it.nameWords.has(t)) name++; });
    if (!name) continue; // the request must name the kind of part, not just a vehicle or colour
    const fit = fitOf(it, vid);
    if (vid && !fit) continue;
    scored.push({ it, fit, score: name * 3 + (fit ? RANK[fit] * 2 : 0) - it.nameWords.size * 0.1 });
  }
  scored.sort((a, b) => b.score - a.score || (RANK[b.fit] || 0) - (RANK[a.fit] || 0));
  return dedupe(scored.map((s) => s.it)).slice(0, limit).map((i) => pub(i, vid));
}

/**
 * Catalogue / price-list parts of one family (regex on name + spec) that fit a vehicle, best fit first,
 * priced ones before unpriced. Used by the diagnosis to show and price the exact parts a cause needs.
 */
// Small accessories that share a family name ("DOOR LOCK KNOB", "W.R. HANDLE WASHER") are not the part itself.
const ACCESSORY = ['KNOB', 'WASHER', 'SCREW', 'CLIP', 'BRACKET', 'ROD', 'BUSH', 'RUBBER', 'COVER', 'GARNISH', 'BEZEL', 'PLATE ONLY', 'HOOK', 'GROMMET'];
function family(re, vehicleId) {
  const out = [];
  const skip = ACCESSORY.filter((w) => !re.source.includes(w));
  for (const it of items) {
    const label = `${it.name} ${it.spec}`.toUpperCase();
    if (!re.test(label)) continue;
    if (skip.some((w) => new RegExp('\\b' + w + '\\b').test(it.name.toUpperCase()))) continue;
    const fit = fitOf(it, vehicleId);
    if (fit) out.push({ it, fit, price: priceOf(it.partNo) });
  }
  return out.sort((a, b) => RANK[b.fit] - RANK[a.fit] || (b.price ? 1 : 0) - (a.price ? 1 : 0) || (a.price && b.price ? a.price.total - b.price.total : 0));
}

/** Typical price of a part family for a vehicle: the median of the best-fitting priced parts. */
function familyPrice(re, vehicleId) {
  const priced = family(re, vehicleId).filter((x) => x.price);
  if (!priced.length) return null;
  const best = priced[0].fit;
  const same = priced.filter((x) => x.fit === best).map((x) => x.price.total).sort((a, b) => a - b);
  return { total: same[Math.floor(same.length / 2)], fit: best, count: same.length };
}

/** The best catalogue part of a family for a vehicle, in public form (or null). */
function familyTop(re, vehicleId) {
  const f = family(re, vehicleId);
  if (!f.length) return null;
  // the typical part, not the cheapest variant: the median-priced one among the best-fitting priced parts
  const best = f.filter((x) => x.fit === f[0].fit && x.price);
  const pickIt = best.length ? best[Math.floor((best.length - 1) / 2)].it : f[0].it;
  return pub(pickIt, vehicleId);
}

// Catalogue part families that are relevant to each diagnosed symptom (fallback when causes name none).
const SYMPTOM_PARTS = {
  clutch: [/CLUTCH CABLE/, /CLUTCH/],
  brake: [/BRAKE SHOE SPRING/, /PARKING BRAKE CABLE/, /BRAKE/],
  overheat: [/RADIATOR CAP/, /TEMP(E)?RATURE|THERMOSTAT/],
  suspension: [/SHOCK ABSORBER/, /CABIN SHOCKER/],
  exhaust: [/EXHAUST|SILENCER/],
  start: [/STARTER SWITCH|IGNITION|STEERING LOCK/],
  knock: [/OIL PRESSURE SWITCH/, /OIL CAP/],
  mileage: [/ACCELERATOR CABLE/, /AIR FILTER/],
  smoke: [/AIR FILTER/],
  vibration: [],
  fire: [],
};

/** Catalogue parts worth checking for a symptom, fitting the vehicle, strongest fit first. */
function forSymptom(symptomId, vehicleId, { limit = 3 } = {}) {
  const pats = SYMPTOM_PARTS[symptomId] || [];
  const out = [];
  pats.forEach((re, pi) => {
    items.forEach((it) => {
      if (!re.test(it.name.toUpperCase()) && !re.test(it.text)) return;
      const fit = fitOf(it, vehicleId);
      if (!fit) return;
      out.push({ it, score: (pats.length - pi) * 10 + RANK[fit] * 3 + (re.test(it.name.toUpperCase()) ? 2 : 0) });
    });
  });
  out.sort((a, b) => b.score - a.score);
  return dedupe(out.map((o) => o.it)).slice(0, limit).map((i) => pub(i, vehicleId));
}

function dedupe(list) {
  const seen = new Set(); const out = [];
  list.forEach((i) => { if (!seen.has(i.code)) { seen.add(i.code); out.push(i); } });
  return out;
}

/** Every part that fits one vehicle (exact and related first, then universal). */
function forVehicle(vehicleId, { includeUniversal = true } = {}) {
  return items
    .map((it) => ({ it, fit: fitOf(it, vehicleId) }))
    .filter((x) => x.fit && (includeUniversal || x.fit !== 'universal'))
    .sort((a, b) => RANK[b.fit] - RANK[a.fit] || a.it.page - b.it.page)
    .map((x) => pub(x.it, vehicleId));
}

// Words that say where or how, not what: a match on these alone ("rear" -> "REAR DOOR") is not the same part.
const GENERIC = new Set(['rear', 'front', 'left', 'right', 'side', 'lh', 'rh', 'universal', 'set', 'kit', 'assembly', 'assy', 'new', 'old', 'standard',
  'type', 'complete', 'inner', 'outer', 'upper', 'lower', 'big', 'small', 'heavy', 'duty', 'main', 'spare', 'part', 'parts', 'genuine', 'original']);
// Small parts that hang off a bigger one: "ENGINE OIL CAP" is not engine oil, "HEAD LAMP CONNECTOR" is not a bulb.
const PART_ADDON = new Set(['cap', 'terminal', 'connector', 'clip', 'bracket', 'holder', 'cover', 'spring', 'switch', 'socket', 'bolt', 'nut', 'screw',
  'washer', 'knob', 'hook', 'grommet', 'garnish', 'bezel', 'mounting', 'mount', 'stud', 'pin', 'lock', 'sticker', 'emblem', 'label', 'sensor', 'wire', 'harness', 'pipe', 'hose', 'cable', 'bush', 'rubber', 'seal',
  'dipstick', 'gauge', 'filter', 'tank', 'pump', 'cylinder', 'shoe', 'pad', 'kit']);
/** Catalogue parts for a part NAME the AI gave (free text): only items whose own name shares a real (non-generic) word with it. */
/** The part TYPE a name asks for: its head noun ("filter" in "fuel filter element") and the word that qualifies it ("fuel"). */
const FILLER = new Set(['element', 'assembly', 'assy', 'set', 'complete', 'unit', 'new', 'original', 'genuine']);
const QUALIFIER = new Set(['oil', 'fuel', 'air', 'cabin', 'hydraulic', 'brake', 'clutch', 'water', 'coolant', 'power', 'steering', 'transmission', 'gear', 'engine', 'head', 'tail', 'fog']);
function partType(name) {
  const t = L.normalize(String(name || '')).replace(/\b(diesel|petrol) filter\b/g, 'fuel filter').split(' ').filter(Boolean); // a diesel filter is a fuel filter
  let k = t.length - 1; while (k > 0 && FILLER.has(t[k])) k--;
  return { toks: t, head: t[k] || '', qual: k > 0 && QUALIFIER.has(t[k - 1]) ? t[k - 1] : '' };
}
function forPartName(name, vehicleId, { limit = 2 } = {}) {
  const ask = partType(name);
  const want = [...new Set(ask.toks)].filter((t) => t.length > 2 && !GENERIC.has(t) && !STOP.has(t) && !FILLER.has(t));
  if (!want.length) return [];
  // the same kind of part: the head noun must be in its name, and a different qualifier right before it is another part
  // ("OIL FILTER … MANZA DIESEL" is not a diesel filter: "diesel" there is what it fits)
  const sameType = (p) => { const t = L.normalize(p.name).split(' '); const k = t.indexOf(ask.head); return k >= 0 && !(ask.qual && k > 0 && QUALIFIER.has(t[k - 1]) && t[k - 1] !== ask.qual); };
  return search(ask.toks.filter((t) => !FILLER.has(t)).join(' '), vehicleId, { limit: limit * 6 }).filter(sameType).map((p) => {
    const words = new Set(L.normalize(p.name).split(' ').filter((t) => t.length > 2 && !GENERIC.has(t)));
    const hit = want.filter((t) => words.has(t)).length;
    const extra = [...words].filter((t) => !want.includes(t));
    return { p, hit, extra: extra.length, acc: extra.some((t) => PART_ADDON.has(t)) };
  }).filter((x) => x.hit === want.length && !x.acc && (vehicleId ? x.p.fit : x.p.fit === 'universal')) // unknown vehicle: never another vehicle's part // every real word the AI said, and not an accessory of it ("BATTERY TERMINAL" for "battery")
    .sort((a, b) => a.extra - b.extra) // "RADIATOR" before "RADIATOR CAP" when the AI said radiator
    .slice(0, limit).map((x) => x.p);
}

module.exports = { search, forPartName, forSymptom, forVehicle, fitOf, priceOf, family, familyPrice, familyTop, get: (code) => byCode.get(code) && pub(byCode.get(code)), count: items.length, source: data.source, FIT,
  prices: { source: priceData.source || null, effective: priceData.effective || null, priced: items.filter((i) => priceOf(i.partNo)).length } };
