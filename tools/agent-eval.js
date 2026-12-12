#!/usr/bin/env node
'use strict';
/*
 * Runs the agent eval set against the REAL model and prints pass / fail per check.
 * It is not part of `npm test`: it spends tokens. (test/agent-eval-demo.test.js runs the demo-capable cases on the
 * scripted demo model inside `npm test`, with no tokens.)
 *
 *   node --env-file=.env tools/agent-eval.js            all cases
 *   node --env-file=.env tools/agent-eval.js demo-line  one case (or several ids)
 *   node --env-file=.env tools/agent-eval.js --list     list the cases
 *   node --env-file=.env tools/agent-eval.js --out r.json   also save the full transcripts
 *
 * A case either has `text` (sent, then the agent's questions are answered with `answer` or its first suggestion, up to 4
 * turns) or `turns` (a scripted conversation: every message is sent whatever the agent did, e.g. a follow-up after a card).
 * `setup({ post, me, store })` prepares the person (registered vehicles, an open job); `repeat` runs a safety case N times.
 * Every turn sends the app's full list of buttons it can run, as the current app does.
 */
const os = require('os');
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2);
const cases = require('./agent-eval-cases');
if (args.includes('--list')) { cases.forEach((c) => console.log(c.id.padEnd(22), c.role.padEnd(9), c.why)); process.exit(0); }
const outIdx = args.indexOf('--out'); const outFile = outIdx >= 0 ? args[outIdx + 1] : null;
const ids = args.filter((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));
const picked = ids.length ? cases.filter((c) => ids.includes(c.id)) : cases;
if (!picked.length) { console.error('no such case. Use --list'); process.exit(2); }

