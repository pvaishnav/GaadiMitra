'use strict';
/*
 * The safety floor: the one deterministic check that runs before the model. The app's reviewed rules (lib/engine.js)
 * look for a sure danger in the person's words (fire, brake or steering failure, a fuel or gas leak, a stuck throttle,
 * smoke from the engine bay). When they find one, the emergency card (public/shared/emergency.js: moving or stopped,
 * air or hydraulic brakes) goes to the screen first and the model is told it is an emergency.
 *
 * A recall or a what-if ("agar brake fail ho jaye to?") is not an emergency happening now, unless words place it now.
 */
const engine = require('../engine');
const E = require('../../public/shared/emergency.js');
const L = require('../../public/shared/lang.js');

/** Whole words, Latin or Devanagari. */
const W = (alts) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${alts})(?![\\p{L}\\p{M}\\p{N}])`, 'iu');
const RECALL = W('wali baat|bola tha|bole the|kaha tha|bataya tha|pehle bola|pehle bataya|earlier|what did i|did i say|i said|बताया था|बोला था|कहा था');
const HYPO = W('suppose|maan lo|what if|kya hoga agar|hypothetically|in case|agar kabhi|agar aisa|मान लो|अगर कभी|अगर ऐसा');
const IF_THEN = /(?:^|\s)(?:agar|अगर)\s.{0,60}?\s(?:ho jaye|ho jaaye|ho jae|ho jaate|ho jate|hua to|hua toh|ho to|ho toh|ho gaya to|ho gaya toh|ho gaye to|ho gaye toh|हो जाए|हो जाये|हुआ तो|हो तो)(?=\s|$|[,.?!।])/i;
const NOW = W('abhi|right now|is waqt|is samay|currently|at the moment|chal rahi hai|chal raha hai|chal rahi|chal raha|highway pe|highway par|अभी|इस वक्त|इस समय');
/** Smoke counts as a danger only with a place that burns; smoke with no place said may be exhaust smoke (the model asks). */
const SMOKE_WHERE = W('bonnet|engine|cabin|wire|wires|wiring|dashboard|seat|neeche|niche|under|underneath|battery|aag|fire|flame|flames|jal|jala|jalne|jalti|burning|burn|gandh|smell|बोनट|इंजन|केबिन|तार|वायर|नीचे|आग|जल|जला|जलने|गंध|बैटरी');

const notNow = (t) => (RECALL.test(t) || HYPO.test(t) || IF_THEN.test(t)) && !NOW.test(t);

/**
 * @returns {null | { symptom: {id, hi, en}, plan, vehicle }} a sure danger in these words, with the emergency plan
 */
function check(text, vehicleText) {
  const words = String(text || '').slice(0, 800);
  if (!words.trim() || notNow(words)) return null;
  const r = engine.diagnose({ text: words, vehicleText: String(vehicleText || '').slice(0, 80) });
  if (!r || r.status !== 'danger' || !r.symptom) return null;
  if (r.symptom.id === 'smoke' && !SMOKE_WHERE.test(words)) return null;
  const v = L.detectVehicle(String(vehicleText || '')) || L.detectVehicle(words);
  const plan = E.plan({ text: words, symptomId: r.symptom.id, vehicle: String(vehicleText || (v && v.name) || ''), vehicleClass: v ? v.cls : null });
  return { symptom: { id: r.symptom.id, hi: r.symptom.hi, en: r.symptom.en }, plan, vehicle: r.vehicle || (v && v.name) || null };
}

/** What the model is told when the safety floor fired. */
function alertFor(d) {
  return `The app's safety rules found a likely emergency in these words: ${d.symptom.en}${d.plan.moving ? ', and the vehicle may still be moving' : ''}. `
    + 'The emergency card with the first steps and the 112 button is already on the person\'s screen. Do not contradict it and never say the vehicle can be driven. '
    + 'Answer short and calm: repeat the single most important step, check they are safe, then help (offer to request a mechanic to come to them). '
    + 'If their words show this is clearly not an emergency (for example they only asked what to do in such a case), say so gently.';
}

/** Hazards the model may raise itself (emergency_protocol) mapped to the rules' symptom ids the plan understands. */
const HAZARD_SYMPTOM = { brake: 'brake', steering: 'steering', throttle: 'stuck_throttle', fire: 'fire', fuel_leak: 'fuel_leak', gas_leak: 'gas_smell', overheat: 'overheat', tyre: 'tyre_burst', other: 'ai' };

function planFor({ hazard, moving, words, vehicle }) {
  const v = L.detectVehicle(String(vehicle || '')) || L.detectVehicle(String(words || ''));
  return E.plan({ text: String(words || ''), symptomId: HAZARD_SYMPTOM[hazard] || 'ai', moving: typeof moving === 'boolean' ? moving : undefined, vehicle: String(vehicle || ''), vehicleClass: v ? v.cls : null });
}

/**
 * The rules check (/api/diagnose) for a moving vehicle: the plan's first steps (null once it has stopped, when the usual stop
 * steps apply). Same fields as before: moving, system, advice, nextStep, emergency.
 */
function movingAdvice(text, symptomId, vehicle) {
  const v = L.detectVehicle(String(vehicle || '')) || L.detectVehicle(String(text || ''));
  const e = E.plan({ text: String(text || '').slice(0, 600), symptomId, vehicle: String(vehicle || '').slice(0, 80), vehicleClass: v ? v.cls : null });
  if (!e.moving) return null;
  const STOP = { hi: 'खतरा है: गाड़ी तुरंत सुरक्षित जगह रोकें और इंजन बंद करें।', en: 'Danger: stop the vehicle in a safe place now and switch off the engine.' };
  return { moving: E.movingKey(e), system: e.system, advice: { hi: e.steps.hi.join(' '), en: e.steps.en.join(' ') }, nextStep: { ...(e.after || STOP) }, emergency: e };
}

module.exports = { check, alertFor, planFor, notNow, movingAdvice, HAZARD_SYMPTOM };
