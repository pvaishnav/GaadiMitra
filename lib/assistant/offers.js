'use strict';
/*
 * Next steps the assistant offers at the end of an answer ("Shall I call a mechanic?", "Order the fuel filter for ₹441?").
 * The model proposes them; this file keeps only what the app can really do for this person, fills in the part's
 * name and price from the app, and, after a diagnosis with none proposed, adds the obvious ones.
 * Tapping an offer sends a message (and the offer itself) back to the agent; an order or a mechanic request still
 * shows its confirmation and runs only after the person approves.
 */
const KB = require('../kb');
const parts = require('./tools/parts');
const { T, vehicleKind } = require('./tools/common');

const KINDS = ['call_mechanic', 'order_part', 'find_garage', 'record_sound', 'take_photo', 'check_status'];
const MAX = 3;

const rs = (n) => '₹' + Number(n).toLocaleString('en-IN');
/** The app's own wording, when the model gave none: a question for the button, and what tapping it says. */
const TEXT = {
  call_mechanic: { label: { hi: 'मैकेनिक बुलाऊँ?', en: 'Shall I call a mechanic?' }, say: { hi: 'हाँ, मेरे पास मैकेनिक बुला दो', en: 'Yes, call a mechanic to me' } },
  order_part: {
    label: { hi: (p) => `${p.name} मँगवा दूँ?${p.price ? ` ${rs(p.price * p.qty)}` : ''}`, en: (p) => `Order ${p.name}${p.qty > 1 ? ` ×${p.qty}` : ''}${p.price ? ` for ${rs(p.price * p.qty)}` : ''}?` },
    say: { hi: (p) => `हाँ, ${p.name} ${p.qty > 1 ? p.qty + ' ' : ''}मँगवा दो`, en: (p) => `Yes, order ${p.qty > 1 ? p.qty + ' ' : 'the '}${p.name}` },
  },
  find_garage: { label: { hi: 'पास के गैराज दिखाऊँ?', en: 'Show garages nearby?' }, say: { hi: 'पास के गैराज और पार्ट्स की दुकानें दिखाओ', en: 'Show me garages and part shops nearby' } },
  record_sound: { label: { hi: 'इंजन की आवाज़ रिकॉर्ड करें?', en: 'Record the engine sound?' }, say: { hi: 'आवाज़ रिकॉर्ड करता हूँ', en: 'I will record the sound' } },
  take_photo: { label: { hi: 'फ़ोटो भेजें?', en: 'Send a photo?' }, say: { hi: 'फ़ोटो भेजता हूँ', en: 'I will send a photo' } },
  check_status: { label: { hi: 'बुकिंग का हाल देखूँ?', en: 'Check your booking?' }, say: { hi: 'मेरी बुकिंग कहाँ तक पहुँची?', en: 'Where is my booking?' } },
};
const pick = (v, lang, p) => { const x = v[lang === 'en' ? 'en' : 'hi']; return typeof x === 'function' ? x(p) : x; };
const DEVANAGARI = /[\u0900-\u097F]/;

/**
 * The script the person is answered in, from their latest message (set by the turn route): 'deva' when they spoke or
 * wrote in Devanagari, 'latin' when they typed Roman letters (English or Hinglish). Unknown: the app's language decides.
 */
const scriptOf = (ctx) => ctx.script || (ctx.lang === 'en' ? 'latin' : 'deva');

/**
 * The offers that can be shown: [{ kind, label, say, code?, qty?, price?, part? }], at most 3, in the model's order
 * (a mechanic first when the vehicle should not be driven).
 * @param {Array|undefined} proposed what the model offered (undefined = it said nothing; [] = it chose none)
 * @param {object} ctx the request context (persona, lang, state, vehicle)
 * @param {object|null} card the diagnosis this turn, or the chat's latest one (its vehicle and whether it may be driven)
 */
