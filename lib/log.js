'use strict';
// One JSON object per line: easy to search in Docker logs, Vercel logs or any log service.
// Never log request bodies: they can contain phone numbers.
function log(level, msg, extra) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...(extra || {}) });
  (level === 'error' ? console.error : console.log)(line);
}
module.exports = log;
