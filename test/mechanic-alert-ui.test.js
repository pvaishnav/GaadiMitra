'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/portal.js'), 'utf8');

test('mechanic accept stays single-flight across taps and dashboard polling, then refreshes a stale offer', async () => {
  const nodes = new Map();
  const timers = new Map();
  let button;
  let accepts = 0;
  let nearbyReads = 0;
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  function node(key) {
    if (!nodes.has(key)) {
      let html = '';
      nodes.set(key, {
        get innerHTML() { return html; },
        set innerHTML(value) {
          html = value;
          if (key === '#near') button = { dataset: { accept: 'JB-1' }, disabled: false };
        },
        textContent: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {}, hidden: false, style: {},
        setAttribute() {}, removeAttribute() {}, insertAdjacentHTML() {}, remove() {}, replaceChildren() {}, prepend() {}, appendChild() {}, scrollIntoView() {}, focus() {},
        querySelector: () => null, closest: () => null,
        querySelectorAll: (selector) => selector === '[data-accept]' && button ? [button] : [],
      });
    }
    return nodes.get(key);
  }
  const location = { hash: '#/work', search: '' };
  const window = {
    addEventListener() {}, scrollTo() {},
    GMApp: {
      S: { lang: 'en', cfg: {} }, esc: String, ic: () => '', money: String, t: String, setStage() {},
      async api(url) {
        if (url === '/api/me?soft=1') return { ok: true, data: { id: 'M1', name: 'Mechanic', role: 'mechanic', approved: true, online: true } };
        if (url === '/api/jobs/mine') return { ok: true, data: [] };
        if (url.startsWith('/api/jobs/nearby')) {
          nearbyReads++;
          return { ok: true, data: [{ id: 'JB-1', problem: 'Flat tyre', km: 1, createdAt: new Date().toISOString() }] };
        }
        if (url.endsWith('/accept')) { accepts++; return pending; }
        if (url === '/api/service-log' || url === '/api/reminders') return { ok: true, data: [] }; // the mechanic's own voice log, shown on #/work
        throw new Error('Unexpected request: ' + url);
      },
    },
  };
  vm.runInNewContext(source, {
    window, location, navigator: {},
    document: { querySelector: node, querySelectorAll: () => [], addEventListener() {},
      body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} }, createElement: () => ({ innerHTML: '', firstElementChild: null }) },
    CSS: { escape: String }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setInterval(fn, ms) { timers.set(ms, fn); return ms; }, clearInterval() {},
    setTimeout: () => 0, clearTimeout() {},
  });
  await window.GMPortal.handle('#/work');
  const first = button.onclick();
  assert.equal(button.disabled, true);
  await button.onclick();
  await timers.get(6000)();
  assert.equal(button.disabled, true, 'polling must not enable a replacement accept button');
  await button.onclick();
  assert.equal(accepts, 1);
  finish({ ok: false, data: { error: 'already_taken' } });
  await first;
  assert.equal(nearbyReads, 3, 'refresh after a stale offer loses to another mechanic');
  assert.equal(button.disabled, false);
  assert.match(node('#toast').textContent, /^Another mechanic took this job\./);
});
