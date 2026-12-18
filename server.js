'use strict';
/*
 * Gaadi Mitra server.
 * No npm dependencies: plain Node http, a validated JSON API, static files with caching and gzip,
 * strict security headers, per-IP rate limits and structured logs. Needs no secret keys.
 * Optional settings are listed in env.example.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const engine = require('./lib/engine');
const catalogue = require('./lib/catalogue');
const auth = require('./lib/auth');
const pay = require('./lib/payments');
const registerPlatform = require('./lib/platform');
const stt = require('./lib/stt');
const store = require('./lib/store');
const log = require('./lib/log');
const { securityHeaders, clientIp, RateLimiter, safeEqual } = require('./lib/security');
const L = require('./public/shared/lang.js');
const pkg = require('./package.json');

const { KB } = engine;
const PORT = parseInt(process.env.PORT || '3000', 10);
// On Vercel the function runtime may reach the server over IPv6 localhost, so
// bind dual-stack (no host) there instead of IPv4-only 0.0.0.0.
const HOST = process.env.HOST || (process.env.VERCEL ? undefined : '0.0.0.0');
const ADMIN_PIN = process.env.ADMIN_PIN || '';
const IS_PROD = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
const TRUST_PROXY = process.env.TRUST_PROXY === '1' || !!process.env.VERCEL;
const PUBLIC = path.join(__dirname, 'public');
const STARTED = Date.now();
const limiter = new RateLimiter();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);

class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; this.extra = null; }
}
const need = (cond, code = 'bad_request') => { if (!cond) throw new HttpError(400, code); };
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const partById = (id) => KB.PARTS.find((p) => p.id === id);
const needRole = (ctx, roles) => {
  if (!ctx || !ctx.user) throw new HttpError(401, 'login_required');
  if (!roles.includes(ctx.user.role) && ctx.user.role !== 'admin') throw new HttpError(403, 'forbidden');
  return ctx.user;
};

// ---------------------------------------------------------------- helpers --
function send(req, res, code, body, type, extra) {
  const isBuf = Buffer.isBuffer(body) || typeof body === 'string';
  const payload = isBuf ? body : JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...securityHeaders(req),
    ...(extra || {}),
  });
  res.end(req.method === 'HEAD' ? undefined : payload);
}

function readBody(req, maxBytes = 50 * 1024) {
  return new Promise((resolve, reject) => {
    // On Vercel the body is already parsed (req.body); everywhere else we read the stream.
    if (req.body !== undefined && req.body !== null) {
      let b = req.body;
      if (Buffer.isBuffer(b)) b = b.toString('utf8');
      if (typeof b === 'string') { try { b = b ? JSON.parse(b) : {}; } catch (e) { return reject(new HttpError(400, 'bad_json')); } }
      return resolve(b && typeof b === 'object' && !Array.isArray(b) ? b : {});
    }
    if (req.readableEnded) return resolve({});
    let size = 0; let tooBig = false; const chunks = [];
    req.on('data', (c) => {
      if (tooBig) return; // keep draining so the client can read our 413 answer
      size += c.length;
      if (size > maxBytes) { tooBig = true; chunks.length = 0; reject(new HttpError(413, 'too_large')); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (tooBig) return;
      if (!chunks.length) return resolve({});
      try {
        const b = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(b && typeof b === 'object' && !Array.isArray(b) ? b : {});
      } catch (e) { reject(new HttpError(400, 'bad_json')); }
    });
    req.on('error', () => reject(new HttpError(400, 'bad_request')));
  });
}

function requireAdmin(req, ip, ctx) {
  if (!limiter.allow('admin:' + ip, 30, 60000)) throw new HttpError(429, 'rate_limited');
  if (ctx && ctx.user && ctx.user.role === 'admin') return;
  if (!ADMIN_PIN) {
    // Safe by default: in production the admin page stays off until a PIN is set.
    if (IS_PROD) throw new HttpError(503, 'admin_disabled');
    return;
  }
  if (!safeEqual(req.headers['x-admin-pin'] || '', ADMIN_PIN)) {
    if (!limiter.allow('adminfail:' + ip, 8, 600000)) throw new HttpError(429, 'rate_limited');
    throw new HttpError(401, 'pin_required');
  }
}

// ---------------------------------------------------------- optional voice --
// Studio voices are named people with an Indian accent. The phone picks one by id; anything else is refused.
// Sarvam (Bulbul) is made in India for Indian languages, so it is preferred when its key is set.
const SARVAM_VOICES = [['ritu', 'Ritu', 'f'], ['priya', 'Priya', 'f'], ['kavya', 'Kavya', 'f'], ['shubh', 'Shubh', 'm'], ['aditya', 'Aditya', 'm'], ['rahul', 'Rahul', 'm']];
const OPENAI_VOICES = [['coral', 'Coral', 'f'], ['shimmer', 'Shimmer', 'f'], ['ash', 'Ash', 'm'], ['onyx', 'Onyx', 'm']];

function ttsProvider() {
  if (process.env.SARVAM_API_KEY) return 'sarvam';
  if (process.env.ELEVENLABS_API_KEY && (process.env.ELEVENLABS_VOICE_ID || process.env.ELEVENLABS_VOICES)) return 'elevenlabs';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
}

/** [{id, name, gender, ref}] for the active provider; the first one is the default. */
function ttsVoices(provider = ttsProvider()) {
  const row = ([ref, name, gender]) => ({ id: ref, name, gender, ref });
  if (provider === 'sarvam') return SARVAM_VOICES.map(row);
  if (provider === 'openai') {
    const pick = process.env.OPENAI_TTS_VOICE;
    const list = OPENAI_VOICES.map(row);
    return pick && !list.some((v) => v.ref === pick) ? [{ id: pick, name: pick, gender: '', ref: pick }, ...list] : list.sort((x, y) => (y.ref === pick) - (x.ref === pick));
  }
  if (provider === 'elevenlabs') {
    // ELEVENLABS_VOICES="Ananya:f:<voiceId>,Raju:m:<voiceId>" (pick Indian voices from the ElevenLabs voice library)
    const list = String(process.env.ELEVENLABS_VOICES || '').split(',').map((x) => x.trim().split(':')).filter((x) => x.length === 3 && x[0] && x[2])
      .map(([name, g, ref], i) => ({ id: 'v' + (i + 1), name: name.slice(0, 30), gender: /^f/i.test(g) ? 'f' : /^m/i.test(g) ? 'm' : '', ref }));
    if (process.env.ELEVENLABS_VOICE_ID && !list.some((v) => v.ref === process.env.ELEVENLABS_VOICE_ID)) list.unshift({ id: 'v0', name: 'Studio', gender: '', ref: process.env.ELEVENLABS_VOICE_ID });
    return list;
  }
  return [];
}

