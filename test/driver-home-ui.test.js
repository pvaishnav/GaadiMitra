'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/portal.js'), 'utf8');

/** portal.js in a vm with a tiny stand-in DOM: every selector is one stub node that remembers what was written to it. */
function load({ hash, user, routes }) {
  const nodes = new Map();
  const added = [];
  function node(key) {
    if (!nodes.has(key)) {
      const n = {
        key, innerHTML: '', textContent: '', hidden: false, dataset: {}, style: {}, isConnected: true,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        setAttribute() {}, removeAttribute() {}, insertAdjacentHTML() {}, insertAdjacentElement() {}, remove() {}, replaceChildren() {}, prepend() {}, appendChild() {},
        scrollIntoView() {}, focus() {}, replaceWith() {}, before() {}, after(x) { added.push(x); },
        querySelector: (s) => node(s), querySelectorAll: () => [], closest: (s) => node(`${key} < ${s}`),
      };
      nodes.set(key, n);
    }
    return nodes.get(key);
  }
  const location = { hash, search: '' };
  const window = {
    addEventListener() {}, scrollTo() {},
    GMApp: {
      S: { lang: 'en', cfg: {} }, esc: String, ic: () => '', money: (n) => `₹${n}`, t: String, setStage() {}, pick: (x) => x.en,
      async api(url) {
        if (url === '/api/me?soft=1') return { ok: true, data: user };
        if (routes[url]) return { ok: true, data: routes[url] };
        throw new Error('Unexpected request: ' + url);
      },
    },
  };
  vm.runInNewContext(source, {
    window, location, navigator: {},
    document: { querySelector: node, querySelectorAll: () => [], addEventListener() {},
      body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} },
      createElement: () => { const d = { innerHTML: '' }; Object.defineProperty(d, 'firstElementChild', { get: () => ({ html: d.innerHTML, querySelector: () => node('[made]') }) }); return d; } },
    CSS: { escape: String }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
  });
  return { window, node, added };
}

const driver = { id: 'C1', name: 'Driver 0101', role: 'customer', vehicles: [] };

test('signed in, no role has a header Account button (Home is the account page, sign-out in Settings)', async () => {
  const d = load({ hash: '#/orders', user: driver, routes: { '/api/orders/mine': [], '/api/payments': [] } });
  await d.window.GMPortal.handle('#/orders');
  assert.equal(d.node('#accountBtn').hidden, true);
  const m = load({ hash: '#/orders', user: { id: 'M1', name: 'Imran', role: 'mechanic', approved: true }, routes: { '/api/orders/mine': [], '/api/payments': [] } });
  await m.window.GMPortal.handle('#/orders');
  assert.equal(m.node('#accountBtn').hidden, true);
});

test('no orders yet: one way to order, not a header button and an empty-state button that do the same', async () => {
  const d = load({ hash: '#/orders', user: driver, routes: { '/api/orders/mine': [], '/api/payments': [] } });
  await d.window.GMPortal.handle('#/orders');
  assert.equal(d.node('#newOrder').hidden, true);
  assert.match(d.node('#olist').innerHTML, /data-new/);
});

test('an empty service book shows no zero totals and one "add vehicle" named after the last request\'s vehicle', async () => {
  const d = load({ hash: '#/garage', user: driver, routes: {
    '/api/garage': { upNext: [], vehicles: [], history: [] },
    '/api/fleet': { totals: { spend: 0, thisMonth: 0, repairs: 0, parts: 0 } },
    '/api/jobs/mine': [{ id: 'JB-1', you: 'customer', vehicle: 'Tata Ace', status: 'cancelled' }],
  } });
  await d.window.GMPortal.handle('#/garage');
  assert.equal(d.node('#gKpis').hidden, true);
  assert.equal(d.node('#gKpis').innerHTML, '');
  assert.equal(d.added.length, 1);
  assert.match(d.added[0].html, /No records yet/);
  assert.match(d.added[0].html, /Add Tata Ace/);
});
