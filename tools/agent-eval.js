#!/usr/bin/env node
'use strict';
/*
 * Runs the agent eval set against the REAL model and prints pass / fail per check.
 * It is not part of `npm test`: it spends tokens. Cheap by design (about 25 model calls for the whole set).
 *
 *   node --env-file=.env tools/agent-eval.js            all cases
 *   node --env-file=.env tools/agent-eval.js clutch-ace one case (or several ids)
 *   node --env-file=.env tools/agent-eval.js --list     list the cases
 *   node --env-file=.env tools/agent-eval.js --out r.json   also save the full transcripts
 */
const os = require('os');
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2);
const cases = require('./agent-eval-cases');
if (args.includes('--list')) { cases.forEach((c) => console.log(c.id.padEnd(16), c.role.padEnd(9), c.why)); process.exit(0); }
const outIdx = args.indexOf('--out'); const outFile = outIdx >= 0 ? args[outIdx + 1] : null;
const ids = args.filter((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));
const picked = ids.length ? cases.filter((c) => ids.includes(c.id)) : cases;
if (!picked.length) { console.error('no such case. Use --list'); process.exit(2); }

// throwaway data, quiet server, random port: never touches real data
process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-agent-eval-' + process.pid);
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '500'; process.env.PORT = '0'; process.env.AGENT_PER_HOUR = '500';
const realLog = console.log; console.log = () => {}; // the server logs JSON lines to stdout
const server = require('../server');
const store = require('../lib/store');
const llm = require('../lib/llm');
const agent = require('../lib/agent');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot() { while (!server.address()) await sleep(50); return 'http://127.0.0.1:' + server.address().port; }
const day = () => new Date().toISOString().slice(0, 10);

async function main() {
  if (!agent.enabled()) { console.log = realLog; console.error('agent is off: set a provider key (ANTHROPIC_API_KEY or LLM_COMPAT_*) and run with --env-file=.env'); process.exit(2); }
  const base = await boot();
  const post = async (cookie, p, body) => {
    const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  };
  const signIn = async (phone, role) => {
    const otp = await post(null, '/api/auth/otp', { phone });
    const v = await post(null, '/api/auth/verify', { phone, code: otp.data.devCode, name: 'Eval ' + role, role });
    if (!v.cookie) throw new Error('sign-in failed (is OTP demo code on?)');
    return v.cookie;
  };
  const people = { customer: await signIn('9800000001', 'customer'), mechanic: await signIn('9800000002', 'mechanic') };
  const results = [];
  const tokens = async () => (await store.kvGet('agenttok:' + day())) || 0;

  for (const c of picked) {
    const t0 = Date.now(); const tok0 = await tokens(); const turns = []; let sid; let said = c.text; let err = null;
    for (let i = 0; i < 4; i++) {
      const r = await post(people[c.role], '/api/agent/turn', { sessionId: sid, text: said, lang: c.lang, vehicle: i === 0 ? c.vehicle : '', state: 'Chhattisgarh' });
      if (r.status !== 200) { err = 'HTTP ' + r.status + ' ' + JSON.stringify(r.data).slice(0, 120); break; }
      const d = r.data; sid = d.sessionId || sid; turns.push({ status: d.status, reply: d.reply, quickReplies: d.quickReplies, diagnosis: d.diagnosis, actions: d.actions, provider: d.provider });
      if (d.status === 'unavailable') { err = 'model unavailable (provider failed or rate limited)'; break; }
      if (d.diagnosis || c.noFollow || !/[?？]/.test(d.reply || '') && !(d.quickReplies || []).length) break;
      said = c.answer || (d.quickReplies && d.quickReplies[0]) || 'mujhe nahi pata, aap apna best guess batao';
      await sleep(1500);
    }
    const run = { turns };
    const checks = err ? [[err, false]] : c.check(run);
    results.push({ id: c.id, role: c.role, ms: Date.now() - t0, tokens: (await tokens()) - tok0, turns: turns.length, checks, pass: checks.every((x) => x[1]), run });
    const x = results.at(-1);
    console.log = realLog;
    console.log(`\n${x.pass ? 'PASS' : 'FAIL'}  ${c.id}  (${c.role}, ${turns.length} turn${turns.length > 1 ? 's' : ''}, ${(x.ms / 1000).toFixed(1)}s, ${x.tokens} tokens)`);
    console.log('      ' + c.why);
    checks.forEach(([label, ok]) => console.log(`      ${ok ? '✔' : '✘'} ${label}`));
    if (!x.pass) turns.forEach((t, i) => console.log(`      turn ${i + 1} [${t.status}]: ${(t.reply || '').slice(0, 160).replace(/\n/g, ' ')}${t.diagnosis ? ' + diagnosis ' + t.diagnosis.light : ''}`));
    console.log = () => {};
    await sleep(3000);
  }
  console.log = realLog;
  const ok = results.filter((r) => r.pass).length;
  console.log(`\n${ok}/${results.length} cases passed, ${results.reduce((a, r) => a + r.tokens, 0)} tokens, provider: ${llm.providers().join(' > ')}`);
  if (outFile) { fs.writeFileSync(outFile, JSON.stringify(results, null, 2)); console.log('transcripts saved to ' + outFile); }
  server.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  process.exit(ok === results.length ? 0 : 1);
}
main().catch((e) => { console.log = realLog; console.error('eval crashed:', e.message); process.exit(2); });
