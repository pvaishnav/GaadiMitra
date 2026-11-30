'use strict';
const L = require('../public/shared/lang.js');
const KB = require('./kb');

const COST_MULT = { three: 0.7, light: 1, medium: 1.3, heavy: 1.6 };
const round100 = (n) => Math.max(100, Math.round(n / 100) * 100);
const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------- symptoms --
function pickSymptom(norm) {
  const padded = ' ' + norm + ' ';
  let best = null;
  KB.SYMPTOMS.forEach((s) => {
    let score = 0;
    s.keywords.forEach(([kw, w]) => { if (padded.indexOf(kw) >= 0) score += w; });
    if (score > 0 && (!best || score > best.score)) best = { s, score };
  });
  // a lone generic word like "engine" or "awaaz" is too weak to diagnose on
  return best && best.score >= 1 ? best.s : null;
}

function isDanger(sym, norm) {
  if (sym.alwaysDanger) return true;
  return (sym.danger || []).some((k) => norm.indexOf(k) >= 0);
}

function brief(sym) { return { id: sym.id, hi: sym.hi, en: sym.en }; }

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

  const causes = sym.causes.slice();
  if (when === 'hot' || when === 'always') {
    causes.sort((a, b) => (b.tag === when ? 1 : 0) - (a.tag === when ? 1 : 0));
  }
  const mult = COST_MULT[(vehicle && vehicle.cls) || 'light'];
  const cost = sym.cost ? { min: round100(sym.cost[0] * mult), max: round100(sym.cost[1] * mult) } : null;
  const serviceable = state === KB.ORDER_STATE;

  return {
    status: danger ? 'danger' : 'ok',
    symptom: brief(sym),
    vehicle: vehicle ? vehicle.name : null,
    when,
    light: danger ? 'red' : (sym.light || 'amber'),
    causes: causes.slice(0, 3).map((c) => ({ hi: c.hi, en: c.en })),
    cost,
    garages: serviceable ? KB.GARAGES.slice(0, 2) : [],
    garagesSoon: !serviceable,
    suggestedParts: sym.parts,
    serviceable,
  };
}

// ------------------------------------------------------------------- parts --
/** Ranks catalogue parts for a spoken request. `clear` means one obvious winner. */
function matchParts(text) {
  const padded = ' ' + L.normalize(text) + ' ';
  const scored = KB.PARTS.map((p) => {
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

module.exports = { diagnose, matchParts, parseOrder, parseJob, KB };
