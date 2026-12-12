'use strict';
/*
 * Phone-number sign-in with a one-time code, and signed session cookies.
 *  - Codes are stored hashed, expire after 5 minutes and allow 5 attempts.
 *  - WhatsApp: set WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID (Meta Cloud API, an approved
 *    "authentication" template) to send codes on WhatsApp first; SMS is the fallback.
 *  - SMS: set TWILIO_* to send real messages. Without either provider the code is returned
 *    to the screen only when OTP_DEMO=1 (for demos), never otherwise.
 *  - Sessions are HMAC-signed tokens in an HttpOnly cookie. Set SESSION_SECRET in production,
 *    otherwise every restart (and every Vercel instance) invalidates sessions.
 */
const crypto = require('crypto');
const log = require('./log');
const { safeEqual } = require('./security');

const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET && (process.env.NODE_ENV === 'production' || process.env.VERCEL)) {
  log('warn', 'SESSION_SECRET is not set: sign-ins will not survive a restart');
}
const SESSION_DAYS = 30;
const ROLES = ['customer', 'mechanic', 'shop', 'rider', 'admin', 'accountant'];
const SELF_SERVE_ROLES = ['customer', 'mechanic', 'shop', 'rider']; // admin and accountant are assigned
const listEnv = (k) => String(process.env[k] || '').split(',').map((x) => x.replace(/\D/g, '').slice(-10)).filter(Boolean);

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}

function verify(token) {
  const [body, mac] = String(token || '').split('.');
  if (!body || !mac) return null;
  const want = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (!safeEqual(mac, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.exp > Date.now() ? p : null;
  } catch (e) { return null; }
}

function sessionCookie(userId, secure) {
  const token = sign({ uid: userId, exp: Date.now() + SESSION_DAYS * 86400000 });
  return `gm_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}
const clearCookie = (secure) => `gm_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;

function readSession(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)gm_session=([^;]+)/);
  return m ? verify(m[1]) : null;
}

const hashCode = (phone, code) => crypto.createHmac('sha256', SECRET).update(phone + ':' + code).digest('hex');

function smsConfigured() { return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM); }

async function sendSms(phone, text) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const body = new URLSearchParams({ To: '+91' + phone, From: process.env.TWILIO_FROM, Body: text });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + process.env.TWILIO_AUTH_TOKEN).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body, signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('sms ' + r.status);
}

function waConfigured() { return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID); }

/**
 * Sends the code with a WhatsApp "authentication" template (Meta Cloud API). Such a template has the
 * code as its only body variable and a copy-code button that needs the code again.
 * Meta answers 200 even when the number has no WhatsApp (that failure arrives later by webhook),
 * which is why the sign-in screen offers "send by SMS instead" when SMS is set up.
 */
async function sendWhatsApp(phone, code, lang) {
  const base = (process.env.WHATSAPP_API_BASE || 'https://graph.facebook.com/v21.0').replace(/\/$/, '');
  const name = process.env.WHATSAPP_OTP_TEMPLATE || 'gaadi_mitra_code';
  const components = [{ type: 'body', parameters: [{ type: 'text', text: code }] }];
  if (process.env.WHATSAPP_COPY_BUTTON !== '0') components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] });
  // a Hindi speaker gets the Hindi template if one is approved, otherwise English
  const langs = [...new Set([lang === 'hi' ? (process.env.WHATSAPP_TEMPLATE_LANG_HI || 'hi') : null, process.env.WHATSAPP_TEMPLATE_LANG || 'en'].filter(Boolean))];
  let last;
  for (const code_ of langs) {
    const r = await fetch(`${base}/${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID)}/messages`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.WHATSAPP_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: '91' + phone, type: 'template', template: { name, language: { code: code_ }, components } }),
      signal: AbortSignal.timeout(10000),
    });
    if (r.ok) return;
    last = r.status;
  }
  throw new Error('whatsapp ' + last);
}

/** Starts a sign-in. Returns { sent, via?, smsBackup?, devCode? }. via: 'sms' asks for SMS even when WhatsApp is set up. */
/**
 * App Store / Google Play reviewers cannot receive your SMS. REVIEW_PHONE + REVIEW_CODE (6 digits) let
 * that one number sign in with that one code, nothing else. Give both in the store "app access" notes.
 */
const isReview = (phone) => !!(process.env.REVIEW_PHONE && process.env.REVIEW_CODE && /^\d{6}$/.test(process.env.REVIEW_CODE) && phone === process.env.REVIEW_PHONE.replace(/\D/g, '').slice(-10));

const IS_PROD = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
const LOOPBACK = /^(127\.|::1$|::ffff:127\.)/;
/** True only for a request made on this machine to a server listening on this machine, with no proxy in between. */
function isLocalRequest(req) {
  const sock = req && req.socket;
  if (!sock || req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.headers.forwarded) return false;
  return LOOPBACK.test(sock.localAddress || '') && LOOPBACK.test(sock.remoteAddress || '');
}

