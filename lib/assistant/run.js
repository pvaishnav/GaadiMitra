'use strict';
/*
 * One turn of the assistant as a stream of events for the app (sent as server-sent events by lib/assistant/routes.js):
 *   status   { tool }                       a tool started (the app shows "Checking known faults…")
 *   token    { text, step }                 reply text as the model writes it (step: one model call)
 *   sources  { items: [{ id, kind, title, note }] }   what a tool returned that answers may cite
 *   card     { card }                       a diagnosis card
 *   offers   { items: [{ kind, label, say, code?, qty?, price?, part? }] }   next steps to tap (lib/assistant/offers.js)
 *   ask      { question, options }          a question with tap answers
 *   evidence { kind, what, why, seconds }   a request for a recording, photo or video
 *   emergency{ plan, symptom?, vehicle, from }  the emergency card
 *   confirm  { id, tool, preview }          an order or a mechanic request waiting for approve / decline
 *   action   { kind: 'job'|'order', ... }   what an approved action created
 *   declined { tool }
 * The runner never sends raw model or tool output: only these shapes.
 */
const { AIMessage, AIMessageChunk, HumanMessage, ToolMessage } = require('@langchain/core/messages');
const { Command } = require('@langchain/langgraph');
const { isToolApprovalInterrupt } = require('langchain');
const { KvSaver } = require('./checkpointer');
const agentLib = require('./agent');
const actions = require('./tools/actions');
const cfg = require('./config');

const configFor = (threadId) => ({ configurable: { thread_id: 'asst:' + threadId } });
const parse = (s) => { try { return JSON.parse(typeof s === 'string' ? s : ''); } catch (e) { return null; } };
const textOf = (m) => (typeof m.content === 'string' ? m.content : (m.content || []).map((b) => (typeof b === 'string' ? b : b && b.type === 'text' ? b.text : '')).join(''));

/** The app events for one finished tool result. */
function toolEvents(m) {
  const evs = [];
  const o = parse(textOf(m));
  if (m.status === 'error' && actions.GATED.includes(m.name) && !o) { evs.push(['declined', { tool: m.name }]); return evs; }
  if (!o) return evs;
  if (Array.isArray(o.sources) && o.sources.length) evs.push(['sources', { items: o.sources }]);
  if (m.status === 'error') return evs;
  if (m.name === 'present_diagnosis' && o.card) { evs.push(['card', { card: o.card }]); if ((o.offers || []).length) evs.push(['offers', { items: o.offers }]); }
  else if (m.name === 'offer_next_steps' && (o.offers || []).length) evs.push(['offers', { items: o.offers }]);
  else if (m.name === 'ask_user' && o.asked) evs.push(['ask', { question: o.question, options: o.options || [] }]);
  else if (m.name === 'request_evidence' && o.requested) evs.push(['evidence', { kind: o.kind, what: o.what, why: o.why, seconds: o.seconds }]);
  else if (m.name === 'emergency_protocol' && o.emergency) evs.push(['emergency', { ...o.emergency, from: 'assistant' }]);
  else if (m.name === 'request_mechanic' && o.done) evs.push(['action', { kind: 'job', ...o.job }]);
  else if (m.name === 'place_parts_order' && o.done) evs.push(['action', { kind: 'order', ...o.order }]);
  return evs;
}

/**
 * Runs the agent on new input (a HumanMessage) or on approval decisions ({ [interruptId]: 'approve' | 'reject' }).
 * @returns {{ reply: string, confirms: number, ended: boolean }}
 */
