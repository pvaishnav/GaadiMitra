'use strict';
// Runs in its own process: production mode with and without an admin PIN.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const { spawn } = require('node:child_process');
process.env.MARKETPLACE_ENABLED = '0'; // these production servers run without a courier

function run(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1', NODE_ENV: 'production', DATA_DIR: path.join(os.tmpdir(), 'gm-test-admin-' + Math.random()), ...env },
    });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d;
      const m = out.match(/"port":(\d+)/);
      if (m && Number(m[1]) !== 0) resolve({ child, port: m[1] });
    });
    child.on('error', reject);
    setTimeout(() => reject(new Error('server did not start: ' + out)), 8000);
  });
}

// PORT=0 would not tell us the real port, so use fixed high ports for these two checks.
test('production without ADMIN_PIN keeps the admin page switched off', async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: '38211', HOST: '127.0.0.1', NODE_ENV: 'production', DATA_DIR: path.join(os.tmpdir(), 'gm-test-admin-a'), ADMIN_PIN: '', SESSION_SECRET: 'test-only-0123456789abcdef0123456789abcdef', ADMIN_PHONES: '9000000001', OTP_DEMO: '', AUTO_APPROVE: '', DEMO_MODE: '' },
  });
  await new Promise((r) => setTimeout(r, 700));
  try {
    const r = await fetch('http://127.0.0.1:38211/api/admin');
    assert.strictEqual(r.status, 503);
    assert.strictEqual((await r.json()).error, 'admin_disabled');
    assert.strictEqual((await fetch('http://127.0.0.1:38211/api/health')).status, 200);
  } finally { child.kill(); }
});

test('with ADMIN_PIN, wrong or missing PIN is rejected and the right one works', async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: '38212', HOST: '127.0.0.1', NODE_ENV: 'production', DATA_DIR: path.join(os.tmpdir(), 'gm-test-admin-b'), ADMIN_PIN: 's3cret-pin', SESSION_SECRET: 'test-only-0123456789abcdef0123456789abcdef', ADMIN_PHONES: '9000000001', OTP_DEMO: '', AUTO_APPROVE: '', DEMO_MODE: '' },
  });
  await new Promise((r) => setTimeout(r, 700));
  try {
    const base = 'http://127.0.0.1:38212';
    assert.strictEqual((await fetch(base + '/api/admin')).status, 401);
    assert.strictEqual((await fetch(base + '/api/admin', { headers: { 'x-admin-pin': 'wrong' } })).status, 401);
    assert.strictEqual((await fetch(base + '/api/admin', { headers: { 'x-admin-pin': 's3cret-pin' } })).status, 200);
  } finally { child.kill(); }
});

test('production refuses to start with unsafe settings, and says why', async () => {
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: { ...process.env, PORT: '38213', HOST: '127.0.0.1', NODE_ENV: 'production', DATA_DIR: path.join(os.tmpdir(), 'gm-test-admin-c'), SESSION_SECRET: '', ADMIN_PHONES: '', OTP_DEMO: '1' },
    });
    let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
    child.on('exit', (c) => resolve({ c, out }));
  });
  assert.strictEqual(code.c, 1);
  assert.match(code.out, /SESSION_SECRET/); assert.match(code.out, /ADMIN_PHONES/); assert.match(code.out, /OTP_DEMO=1/);
});

test('launch checks: demo switches only with TRIAL_MODE, file storage on Vercel never', () => {
  const { check } = require('../lib/launch');
  const ok = { NODE_ENV: 'production', SESSION_SECRET: 'x'.repeat(32), ADMIN_PHONES: '9000000001', MARKETPLACE_ENABLED: '0' };
  assert.deepStrictEqual(check({ NODE_ENV: 'development' }, 'file').errors, [], 'local development is never blocked');
  assert.deepStrictEqual(check(ok, 'upstash').errors, []);
  assert.strictEqual(check({ ...ok, AUTO_APPROVE: '1' }, 'upstash').errors.length, 1);
  const trial = check({ ...ok, AUTO_APPROVE: '1', OTP_DEMO: '1', TRIAL_MODE: '1' }, 'upstash');
  assert.deepStrictEqual([trial.errors.length, trial.warnings.length], [0, 2], 'a private trial is allowed, loudly');
  assert.match(check({ ...ok, VERCEL: '1' }, 'file').errors.join(' '), /UPSTASH/);
  assert.strictEqual(check({ ...ok, SESSION_SECRET: 'short' }, 'upstash').errors.length, 1);
  const auto = check({ ...ok, MARKETPLACE_ENABLED: undefined }, 'file');
  assert.deepStrictEqual(auto.errors, [], 'an unconfigured marketplace never takes the app down');
  assert.match(auto.marketOff, /PostgreSQL/);
  const mk = { ...ok, MARKETPLACE_ENABLED: '1' };
  assert.match(check(mk, 'postgres').errors.join(' '), /SHIPROCKET/, 'no fake AWBs when the market is required');
  const live = check({ ...mk, SHIPROCKET_EMAIL: 'a@b.in', SHIPROCKET_PASSWORD: 'p', SHIPROCKET_WEBHOOK_TOKEN: 't', GRIEVANCE_OFFICER_NAME: 'A' }, 'postgres');
  assert.deepStrictEqual([live.errors, live.warnings], [[], []]);
  const up = check({ ...mk, SHIPROCKET_EMAIL: 'a@b.in', SHIPROCKET_PASSWORD: 'p' }, 'upstash');
  assert.match(up.errors.join(' '), /PostgreSQL/, 'no marketplace money without transactions');
  assert.match(up.warnings.join(' '), /WEBHOOK/);
});
