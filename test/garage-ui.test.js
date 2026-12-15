'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/portal.js'), 'utf8');

async function render({ userAgent = 'Desktop', platform = '', maxTouchPoints = 0, native = false, denied = false, garages } = {}) {
  const nodes = Object.fromEntries(['.portal', '#gNote', '#gList', '#toast', '#gRetry'].map((key) => [key, {
    innerHTML: '', textContent: '', insertAdjacentHTML() {}, querySelectorAll: () => [],
    querySelector: () => ({ onclick: null, classList: { add() {}, remove() {} } }), // the page's own buttons (the sticky "Call a mechanic")
    classList: { add() {}, remove() {}, toggle() {} },
  }]));
  const requests = [];
  let position = { lat: 21.2514, lng: 81.6296 };
  const app = {
    S: { lang: 'en', cfg: {} }, esc: String, ic: () => '', money: String,
    setStage() {},
    async api(url) {
      requests.push(url);
      if (url === '/api/me?soft=1') return { ok: true, data: { id: 'driver', role: 'customer', loc: { lat: 0, lng: 0 } } };
      return { ok: true, data: { garages: garages || [{ name: 'Test garage', type: 'garage', km: 1.7, online: true, loc: { lat: 21.24, lng: 81.63 } }] } };
    },
  };
  const window = { GMApp: app, GMNative: { isNative: native, getLoc: async () => position, registerPush() {} }, addEventListener() {}, scrollTo() {} };
  vm.runInNewContext(source, {
    window, document: { querySelector: (key) => nodes[key] || null, querySelectorAll: () => [], addEventListener() {},
      body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} }, createElement: () => ({ innerHTML: '', firstElementChild: null }) },
    CSS: { escape: String }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { userAgent, platform, maxTouchPoints, geolocation: { getCurrentPosition: (ok, fail) => denied ? fail({ code: 1 }) : ok({ coords: { latitude: position.lat, longitude: position.lng, accuracy: 10 } }) } },
    location: { hash: '#/garages' }, setTimeout: () => 0, clearTimeout() {}, clearInterval() {},
  });
  await window.GMPortal.handle('#/garages');
  return { nodes, requests, window, move: (loc) => { position = loc; } };
}

test('desktop garage Maps link opens a new tab with safe rel attributes', async () => {
  const { nodes } = await render();
  assert.match(nodes['#gList'].innerHTML, /target="_blank" rel="noopener"/);
  assert.match(nodes['#gList'].innerHTML, /query=21.24,81.63/);
  assert.match(nodes['#gList'].innerHTML, /garage-map-link/);
});

test('mobile and native garage Maps links use the current context for app handoff', async () => {
  for (const options of [{ userAgent: 'Android' }, { userAgent: 'iPhone' }, { platform: 'MacIntel', maxTouchPoints: 5 }, { native: true }]) {
    const { nodes } = await render(options);
    assert.match(nodes['#gList'].innerHTML, /target="_self"/);
    assert.match(nodes['#gList'].innerHTML, /https:\/\/www.google.com\/maps\/search\//);
  }
});

test('garage search uses a fresh driver location on every visit, not the saved profile location', async () => {
  const r = await render();
  assert.ok(r.requests.includes('/api/garages/nearby?lat=21.2514&lng=81.6296'));
  r.move({ lat: 21.26, lng: 81.64 });
  await r.window.GMPortal.handle('#/garages');
  assert.ok(r.requests.includes('/api/garages/nearby?lat=21.26&lng=81.64'));
  assert.match(r.nodes['#gList'].innerHTML, /1.7 km away.*Online now/);
});

test('sub-100 m distances read "<0.1 km away" instead of a misleading 0', async () => {
  const { nodes } = await render({ garages: [
    { name: 'Colocated garage', type: 'garage', km: 0, online: true, loc: { lat: 21.2514, lng: 81.6296 } },
    { name: 'Kumar Auto Parts', type: 'shop', km: 9.2, online: false, loc: { lat: 21.3, lng: 81.7 } },
  ] });
  assert.match(nodes['#gList'].innerHTML, /<0\.1 km away/);
  assert.match(nodes['#gList'].innerHTML, /9\.2 km away/);
  assert.doesNotMatch(nodes['#gList'].innerHTML, /· 0 km away/);
});

test('denied GPS does not search with a fabricated zero or saved location', async () => {
  const { requests, nodes } = await render({ denied: true });
  assert.ok(!requests.some((url) => url.startsWith('/api/garages/nearby')));
  assert.doesNotMatch(nodes['#gList'].innerHTML, /data-g=/, 'no garages listed from a made-up place (a retry button is fine)');
  assert.ok(nodes['#gNote'].textContent);
});

test('no garage nearby: the note says how far was searched and offers a wider search', async () => {
  const { nodes, requests } = await render({ garages: [] });
  assert.match(nodes['#gNote'].textContent, /within 15 km/);
  assert.match(nodes['#gList'].innerHTML, /id="gWider"/);
  assert.match(nodes['#gList'].innerHTML, /Search farther \(30 km\)/);
  assert.ok(requests.includes('/api/garages/nearby?lat=21.2514&lng=81.6296'), 'the default 15 km needs no radius parameter');
});