async function handleTts(req, res, body, ip) {
  const provider = ttsProvider();
  if (!provider) return send(req, res, 501, { error: 'key_not_set' });
  if (!limiter.allow('tts:' + ip, 40, 60000) || !limiter.allow('tts-day:' + ip, Number(process.env.TTS_DAILY_LIMIT || 4000), 86400000)) throw new HttpError(429, 'rate_limited');
  const text = str(body.text, 400);
  need(text, 'no_text');
  const hi = body.lang !== 'en';
  const voices = ttsVoices(provider);
  const voice = body.voice ? voices.find((v) => v.id === body.voice) : voices[0];
  if (!voice) throw new HttpError(400, 'bad_voice');
  try {
    let r;
    if (provider === 'sarvam') {
      r = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language_code: hi ? 'hi-IN' : 'en-IN', speaker: voice.ref, model: process.env.SARVAM_TTS_MODEL || 'bulbul:v3' }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) { log('warn', 'tts provider error', { provider, status: r.status }); return send(req, res, 502, { error: 'tts_failed' }); }
      const j = await r.json();
      const audio = j && Array.isArray(j.audios) && j.audios[0];
      if (!audio) { log('warn', 'tts provider sent no audio', { provider }); return send(req, res, 502, { error: 'tts_failed' }); }
      return send(req, res, 200, Buffer.from(audio, 'base64'), 'audio/wav');
    }
    if (provider === 'openai') {
      r = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts',
          voice: voice.ref,
          input: text,
          instructions: hi
            ? 'Speak natural, warm Hindi with an Indian accent, like a friendly, experienced mechanic helping a driver. Calm, clear, moderate pace.'
            : 'Speak clear, warm English with a natural Indian accent, like a friendly mechanic helping a driver. Moderate pace.',
          response_format: 'mp3',
        }),
        signal: AbortSignal.timeout(15000),
      });
    } else {
      r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voice.ref) + '?output_format=mp3_44100_128', {
        method: 'POST',
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2', ...(hi ? { language_code: 'hi' } : {}) }),
        signal: AbortSignal.timeout(15000),
      });
    }
    if (!r.ok) { log('warn', 'tts provider error', { provider, status: r.status }); return send(req, res, 502, { error: 'tts_failed' }); }
    return send(req, res, 200, Buffer.from(await r.arrayBuffer()), 'audio/mpeg');
  } catch (e) {
    log('warn', 'tts request failed', { provider, err: e.message });
    return send(req, res, 502, { error: 'tts_failed' });
  }
}

