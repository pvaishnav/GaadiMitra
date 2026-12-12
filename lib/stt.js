'use strict';
/*
 * Speech-to-text, server side, with fallbacks.
 *   1. Wispr Flow  (WISPR_API_KEY)   primary: context-aware dictation, Hindi + English in one sentence
 *   2. OpenAI      (OPENAI_API_KEY)  fallback: gpt-4o-mini-transcribe
 *   3. Gemini      (GEMINI_STT_KEY, or the LLM_COMPAT_* key when LLM_COMPAT_BASE is Google's endpoint): a Gemini
 *                  model hears the clip through the OpenAI-compatible API. Good with Hindi, Hinglish and noise.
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

/** Gemini settings: its own GEMINI_STT_* values, else the AI diagnosis key when that already points at Google. */
function geminiCfg() {
  const compatIsGoogle = /generativelanguage\.googleapis\.com/.test(process.env.LLM_COMPAT_BASE || '');
  const key = process.env.GEMINI_STT_KEY || (compatIsGoogle ? process.env.LLM_COMPAT_KEY : '');
  if (!key) return null;
  return {
    key,
    base: (process.env.GEMINI_STT_BASE || (compatIsGoogle ? process.env.LLM_COMPAT_BASE : 'https://generativelanguage.googleapis.com/v1beta/openai')).replace(/\/+$/, ''),
    // Google's transcription model answers in about a second; a chat model hearing audio took 30 s or more on a busy key
    model: process.env.GEMINI_STT_MODEL || 'gemini-3.5-transcribe',
  };
}

const providers = () => (process.env.STT_PROVIDERS || 'wispr,openai,gemini').split(',').map((s) => s.trim().toLowerCase())
  .filter((p) => (p === 'wispr' && process.env.WISPR_API_KEY) || (p === 'openai' && process.env.OPENAI_API_KEY) || (p === 'gemini' && geminiCfg()));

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

const GEMINI_PROMPT = (lang) => `Transcribe this recording word for word. It is a person in India talking about a vehicle problem, ${lang === 'en' ? 'mostly in English' : 'mostly in Hindi or Hinglish'}.
Write Hindi words in Devanagari and English words (part names, vehicle names, numbers) in Latin letters, exactly as spoken. Do not translate, summarise, answer or add anything.
Likely words: ${DICTIONARY.slice(0, 60).join(', ')}.
If there is no speech (only noise, an engine sound or silence), reply with exactly: <no_speech>
Reply with the transcript only.`;

/** A Gemini transcription model, on Gemini's own API: audio in, words out (nothing at all when no one speaks). */
async function viaGeminiTranscribe(g, b64, lang) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(g.model)}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': g.key, 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [
      { text: `A person in India talking about a vehicle problem, ${lang === 'en' ? 'mostly in English' : 'mostly in Hindi or Hinglish'}. Write Hindi words in Devanagari and English words (part names, vehicle names, numbers) in Latin letters. Likely words: ${DICTIONARY.slice(0, 60).join(', ')}.` },
      { inlineData: { mimeType: 'audio/wav', data: b64 } },
    ] }] }),
    signal: AbortSignal.timeout(Number(process.env.GEMINI_STT_TIMEOUT_MS) || 6000),
  });
  if (!r.ok) throw new Error('gemini ' + r.status);
  const j = await r.json();
  const c = j.candidates && j.candidates[0];
  const raw = c && c.content ? (c.content.parts || []).map((x) => x.text || '').join('').trim() : '';
  return { text: /<no_speech>/i.test(raw) ? '' : raw.replace(/\s+/g, ' ').slice(0, 1200), detected: null };
}

async function viaGemini(b64, lang) {
  const g = geminiCfg();
  if (/transcribe/i.test(g.model)) return viaGeminiTranscribe(g, b64, lang);
  const r = await fetch(g.base + '/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + g.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: g.model, temperature: 0, max_tokens: 400, messages: [{ role: 'user', content: [
      { type: 'text', text: GEMINI_PROMPT(lang) },
      { type: 'input_audio', input_audio: { data: b64, format: 'wav' } },
    ] }] }),
    // short on purpose: Gemini audio is usually ~2 s but can take 40 s+ under load, and the browser's own recognition is the fallback
    signal: AbortSignal.timeout(Number(process.env.GEMINI_STT_TIMEOUT_MS) || 6000),
  });
  if (!r.ok) throw new Error('gemini ' + r.status);
  const j = await r.json();
  const raw = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim();
  // a model that "helpfully" wraps the text in quotes or says there is no speech gives an empty transcript
  const text = /<no_speech>/i.test(raw) ? '' : raw.replace(/^["'“”]+|["'“”]+$/g, '').replace(/\s+/g, ' ').slice(0, 1200);
  return { text, detected: null };
}

const RUN = { wispr: viaWispr, openai: viaOpenAI, gemini: viaGemini };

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