async function run({ ctx, store, threadId, input, decisions, emit, signal }) {
  const saver = new KvSaver(store, { ttlSec: cfg.limits().threadDays * 86400 });
  const agent = agentLib.create(ctx, saver);
  const config = configFor(threadId);
  try {
    const before = await agent.getState(config);
    await repair(agent, config, before);
    const old = (before.values && before.values.messages) || [];
    let start;
    if (decisions) start = new Command({ resume: decisionsFor(decisions) });
    else {
      // a new message while an approval is still open: the open ones are declined with their words, so nothing runs unasked
      const pending = interruptsOf(before);
      if (pending.length) {
        const said = textOf(input).match(/<message[^>]*>([\s\S]*?)<\/message>/);
        const note = `Not approved: instead of answering the confirmation the person wrote: «${said ? said[1] : '(a recording or picture)'}». Treat that as their reply.`;
        start = new Command({ resume: Object.fromEntries(pending.map((p) => [p.id, { type: 'reject', message: note }])) });
      } else start = { messages: [input] };
    }
    let reply = ''; let step = null; let confirms = 0;
    // updates repeat the whole message list: only what is new in this run becomes an event
    const seenCalls = new Set(old.flatMap((m) => (AIMessage.isInstance(m) ? (m.tool_calls || []).map((tc) => tc.id) : [])));
    const seenResults = new Set(old.filter((m) => ToolMessage.isInstance(m)).map((m) => m.tool_call_id));
    const seenText = new Set(old.filter((m) => AIMessage.isInstance(m) && m.id).map((m) => m.id));
    const stream = await agent.stream(start, { ...config, streamMode: ['updates', 'messages'], signal, recursionLimit: 60 });
    for await (const [mode, chunk] of stream) {
      if (mode === 'messages') {
        const [msg, meta] = chunk;
        if (!(AIMessageChunk.isInstance(msg) || AIMessage.isInstance(msg)) || (msg.id && seenText.has(msg.id))) continue;
        const t = msg.text;
        if (!t) continue;
        const s = meta && meta.langgraph_step;
        if (step !== null && s !== step && reply && !/\s$/.test(reply)) { reply += ' '; }
        step = s; reply += t;
        emit('token', { text: t, step: s });
        continue;
      }
      for (const [node, upd] of Object.entries(chunk || {})) {
        if (node === '__interrupt__') {
          for (const it of upd || []) {
            if (!isToolApprovalInterrupt(it)) continue;
            confirms++;
            emit('confirm', { id: it.id, tool: it.value.name, preview: await actions.preview(it.value.name, it.value.args, ctx) });
          }
          continue;
        }
        const raw = upd && upd.messages; const msgs = Array.isArray(raw) ? raw : raw ? [raw] : [];
        for (const m of msgs) {
          if (AIMessage.isInstance(m)) {
            for (const tc of m.tool_calls || []) { if (tc.id && seenCalls.has(tc.id)) continue; seenCalls.add(tc.id); emit('status', { tool: tc.name }); }
          } else if (ToolMessage.isInstance(m)) {
            if (seenResults.has(m.tool_call_id)) continue; seenResults.add(m.tool_call_id);
            for (const [ev, data] of toolEvents(m)) emit(ev, data);
          }
        }
      }
    }
    return { reply: reply.trim(), confirms };
  } finally {
    await saver.flush();
  }
}

const decisionsFor = (d) => Object.fromEntries(Object.entries(d).map(([id, v]) => {
  const x = typeof v === 'string' ? { type: v } : v || {};
  return [id, x.type === 'approve' ? { type: 'approve' } : { type: 'reject', message: x.message ? `Not approved. The person said: «${String(x.message).slice(0, 300)}».` : agentLib.REJECTED }];
}));

const interruptsOf = (s) => (s.tasks || []).flatMap((t) => t.interrupts || []).filter(isToolApprovalInterrupt);

/**
 * A run that stopped half-way (time limit, a crash) can leave tool calls without results, which models refuse.
 * Those get a "not run" result, unless they are waiting for approval.
 */
async function repair(agent, config, s) {
  const msgs = (s.values && s.values.messages) || [];
  if (!msgs.length || (s.tasks || []).some((t) => (t.interrupts || []).length)) return;
  const answered = new Set(msgs.filter((m) => ToolMessage.isInstance(m)).map((m) => m.tool_call_id));
  const open = msgs.filter((m) => AIMessage.isInstance(m)).flatMap((m) => m.tool_calls || []).filter((tc) => !answered.has(tc.id));
  if (open.length) await agent.updateState(config, { messages: open.map((tc) => new ToolMessage({ content: 'This step did not finish and was not run.', tool_call_id: tc.id, name: tc.name, status: 'error' })) }, 'tools');
}

/** A saved thread as the app shows it: the conversation in order, and any approval still open. */
async function view({ ctx, store, threadId }) {
  const saver = new KvSaver(store);
  const agent = agentLib.create(ctx, saver);
  const config = configFor(threadId);
  const s = await agent.getState(config);
  const items = [];
  for (const m of (s.values && s.values.messages) || []) {
    if (HumanMessage.isInstance(m)) {
      const t = textOf(m);
      const said = t.match(/<message[^>]*>([\s\S]*?)<\/message>/);
      const att = t.match(/<attachments>([\s\S]*?)<\/attachments>/);
      if (/^Not approved:/.test(t)) continue;
      items.push({ type: 'me', text: said ? said[1] : '', attachments: att ? att[1].split(' — ')[0] : null });
    } else if (AIMessage.isInstance(m)) {
      const t = textOf(m).trim();
      if (t) items.push({ type: 'ai', text: t });
    } else if (ToolMessage.isInstance(m)) {
      for (const [ev, data] of toolEvents(m)) items.push({ type: ev, ...data });
    }
  }
  const pending = [];
  for (const it of interruptsOf(s)) {
    pending.push({ id: it.id, tool: it.value.name, preview: await actions.preview(it.value.name, it.value.args, ctx) });
  }
  return { threadId, items, pending };
}

module.exports = { run, view, toolEvents };