async function startOtp(store, phone, opts = {}) {
  if (isReview(phone)) { log('info', 'store review sign-in started'); return { sent: true }; }
  // A second tap on "send" a moment later (slow network) must not replace the code that is already on its way.
  const prev = await store.kvGet('otp:' + phone);
  if (prev && prev.via && (prev.tries || 0) < 5 && !opts.via && Date.now() - (prev.at || 0) < 20000) {
    const via = prev.via === 'pending' ? (waConfigured() ? 'whatsapp' : 'sms') : prev.via; // the first send is still in flight
    return { sent: true, via, smsBackup: via === 'whatsapp' && smsConfigured(), repeat: true };
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const h = hashCode(phone, code); const at = Date.now();
  const keep = async (via) => store.kvSet('otp:' + phone, { h, tries: 0, via, at }, 300);
  // 'pending' is written before any send starts, so a second tap during a slow send sees it and does not make a new code
  await store.kvSet('otp:' + phone, { h, tries: 0, ...(waConfigured() || smsConfigured() ? { via: 'pending', at } : {}) }, 300);
  if (waConfigured() && !(opts.via === 'sms' && smsConfigured())) {
    try {
      await sendWhatsApp(phone, code, opts.lang);
      await keep('whatsapp');
      return { sent: true, via: 'whatsapp', smsBackup: smsConfigured() };
    } catch (e) {
      log('warn', 'whatsapp code failed', { err: e.message, phoneEnd: phone.slice(-4) });
      // A template can be missing or unapproved (new WABA); with the demo flag on, fall through to
      // the devCode path below instead of breaking sign-in entirely.
      if (!smsConfigured() && process.env.OTP_DEMO !== '1') { await store.kvDel('otp:' + phone); throw e; }
      if (!smsConfigured()) await store.kvSet('otp:' + phone, { h, tries: 0 }, 300); // demo code below: a retry must get a code, not a "repeat"
    }
  }
  if (smsConfigured()) {
    try { await sendSms(phone, `Gaadi Mitra code: ${code}. Valid for 5 minutes. Do not share it.`); } catch (e) { await store.kvDel('otp:' + phone); throw e; }
    await keep('sms');
    return { sent: true, via: 'sms' };
  }
  if (process.env.OTP_DEMO === '1' || (opts.local && !IS_PROD)) {
    log('info', 'demo sign-in code issued (no SMS provider)', { phoneEnd: phone.slice(-4) });
    return { sent: false, devCode: code };
  }
  throw Object.assign(new Error('sms_not_configured'), { status: 503 });
}

/** Checks a code. Returns true once; the code is then used up (unless keep: check only, used when the rest of the form still needs fixing). */
async function checkOtp(store, phone, code, keep = false) {
  if (isReview(phone)) return safeEqual(hashCode(phone, String(code || '')), hashCode(phone, process.env.REVIEW_CODE));
  const rec = await store.kvGet('otp:' + phone);
  if (!rec) return false;
  if (rec.tries >= 5) { await store.kvDel('otp:' + phone); return false; }
  if (!safeEqual(rec.h, hashCode(phone, String(code || '')))) {
    await store.kvSet('otp:' + phone, { ...rec, tries: rec.tries + 1 }, 300);
    return false;
  }
  if (!keep) await store.kvDel('otp:' + phone);
  return true;
}

/** Guesses left on the code last sent to this number; 0 means it is used up or expired and a new one is needed. */
async function codeTriesLeft(store, phone) {
  if (isReview(phone)) return 1;
  const rec = await store.kvGet('otp:' + phone);
  return rec ? Math.max(0, 5 - rec.tries) : 0;
}

/** Role forced by configuration: phones in ADMIN_PHONES / ACCOUNTANT_PHONES. */
function configuredRole(phone) {
  if (listEnv('ADMIN_PHONES').includes(phone)) return 'admin';
  if (listEnv('ACCOUNTANT_PHONES').includes(phone)) return 'accountant';
  return null;
}

/** What other people may see about a user. */
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, name: u.name, role: u.role, kind: u.kind || null, verified: !!u.approved,
    kycVerified: !!(u.kyc && u.kyc.status === 'verified'), tier: u.rep ? u.rep.tier : null, appScore: u.rep ? u.rep.app : null, overall: u.rep ? u.rep.overall : null,
    rating: u.ratingCount ? Math.round((u.ratingSum / u.ratingCount) * 10) / 10 : null, ratingCount: u.ratingCount || 0,
    skills: u.role === 'mechanic' ? (u.skills || []) : undefined,
  };
}

module.exports = { ROLES, SELF_SERVE_ROLES, sessionCookie, clearCookie, readSession, startOtp, checkOtp, codeTriesLeft, isLocalRequest, configuredRole, publicUser, smsConfigured, waConfigured, sign, verify };
