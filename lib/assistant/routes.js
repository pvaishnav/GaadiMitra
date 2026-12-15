'use strict';
/*
 * HTTP routes of the assistant. A turn and an approval answer stream server-sent events (see lib/assistant/run.js);
 * errors found before the stream starts are ordinary JSON errors.
 *
 *   POST /api/assistant/turn     { threadId?, text?, voice?, clip?, clipKind?, images?, mediaKind?, evidence?, offer?, lang, loc?, state?, jobId?, vehicle? }
 *   POST /api/assistant/resume   { threadId, decisions: { [id]: 'approve' | 'reject' | { type, message } }, lang, loc?, state?, jobId? }
 *   GET  /api/assistant/threads            the caller's recent chats
 *   GET  /api/assistant/thread/:id         one chat, to draw it again
 *   GET  /api/assistant/source/:id         what a citation points to (rule, guide section, part)
 *   POST /api/assistant/feedback  { threadId, helpful, reason? }
 *   GET  /api/admin/assistant-feedback
 */
const crypto = require('crypto');
const cfg = require('./config');
const models = require('./models');
const safety = require('./safety');
const offers = require('./offers');
const DEVA = /[\u0900-\u097F]/;
const knowledge = require('./knowledge');
// LangChain is loaded on the first assistant request: it is most of the server's start-up time, and on Vercel every
// cold start of an ordinary API call would pay for it
const media = { humanMessage: (...a) => require('./media').humanMessage(...a) };
const run = (...a) => require('./run').run(...a);
const view = (...a) => require('./run').view(...a);
const KB = require('../kb');
const catalogue = require('../catalogue');
const llm = require('../llm');
const stt = require('../stt');
const geo = require('../geo');
const log = require('../log');

const day = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const FEEDBACK_REASONS = ['wrong_cause', 'wrong_price', 'wrong_part', 'not_clear', 'too_slow', 'other'];

