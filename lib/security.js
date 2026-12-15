'use strict';
const crypto = require('crypto');

// Strict policy: only our own scripts, styles, fonts and API. Google Maps and Razorpay are added
// only when their keys are configured (Maps also needs inline styles for its own map controls).
const BASE = {
  'default-src': ["'self'"], 'script-src': ["'self'"], 'style-src': ["'self'"], 'img-src': ["'self'", 'data:', 'blob:'],
  'font-src': ["'self'"], 'media-src': ["'self'", 'blob:'], 'connect-src': ["'self'"], 'frame-src': ["'none'"], 'manifest-src': ["'self'"],
  'worker-src': ["'self'"], 'object-src': ["'none'"], 'base-uri': ["'self'"], 'form-action': ["'self'"], 'frame-ancestors': ["'none'"],
};
function buildCsp({ maps, razorpay } = {}) {
  const p = JSON.parse(JSON.stringify(BASE));
  if (maps) {
    p['script-src'].push('https://maps.googleapis.com', 'https://maps.gstatic.com');
    p['style-src'].push("'unsafe-inline'", 'https://fonts.googleapis.com');
    p['img-src'].push('https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com', 'https://*.ggpht.com');
    p['connect-src'].push('https://maps.googleapis.com', 'https://*.googleapis.com');
    p['font-src'].push('https://fonts.gstatic.com');
  }
  if (razorpay) {
    p['script-src'].push('https://checkout.razorpay.com');
    p['frame-src'] = ['https://api.razorpay.com', 'https://checkout.razorpay.com'];
    p['connect-src'].push('https://api.razorpay.com', 'https://lumberjack.razorpay.com');
    p['img-src'].push('https://*.razorpay.com');
  }
  return Object.entries(p).map(([k, v]) => k + ' ' + v.join(' ')).join('; ');
}
const CSP = buildCsp();
const csp = () => buildCsp({ maps: !!process.env.GOOGLE_MAPS_API_KEY, razorpay: !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) });

function securityHeaders(req) {
  const h = {
    'Content-Security-Policy': csp(),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), geolocation=(self), camera=(), payment=(self "https://api.razorpay.com")',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  };
  if (req.headers['x-forwarded-proto'] === 'https') h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  return h;
}

/** X-Forwarded-For can be forged, so it is only trusted behind a proxy you control (TRUST_PROXY=1, or on Vercel). */
function clientIp(req, trustProxy) {
  const xf = req.headers['x-forwarded-for'];
  if (trustProxy && xf) return String(xf).split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || '';
}

/** Sliding-window limiter, in memory (per server instance). */
class RateLimiter {
  constructor() {
    this.hits = new Map();
    this.timer = setInterval(() => this.sweep(), 60000);
    if (this.timer.unref) this.timer.unref();
  }
  allow(key, limit, windowMs) {
    const now = Date.now();
    const arr = (this.hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= limit) { this.hits.set(key, arr); return false; }
    arr.push(now); this.hits.set(key, arr);
    return true;
  }
  /** Whole seconds until the next try under this key is allowed again (0 when it is allowed now). */
  retryIn(key, limit, windowMs) {
    const arr = this.hits.get(key) || [];
    if (arr.length < limit) return 0;
    return Math.max(1, Math.ceil((arr[arr.length - limit] + windowMs - Date.now()) / 1000));
  }
  sweep() {
    const now = Date.now();
    for (const [k, v] of this.hits) if (!v.length || now - v[v.length - 1] > 600000) this.hits.delete(k);
  }
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  if (x.length !== y.length) { crypto.timingSafeEqual(x, x); return false; }
  return crypto.timingSafeEqual(x, y);
}

module.exports = { CSP, buildCsp, securityHeaders, clientIp, RateLimiter, safeEqual };
