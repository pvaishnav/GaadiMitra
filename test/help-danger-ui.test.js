'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/portal.js'), 'utf8');

/** #/help in a vm with a stand-in DOM (signed out, location found), the problem box already filled in. */
async function renderHelp({ problem, diagnose }) {
  const nodes = new Map();
  const appended = [];
  const listeners = {};
  function node(key) {
    if (!nodes.has(key)) {
      const n = {
        key, innerHTML: '', textContent: '', hidden: false, disabled: false, value: '', dataset: {}, style: {}, isConnected: true,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        setAttribute() {}, removeAttribute() {}, insertAdjacentHTML() {}, insertAdjacentElement() {}, remove() {}, appendChild() {},
        addEventListener(type, fn) { (listeners[key + ':' + type] = listeners[key + ':' + type] || []).push(fn); },
        scrollIntoView() {}, focus() {}, closest: () => null, nextElementSibling: null,
        querySelector: (s) => node(s), querySelectorAll: () => [],
      };
      nodes.set(key, n);
    }
    return nodes.get(key);
  }
  const f = node('#hf');
  f.problem = { ...node('textarea[name=problem]'), value: problem };
  f.vehicle = { ...node('input[name=vehicle]'), value: '' };
  const requests = [];
  const stub = () => ({ setAttribute() {}, querySelector: () => null, onclick: null });
  const window = {
    addEventListener() {}, scrollTo() {},
    GMNative: { isNative: true, getLoc: async () => ({ lat: 21.25, lng: 81.63, acc: 12 }), registerPush() {} },
    GMEmergency: { plan: () => ({ steps: { en: [], hi: [] } }), html: () => 'STOP' },
    GMApp: {
      S: { lang: 'en', cfg: { vehicles: [], symptomChips: [] } }, esc: String, ic: () => '', money: (n) => `₹${n}`, t: String, setStage() {}, pick: (x) => x.en,
      ui: { modal: () => () => {} },
      async api(url, body) {
        requests.push(url);
        if (url === '/api/me?soft=1') return { ok: true, data: { signedOut: true } };
        if (url === '/api/diagnose') return { ok: true, data: diagnose(body) };
        return { ok: false, status: 404, data: {} };
      },
    },
  };
  vm.runInNewContext(source, {
    window, location: { hash: '#/help', search: '' }, navigator: {},
    document: {
      querySelector: (s) => (s === '.stop-sheet' ? (appended.length ? {} : null) : node(s)), querySelectorAll: () => [], addEventListener() {},
      body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild: (x) => appended.push(x) },
      createElement: () => { const d = { innerHTML: '' }; Object.defineProperty(d, 'firstElementChild', { get: () => ({ html: d.innerHTML, isConnected: true, remove() {}, querySelector: stub }) }); return d; },
    },
    CSS: { escape: String }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
  });
  await window.GMPortal.handle('#/help');
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); // the estimate for words already in the box is not awaited
  return { node, appended, requests };
}

test('#/help: a danger diagnosis of words already typed shows the STOP board, never a price', async () => {
  const { node, appended, requests } = await renderHelp({ problem: 'brake fail ho gaya', diagnose: () => ({ status: 'danger', symptom: { id: 'brake' }, causes: [], cost: { min: 300, max: 5800 } }) });
  assert.ok(requests.includes('/api/diagnose'));
  assert.equal(appended.length, 1, 'one STOP sheet');
  assert.match(appended[0].html, /stop-sheet/);
  assert.match(appended[0].html, /data-stop-close/, 'with a visible Close back to the form');
  assert.equal(node('#estLine').hidden, true);
  assert.equal(node('#estLine').innerHTML, '');
  assert.doesNotMatch(node('#ctaFor').textContent, /₹/, 'no estimate in the sticky bar either');
});

test('#/help: an ordinary diagnosis shows its estimate (also in the sticky bar) and no STOP board', async () => {
  const { node, appended } = await renderHelp({ problem: 'clutch slip ho raha', diagnose: () => ({ status: 'ok', symptom: { id: 'clutch' }, causes: [], cost: { min: 300, max: 5800 } }) });
  assert.equal(appended.length, 0);
  assert.equal(node('#estLine').hidden, false);
  assert.match(node('#ctaFor').textContent, /₹300 – ₹5800/);
});
