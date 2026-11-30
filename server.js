'use strict';
/*
 * Gaadi Mitra prototype server.
 * Zero npm dependencies: plain Node http, a JSON API and static files.
 * Needs no secret keys. Optional env vars are listed in .env.example.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const engine = require('./lib/engine');
const store = require('./lib/store');
const L = require('./public/shared/lang.js');

const { KB } = engine;
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_PIN = process.env.ADMIN_PIN || '';
const PUBLIC = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 100 * 1024) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(new Error('bad_json')); }
    });
    req.on('error', reject);
  });
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max || 200) : '');
const partById = (id) => KB.PARTS.find((p) => p.id === id);

// ------------------------------------------------------------------ routes --
const routes = {
  'GET /api/health': () => ({ ok: true }),

  'GET /api/config': () => ({
    orderState: KB.ORDER_STATE,
    states: KB.STATES,
    parts: KB.PARTS.map(({ aliases, ...p }) => p),
    symptomChips: KB.SYMPTOM_CHIPS,
    vehicles: L.VEHICLES.map((v) => ({ id: v.id, name: v.name })),
  }),

  'POST /api/diagnose': (b) => engine.diagnose({
    text: str(b.text, 400), vehicleText: str(b.vehicleText, 80), whenText: str(b.whenText, 80), state: str(b.state, 40),
  }),

  'POST /api/parse-order': (b) => {
    const r = engine.parseOrder(str(b.text, 400));
    return { ...r, matches: r.matches.map(({ aliases, ...p }) => p) };
  },

  'POST /api/parse-job': (b) => engine.parseJob(str(b.text, 400)),

  'POST /api/orders': (b) => {
    const part = partById(str(b.partId, 40));
    if (!part) return [400, { error: 'unknown_part' }];
    if (str(b.state, 40) !== KB.ORDER_STATE) return [409, { error: 'not_serviceable' }];
    const qty = Math.min(50, Math.max(1, parseInt(b.qty, 10) || 1));
    const order = store.add('orders', {
      id: store.nextId('GM'), partId: part.id, part: part.en, qty, unitPrice: part.price,
      total: part.price * qty, vehicle: str(b.vehicle, 60), delivery: str(b.delivery, 20) || 'tomorrow',
      state: KB.ORDER_STATE, createdAt: new Date().toISOString(),
    });
    return [201, order];
  },

  'POST /api/waitlist': (b) => {
    const phone = L.parsePhone(str(b.phone, 80));
    if (!phone) return [400, { error: 'bad_phone' }];
    const row = store.add('waitlist', {
      id: store.nextId('WL'), phone, state: str(b.state, 40) || 'Other',
      partId: str(b.partId, 40), vehicle: str(b.vehicle, 60), createdAt: new Date().toISOString(),
    });
    return [201, { id: row.id }];
  },

  'POST /api/jobs': (b) => {
    const amount = parseInt(b.amount, 10);
    if (!str(b.owner, 60) || !str(b.vehicle, 60) || !(amount > 0)) return [400, { error: 'missing_fields' }];
    const job = store.add('jobs', {
      id: store.nextId('JOB'), owner: str(b.owner, 60), vehicle: str(b.vehicle, 60),
      work: str(b.work, 120), partId: str(b.partId, 40), amount, createdAt: new Date().toISOString(),
    });
    return [201, job];
  },

  'POST /api/reminders': (b) => {
    const job = store.db().jobs.find((j) => j.id === str(b.jobId, 20));
    if (!job) return [404, { error: 'unknown_job' }];
    const months = Math.min(12, Math.max(1, parseInt(b.months, 10) || 3));
    const due = new Date(); due.setMonth(due.getMonth() + months);
    const row = store.add('reminders', { id: store.nextId('RM'), jobId: job.id, owner: job.owner, vehicle: job.vehicle, due: due.toISOString().slice(0, 10) });
    return [201, row];
  },

  'GET /api/history': (b, url) => {
    const vehicle = (url.searchParams.get('vehicle') || '').toLowerCase();
    const owner = (url.searchParams.get('owner') || '').toLowerCase();
    return store.db().jobs
      .filter((j) => j.vehicle.toLowerCase() === vehicle && j.owner.toLowerCase() === owner)
      .slice(-10).reverse();
  },

  'GET /api/admin': (b, url, req) => {
    if (ADMIN_PIN && req.headers['x-admin-pin'] !== ADMIN_PIN) return [401, { error: 'pin_required' }];
    const d = store.db();
    const byState = {};
    d.waitlist.forEach((w) => { byState[w.state] = (byState[w.state] || 0) + 1; });
    return {
      totals: { orders: d.orders.length, waitlist: d.waitlist.length, jobs: d.jobs.length, reminders: d.reminders.length },
      waitlistByState: byState,
      waitlist: d.waitlist.slice(-50).reverse(),
      orders: d.orders.slice(-50).reverse(),
      jobs: d.jobs.slice(-50).reverse(),
    };
  },
};

// ------------------------------------------------------------------ server --
function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream');
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const key = req.method + ' ' + url.pathname;
  try {
    if (routes[key]) {
      const body = req.method === 'POST' ? await readBody(req) : {};
      const out = routes[key](body, url, req);
      const [code, payload] = Array.isArray(out) && typeof out[0] === 'number' ? out : [200, out];
      return send(res, code, payload);
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not_found' });
    if (req.method !== 'GET') return send(res, 405, 'Method not allowed', 'text/plain');
    return serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (e) {
    const code = e.message === 'too_large' ? 413 : e.message === 'bad_json' ? 400 : 500;
    if (code === 500) console.error(e);
    return send(res, code, { error: e.message === 'too_large' || e.message === 'bad_json' ? e.message : 'server_error' });
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => console.log('Gaadi Mitra running on http://localhost:' + PORT));
}
module.exports = server;
