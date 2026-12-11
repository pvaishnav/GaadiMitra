'use strict';
// Distances and arrival estimates. Google Maps draws the map on the client; the server needs
// no Maps key, so tracking keeps working (with a straight-line estimate) if Maps is unavailable.

const toRad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
function km(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat); const dLng = toRad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)) * 100) / 100;
}

/** Rough arrival time: roads are ~1.3x the straight line, ~25 km/h average in Indian towns, +2 minutes. */
function etaMinutes(distKm) {
  if (distKm == null) return null;
  return Math.max(1, Math.round(((distKm * 1.3) / 25) * 60 + 2));
}

/** Validated location from user input, or null. */
function loc(v) {
  if (!v || typeof v !== 'object') return null;
  // Number(null) is 0, so null/empty coordinates must be rejected before converting
  const n = (x) => (x == null || x === '' ? NaN : Number(x));
  const lat = n(v.lat); const lng = n(v.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const acc = Number(v.acc);
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, acc: Number.isFinite(acc) ? Math.round(acc) : null, at: new Date().toISOString() };
}

/** About 1 km precision: what a mechanic sees before accepting a job. */
function approx(l) { return l ? { lat: Math.round(l.lat * 100) / 100, lng: Math.round(l.lng * 100) / 100 } : null; }

/** A Google Maps directions link (works without any API key). */
function directionsUrl(to) { return to ? `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=driving` : null; }

/** What a rider earns for a delivery: a base fare plus a rate per km from the store to the customer. */
function riderPay(tripKm) {
  const base = Number(process.env.RIDER_BASE_RS || 30); const perKm = Number(process.env.RIDER_PER_KM_RS || 8);
  return Math.round(base + perKm * Math.max(0, Number(tripKm) || 0));
}

module.exports = { km, etaMinutes, loc, approx, directionsUrl, riderPay };
