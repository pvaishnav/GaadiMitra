'use strict';
// The assistant's and help sheet's words: approvals say what they do, confidence is words, help puts this screen first.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8');

function assistant(lang) {
  const window = { GMApp: { S: { lang }, money: (n) => '₹' + Number(n).toLocaleString('en-IN') } };
  vm.runInNewContext(read('assistant.js'), { window, document: {}, sessionStorage: {}, localStorage: {}, location: { hash: '' } });
  return window.GMAssistant;
}

test('the yes button restates the action and the amount', () => {
  const hi = assistant('hi'); const en = assistant('en');
  assert.equal(en.approveLabel({ kind: 'order', ok: true, total: 1240 }), 'Yes, order for ₹1,240');
  assert.equal(hi.approveLabel({ kind: 'order', ok: true, total: 1240 }), 'हाँ, ₹1,240 का ऑर्डर करें');
  assert.equal(en.approveLabel({ kind: 'order', ok: true, quote: true, total: null }), 'Yes, ask stores for a price');
  assert.equal(en.approveLabel({ kind: 'mechanic', ok: true }), 'Yes, send a mechanic');
  assert.equal(hi.approveLabel({ kind: 'mechanic', ok: true }), 'हाँ, मैकेनिक भेजें');
});

test('confidence is shown in words, not a percentage', () => {
  const a = assistant('en');
  assert.equal(a.confLevel(0.87), 'high');
  assert.equal(a.confLevel(0.8), 'high');
  assert.equal(a.confLevel(0.6), 'medium');
  assert.equal(a.confLevel(0.3), 'low');
  const src = read('assistant.js');
  assert.ok(!/Math\.round\(confidence \* 100\)/.test(src));
  for (const k of ['conf_high', 'conf_medium', 'conf_low', 'approveOrder', 'approveMech', 'approveQuote', 'loginWhy']) assert.equal(src.split(k + ':').length - 1, 2, `${k} in Hindi and English`);
});

test('help tips: the one for this screen comes first, the rest keep their order', () => {
  const src = read('ui.js');
  const start = src.indexOf('  function helpTips(');
  const end = src.indexOf('\n  }\n', start);
  const helpTips = vm.runInNewContext(`(${src.slice(start, end + 4).trim().replace(/^function helpTips/, 'function')})`);
  const keys = (role, hash) => JSON.parse(JSON.stringify(helpTips(role, hash).map(([, k]) => k)));
  assert.deepEqual(keys('customer', ''), ['tipCall', 'tipCheck', 'tipPay', 'tipCancel', 'tipLang']);
  assert.deepEqual(keys('customer', '#/job/J12'), ['tipCancel', 'tipCall', 'tipCheck', 'tipPay', 'tipLang']);
  assert.equal(keys('customer', '#/assistant')[0], 'tipCheck');
  assert.equal(keys('mechanic', '#/job/J1')[0], 'tipMBill');
  assert.equal(keys('rider', '#/deliveries')[0], 'tipROnline');
  assert.equal(keys('admin', '#/admin')[0], 'tipAAttn');
  assert.equal(keys('shop', '#/nowhere')[0], 'tipSAccept');
});

test('settings: a close button at the top and "large text" is a switch', () => {
  const html = read('index.html');
  assert.match(html, /<div class="sheet-head"><h2 id="sheetTitle"><\/h2><button id="closeSheetX" class="sheet-x"/);
  assert.match(html, /<button id="bigToggle" class="switch" type="button" role="switch" aria-checked="false"/);
  assert.ok(!/id="bigToggle" type="checkbox"/.test(html));
});