function settle(proposed, ctx, card) {
  const script = scriptOf(ctx);
  const lang = script === 'deva' ? 'hi' : ctx.lang === 'en' ? 'en' : 'hi';
  // buttons follow the reply's script: under a Devanagari answer a Roman "Mechanic bulaun?" gives way to the app's Hindi words
  const fits = (x) => script !== 'deva' || DEVANAGARI.test(x);
  const serviceable = ctx.state === KB.ORDER_STATE;
  const list = Array.isArray(proposed) ? proposed : card ? defaults(card, ctx) : []; // defaults only when the model said nothing
  const out = []; const seen = new Set();
  for (const o of list.slice(0, 6)) {
    if (!o || !KINDS.includes(o.kind)) continue;
    let kind = o.kind;
    if (kind === 'call_mechanic' && ctx.persona !== 'customer') continue; // a mechanic is the help
    let part = null;
    if (kind === 'order_part') {
      const r = parts.checkPart(o.code, vehicleKind(T(o.vehicle || (card && card.vehicle) || ctx.vehicle, 60)));
      if (r.error) continue;
      if (!serviceable) { if (ctx.persona !== 'customer') continue; kind = 'find_garage'; } // no delivery here: a shop nearby instead
      else part = { code: r.part.code, name: lang === 'hi' && r.part.name_hi ? r.part.name_hi : r.part.name, qty: Math.max(1, Math.min(10, Math.round(Number(o.qty)) || 1)), price: r.part.price };
    }
    const key = kind + ':' + (part ? part.code : '');
    if (seen.has(key)) continue;
    seen.add(key);
    const own = kind === o.kind; // the model's words fit only the offer it made
    // a price on a button is always the app's: the model's label goes if it names another amount
    const amounts = (x) => (String(x || '').match(/₹\s?[\d,]+/g) || []).map((v) => Number(v.replace(/[^\d]/g, '')));
    const priceOk = (x) => !part || amounts(x).every((n) => n === part.price * part.qty || n === part.price);
    const label = own && T(o.label, 60) && priceOk(o.label) && fits(o.label) ? T(o.label, 60) : pick(TEXT[kind].label, lang, part);
    const say = own && T(o.say, 120) && priceOk(o.say) && fits(o.say) ? T(o.say, 120) : pick(TEXT[kind].say, lang, part);
    out.push({ kind, label, say,
      ...(part ? { code: part.code, qty: part.qty, price: part.price, part: part.name } : {}) });
    if (out.length >= MAX) break;
  }
  // the vehicle must not move: help comes to it first
  if (card && ['no', 'unknown'].includes(card.safe_to_drive)) out.sort((a, b) => (b.kind === 'call_mechanic') - (a.kind === 'call_mechanic'));
  return out;
}

/** After a diagnosis with no offers from the model: what a good mechanic would offer next. */
function defaults(card, ctx) {
  const out = [];
  const urgent = ['no', 'unknown'].includes(card.safe_to_drive) || ['now', 'today'].includes(card.urgency) || card.light === 'red';
  if (ctx.persona === 'customer' && urgent) out.push({ kind: 'call_mechanic' });
  const top = (card.causes || [])[0];
  const p = top && (top.parts || []).find((x) => x.code && x.price_inr != null);
  if (p) out.push({ kind: 'order_part', code: p.code, qty: p.qty || 1 });
  if ((Number(card.confidence) || 0) < 0.6) out.push({ kind: 'record_sound' });
  if (ctx.persona === 'customer' && !urgent && !p) out.push({ kind: 'find_garage' });
  if (ctx.persona === 'customer' && !out.some((o) => o.kind === 'call_mechanic')) out.push({ kind: 'call_mechanic' });
  return out;
}

/** The offer a tapped button sends back, checked: { kind, code?, qty? } or null. */
function accepted(o) {
  if (!o || typeof o !== 'object' || !KINDS.includes(o.kind)) return null;
  return { kind: o.kind, ...(/^[\w-]{1,30}$/.test(String(o.code || '')) ? { code: String(o.code) } : {}), ...(o.qty ? { qty: Math.max(1, Math.min(10, Math.round(Number(o.qty)) || 1)) } : {}) };
}

module.exports = { settle, defaults, accepted, scriptOf, KINDS };
