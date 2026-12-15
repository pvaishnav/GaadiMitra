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
/*
 * The last word of a phrase matches a longer word ("oil" -> "oils"), but a short one (4 letters or less) only as itself or with a real
 * ending: "aag" is not "aage" (ahead), "gas" is not "gasket", "tel" is not "telephone". Endings: plural, past, -ing, Hindi verb forms.
 */
const SHORT_ENDINGS = new Set(['s', 'es', 'ed', 'd', 'ing', 'ped', 'ping', 'ted', 'ting', 'n', 'h', 'a', 'i', 'ne', 'na', 'ni', 'ta', 'ti', 'te', 'ke', 'kar', 'ra', 'ri', 'ega', 'egi', 'enge']);
function endsPhrase(t, w) {
  if (w.length > 4) return t.startsWith(w);
  return t === w || (t.startsWith(w) && SHORT_ENDINGS.has(t.slice(w.length)));
}
function phraseAt(toks, i, words) {
  for (let k = 0; k < words.length; k++) {
    const t = toks[i + k];
    if (t === undefined) return false;
    if (k < words.length - 1 ? t !== words[k] : !endsPhrase(t, words[k])) return false;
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

/*
 * "No smoke", "dhuan nahi aa raha", "aag nahi lagi": a PRESENCE word (smoke, fire, smell, leak...) that is clearly negated
 * is dropped before matching, so a driver answering "no" to a safety question is not told to stop. When in doubt it stays
 * danger. Rules, per clause (split at , . ! ? ।, so "nahi, dhuan aa raha hai" is "no" + "smoke is coming"):
 *   - a negation right BEFORE the word counts only if nothing after it in the clause says it is happening
 *     ("no smoke" -> dropped; "nahi dhuan aa raha hai", "pata nahi dhuan kahan se aa raha" -> kept)
 *   - a negation right AFTER it counts only when it closes the phrase ("dhuan nahi", "dhuan nahi aa raha", "aag nahi lagi"),
 *     never before "ruk / bujh" (will not stop / go out), and "brake nahi lag raha" is not a presence word at all.
 */
// also the verbs that carry a danger on their own: "ubal nahi rahi", "diesel tapak nahi raha", "petrol gir nahi raha", "sparking nahi ho rahi",
// "accelerator atak nahi raha", "pipe phat nahi gaya"
const PRESENCE = new Set(['smoke', 'dhuan', 'dhua', 'dhuaa', 'dhuen', 'aag', 'fire', 'gandh', 'smell', 'leak', 'spark', 'sparking', 'chingari', 'bhaap', 'steam', 'burning',
  'ubal', 'ubaal', 'ubalna', 'tapak', 'tapakta', 'tapka', 'gir', 'girta', 'gira', 'nikal', 'nikalta', 'atak', 'atka', 'atki', 'phas', 'phasa', 'phat', 'phata', 'phati']);
const NEG = new Set(['nahi', 'nahin', 'no', 'not', 'bina', 'without']);
const NOT_NEG_AFTER = new Set(['pata', 'maloom', 'malum', 'samajh', 'sure']); // "pata nahi" = "I don't know", not "no"
const SAYS_HAPPENING = new Set(['aa', 'aaya', 'aata', 'aati', 'aaye', 'nikal', 'nikla', 'nikli', 'nikalta', 'dikh', 'dikha', 'dikhi', 'lagi', 'laga', 'lag', 'lagta',
  'coming', 'came', 'comes', 'is', 'are', 'hai', 'ho', 'hua', 'hui', 'आ', 'आया', 'आता', 'आती', 'निकल', 'निकला', 'निकली', 'दिख', 'दिखा', 'लगी', 'लगा', 'है']);
const STRONG_HAPPENING = new Set(['aa', 'aaya', 'aata', 'aati', 'aaye', 'nikal', 'nikla', 'nikli', 'nikalta', 'dikh', 'dikha', 'dikhi', 'lagi', 'laga', 'lagta', 'coming', 'आ', 'आया', 'आता', 'आती', 'निकल', 'निकला', 'दिख', 'लगी', 'लगा']);
const CLOSES = new Set([...SAYS_HAPPENING, 'tha', 'thi', 'raha', 'rahi', 'aur', 'bas', 'just', 'only', 'bhi', 'gandh', 'awaaz', 'there', 'था', 'थी']);
function dropNegatedClause(norm) {
  const t = norm.split(' ').filter(Boolean);
  let dropped = -9; // "no fire is burning": a presence word right after a negated one is part of the same "no"
  return t.filter((w, i) => { const keep = keepWord(w, i); if (!keep) dropped = i; return keep; }).join(' ');
  function keepWord(w, i) {
    if (!PRESENCE.has(w)) return true;
    if (i - dropped <= 2) return false;
    const before = t[i - 1];
    const hindiNeg = before === 'nahi' || before === 'nahin'; // "nahi dhuan aa raha hai" (no comma) usually means "no - smoke IS coming"
    if (NEG.has(before) && !NOT_NEG_AFTER.has(t[i - 2]) && (!hindiNeg || !t.slice(i + 1, i + 5).some((x) => SAYS_HAPPENING.has(x)))) return false; // "no smoke (is coming)"
    let j = i + 1; if (t[j] === 'bhi') j++; // "dhuan bhi nahi"
    if (!(NEG.has(t[j]) && (j + 1 >= t.length || CLOSES.has(t[j + 1])))) return true;
    return t.slice(j + 2).some((x) => STRONG_HAPPENING.has(x)); // said again later in the clause: "pehle dhuan nahi tha ab aa raha hai"
  }
}
/*
 * "brake fail nahi hua", "steering jaam nahi hai", "koi dikkat nahi", "no fuel leak", "brakes not failing": a FAILURE word that
 * is denied is removed together with its negation, so the answer "the brakes are fine" is not read as brake failure.
 * Only a denial that closes the statement counts (end of clause, or hai / hua / tha...): "brake nahi lag raha" and
 * "brake kaam nahi kar raha" have no failure word and stay danger.
 */
const FAILURE = new Set(['fail', 'failing', 'failed', 'jaam', 'jam', 'jammed', 'lock', 'locked', 'kharab', 'problem', 'dikkat', 'pareshani', 'issue', 'leak', 'leaking', 'tapak', 'broken', 'toota', 'tuta',
  'दिक्कत', 'परेशानी', 'समस्या', 'खराब', 'फेल', 'जाम', 'लीक']);
const PROG = new Set(['raha', 'rahi', 'rahe', 'ho', 'rha', 'rhi', 'रहा', 'रही', 'रहे', 'हो']);
const COPULA = new Set(['hai', 'hain', 'he', 'hua', 'hui', 'hue', 'tha', 'thi', 'the', 'है', 'हैं', 'हुआ', 'हुई', 'था', 'थी']);
function dropDeniedFailure(norm) {
  const t = norm.split(' ').filter(Boolean); const drop = new Set();
  t.forEach((w, i) => {
    if (!FAILURE.has(w)) return;
    // English-order denial: "no leak", "not failing", "koi dikkat", "no fuel leak". Two words back only for a determiner
    // (no / not / without / koi): a Hindi "nahi" there belongs to the clause BEFORE ("engine mein koi dikkat nahi brake fail ho gaya")
    const det = (k) => k >= 0 && (['no', 'not', 'without', 'koi', 'कोई'].includes(t[k]) || (k === i - 1 && NEG.has(t[k])));
    const before = [i - 1, i - 2].find((k) => det(k) && (k === i - 1 || !COPULA.has(t[k + 1])));
    // Hindi-order denial: "fail nahi hua", "jaam nahi hai", "dikkat nahi"; after a determiner a following "nahi" is part of the
    // same denial ("koi dikkat nahi bas awaaz"), so it never dangles into "brake ~ nahi"
    // a progressive "raha / rahi / ho raha" closes it too: "tapak nahi raha hai", "fail nahi ho raha"
    const after = NEG.has(t[i + 1]) && (before != null || i + 2 >= t.length || COPULA.has(t[i + 2]) || PROG.has(t[i + 2])) ? i + 1 : null;
    if (before == null && after == null) return;
    // "pehle brake fail nahi tha ab ho gaya": said to happen later in the clause, so it is not denied
    if (after != null && t.slice(after + 1).some((x) => ['ab', 'now', 'phir', 'lekin', 'but'].includes(x))) return;
    drop.add(i); if (before != null) drop.add(before);
    if (after != null) { drop.add(after); let k = after + 1; while (k < t.length && (PROG.has(t[k]) || COPULA.has(t[k]))) drop.add(k++); }
  });
  return t.filter((w, i) => !drop.has(i)).join(' ');
}
/** Normalised text with clearly negated presence words and denied failures removed, clause by clause. */
function normalizeForRules(text) {
  return String(text || '').split(/[,.!?।;\n]+/)
    .map((c) => dropDeniedFailure(dropNegatedClause(L.normalize(c).replace(/\b(clutch|accelerator|race|gas) pedal\b/g, '$1')))) // "clutch pedal zameen tak" is not the brake
    .filter(Boolean).join(' ');
}

function isDanger(sym, norm) {
  if (sym.alwaysDanger) return true;
  const toks = norm.split(' ').filter(Boolean);
  return (sym.danger || []).some((k) => has(toks, k));
}

/** Causes in order: the ones with more of their hint words said first, then the "hot"/"always" answer. */
function orderCauses(sym, norm, when) {
  const toks = norm.split(' ').filter(Boolean);
  const hinted = (c) => (c.hints || []).filter((h) => has(toks, h)).length; // "coolant kam, smell meethi" is two signs of one cause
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
/** Non-danger symptoms that explain an always-danger word: smoke from the exhaust is not smoke from the engine bay. */
const EXPLAINED_BY = { smoke: ['exhaust_smoke'] };
/** A matched symptom that is a danger here, whichever symptom scored highest: a brake failure said next to a horn problem still means stop. */
function dangerSymptom(norm) {
  const toks = norm.split(' ').filter(Boolean);
  // the whole utterance is scanned, not only its best match: an explicit danger phrase always counts ("brake fail"), and so does an
  // always-danger symptom (smoke, fire, a fuel or gas leak) said next to another problem ("dhuan aa raha hai aur gaadi band ho jati
  // hai"), unless a non-danger symptom explains those very words ("silencer se safed dhuan" is exhaust smoke)
  const said = (s) => (s.danger || []).some((k) => has(toks, k));
  const explained = (s) => (EXPLAINED_BY[s.id] || []).some((id) => { const o = KB.SYMPTOMS.find((x) => x.id === id); return o && scoreOf(o, toks) >= scoreOf(s, toks); });
  return KB.SYMPTOMS.filter((s) => scoreOf(s, toks) > 0 && (said(s) || (s.alwaysDanger && !explained(s))))
    .sort((a, b) => scoreOf(b, toks) - scoreOf(a, toks))[0] || null;
}

function diagnose({ text, vehicleText, whenText, state }) {
  const norm = normalizeForRules(text);
  const sym = dangerSymptom(norm) || pickSymptom(norm);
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
    suggestedParts: sym.parts.filter((id) => PARTS_BY_ID[id] && !PARTS_BY_ID[id].cat),
    catalogue: (() => {
      if (sym.alwaysDanger && !sym.parts.length) return []; // stop and get help: nothing to buy
      // never another symptom's parts ("parking brake cable" under a brake complaint); for brakes, a cause the words point at
      // ("pedal naram": air in the line, a fluid leak) with no catalogue part of its own gets none rather than shoe kits
      const toks = norm.split(' ').filter(Boolean);
      const other = (p) => (sym.unless || []).some((u) => !u.includes('~') && L.normalize(p.name).includes(u));
      const top = causes[0]; const pointed = (top.hints || []).some((h) => has(toks, h));
      if (sym.group === 'brakes' && pointed && !partsForCauses([top], vid, 1).length) return [];
      const linked = partsForCauses(causes, vid, 3).filter((p) => !other(p));
      const list = linked.length >= 3 ? linked : linked.concat(CAT.forSymptom(sym.id, vid, { limit: 6 }).filter((p) => !other(p) && !linked.some((x) => x.code === p.code))).slice(0, 3);
      // in the order of the likely causes, each part named with the cause it is for: the catalogue may have no part for the
      // likeliest cause (no clutch plates, only cables), and a cable must not read as the fix for a worn plate
      const causeOf = (p) => causes.slice(0, 3).findIndex((c) => (c.parts || []).some(([id]) => PARTS_BY_ID[id] && PARTS_BY_ID[id].cat && PARTS_BY_ID[id].cat.test(String(p.name || '').toUpperCase())));
      const rank = (ci) => (ci < 0 ? 99 : ci);
      return list.map((p, k) => ({ p, k, ci: causeOf(p) })).sort((a, b) => rank(a.ci) - rank(b.ci) || a.k - b.k)
        .map(({ p, ci }) => (ci >= 0 ? { ...p, forCause: { hi: causes[ci].hi, en: causes[ci].en } } : p));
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

const QTY_WORDS = { ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
/** How many: "2 piece", "teen nag", or a number said right before the part ("do clutch plate"); 1 when not said. */
function parseQty(text, part) {
  const norm = L.normalize(text);
  const num = (w) => (/^\d+$/.test(w) ? parseInt(w, 10) : QTY_WORDS[w] || null);
  const unit = norm.match(/(\d+)\s*(?:piece|pieces|pcs|nag|set|sets|qty)/) || norm.match(/(?:^| )([a-z]+) (?:piece|pieces|pcs|nag|set|sets|qty)(?: |$)/);
  let q = unit ? num(unit[1]) : null;
  if (q == null && part) {
    for (const a of part.aliases || []) {
      const r = (' ' + norm + ' ').match(new RegExp(' (\\d+|[a-z]+) ' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' '));
      if (!r || num(r[1]) == null) continue;
      if (r[1] === 'do' && / de$/.test((' ' + norm + ' ').slice(0, r.index))) continue; // "de do clutch plate": "give", not two
      q = num(r[1]); break;
    }
  }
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
    qty: parseQty(withoutVehicle, clear ? matches[0] : null),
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

/**
 * A starting bill for the mechanic on a job: the parts and labour of the most likely cause of the job's
 * symptom (the same figures the driver's estimate came from). The mechanic edits it before sending.
 */
function billHint({ symptomId, problem, vehicle }) {
  const norm = normalizeForRules(problem || '');
  const sym = (symptomId && KB.SYMPTOMS.find((s) => s.id === symptomId)) || pickSymptom(norm);
  if (!sym) return null;
  const cause = orderCauses(sym, norm, null).find((c) => c.labour || (c.parts && c.parts.length));
  if (!cause) return null;
  const found = L.detectVehicle(vehicle || '') || L.detectVehicle(problem || '');
  const cls = (found && found.cls) || 'light';
  const items = (cause.parts || []).filter(([id]) => PARTS_BY_ID[id]).map(([id, qty]) => {
    const p = PARTS_BY_ID[id];
    return { partId: id, label: p.en, hi: p.hi, qty, price: nice(partPrice(p, cls, found ? found.id : null).price) };
  });
  const labour = cause.labour ? nice(((cause.labour[0] + cause.labour[1]) / 2) * (KB.LABOUR_FACTOR[cls] || 1)) : 0;
  return { cause: { hi: cause.hi, en: cause.en }, items, labour };
}

/** Every symptom the words match, best first: [{ id, hi, en, score }] (the assistant weighs more than the top match). */
function candidates(text, n = 3) {
  const toks = normalizeForRules(text).split(' ').filter(Boolean);
  return KB.SYMPTOMS.map((s) => ({ s, score: scoreOf(s, toks) })).filter((x) => x.score >= 1.5)
    .sort((a, b) => b.score - a.score).slice(0, n).map(({ s, score }) => ({ id: s.id, hi: s.hi, en: s.en, score }));
}

module.exports = { diagnose, matchParts, parseOrder, parseJob, billHint, candidates, KB, _has: has, _pick: pickSymptom, _causeCost: causeCost };
