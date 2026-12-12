'use strict';
/*
 * The chat models the assistant may use, first to last (lib/assistant/config.js modelChain). Each entry says whether the
 * model can hear audio and see images, so the fallback middleware can send it only what it understands.
 * Tests replace the chain with scripted models (useModels).
 */
const cfg = require('./config');

let override = null;

function build() {
  if (override) return override;
  const L = cfg.limits();
  return cfg.modelChain().map(({ provider, model }) => {
    if (provider === 'google') {
      const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
      return { id: `google:${model}`, hears: true, sees: true,
        model: new ChatGoogleGenerativeAI({ model, apiKey: cfg.googleKey(), maxOutputTokens: L.maxOutput, maxRetries: 2, thinkingConfig: { thinkingLevel: cfg.thinking() } }) };
    }
    const { ChatAnthropic } = require('@langchain/anthropic');
    return { id: `anthropic:${model}`, hears: false, sees: true,
      model: new ChatAnthropic({ model, apiKey: process.env.ANTHROPIC_API_KEY, maxTokens: L.maxOutput, maxRetries: 1 }) };
  });
}

/** Tests: [{ id, model, hears, sees }] replaces the configured chain; null restores it. */
function useModels(list) { override = list; }

module.exports = { build, useModels, active: () => !!override };
