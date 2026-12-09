'use strict';
// Vercel entry point: every /api/* request is handled by the same server code
// that runs locally and in Docker (server.js). Static files come from /public.
const server = require('../server');
const store = require('../lib/store');
const log = require('../lib/log');

// the same launch checks as `node server.js`: unsafe production settings answer 503 instead of serving
const launch = require('../lib/launch').check(process.env, store.kind);
launch.warnings.forEach((w) => log('warn', w));
launch.errors.forEach((e) => log('error', 'not serving: ' + e));

module.exports = (req, res) => {
  if (launch.errors.length) {
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'not_configured', message: 'This server is not configured for production. See the server log.' } }));
    return;
  }
  server.emit('request', req, res);
};
