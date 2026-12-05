'use strict';
/*
 * DigiLocker (API Setu "Authorized Partner" / MeriPehchaan) OAuth2 adapter for KYC.
 *
 *   1. start:    we send the user to  {BASE}/1/authorize  with state + PKCE (S256)
 *   2. callback: DigiLocker returns ?code&state; we exchange it at {BASE}/1/token (client secret + code_verifier)
 *   3. identity: the token response carries name / dob / digilockerid; we read {BASE}/3/xml/eaadhaar for the
 *                masked Aadhaar number (the XML only ever contains "xxxxxxxx1234") and keep only its last 4.
 * The access token is used once and never stored. Needs partner registration on partners.digilocker.gov.in.
 *
 * Env: DIGILOCKER_CLIENT_ID, DIGILOCKER_CLIENT_SECRET, DIGILOCKER_REDIRECT_URI,
 *      DIGILOCKER_BASE_URL (default https://digilocker.meripehchaan.gov.in/public/oauth2)
 *      DIGILOCKER_MOCK=1  simulates the whole flow without network (demo/tests). Ignored when NODE_ENV=production
 *                         unless DEMO_MODE=1, because it lets anyone verify themselves.
 */
const crypto = require('crypto');

const DEFAULT_BASE = 'https://digilocker.meripehchaan.gov.in/public/oauth2';
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function mock() {
  return process.env.DIGILOCKER_MOCK === '1' && (process.env.NODE_ENV !== 'production' || process.env.DEMO_MODE === '1');
}
function conf() {
  return {
    clientId: process.env.DIGILOCKER_CLIENT_ID || '', secret: process.env.DIGILOCKER_CLIENT_SECRET || '',
    redirect: process.env.DIGILOCKER_REDIRECT_URI || '', base: (process.env.DIGILOCKER_BASE_URL || DEFAULT_BASE).replace(/\/+$/, ''),
  };
}
function enabled() { const c = conf(); return mock() || !!(c.clientId && c.secret && c.redirect); }

/** A fresh state and PKCE pair. */
function newAuth() {
  const verifier = b64url(crypto.randomBytes(48));
  return { state: b64url(crypto.randomBytes(18)), verifier, challenge: b64url(crypto.createHash('sha256').update(verifier).digest()) };
}

function authorizeUrl({ state, challenge }) {
  if (mock()) return `/api/kyc/digilocker/callback?code=mock-${b64url(crypto.randomBytes(9))}&state=${encodeURIComponent(state)}`;
  const c = conf();
  const q = new URLSearchParams({ response_type: 'code', client_id: c.clientId, redirect_uri: c.redirect, state, code_challenge: challenge, code_challenge_method: 'S256' });
  return `${c.base}/1/authorize?${q}`;
}

const attr = (xml, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(xml); return m ? m[1] : ''; };

/**
 * Exchange the code and read the identity. Returns only what KYC needs:
 * { name, dob, gender, aadhaarLast4, digilockerId (hashed) }.
 */
async function identity(code, verifier, hint) {
  if (mock()) {
    if (!/^mock-/.test(String(code))) throw new Error('digilocker_bad_code');
    const h = crypto.createHash('sha256').update(String(hint && hint.userId)).digest('hex');
    return { name: (hint && hint.name) || 'DigiLocker User', dob: '01-01-1990', gender: '', aadhaarLast4: String(parseInt(h.slice(0, 8), 16) % 10000).padStart(4, '0'), digilockerId: 'dl:' + h.slice(0, 16) };
  }
  const c = conf();
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, client_id: c.clientId, client_secret: c.secret, redirect_uri: c.redirect, code_verifier: verifier });
  const r = await fetch(`${c.base}/1/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('digilocker_token ' + r.status);
  const tok = await r.json();
  if (!tok.access_token) throw new Error('digilocker_token');
  let xml = '';
  if (tok.eaadhaar === 'Y' || tok.eaadhaar === undefined) {
    const x = await fetch(`${c.base}/3/xml/eaadhaar`, { headers: { authorization: 'Bearer ' + tok.access_token }, signal: AbortSignal.timeout(10000) });
    if (x.ok) xml = await x.text();
  }
  const uid = attr(xml, 'uid') || attr(xml, 'maskedAadhaarNumber');
  const last4 = (/(\d{4})\s*$/.exec(uid) || [])[1] || '';
  const name = attr(xml, 'name') || tok.name || '';
  const dob = attr(xml, 'dob') || tok.dob || '';
  if (!name) throw new Error('digilocker_no_identity');
  return {
    name: String(name).slice(0, 80), dob: String(dob).slice(0, 12), gender: String(attr(xml, 'gender') || tok.gender || '').slice(0, 1), aadhaarLast4: last4,
    digilockerId: tok.digilockerid ? 'dl:' + crypto.createHash('sha256').update(String(tok.digilockerid)).digest('hex').slice(0, 16) : '',
  };
}

module.exports = { enabled, mock, newAuth, authorizeUrl, identity };
