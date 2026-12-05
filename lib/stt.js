'use strict';
/*
 * Speech-to-text, server side, with fallbacks.
 *   1. Wispr Flow  (WISPR_API_KEY)   primary: context-aware dictation, Hindi + English in one sentence
 *   2. OpenAI      (OPENAI_API_KEY)  fallback: gpt-4o-mini-transcribe
 * The browser records 16 kHz mono WAV and posts it to /api/stt. If no provider is configured,
 * or every provider fails, the browser falls back to its built-in speech recognition, then to typing.
 * Order can be changed with STT_PROVIDERS (for example "openai,wispr").
 */
const log = require('./log');
const L = require('../public/shared/lang.js');
const KB = require('./kb');

// Uncommon words people will say: vehicle models, parts, Hinglish fault words. Sent as a custom dictionary.
const DICTIONARY = [...new Set([
  ...L.VEHICLES.map((v) => v.name),
  'Super Ace', 'Ace Gold', 'Bada Dost', 'Maxximo', 'Supro', 'Jeeto', 'Eicher', 'BharatBenz', 'Ashok Leyland', 'Tata 407', 'Tata 709', 'Tata 1109',
  ...KB.PARTS.map((p) => p.en.replace(/ \(.*\)$/, '')),
  'clutch plate', 'brake liner', 'silencer', 'radiator', 'coolant', 'shocker', 'kamani', 'patta', 'tappet', 'self motor',
  'khat-khat', 'dhuan', 'jhatka', 'garam', 'Gaadi Mitra', 'Raipur', 'Chhattisgarh',
])].slice(0, 120);

const providers = () => (process.env.STT_PROVIDERS || 'wispr,openai').split(',').map((s) => s.trim().toLowerCase())
  .filter((p) => (p === 'wispr' && process.env.WISPR_API_KEY) || (p === 'openai' && process.env.OPENAI_API_KEY));

async function viaWispr(b64, lang) {
  const base = (process.env.WISPR_API_BASE || 'https://platform-api.wisprflow.ai').replace(/\/+$/, '');
  const language = lang === 'en' ? ['en'] : ['hi', 'en']; // two codes: lets a Hindi speaker mix in English words
  const r = await fetch(base + '/api/v1/dash/api', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.WISPR_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audio: b64,
      language,
      context: { app: { name: 'Gaadi Mitra', type: 'ai' }, dictionary_context: DICTIONARY },
      // legacy field, ignored by Flow when "context" is present; kept for older API versions that still require it
      properties: { language: language[0], app_type: 'ai', dictionary: DICTIONARY },
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error('wispr ' + r.status);
  const j = await r.json();
  return { text: String(j.text || '').trim(), detected: j.detected_language || null };
}

async function viaOpenAI(b64, lang) {
  const base = (process.env.OPENAI_API_BASE || 'https://api.openai.com').replace(/\/+$/, '');
  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from(b64, 'base64')], { type: 'audio/wav' }), 'speech.wav');
  fd.append('model', process.env.OPENAI_STT_MODEL || 'gpt-4o-mini-transcribe');
  fd.append('language', lang === 'en' ? 'en' : 'hi');
  fd.append('prompt', 'Vehicle repair in India, Hindi and English mixed. Words: ' + DICTIONARY.slice(0, 60).join(', '));
  fd.append('response_format', 'json');
  const r = await fetch(base + '/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY }, body: fd, signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error('openai ' + r.status);
  const j = await r.json();
  return { text: String(j.text || '').trim(), detected: null };
}

const RUN = { wispr: viaWispr, openai: viaOpenAI };

/** Checks that the upload really is 16-bit PCM WAV and returns its length in seconds. */
function inspectWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  const channels = buf.readUInt16LE(22); const rate = buf.readUInt32LE(24); const bits = buf.readUInt16LE(34);
  if (bits !== 16 || channels < 1 || rate < 8000) return null;
  return { rate, channels, seconds: (buf.length - 44) / (rate * channels * 2) };
}

/** Tries each configured provider in order. Returns { text, provider, tried }. */
async function transcribe(b64, lang) {
  const list = providers();
  if (!list.length) throw Object.assign(new Error('key_not_set'), { status: 501 });
  const tried = [];
  for (const p of list) {
    const t0 = Date.now();
    try {
      const out = await RUN[p](b64, lang);
      log('info', 'stt', { provider: p, ms: Date.now() - t0, chars: out.text.length, fallback: tried.length > 0 });
      return { ...out, provider: p, tried };
    } catch (e) {
      tried.push(p);
      log('warn', 'stt provider failed, trying next', { provider: p, err: e.message, ms: Date.now() - t0 });
    }
  }
  throw Object.assign(new Error('stt_failed'), { status: 502 });
}

module.exports = { providers, transcribe, inspectWav, DICTIONARY };
