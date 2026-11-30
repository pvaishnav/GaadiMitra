'use strict';
// Vercel entry point: every /api/* request is handled by the same server code
// that runs locally and in Docker (server.js). Static files come from /public.
const server = require('../server');

module.exports = (req, res) => {
  server.emit('request', req, res);
};
