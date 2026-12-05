'use strict';
// Runs in its own process: production mode with and without an admin PIN.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const { spawn } = require('node:child_process');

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
    env: { ...process.env, PORT: '38211', HOST: '127.0.0.1', NODE_ENV: 'production', DATA_DIR: path.join(os.tmpdir(), 'gm-test-admin-a'), ADMIN_PIN: '' },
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
    env: { ...process.env, PORT: '38212', HOST: '127.0.0.1', NODE_ENV: 'production', DATA_DIR: path.join(os.tmpdir(), 'gm-test-admin-b'), ADMIN_PIN: 's3cret-pin' },
  });
  await new Promise((r) => setTimeout(r, 700));
  try {
    const base = 'http://127.0.0.1:38212';
    assert.strictEqual((await fetch(base + '/api/admin')).status, 401);
    assert.strictEqual((await fetch(base + '/api/admin', { headers: { 'x-admin-pin': 'wrong' } })).status, 401);
    assert.strictEqual((await fetch(base + '/api/admin', { headers: { 'x-admin-pin': 's3cret-pin' } })).status, 200);
  } finally { child.kill(); }
});