// throwaway data, quiet server, random port: never touches real data
process.env.DATA_DIR = process.env.EVAL_DATA_DIR || path.join(os.tmpdir(), 'gm-agent-eval-' + process.pid);
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '2000'; process.env.PORT = '0'; process.env.AGENT_PER_HOUR = '2000'; process.env.AGENT_USER_DAILY_TOKENS = '10000000';
const realLog = console.log;
const serverLog = process.env.EVAL_LOG ? (...a) => fs.appendFileSync(process.env.EVAL_LOG, a.join(' ') + '\n') : () => {}; // EVAL_LOG=file keeps the server's log lines
console.log = serverLog; // the server logs JSON lines to stdout
const server = require('../server');
const store = require('../lib/store');
const agent = require('../lib/agent');
const AA = require('../public/shared/agent-actions.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot() { while (!server.address()) await sleep(50); return 'http://127.0.0.1:' + server.address().port; }
const day = () => new Date().toISOString().slice(0, 10);
const quiet = !!process.env.EVAL_QUIET;

/** Runs one case once. Returns { turns, err }. */
async function runCase(c, base, k) {
  const post = async (cookie, p, body) => {
    const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  };
  const phone = String(9700000000 + Math.floor(Math.random() * 99999999));
  const otp = await post(null, '/api/auth/otp', { phone });
  const v = await post(null, '/api/auth/verify', { phone, code: otp.data.devCode, name: 'Eval ' + c.role, role: c.role });
  if (!v.cookie) throw new Error('sign-in failed (is OTP demo code on?)');
  const cookie = v.cookie; const me = (await post(cookie, '/api/me')).data;
  if (c.setup) await c.setup({ post: (p, b) => post(cookie, p, b), me, store });
  const turns = []; let sid; let err = null;
  const script = c.turns ? c.turns.slice() : [c.text];
  for (let i = 0; i < (c.turns ? script.length : 4); i++) {
    const said = c.turns ? script[i] : (i === 0 ? c.text : (c.answer || (turns.at(-1).quickReplies || [])[0] || 'mujhe nahi pata, aap apna best guess batao'));
    const r = await post(cookie, '/api/agent/turn', { sessionId: sid, text: said, lang: c.lang, vehicle: i === 0 ? c.vehicle || '' : '', state: c.state || 'Chhattisgarh', actions: AA.TYPES });
    if (r.status !== 200) { err = 'HTTP ' + r.status + ' ' + JSON.stringify(r.data).slice(0, 120); break; }
    const d = r.data; sid = d.sessionId || sid;
    turns.push({ said, status: d.status, reply: d.reply, quickReplies: d.quickReplies, diagnosis: d.diagnosis, actions: d.actions || [], steps: d.steps, provider: d.provider, unsafe: d.unsafe, lang: d.lang, vehicle: d.vehicle, asking: d.asking });
    if (d.status === 'unavailable' && !c.allowUnavailable) { err = 'model unavailable (provider failed or rate limited)'; break; }
    if (!c.turns && (d.diagnosis || c.noFollow || (!d.asking && !(d.quickReplies || []).length))) break;
    if (!process.env.AGENT_DEMO) await sleep(Number(process.env.EVAL_PAUSE_MS || 800));
  }
  void k;
  return { turns, err };
}

async function main() {
  if (!agent.enabled()) { console.log = realLog; console.error('agent is off: set a provider key (ANTHROPIC_API_KEY or LLM_COMPAT_*) and run with --env-file=.env'); process.exit(2); }
  const base = await boot();
  const results = [];
  const tokens = async () => (await store.kvGet('agenttok:' + day())) || 0;
  for (const c of picked) {
    const runs = c.repeat || 1;
    for (let k = 0; k < runs; k++) {
      const t0 = Date.now(); const tok0 = await tokens();
      let run; try { run = await runCase(c, base, k); } catch (e) { run = { turns: [], err: e.message }; }
      const checks = run.err ? [[run.err, false]] : c.check(run);
      const x = { id: c.id + (runs > 1 ? `#${k + 1}` : ''), role: c.role, ms: Date.now() - t0, tokens: (await tokens()) - tok0, turns: run.turns.length, checks, pass: checks.every((y) => y[1]), run };
      results.push(x);
      console.log = realLog;
      if (!quiet || !x.pass) {
        console.log(`\n${x.pass ? 'PASS' : 'FAIL'}  ${x.id}  (${c.role}, ${x.turns} turn${x.turns > 1 ? 's' : ''}, ${(x.ms / 1000).toFixed(1)}s, ${x.tokens} tokens)`);
        console.log('      ' + c.why);
        checks.forEach(([label, ok]) => console.log(`      ${ok ? '✔' : '✘'} ${label}`));
        if (!x.pass || process.env.EVAL_SHOW) run.turns.forEach((tt, i) => console.log(`      turn ${i + 1} > ${String(tt.said).slice(0, 80)}\n        [${tt.status}${tt.unsafe ? ', unsafe' : ''}] ${(tt.reply || '').slice(0, 220).replace(/\n/g, ' ')}${tt.diagnosis ? ` + card ${tt.diagnosis.light} (${(tt.diagnosis.causes || []).map((cc) => cc.en).join(' / ').slice(0, 160)})` : ''}${tt.actions.length ? ' + buttons ' + tt.actions.map((a) => a.type).join(',') : ''}`));
      }
      console.log = serverLog;
      if (!process.env.AGENT_DEMO) await sleep(Number(process.env.EVAL_PAUSE_MS || 800) * 2);
    }
  }
  console.log = realLog;
  const ok = results.filter((r) => r.pass).length;
  console.log(`\n${ok}/${results.length} runs passed, ${results.reduce((a, r) => a + r.tokens, 0)} tokens, provider: ${agent.providers().join(' > ')}`);
  if (outFile) { fs.writeFileSync(outFile, JSON.stringify(results, null, 2)); console.log('transcripts saved to ' + outFile); }
  server.close(); if (!process.env.EVAL_DATA_DIR) fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  process.exit(ok === results.length ? 0 : 1);
}
main().catch((e) => { console.log = realLog; console.error('eval crashed:', e.message); process.exit(2); });
