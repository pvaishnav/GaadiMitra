'use strict';
// The agent's eval cases that the scripted demo model can answer, run inside npm test: deterministic, no tokens, no network.
// (The full set runs against the real model with: node --env-file=.env tools/agent-eval.js)
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

test('agent evals on the demo model (safety, status, parts, small talk)', async () => {
  const ids = require('../tools/agent-eval-cases').filter((c) => c.demo).map((c) => c.id);
  assert.ok(ids.length >= 8);
  const env = { ...process.env, AGENT_DEMO: '1', EVAL_QUIET: '1', LLM_PROVIDERS: '', ANTHROPIC_API_KEY: '', LLM_COMPAT_BASE: '', NODE_ENV: '', TRIAL_MODE: '', EVAL_DATA_DIR: path.join(os.tmpdir(), 'gm-eval-demo-' + process.pid) };
  delete env.NODE_TEST_CONTEXT; // the eval is a program, not a test file
  const out = await new Promise((resolve) => {
    execFile(process.execPath, [path.join(__dirname, '..', 'tools', 'agent-eval.js'), ...ids], { env, timeout: 120000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }));
  });
  require('fs').rmSync(env.EVAL_DATA_DIR, { recursive: true, force: true });
  assert.strictEqual(out.code, 0, 'exit ' + out.code + ': ' + out.stdout + out.stderr);
  assert.match(out.stdout, /runs passed, 0 tokens, provider: demo/);
});