// ------------------------------------------------------------------ routes --
/** Support line for the in-app Help sheet: SUPPORT_PHONE (tel: link) and SUPPORT_WHATSAPP (wa.me link). null when neither is set. */
function supportConfig() {
  const digits = (v) => String(v || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  const phone = digits(process.env.SUPPORT_PHONE);
  let wa = digits(process.env.SUPPORT_WHATSAPP).replace(/^\+/, '');
  if (/^[6-9]\d{9}$/.test(wa)) wa = '91' + wa; // wa.me needs the country code; a bare Indian mobile number gets +91
  const out = { phone: /^\+?\d{6,15}$/.test(phone) ? phone : null, whatsapp: /^\d{8,15}$/.test(wa) ? wa : null };
  return out.phone || out.whatsapp ? out : null;
}

const routes = {
  'GET /api/health': async () => {
    let storage = 'ok';
    try { await store.ping(); } catch (e) { storage = 'unavailable'; }
    return { ok: storage === 'ok', version: pkg.version, uptime: Math.round((Date.now() - STARTED) / 1000), storage: store.kind, storageStatus: storage };
  },

  'GET /api/config': async () => ({
    version: pkg.version,
    orderState: KB.ORDER_STATE,
    // the money rules of a parts order: minimum, delivery fee and the total above which delivery is free
    orderRules: (({ minOrder, deliveryFee, freeAbove }) => ({ minOrder, deliveryFee, freeAbove }))(require('./lib/ops').cfg()),
    states: KB.STATES,
    parts: KB.PARTS.map(({ aliases, ...p }) => p),
    symptomChips: KB.SYMPTOM_CHIPS,
    vehicles: L.VEHICLES.map((v) => ({ id: v.id, name: v.name, hi: v.hi })),
    tts: ttsProvider() ? { provider: ttsProvider(), voices: ttsVoices().map(({ id, name, gender }) => ({ id, name, gender })) } : null,
    catalogue: { source: catalogue.source, parts: catalogue.count },
    // the Maps key is public by design: restrict it to your domain in Google Cloud
    mapsKey: process.env.GOOGLE_MAPS_API_KEY || null,
    support: supportConfig(),
    payments: { online: pay.enabled(), keyId: pay.keyId(), offline: pay.OFFLINE_METHODS },
    credit: require('./lib/credit').enabled() ? { ...require('./lib/credit').limits(), checkoutNote: process.env.CREDIT_CHECKOUT_NOTE === '1' } : (process.env.CREDIT_CHECKOUT_NOTE === '1' ? { checkoutNote: true } : null),
    push: require('./lib/push').enabled(),
    ai: require('./lib/llm').enabled() ? { freeLimit: Number(process.env.AI_FREE_PER_MONTH === undefined || process.env.AI_FREE_PER_MONTH === '' ? 3 : process.env.AI_FREE_PER_MONTH) } : null,
    assistant: require('./lib/assistant/routes').enabled(),
    signIn: { sms: auth.smsConfigured(), whatsapp: auth.waConfigured(), demoCodes: process.env.OTP_DEMO === '1' },
    // fleet and rider sign-ups stay invitation-only until the owner opens them: OPEN_SIGNUPS=fleet,rider
    signups: String(process.env.OPEN_SIGNUPS || '').split(',').map((x) => x.trim()).filter((x) => ['fleet', 'rider'].includes(x)),
    // speech-to-text through our server (Wispr Flow first). null = the browser's own recognition is used.
    demo: require('./lib/demo').enabled() ? { personas: require('./lib/demo').PERSONAS } : null,
    stt: stt.providers().length ? { providers: stt.providers(), primary: stt.providers()[0] } : null,
  }),

  // Speech to text: 16 kHz WAV (base64) in, text out. Wispr Flow first, then the next configured provider.
  'POST /api/stt': async (b, req, ip) => {
    if (!stt.providers().length) throw new HttpError(501, 'key_not_set');
    if (!limiter.allow('stt:' + ip, 40, 60000) || !limiter.allow('stt-day:' + ip, Number(process.env.STT_DAILY_LIMIT || 500), 86400000)) throw new HttpError(429, 'rate_limited');
    const b64 = typeof b.audio === 'string' ? b.audio.replace(/^data:audio\/\w+;base64,/, '') : '';
    need(b64 && b64.length < 2400000 && /^[A-Za-z0-9+/=]+$/.test(b64.slice(0, 2000)), 'bad_audio');
    const wav = stt.inspectWav(Buffer.from(b64, 'base64'));
    need(wav && wav.seconds > 0.2 && wav.seconds <= 30, 'bad_audio');
    try {
      const out = await stt.transcribe(b64, b.lang === 'en' ? 'en' : 'hi');
      return { text: out.text, provider: out.provider, fallbackFrom: out.tried, detected: out.detected, seconds: Math.round(wav.seconds * 10) / 10 };
    } catch (e) { throw new HttpError(e.status || 502, e.message === 'key_not_set' ? 'key_not_set' : 'stt_failed'); }
  },

  'POST /api/diagnose': async (b) => {
    const text = str(b.text, 400);
    need(text, 'text_required');
    const r = engine.diagnose({ text, vehicleText: str(b.vehicleText, 80), whenText: str(b.whenText, 80), state: str(b.state, 40) });
    const mv = r && r.status === 'danger' ? require('./lib/assistant/safety').movingAdvice([text, str(b.whenText, 80)].join(' '), r.symptom && r.symptom.id, str(b.vehicleText, 80) || (r.vehicle && r.vehicle.name) || '') : null; // air or hydraulic steps by vehicle
    return mv ? { ...r, ...mv } : r; // brakes gone while still moving: keep the engine on, pump the brake, gears down
  },

  'POST /api/parse-order': async (b) => {
    const text = str(b.text, 400);
    need(text, 'text_required');
    const r = engine.parseOrder(text);
    const out = { ...r, matches: r.matches.map(({ aliases, ...p }) => p) };
    // Rules found nothing: ask the AI model to pick the right part from the priced list + the CI catalogue.
    if (!out.matches.length && !out.catalogue.length) {
      const llm = require('./lib/llm');
      if (llm.inventoryReady()) {
        try {
          const v = L.detectVehicle(text);
          const cands = KB.PARTS.map((p) => `id:${p.id} — ${p.en} / ${p.hi}`)
            .concat(catalogue.search(text, v ? v.id : null, { limit: 10 }).map((c) => `code:${c.code} — ${c.name}${c.spec ? ' (' + c.spec + ')' : ''}`));
          const pick = await llm.parsePart(text, cands);
          const part = KB.PARTS.find((p) => p.id === pick.pick);
          if (part) {
            out.matches = [part].map(({ aliases, ...p }) => p);
            out.clear = true;
            out.qty = pick.qty;
            if (!out.vehicle && pick.vehicle) out.vehicle = pick.vehicle;
            out.ai = true;
          } else {
            const cat = catalogue.search(text, v ? v.id : null, { limit: 10 }).find((c) => c.code === pick.pick);
            if (cat) { out.catalogue = [cat]; out.qty = pick.qty; out.ai = true; }
          }
        } catch (e) { /* the model is unavailable or unsure: hand back the (empty) rule result and let the voice flow retry */ }
      }
    }
    return out;
  },

  'POST /api/parse-job': async (b) => {
    const text = str(b.text, 400);
    need(text, 'text_required');
    return engine.parseJob(text);
  },

  // Search the parts catalogue: /api/catalogue?q=clutch cable&vehicle=ace
  'GET /api/catalogue': async (b, req, ip, url) => {
    const q = (url.searchParams.get('q') || '').slice(0, 120);
    const vehicle = (url.searchParams.get('vehicle') || '').slice(0, 20) || null;
    const code = (url.searchParams.get('code') || '').slice(0, 20);
    if (code) { const one = catalogue.get(code); return { vehicle, parts: one ? [one] : [] }; } // one part by its code (an order sheet opened on it)
    need(q || vehicle, 'query_required');
    if (!q) return { vehicle, parts: catalogue.forVehicle(vehicle).slice(0, 100) };
    return { vehicle, parts: catalogue.search(q, vehicle, { limit: 20 }) };
  },

  'POST /api/waitlist': async (b, req, ip) => {
    if (!limiter.allow('waitlist:' + ip, 8, 600000)) throw new HttpError(429, 'rate_limited');
    need(b.consent === true, 'consent_required'); // the person agreed to be contacted
    const phone = L.parsePhone(str(b.phone, 80));
    need(phone, 'bad_phone');
    const state = KB.STATES.includes(b.state) ? b.state : 'Other';
    const row = await store.add('waitlist', {
      id: await store.nextId('WL'), phone, state, partId: str(b.partId, 40), vehicle: str(b.vehicle, 60), createdAt: new Date().toISOString(),
    });
    return [201, { id: row.id }];
  },

  // A mechanic's own voice-logged work (owner, vehicle, work, amount). Private to that mechanic.
  'POST /api/service-log': async (b, req, ip, url, ctx) => {
    const u = needRole(ctx, ['mechanic']);
    const amount = Number.isInteger(b.amount) ? b.amount : parseInt(b.amount, 10);
    need(str(b.owner, 60), 'owner_required');
    need(str(b.vehicle, 60), 'vehicle_required');
    need(amount >= 1 && amount <= 500000, 'bad_amount');
    // the work as the mechanic said it, plus both languages when it is a known part ("replaced clutch plate" / "क्लच प्लेट बदली"),
    // so the mechanic's history and the driver's service book can show it in each reader's language
    const wi = b.workI18n && typeof b.workI18n === 'object' ? { hi: str(b.workI18n.hi, 120), en: str(b.workI18n.en, 120) } : null;
    const job = await store.add('services', {
      id: await store.nextId('SV'), mechanicId: u.id, owner: str(b.owner, 60), vehicle: str(b.vehicle, 60),
      work: str(b.work, 120), ...(wi && wi.hi && wi.en ? { workI18n: wi } : {}), partId: str(b.partId, 40), amount, createdAt: new Date().toISOString(),
    });
    return [201, job];
  },

  'POST /api/reminders': async (b, req, ip, url, ctx) => {
    const u = needRole(ctx, ['mechanic']);
    const job = await store.get('services', str(b.jobId, 20));
    if (!job || (job.mechanicId !== u.id && u.role !== 'admin')) throw new HttpError(404, 'unknown_job');
    const months = Math.min(12, Math.max(1, parseInt(b.months, 10) || 3));
    const due = new Date(); due.setMonth(due.getMonth() + months);
    const row = await store.add('reminders', { id: await store.nextId('RM'), jobId: job.id, mechanicId: u.id, owner: job.owner, vehicle: job.vehicle, due: due.toISOString().slice(0, 10) });
    return [201, row];
  },

  'GET /api/history': async (b, req, ip, url, ctx) => {
    const u = needRole(ctx, ['mechanic']);
    const vehicle = (url.searchParams.get('vehicle') || '').toLowerCase().slice(0, 60);
    const owner = (url.searchParams.get('owner') || '').toLowerCase().slice(0, 60);
    const rows = await store.list('services', 1000);
    return rows.filter((j) => j.mechanicId === u.id && j.vehicle.toLowerCase() === vehicle && j.owner.toLowerCase() === owner).slice(0, 10);
  },

  // "Was this helpful?" on a diagnosis. Aggregated in admin so wrong diagnoses can be spotted and fixed.
  'POST /api/feedback': async (b, req, ip) => {
    if (!limiter.allow('feedback:' + ip, 20, 600000)) throw new HttpError(429, 'rate_limited');
    need(typeof b.helpful === 'boolean', 'bad_request');
    const symptom = str(b.symptom, 40);
    need(KB.SYMPTOMS.some((s) => s.id === symptom), 'unknown_symptom');
    await store.add('feedback', { id: await store.nextId('FB'), helpful: b.helpful, symptom, vehicle: str(b.vehicle, 60), light: str(b.light, 10), createdAt: new Date().toISOString() });
    return [201, { ok: true }];
  },

  'GET /api/admin': async (b, req, ip, url, ctx) => {
    requireAdmin(req, ip, ctx);
    const [totals, waitlist, orders, jobs, feedback] = await Promise.all([
      store.counts(), store.list('waitlist', 100), store.list('orders', 50), store.list('services', 50), store.list('feedback', 200),
    ]);
    const byState = {};
    waitlist.forEach((w) => { byState[w.state] = (byState[w.state] || 0) + 1; });
    const fb = {};
    // the admin reads symptoms by name, not by id
    const symLabel = (id) => { const k = KB.SYMPTOMS.find((x) => x.id === id); return k ? { hi: k.hi, en: k.en } : null; };
    feedback.forEach((f) => { fb[f.symptom] = fb[f.symptom] || { symptom: f.symptom, label: symLabel(f.symptom), helpful: 0, notHelpful: 0 }; fb[f.symptom][f.helpful ? 'helpful' : 'notHelpful'] += 1; });
    return { totals, waitlistByState: byState, waitlist, orders, jobs, feedback: Object.values(fb), storage: store.kind };
  },

  // Erase one record (for example when someone asks for their phone number to be removed).
  'POST /api/admin/delete': async (b, req, ip, url, ctx) => {
    requireAdmin(req, ip, ctx);
    const table = str(b.table, 20);
    need(['waitlist', 'orders', 'services', 'reminders', 'feedback'].includes(table), 'bad_table');
    const removed = await store.remove(table, str(b.id, 30));
    return { removed };
  },
};

// ------------------------------------------------------------------ router --
const table = [];
function route(method, pattern, handler) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/[.]/g, '\\.').replace(/:(\w+)/g, (m, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  table.push({ method, re, keys, handler });
}
// simple routes defined above take (body, req, ip, url, ctx)
Object.entries(routes).forEach(([k, h]) => { const [m, p] = k.split(' '); route(m, p, (c) => h(c.body, c.req, c.ip, c.url, c)); });
const platformDeps = { store, HttpError, need, str, limiter, KB, route };
require('./lib/demo').attach(platformDeps); // pitch demo data and autopilot, only when DEMO_MODE=1
registerPlatform(route, platformDeps);
/**
 * Calls an API handler from inside the server as `user` (the assistant's tools use it), so ownership, prices and limits
 * are checked exactly as for the app's own buttons. Returns { status, data }; throws the handler's HttpError.
 */
async function internal(user, method, target, body) {
  const url = new URL(target, 'http://internal');
  const hit = match(method, url.pathname);
  if (!hit.handler) throw new HttpError(404, 'not_found');
  const ctx = { req: { headers: {}, socket: {} }, res: null, ip: 'internal:' + (user && user.id), url, params: hit.params, user, secure: true, setCookie: () => {}, body: body || {}, internal: true };
  const out = await hit.handler(ctx);
  const [status, data] = Array.isArray(out) && typeof out[0] === 'number' ? out : [200, out];
  return { status, data };
}
/** A server-sent event stream on this request: send(event, data), end(). Keeps proxies from closing a quiet stream. */
function openStream(c) {
  const { req, res } = c;
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive', ...securityHeaders(req) });
  let open = true;
  res.on('close', () => { open = false; });
  const ping = setInterval(() => { if (open) res.write(': ping\n\n'); }, 15000);
  return {
    send(event, data) { if (open) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); },
    end() { clearInterval(ping); if (open) res.end(); open = false; },
  };
}
const assistantRoutes = require('./lib/assistant/routes');
assistantRoutes(route, { ...platformDeps, internal, openStream });
function match(method, pathname) {
  let known = false;
  for (const r of table) {
    const m = r.re.exec(pathname);
    if (!m) continue;
    known = true;
    if (r.method !== method) continue;
    const params = {};
    r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    return { handler: r.handler, params };
  }
  return { known };
}
function readRaw(req) {
  return new Promise((resolve, reject) => {
    if (typeof req.rawBody === 'string') return resolve(req.rawBody);
    if (req.readableEnded) return resolve(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size <= 200 * 1024) chunks.push(c); });
    req.on('end', () => (size > 200 * 1024 ? reject(new HttpError(413, 'too_large')) : resolve(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', () => reject(new HttpError(400, 'bad_request')));
  });
}

// ------------------------------------------------------------------ static --
const gzipCache = new Map();

function serveStatic(req, res, pathname, status) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(req, res, 403, 'Forbidden', 'text/plain; charset=utf-8');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      if (status === 404) return send(req, res, 404, 'Not found', 'text/plain; charset=utf-8');
      return serveStatic(req, res, '/404.html', 404);
    }
    const ext = path.extname(file);
    const etag = 'W/"' + st.size.toString(16) + '-' + Math.round(st.mtimeMs).toString(16) + '"';
    const long = rel.startsWith('/fonts/') || rel.startsWith('/icons/');
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      ETag: etag,
      'Cache-Control': long ? 'public, max-age=604800' : 'no-cache', // no-cache = always revalidate (fast 304)
      ...securityHeaders(req),
    };
    if (status !== 404 && req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    fs.readFile(file, (e, data) => {
      if (e) return send(req, res, 500, { error: 'server_error' });
      let body = data;
      if (COMPRESSIBLE.has(ext) && data.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        const key = file + etag;
        if (!gzipCache.has(key)) gzipCache.set(key, zlib.gzipSync(data, { level: 9 }));
        body = gzipCache.get(key);
        headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding';
      }
      headers['Content-Length'] = body.length;
      res.writeHead(status || 200, headers);
      res.end(req.method === 'HEAD' ? undefined : body);
    });
  });
}

