'use strict';
/* Helpers shared by the assistant's tools. */
const L = require('../../../public/shared/lang.js');

const T = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Tool output for the model: compact JSON. */
const out = (o) => JSON.stringify(o);
/** Whole words, Latin or Devanagari. */
const W = (alts) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${alts})(?![\\p{L}\\p{M}\\p{N}])`, 'iu');
/** Registration numbers reach the model as their last 4 characters only. */
const maskReg = (r) => { const s = T(r, 15).replace(/\s+/g, ''); return s ? '…' + s.slice(-4) : ''; };
const firstName = (n) => T(n, 40).split(' ')[0] || null;

/** Two-wheelers and cars: the app's stock and catalogue are for commercial vehicles. */
const SMALL_VEHICLE = W('bike|motorcycle|motor cycle|motorbike|scooter|scooty|activa|splendor|pulsar|platina|apache|bullet|enfield|yamaha|tvs|honda|maruti|hyundai|car|swift|alto|wagon ?r|baleno|i10|i20|innova|creta|nexon|tiago|scorpio|xuv|बाइक|मोटरसाइकिल|स्कूटर|स्कूटी|कार');

/**
 * What the vehicle is, for parts: { kind: 'cv', id, name, cls } for the commercial vehicles the catalogue knows,
 * { kind: 'small' } for a two-wheeler or a car, { kind: 'unknown' } otherwise.
 */
function vehicleKind(...texts) {
  const xs = texts.map((x) => T(x, 120)).filter(Boolean);
  for (const x of xs) { const v = L.detectVehicle(x); if (v && !(v.alias === 'pickup' && !/(bolero|mahindra|maxx)\s+pick/i.test(x))) return { kind: 'cv', id: v.id, name: v.name, cls: v.cls }; }
  return xs.some((x) => SMALL_VEHICLE.test(x)) ? { kind: 'small' } : { kind: 'unknown' };
}

/** The citation ids the tools returned in this thread so far (from their JSON results). */
function sourceIds(messages) {
  const ids = new Set();
  for (const m of messages || []) {
    if (!m || m._getType?.() !== 'tool' && m.type !== 'tool') continue;
    let o = null; try { o = JSON.parse(typeof m.content === 'string' ? m.content : ''); } catch (e) { o = null; }
    for (const s of (o && o.sources) || []) if (s && s.id) ids.add(String(s.id));
  }
  return ids;
}

/** True once this chat has had an emergency (the safety floor's alert, or the emergency card from the model). */
function hadEmergency(messages) {
  return (messages || []).some((m) => {
    const t = m._getType?.() || m.type;
    if (t === 'tool') return m.name === 'emergency_protocol' && m.status !== 'error';
    if (t === 'human') { const c = typeof m.content === 'string' ? m.content : (m.content || []).map((b) => (b && b.text) || '').join(' '); return c.includes('<safety_alert>'); }
    return false;
  });
}

module.exports = { T, out, W, maskReg, firstName, vehicleKind, SMALL_VEHICLE, sourceIds, hadEmergency };