module.exports = function register(route, deps) {
  const { store, HttpError, need, str, limiter, internal, openStream } = deps;
  const limit = (key, n, ms) => { if (!limiter.allow(key, n, ms)) throw new HttpError(429, 'rate_limited'); };

  function personaOf(c) {
    if (!c.user) throw new HttpError(401, 'login_required');
    const r = c.user.role;
    if (r === 'mechanic') return 'mechanic';
    if (r === 'customer' || r === 'admin') return 'customer';
    throw new HttpError(403, 'not_available');
  }

  async function ownThread(id, u) {
    const t = await store.kvGet('asst-thread:' + id);
    if (!t) throw new HttpError(404, 'chat_expired');
    if (t.userId !== u.id) throw new HttpError(403, 'forbidden');
    return t;
  }

  /** The b64 payload of a 16 kHz WAV, checked (length in seconds). */
  function wavOf(v, maxS) {
    if (v == null || v === '') return null;
    need(typeof v === 'string', 'bad_audio');
    const b64 = v.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '');
    need(b64.length <= 3500000, 'bad_audio');
    const info = stt.inspectWav(Buffer.from(b64, 'base64'));
    need(info && info.seconds >= 0.3 && info.seconds <= maxS + 1, 'bad_audio');
    return { data: b64, seconds: Math.round(info.seconds) };
  }

  function imagesOf(list) {
    if (list == null) return [];
    need(Array.isArray(list), 'bad_image');
    need(list.length <= 6, 'too_many_images');
    let total = 0; const out = [];
    for (const v of list) {
      const im = llm.inspectImage(v, 1600000); need(im, 'bad_image');
      total += im.data.length; need(total <= 6000000, 'bad_image');
      out.push({ type: im.type, data: im.data });
    }
    return out;
  }

  /** The request's context for the tools and the prompt. */
  function contextOf(c, persona) {
    const u = c.user;
    const loc = geo.loc(c.body.loc);
    const state = str(c.body.state, 40) || u.state || '';
    const tokens = { n: 0 };
    return {
      user: u, persona, lang: c.body.lang === 'en' ? 'en' : 'hi', voice: ['f', 'm'].includes(c.body.voice) ? c.body.voice : '', loc, state: KB.STATES.includes(state) ? state : state || null,
      jobId: persona === 'mechanic' ? str(c.body.jobId, 30) || null : null,
      vehicle: str(c.body.vehicle, 60) || (persona === 'customer' && (u.vehicles || []).length === 1 ? String(u.vehicles[0].model || '').slice(0, 60) : ''),
      profile: { firstName: String(u.name || '').split(' ')[0] || null, fleet: u.kind === 'fleet' },
      now: new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + ' IST',
      api: async (method, target, body) => internal(u, method, target, body),
      tokens,
      onUsage: (usage) => { if (usage && usage.total_tokens) tokens.n += usage.total_tokens; },
    };
  }

  /** One line the model reads about where the person is and what the app can do there (no coordinates). */
  function appContext(ctx) {
    const bits = [ctx.loc ? 'location: shared by the app (GPS)' : 'location: not shared', `region: ${ctx.state || 'not known'}`,
      `parts delivery here: ${ctx.state === KB.ORDER_STATE ? 'yes' : 'no'}`];
    if (ctx.vehicle) bits.push(`vehicle picked in the app: ${ctx.vehicle}`);
    if (ctx.jobId) bits.push(`the mechanic is working on job ${ctx.jobId}`);
    return bits.join('; ');
  }

  async function budget(u) {
    const L = cfg.limits();
    const [mine, all] = await Promise.all([store.kvGet(`asst-tok:${u.id}:${day()}`), store.kvGet(`asst-tok:all:${day()}`)]);
    if (Number(mine || 0) >= L.userDailyTokens || Number(all || 0) >= L.dailyTokens) throw new HttpError(429, 'assistant_busy');
  }
  async function account(u, n) {
    if (!n) return;
    await Promise.all([store.kvIncr(`asst-tok:${u.id}:${day()}`, n, 2 * 86400), store.kvIncr(`asst-tok:all:${day()}`, n, 2 * 86400)]).catch(() => {});
  }

  /** Runs one streamed request: lock the chat, stream events, keep its record, always release. */
  async function streamed(c, ctx, threadId, meta, body) {
    const lockKey = 'asst-lock:' + threadId;
    if (!(await store.claim(lockKey, 150))) throw new HttpError(409, 'chat_busy');
    const sse = openStream(c);
    const ac = new AbortController(); ctx.signal = ac.signal;
    const wall = setTimeout(() => ac.abort(new Error('wall_time')), cfg.limits().wallMs);
    const started = Date.now();
    try {
      sse.send('thread', { threadId });
      const r = await body(sse);
      await store.kvSet('asst-thread:' + threadId, { ...meta, turns: (meta.turns || 0) + 1, updatedAt: new Date().toISOString() }, cfg.limits().threadDays * 86400);
      sse.send('done', { threadId, reply: r ? r.reply : '', confirms: r ? r.confirms : 0 });
      log('info', 'assistant turn', { thread: threadId.slice(0, 8), persona: ctx.persona, ms: Date.now() - started, tokens: ctx.tokens.n, confirms: r ? r.confirms : 0 });
    } catch (e) {
      const busy = /\b429\b|quota|rate.?limit|credit balance|overloaded/i.test(String(e && e.message || ''));
      const code = ac.signal.aborted ? 'too_slow' : e && e.code === 'unavailable' ? 'unavailable' : busy ? 'busy' : 'failed';
      log('warn', 'assistant turn failed', { thread: threadId.slice(0, 8), code, err: String(e && e.message || e).slice(0, 300) });
      sse.send('error', { code });
    } finally {
      clearTimeout(wall);
      await account(ctx.user, ctx.tokens.n);
      await store.kvDel(lockKey).catch(() => {});
      sse.end();
    }
    return { __streamed: true };
  }

  route('POST', '/api/assistant/turn', async (c) => {
    const persona = personaOf(c);
    const u = c.user;
    if (!enabled()) throw new HttpError(503, 'assistant_off');
    const L = cfg.limits();
    limit('asst:' + u.id, L.perHour, 3600000);
    const text = str(c.body.text, 1000);
    const voice = wavOf(c.body.voice, 60);
    const clip = wavOf(c.body.clip, L.audioMaxS);
    const images = imagesOf(c.body.images);
    if (clip || images.length) limit('aimedia:' + u.id, L.mediaPerHour, 3600000);
    if (voice) limit('stt:' + c.ip, 40, 60000);
    need(text || voice || clip || images.length, 'message_required');
    await budget(u);
    let threadId = str(c.body.threadId, 40); let meta;
    if (threadId) meta = await ownThread(threadId, u);
    else { threadId = crypto.randomBytes(12).toString('hex'); meta = { userId: u.id, persona, createdAt: new Date().toISOString(), title: null, turns: 0 }; await store.kvPush('asst-threads:' + u.id, threadId, 20); }
    const ctx = contextOf(c, persona);
    const evidence = c.body.evidence && typeof c.body.evidence === 'object' ? { kind: str(c.body.evidence.kind, 10), what: str(c.body.evidence.what, 200) } : null;
    const offer = offers.accepted(c.body.offer); // a next step they tapped

    return streamed(c, ctx, threadId, meta, async (sse) => {
      // the person's spoken words become their message; a recording is also listened to for speech in it
      let words = text; let via = 'text';
      // both recordings are transcribed at once
      const clipHeard = clip && clip.seconds <= 60 ? stt.transcribe(clip.data, ctx.lang).then((h) => String(h.text || '').trim().slice(0, 600), () => '' /* engine noise: no words */) : Promise.resolve('');
      if (voice) {
        try { const h = await stt.transcribe(voice.data, ctx.lang); const heard = String(h.text || '').trim().slice(0, 1000); if (heard) { words = [words, heard].filter(Boolean).join(' '); via = 'voice'; sse.send('heard', { text: heard }); } } catch (e) { log('warn', 'assistant stt failed', { err: e.message }); }
        if (!words && !clip && !images.length) { sse.send('heard', { text: '', none: true }); return { reply: '', confirms: 0 }; }
      }
      ctx.script = via === 'voice' || DEVA.test(words) ? 'deva' : /[a-z]/i.test(words) ? 'latin' : undefined;
      const clipTranscript = await clipHeard;
      const danger = safety.check([words, clipTranscript].filter(Boolean).join(' '), ctx.vehicle);
      if (danger) { sse.send('emergency', { from: 'rules', symptom: danger.symptom, plan: danger.plan, vehicle: danger.vehicle }); ctx.emergencyShown = true; }
      if (!meta.title && words) meta.title = words.slice(0, 60);
      const { message, media: attached } = media.humanMessage({ text: words, via, clip: clip ? { ...clip, kind: c.body.clipKind === 'video' ? 'video' : 'audio' } : null, clipTranscript,
        images, mediaKind: c.body.mediaKind === 'video' ? 'video' : 'photo', evidence, offer, safety: danger ? safety.alertFor(danger) : null, context: appContext(ctx) });
      ctx.media = attached;
      return run({ ctx, store, threadId, input: message, emit: sse.send, signal: ctx.signal });
    });
  });

  route('POST', '/api/assistant/resume', async (c) => {
    const persona = personaOf(c);
    const u = c.user;
    if (!enabled()) throw new HttpError(503, 'assistant_off');
    limit('asst-resume:' + u.id, 60, 3600000);
    const threadId = str(c.body.threadId, 40); need(threadId, 'thread_required');
    const meta = await ownThread(threadId, u);
    const d = c.body.decisions;
    need(d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length >= 1 && Object.keys(d).length <= 4, 'decisions_required');
    const decisions = {};
    for (const [id, v] of Object.entries(d)) {
      const type = typeof v === 'string' ? v : v && v.type;
      need(['approve', 'reject'].includes(type), 'bad_decision');
      decisions[str(id, 80)] = { type, message: v && typeof v === 'object' ? str(v.message, 300) : '' };
    }
    const ctx = contextOf(c, persona);
    return streamed(c, ctx, threadId, meta, (sse) => run({ ctx, store, threadId, decisions, emit: sse.send, signal: ctx.signal }));
  });

  route('GET', '/api/assistant/threads', async (c) => {
    personaOf(c);
    const ids = (await store.kvGet('asst-threads:' + c.user.id)) || [];
    const rows = (await Promise.all(ids.slice(0, 20).map(async (id) => ({ id, t: await store.kvGet('asst-thread:' + id) })))).filter((x) => x.t && x.t.userId === c.user.id);
    return { threads: rows.map(({ id, t }) => ({ id, title: t.title, turns: t.turns || 0, updatedAt: t.updatedAt || t.createdAt })) };
  });

  route('GET', '/api/assistant/thread/:id', async (c) => {
    const persona = personaOf(c);
    if (!enabled()) throw new HttpError(503, 'assistant_off');
    const id = str(c.params.id, 40);
    const meta = await ownThread(id, c.user);
    const ctx = contextOf({ ...c, body: { lang: c.url.searchParams.get('lang'), state: c.url.searchParams.get('state'), jobId: c.url.searchParams.get('jobId') } }, persona);
    const lat = c.url.searchParams.get('lat'); const lng = c.url.searchParams.get('lng');
    ctx.loc = geo.loc({ lat, lng });
    return { ...(await view({ ctx, store, threadId: id })), title: meta.title, rated: !!meta.rated };
  });

  route('GET', '/api/assistant/source/:id', async (c) => {
    personaOf(c);
    const id = str(c.params.id, 100);
    const [kind, rest] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    if (kind === 'guide') { const g = knowledge.get(id); if (!g) throw new HttpError(404, 'not_found'); return { id, kind, title: `${g.title} — ${g.section}`, text: g.text, note: g.status }; }
    if (kind === 'kb') {
      const s = KB.SYMPTOMS.find((x) => x.id === rest); if (!s) throw new HttpError(404, 'not_found');
      return { id, kind, title: s.en, titleHi: s.hi, causes: s.causes.map((x) => ({ en: x.en, hi: x.hi })), note: 'Gaadi Mitra rule set, reviewed by mechanics (docs/DIAGNOSIS_RULES.md)' };
    }
    if (kind === 'part') {
      const p = KB.PARTS.find((x) => x.id === rest);
      if (p) return { id, kind, title: p.en, titleHi: p.hi, price: p.price, note: 'Warehouse stock, fixed price' };
      const k = catalogue.get(rest); if (!k) throw new HttpError(404, 'not_found');
      return { id, kind, title: k.name, spec: k.spec, page: k.page, price: k.price, note: `CI catalogue (${catalogue.source})${k.page ? `, page ${k.page}` : ''}` };
    }
    if (kind === 'job' || kind === 'order') return { id, kind, link: kind === 'job' ? `#/job/${encodeURIComponent(rest)}` : '#/orders' };
    throw new HttpError(404, 'not_found');
  });

  route('POST', '/api/assistant/feedback', async (c) => {
    personaOf(c);
    limit('asstfb:' + c.user.id, 30, 3600000);
    const id = str(c.body.threadId, 40); need(id, 'thread_required');
    need(typeof c.body.helpful === 'boolean', 'helpful_required');
    const meta = await ownThread(id, c.user);
    if (meta.rated) throw new HttpError(409, 'already_rated');
    const reason = FEEDBACK_REASONS.includes(c.body.reason) ? c.body.reason : null;
    const row = { id: 'AF-' + crypto.randomBytes(5).toString('hex'), threadId: id, userId: c.user.id, persona: meta.persona, helpful: c.body.helpful, reason, title: meta.title, turns: meta.turns, at: new Date().toISOString() };
    const list = (await store.kvGet('asst-feedback')) || [];
    await store.kvSet('asst-feedback', [row, ...list].slice(0, 500), 90 * 86400);
    await store.kvSet('asst-thread:' + id, { ...meta, rated: true }, cfg.limits().threadDays * 86400);
    return [201, { ok: true }];
  });

  route('GET', '/api/admin/assistant-feedback', async (c) => {
    if (!c.user || c.user.role !== 'admin') throw new HttpError(c.user ? 403 : 401, c.user ? 'forbidden' : 'login_required');
    const rows = (await store.kvGet('asst-feedback')) || [];
    return { count: rows.length, helpful: rows.filter((x) => x.helpful).length, rows: rows.slice(0, 200) };
  });

  return { enabled };
};

function enabled() { return process.env.ASSISTANT_ENABLED !== '0' && (models.active() || cfg.modelChain().length > 0); }
module.exports.enabled = enabled;