// ------------------------------------------------------------------ server --
// launch checks (lib/launch.js): unsafe production settings stop the server, or on Vercel answer 503
const launch = require('./lib/launch').check(process.env, store.kind, store.pg);
if (launch.marketOff) process.env.MARKETPLACE_ENABLED = '0'; // not ready for production: the market answers 503, everything else runs
const server = http.createServer(async (req, res) => {
  if (launch.errors.length) return send(req, res, 503, { error: { code: 'not_configured', message: 'This server is not configured for production. See the server log.' } });
  const started = Date.now();
  const id = crypto.randomBytes(4).toString('hex');
  const ip = clientIp(req, TRUST_PROXY);
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (e) { return send(req, res, 400, { error: 'bad_request' }); }
  res.setHeader('X-Request-Id', id);
  res.on('finish', () => {
    if (url.pathname.startsWith('/api/') || res.statusCode >= 400) {
      log('info', 'request', { id, method: req.method, path: url.pathname, status: res.statusCode, ms: Date.now() - started });
    }
  });

  try {
    if (url.pathname.startsWith('/api/')) {
      if (!limiter.allow('api:' + ip, Number(process.env.API_PER_MIN || 240), 60000)) throw new HttpError(429, 'rate_limited');
      const key = req.method + ' ' + url.pathname;
      if (key === 'POST /api/tts') return await handleTts(req, res, await readBody(req), ip);
      const hit = match(req.method, url.pathname);
      if (!hit.handler) throw new HttpError(hit.known ? 405 : 404, hit.known ? 'method_not_allowed' : 'not_found');
      const isWebhook = url.pathname === '/api/payments/razorpay/webhook' || url.pathname === '/api/credit/webhook';
      // JSON-only POSTs: a cross-site form cannot send these with the session cookie (CSRF guard)
      if (req.method === 'POST' && !isWebhook && req.headers['content-length'] !== '0' && (req.headers['content-length'] || req.headers['transfer-encoding'])
        && !/application\/json/.test(req.headers['content-type'] || '')) throw new HttpError(415, 'json_required');
      const sess = auth.readSession(req);
      let user = sess ? await store.get('users', sess.uid) : null;
      if (user && user.blocked) user = null;
      const ctx = {
        req, res, ip, url, params: hit.params, user, secure: req.headers['x-forwarded-proto'] === 'https' || !!(req.socket && req.socket.encrypted),
        setCookie: (v) => res.setHeader('Set-Cookie', v),
      };
      if (isWebhook) ctx.raw = await readRaw(req);
      ctx.body = req.method === 'POST' && !isWebhook ? await readBody(req, url.pathname === '/api/stt' ? 2.5 * 1024 * 1024 : (url.pathname === '/api/diagnose-ai' || url.pathname === '/api/assistant/turn') ? Number(process.env.AI_MEDIA_MAX_MB || 10) * 1024 * 1024 : url.pathname === '/api/kyc' ? 6 * 1024 * 1024 : url.pathname === '/api/market/seller/media' ? 2.1 * 1024 * 1024 : url.pathname === '/api/market/seller/listings/bulk' ? 1024 * 1024 : url.pathname === '/api/vehicles/identify' ? 7 * 1024 * 1024 : 50 * 1024) : {};
      const out = await hit.handler(ctx);
      if (out && out.__streamed) return; // the handler wrote its own event stream
      if (out && out.__raw !== undefined) return send(req, res, 200, out.__raw, out.__type, out.__headers);
      const [code, payload] = Array.isArray(out) && typeof out[0] === 'number' ? out : [200, out];
      return send(req, res, code, payload);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed');
    return serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (e) {
    if (e instanceof HttpError) {
      return send(req, res, e.status, { error: e.code, ...(e.extra || {}) }, null, e.status === 429 ? { 'Retry-After': String((e.extra && e.extra.retryAfter) || 60) } : undefined);
    }
    if (/^storage/.test(e.message) || e.name === 'TimeoutError') {
      log('error', 'storage unavailable', { id, err: e.message });
      return send(req, res, 503, { error: 'storage_unavailable' });
    }
    log('error', 'unhandled error', { id, err: e.message, stack: String(e.stack).split('\n').slice(0, 3).join(' | ') });
    return send(req, res, 500, { error: 'server_error' });
  }
});

server.headersTimeout = 15000;
server.requestTimeout = 130000; // photo, voice and KYC uploads on 2G take a while (the app waits up to 120 s)

// Vercel's zero-config Node mode loads the bundled entry as a module and proxies
// requests to whatever port the server listens on, so the listen() must fire there
// even when require.main !== module. The node:test runner loads test files as the
// main module and calls listen(0) itself; skip only in that case (a spawned
// `node server.js` child is the main module and still listens).
const IN_TEST = !!process.env.NODE_TEST_CONTEXT && require.main !== module;
if (!IN_TEST) {
  launch.warnings.forEach((w) => log('warn', w));
  if (launch.errors.length) {
    launch.errors.forEach((e) => log('error', (process.env.VERCEL ? 'not serving: ' : 'not starting: ') + e));
    if (!process.env.VERCEL) process.exit(1); // on Vercel every request answers 503 instead (see the request handler)
  }
  server.on('error', (err) => {
    log('error', 'server listen error', { code: err.code, err: err.message, port: PORT });
  });
  server.listen(PORT, HOST, () => {
    log('info', 'listening', { port: PORT, portEnv: process.env.PORT || null, vercel: process.env.VERCEL || null, vercelEnv: process.env.VERCEL_ENV || null, version: pkg.version, storage: store.kind, prod: IS_PROD, studioVoice: !!ttsProvider() });
    if (IS_PROD && !ADMIN_PIN && !process.env.ADMIN_PHONES) log('warn', 'No ADMIN_PIN or ADMIN_PHONES: nobody can open the admin console');
    if (require('./lib/demo').enabled()) log('warn', 'DEMO_MODE=1: demo data and one-tap persona sign-in are ON. Never use this on a public server.');
    if (IS_PROD && process.env.OTP_DEMO === '1') log('warn', 'OTP_DEMO=1 shows sign-in codes on screen: turn it off and configure SMS before a public launch');
    if (IS_PROD && process.env.AUTO_APPROVE === '1') log('warn', 'AUTO_APPROVE=1 lets new mechanics, shops and riders work without admin approval');
    if (!pay.enabled()) log('info', 'Razorpay keys not set: online payment is off, cash and offline payments still work');
    log('info', 'push notifications', { enabled: require('./lib/push').enabled() });
    log('info', 'speech to text', { providers: stt.providers().length ? stt.providers() : ['browser only'] });
    if (!process.env.GOOGLE_MAPS_API_KEY) log('info', 'GOOGLE_MAPS_API_KEY not set: tracking shows distance cards and Google Maps links instead of a live map');
  });
  const stop = (sig) => {
    log('info', 'shutting down', { sig });
    server.close(() => store.flush().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}
// Vercel's backends launcher calls listen() itself when the module exports an
// http.Server, which clashes with the listen(3000) below and hangs the
// function. Export only outside Vercel (local runs and tests import it).
if (!process.env.VERCEL) module.exports = server;
