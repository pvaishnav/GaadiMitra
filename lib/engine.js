'use strict';
const L = require('../public/shared/lang.js');
const KB = require('./kb');
const CAT = require('./catalogue');

const PARTS_BY_ID = Object.fromEntries(KB.PARTS.map((p) => [p.id, p]));

/** Round to a friendly figure: nearest 50 under Rs 1,000, nearest 100 above. */
const nice = (n) => (n < 1000 ? Math.round(n / 50) * 50 : Math.round(n / 100) * 100);

/**
 * Estimate for ONE likely cause = parts (catalogue price x qty x size factor, +/- 8%) + labour (range x size factor).
 * Because it is built from the specific job, the range stays narrow (usually within about 20 to 35 percent).
 * Returns null for causes with no price (for example a fire: stop and get help, don't repair).
 */
/**
 * Price of one part for this vehicle. Parts linked to the supplier price list (`cat`) use the median
 * price of matching catalogue parts that fit the vehicle (already vehicle-specific, no size factor);
 * otherwise the sample price x vehicle-size factor.
 */
function partPrice(part, cls, vehicleId) {
  if (part.cat) {
    const fp = CAT.familyPrice(part.cat, vehicleId);
    if (fp) return { price: fp.total, source: 'list' };
  }
  return { price: part.price * (KB.PART_FACTOR[cls] || 1), source: 'sample' };
}

function causeCost(cause, cls, vehicleId) {
  if (!cause.labour && !cause.parts) return null;
  const lf = KB.LABOUR_FACTOR[cls] || 1;
  let parts = 0; const sources = new Set();
  (cause.parts || []).forEach(([id, qty]) => { const pp = partPrice(PARTS_BY_ID[id], cls, vehicleId); parts += pp.price * qty; sources.add(pp.source); });
  const [lMin, lMax] = cause.labour || [0, 0];
  const min = nice(parts * 0.92 + lMin * lf);
  let max = nice(parts * 1.08 + lMax * lf);
  if (max <= min) max = min + 50;
  const priceSource = !sources.size ? 'labour' : sources.size > 1 ? 'mixed' : [...sources][0];
  return { min, max, parts: Math.round(parts), includesParts: parts > 0, priceSource };
}
const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------- symptoms --
/*
 * Phrase matching on normalised words. A phrase matches at the START of words ("oil" matches "oil" and
 * "oils", never "boil"). "a ~ b" = phrase a, then phrase b within the next 4 words.
 */
function phraseAt(toks, i, words) {
  for (let k = 0; k < words.length; k++) {
    const t = toks[i + k];
    if (t === undefined) return false;
    if (k < words.length - 1 ? t !== words[k] : !t.startsWith(words[k])) return false;
  }
  return true;
}
function has(toks, kw) {
  const parts = kw.split(' ~ ').map((p) => p.trim().split(' ').filter(Boolean));
  const search = (pi, from, until) => {
    for (let i = from; i <= Math.min(until, toks.length - 1); i++) {
      if (phraseAt(toks, i, parts[pi])) {
        if (pi === parts.length - 1) return true;
        if (search(pi + 1, i + parts[pi].length, i + parts[pi].length + 4)) return true;
      }
    }
    return false;
  };
  return search(0, 0, toks.length - 1);
}

function scoreOf(s, toks) {
  if ((s.unless || []).some((u) => has(toks, u))) return 0;
  let score = 0;
  s.keywords.forEach(([kw, w]) => { if (has(toks, kw)) score += w; });
  return score;
}

function pickSymptom(norm) {
  const toks = norm.split(' ').filter(Boolean);
  let best = null;
  KB.SYMPTOMS.forEach((s) => {
    const score = scoreOf(s, toks);
    if (score > 0 && (!best || score > best.score)) best = { s, score };
  });
  // a lone generic word like "engine" or "awaaz" is too weak to diagnose on
  return best && best.score >= 1.5 ? best.s : null;
}

function isDanger(sym, norm) {
  if (sym.alwaysDanger) return true;
  const toks = norm.split(' ').filter(Boolean);
  return (sym.danger || []).some((k) => has(toks, k));
}

/** Causes in order: ones whose hint words the driver said first, then the "hot"/"always" answer. */
function orderCauses(sym, norm, when) {
  const toks = norm.split(' ').filter(Boolean);
  const hinted = (c) => ((c.hints || []).some((h) => has(toks, h)) ? 1 : 0);
  return sym.causes.map((c, i) => ({ c, i, h: hinted(c), w: when && c.tag === when ? 1 : 0 }))
    .sort((a, b) => b.h - a.h || b.w - a.w || a.i - b.i).map((x) => x.c);
}

