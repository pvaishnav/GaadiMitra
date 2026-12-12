'use strict';
/*
 * The assistant agent: LangChain's createAgent (a tool loop over a LangGraph graph) with:
 *   - human-in-the-loop for the two tools that act (request_mechanic, place_parts_order): each valid call pauses until the
 *     person approves or declines it in the app (per-call interrupts, resumed with a Command);
 *   - a model chain: Gemini first, then the next model when one fails; a model that cannot hear gets a note instead of audio;
 *   - this request's media added to its own message for each model call (never stored), call limits per turn, token accounting.
 * One agent is built per request around the caller (tools close over ctx); the thread lives in the checkpointer.
 */
const { createAgent, createMiddleware, humanInTheLoopMiddleware, modelCallLimitMiddleware, toolCallLimitMiddleware } = require('langchain');
const cfg = require('./config');
const models = require('./models');
const media = require('./media');
const tools = require('./tools');
const actions = require('./tools/actions');
const { systemPrompt } = require('./prompt');
const log = require('../log');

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
    systemPrompt: systemPrompt({ persona: ctx.persona, lang: ctx.lang, user: ctx.profile, now: ctx.now }),
    middleware: [approval, modelChain, modelCallLimitMiddleware({ runLimit: L.modelCalls, exitBehavior: 'end' }), toolCallLimitMiddleware({ runLimit: L.toolCalls })],
    checkpointer,
  });
}

module.exports = { create, REJECTED };
