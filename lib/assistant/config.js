'use strict';
/*
 * Settings for the assistant (lib/assistant). Everything has a safe default; see env.example.
 */
const num = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : Number(process.env[k]));
const GOOGLE_BASE = /generativelanguage\.googleapis\.com/;

/** The Google AI Studio key: GOOGLE_API_KEY, else the OpenAI-compatible key when it is Google's (one key for both). */
function googleKey() {
  if (process.env.GOOGLE_API_KEY) return process.env.GOOGLE_API_KEY;
  if (process.env.LLM_COMPAT_KEY && GOOGLE_BASE.test(process.env.LLM_COMPAT_BASE || '')) return process.env.LLM_COMPAT_KEY;
  return '';
}

/**
 * The model chain, first to last: "google:gemini-3.5-flash-lite,anthropic:claude-sonnet-5-5". A provider without a key is left out.
 * ASSISTANT_THINKING (low | medium | high) is how long a Gemini model thinks before it answers.
 */
function modelChain() {
  const raw = process.env.ASSISTANT_MODELS || [process.env.ASSISTANT_MODEL || 'google:gemini-3.5-flash-lite', process.env.ASSISTANT_FALLBACK_MODEL || 'anthropic:claude-sonnet-5-5'].join(',');
  return raw.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const k = s.indexOf(':');
    return k > 0 ? { provider: s.slice(0, k), model: s.slice(k + 1) } : { provider: 'google', model: s };
  }).filter((m) => (m.provider === 'google' ? !!googleKey() : m.provider === 'anthropic' ? !!process.env.ANTHROPIC_API_KEY : false));
}

const limits = () => ({
  perHour: num('ASSISTANT_PER_HOUR', 40),
  mediaPerHour: num('AI_MEDIA_PER_HOUR', 10),
  modelCalls: num('ASSISTANT_MAX_MODEL_CALLS', 10), // per turn
  toolCalls: num('ASSISTANT_MAX_TOOL_CALLS', 16), // per turn
  wallMs: num('ASSISTANT_WALL_MS', 90000),
  userDailyTokens: num('ASSISTANT_USER_DAILY_TOKENS', 300000),
  dailyTokens: num('ASSISTANT_DAILY_TOKENS', 5000000),
  maxOutput: num('ASSISTANT_MAX_OUTPUT', 4096),
  threadDays: num('ASSISTANT_THREAD_DAYS', 7),
  audioMaxS: num('AI_AUDIO_MAX_S', 60),
});

// low by default: high adds about 2 s before the first word of every model call, and a turn makes several
const thinking = () => { const t = String(process.env.ASSISTANT_THINKING || 'low').toUpperCase(); return ['LOW', 'MEDIUM', 'HIGH'].includes(t) ? t : 'LOW'; };
const enabled = () => process.env.ASSISTANT_ENABLED !== '0' && modelChain().length > 0;
/** Who the assistant talks to: drivers and fleet owners (customer) and mechanics. */
const ROLES = ['customer', 'mechanic'];

module.exports = { googleKey, modelChain, limits, thinking, enabled, ROLES, num };