/** Catalogue parts for the likely causes, in cause order: the exact parts the warehouse can send. */
function partsForCauses(causes, vehicleId, limit) {
  const out = []; const seen = new Set();
  for (const c of causes) {
    for (const [id] of c.parts || []) {
      const part = PARTS_BY_ID[id];
      if (!part.cat || seen.has(id)) continue;
      seen.add(id);
      const top = CAT.familyTop(part.cat, vehicleId);
      if (top && !out.some((x) => x.code === top.code)) out.push(top);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

function brief(sym) { return { id: sym.id, hi: sym.hi, en: sym.en, group: sym.group }; }

/**
 * One step of the driver conversation. The client keeps calling this with
 * what the driver has said so far, and the answer says what is still missing:
 *   unknown | need_vehicle | need_when | ok | danger
 */
function diagnose({ text, vehicleText, whenText, state }) {
  const norm = L.normalize(text || '');
  const sym = pickSymptom(norm);
  if (!sym) return { status: 'unknown' };

  const found = L.detectVehicle(vehicleText || '') || L.detectVehicle(text || '');
  const vehicle = found ? { name: found.name, cls: found.cls }
    : (vehicleText && vehicleText.trim() ? { name: titleCase(vehicleText.trim().slice(0, 30)), cls: 'light' } : null);
  const danger = isDanger(sym, norm);
  const when = whenText ? (L.parseWhen(whenText) || 'unknown') : null;

  // Dangerous symptoms skip every question and go straight to "stop now".
  if (!danger) {
    if (!vehicle) return { status: 'need_vehicle', symptom: brief(sym) };
    if (sym.askWhen && !when) return { status: 'need_when', symptom: brief(sym), vehicle: vehicle.name };
  }

  const causes = orderCauses(sym, norm, when === 'hot' || when === 'always' ? when : null);
  const cls = (vehicle && vehicle.cls) || 'light';
  const vid = found ? found.id : null;
  const shown = causes.slice(0, 3).map((c) => ({ hi: c.hi, en: c.en, cost: causeCost(c, cls, vid) }));
  const cost = shown[0].cost; // headline = the most likely cause
  const serviceable = state === KB.ORDER_STATE;

  return {
    status: danger ? 'danger' : 'ok',
    symptom: brief(sym),
    vehicle: vehicle ? vehicle.name : null,
    when,
    light: danger ? 'red' : (sym.light || 'amber'),
    causes: shown,
    cost,
    garages: serviceable ? KB.GARAGES.slice(0, 2) : [],
    garagesSoon: !serviceable,
    suggestedParts: sym.parts.filter((id) => PARTS_BY_ID[id] && !PARTS_BY_ID[id].cat),
    catalogue: (() => {
      if (sym.alwaysDanger && !sym.parts.length) return []; // stop and get help: nothing to buy
      const linked = partsForCauses(causes, vid, 3);
      return linked.length >= 3 ? linked : linked.concat(CAT.forSymptom(sym.id, vid, { limit: 3 }).filter((p) => !linked.some((x) => x.code === p.code))).slice(0, 3);
    })(),
    serviceable,
  };
}

// ------------------------------------------------------------------- parts --
/** Ranks catalogue parts for a spoken request. `clear` means one obvious winner. */
function matchParts(text) {
  const padded = ' ' + L.normalize(text) + ' ';
  const scored = KB.PARTS.filter((p) => !p.cat).map((p) => {
    let score = 0;
    p.aliases.forEach((a) => {
      if (padded.indexOf(' ' + a + ' ') >= 0) score = Math.max(score, a.split(' ').length * 2);
    });
    return { part: p, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 3);
  const clear = top.length > 0 && (top.length === 1 || top[0].score >= top[1].score + 2);
  return { matches: top.map((x) => x.part), clear };
}

function parseDelivery(norm) {
  if (/(^| )parso( |$)/.test(norm)) return 'dayafter';
  if (/(^| )aaj( |$)|today/.test(norm)) return 'today';
  return 'tomorrow';
}

function parseQty(text) {
  const m = L.normalize(text).match(/(\d+)\s*(piece|pieces|pcs|nag|set|sets|qty)/);
  const q = m ? parseInt(m[1], 10) : 1;
  return q >= 1 && q <= 50 ? q : 1;
}

/** "Tata Ace ke liye clutch plate, kal tak chahiye" -> vehicle, part, qty, delivery */
function parseOrder(text) {
  const v = L.detectVehicle(text);
  const norm = L.normalize(text);
  const withoutVehicle = L.stripVehicle(norm, v);
  const { matches, clear } = matchParts(withoutVehicle);
  return {
    vehicle: v ? v.name : null,
    matches,
    clear,
    // parts from the CI catalogue that match the request (and fit the vehicle, if one was named)
    catalogue: CAT.search(text, v ? v.id : null, { limit: 5 }),
    qty: parseQty(withoutVehicle),
    delivery: parseDelivery(norm),
  };
}

// -------------------------------------------------------------------- jobs --
const WORK_VERBS = [
  ['replaced', /(^| )(badli|badla|badal|badle|replaced|replace|change|changed|lagaya|lagai|laga)( |$)/],
  ['repaired', /(^| )(theek|repair|repaired|banaya|banai|sudhara|welding)( |$)/],
  ['serviced', /(^| )(service|serviced|servicing|oiling|greasing)( |$)/],
];

/** "Ramesh ki Tata Ace, clutch plate badli, do hazaar" -> owner, vehicle, work, amount */
function parseJob(text) {
  const norm = L.normalize(text);
  const out = { owner: null, vehicle: null, work: null, partId: null, amount: null };

  const m = norm.match(/^(.{2,40}?) (ki|ka|ke) (.+)$/);
  let rest = norm;
  if (m && m[1].split(' ').length <= 3 && !L.detectVehicle(m[1])) {
    out.owner = titleCase(m[1]);
    rest = m[3];
  }
  const v = L.detectVehicle(rest);
  if (v) { out.vehicle = v.name; rest = L.stripVehicle(rest, v); }

  out.amount = L.parseAmount(rest);

  const pm = matchParts(rest);
  const part = pm.matches[0];
  const verb = (WORK_VERBS.find(([, re]) => re.test(' ' + rest + ' ')) || [])[0];
  if (part) {
    out.partId = part.id;
    out.work = { en: (verb || 'replaced') + ' ' + part.en.toLowerCase(), hi: part.hi + (verb === 'repaired' ? ' ठीक की' : ' बदली') };
  } else if (verb) {
    out.work = { en: verb, hi: verb === 'serviced' ? 'सर्विस की' : 'काम किया' };
  }
  out.missing = ['owner', 'vehicle', 'work', 'amount'].filter((k) => !out[k]);
  return out;
}

module.exports = { diagnose, matchParts, parseOrder, parseJob, KB, _has: has, _pick: pickSymptom, _causeCost: causeCost };
