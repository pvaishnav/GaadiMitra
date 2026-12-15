'use strict';
/*
 * The assistant agent: LangChain's createAgent (a tool loop over a LangGraph graph) with:
 *   - human-in-the-loop for the two tools that act (request_mechanic, place_parts_order): each valid call pauses until the
 *     person approves or declines it in the app (per-call interrupts, resumed with a Command);
 *   - a model chain: Gemini first, then the next model when one fails; a model that cannot hear gets a note instead of audio;
 *   - this request's media added to its own message for each model call (never stored), call limits per turn, token accounting;
 *   - next steps: a turn that looked up faults or parts and ended in a plain answer gets the offers the model left out.
 * One agent is built per request around the caller (tools close over ctx); the thread lives in the checkpointer.
 */
const { createAgent, createMiddleware, humanInTheLoopMiddleware, modelCallLimitMiddleware, toolCallLimitMiddleware } = require('langchain');
const { AIMessage, HumanMessage, ToolMessage } = require('@langchain/core/messages');
const cfg = require('./config');
const models = require('./models');
const media = require('./media');
const tools = require('./tools');
const actions = require('./tools/actions');
const { systemPrompt } = require('./prompt');
const log = require('../log');

/** "Only advice": no offers (the model is told the same; this is the net under it). */
const ADVICE_ONLY = /(sirf|bas|only|just)\s+(salah|advice|rate|price|puch|pooch|asking)|advice only|mechanic nahi chahiye|nahi mangwana|don.t want (a )?(mechanic|part)|सिर्फ सलाह|सिर्फ़ सलाह|बस सलाह/i;
const parse = (s) => { try { return JSON.parse(typeof s === 'string' ? s : ''); } catch (e) { return null; } };

/**
 * The offers for a turn that ended in a plain answer, from what its tools found: the part it looked up (if the rules or a
 * parts search found one for this vehicle) and, for a driver, a mechanic. Null when the turn was not about a fault or a part.
 */
function fallbackOffers(messages, ctx) {
  const humans = messages.map((m, i) => (HumanMessage.isInstance(m) ? i : -1)).filter((i) => i >= 0);
  if (!humans.length) return null;
  const k = humans[humans.length - 1];
  // "advice only" holds for the next few messages too, until they ask for something
  const recent = humans.slice(-3).map((i) => (typeof messages[i].content === 'string' ? messages[i].content : ''));
  if (recent.some((t) => ADVICE_ONLY.test(t))) return null;
  const results = messages.slice(k + 1).filter((m) => ToolMessage.isInstance(m)).map((m) => ({ name: m.name, ok: m.status !== 'error', o: parse(m.content) }));
  // this turn already acted, offered, asked or showed an emergency: nothing more to offer (an approved order is not offered again)
  if (results.some((x) => DONE_TOOLS.includes(x.name))) return null;
  const fault = results.find((x) => x.ok && x.o && x.name === 'search_fault_knowledge' && x.o.matched);
  const found = results.filter((x) => x.ok && x.o && x.name === 'search_parts' && (x.o.parts || []).length).pop();
  if (!fault && !found) return null;
  const danger = fault && (fault.o.danger || fault.o.light === 'red');
  if (danger) return ctx.persona === 'customer' ? [{ kind: 'call_mechanic' }] : null; // next to a stop card: help, never a purchase
  const list = [];
  const part = found && found.o.parts.find((p) => p.price_inr != null);
  if (part) list.push({ kind: 'order_part', code: part.code, qty: 1, vehicle: (found.o.vehicle && (found.o.vehicle.said || found.o.vehicle.name)) || undefined });
  if (ctx.persona === 'customer') list.push({ kind: 'call_mechanic' });
  return list.length ? list : null;
}
/** Tools after which a turn needs no added offers: it acted, offered, asked, or showed an emergency. */
const DONE_TOOLS = ['place_parts_order', 'request_mechanic', 'offer_next_steps', 'present_diagnosis', 'ask_user', 'request_evidence', 'emergency_protocol'];

const REJECTED = 'The person declined this in the app, so nothing was sent or ordered. Do not call it again unless they ask. If it is unclear why, ask what they would like to change.';

function create(ctx, checkpointer) {
  const chain = models.build();
  if (!chain.length) throw Object.assign(new Error('no model configured'), { code: 'unavailable' });
  const L = cfg.limits();

  const modelChain = createMiddleware({
    name: 'ModelChain',
    wrapModelCall: async (request, handler) => {
      const messages = media.withMedia(request.messages, ctx.media);
      let last = null;
      for (const m of chain) {
        try {
          const res = await handler({ ...request, model: m.model, messages: m.hears ? messages : media.withoutAudio(messages) });
          if (ctx.onUsage) ctx.onUsage(res && res.usage_metadata, m.id);
          return res;
        } catch (e) {
          if (ctx.signal && ctx.signal.aborted) throw e;
          last = e;
          log('warn', 'assistant model failed', { model: m.id, err: String(e && e.message || e).slice(0, 200) });
        }
      }
      throw last;
    },
  });

  const nextSteps = createMiddleware({
    name: 'NextSteps',
    afterModel: (state) => {
      const msgs = state.messages || []; const last = msgs[msgs.length - 1];
      if (!AIMessage.isInstance(last) || (last.tool_calls || []).length) return undefined;
      const text = typeof last.content === 'string' ? last.content : last.text || '';
      if (!text.trim() || /[?？]\s*$/.test(text.trim())) return undefined; // no answer, or a question of its own
      const list = fallbackOffers(msgs, ctx);
      if (!list) return undefined;
      // the same answer, now ending with the offers: the tool checks and shows them, and the turn ends there
      return { messages: [new AIMessage({ id: last.id, content: last.content, additional_kwargs: last.additional_kwargs, usage_metadata: last.usage_metadata, response_metadata: last.response_metadata,
        tool_calls: [{ id: 'offers_' + Date.now().toString(36), name: 'offer_next_steps', args: { offers: list }, type: 'tool_call' }] })] };
    },
  });

  const approval = humanInTheLoopMiddleware({
    interruptMode: 'per_call',
    interruptOn: Object.fromEntries(actions.GATED.map((name) => [name, {
      allowedDecisions: ['approve', 'reject'],
      when: (req) => actions.validate(name, req.toolCall.args, ctx).ok,
      description: name === 'request_mechanic' ? 'Send this repair request to nearby mechanics?' : 'Place this parts order?',
    }])),
  });

  return createAgent({
    model: chain[0].model,
    tools: tools.build(ctx),
    systemPrompt: systemPrompt({ persona: ctx.persona, lang: ctx.lang, voice: ctx.voice, user: ctx.profile, now: ctx.now }),
    middleware: [approval, modelChain, nextSteps, modelCallLimitMiddleware({ runLimit: L.modelCalls, exitBehavior: 'end' }), toolCallLimitMiddleware({ runLimit: L.toolCalls })],
    checkpointer,
  });
}

module.exports = { create, REJECTED, fallbackOffers };
