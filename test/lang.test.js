'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../public/shared/lang.js');

test('normalises phonetic spellings and Devanagari', () => {
  assert.strictEqual(L.normalize('Kalach plait badli'), 'clutch plate badli');
  assert.strictEqual(L.normalize('इंजन से खट-खट की आवाज़'), 'engine se khat-khat ki awaaz');
});

test('reads spoken amounts', () => {
  assert.strictEqual(L.parseAmount('do hazaar'), 2000);
  assert.strictEqual(L.parseAmount('dhai sau rupaye'), 250);
  assert.strictEqual(L.parseAmount('ek hazaar paanch sau'), 1500);
  assert.strictEqual(L.parseAmount('दो हज़ार'), 2000);
  assert.strictEqual(L.parseAmount('₹2,000'), 2000);
  assert.strictEqual(L.parseAmount('kuch nahi'), null);
});

test('finds vehicles without confusing model numbers for money', () => {
  assert.strictEqual(L.detectVehicle('टाटा एस के लिए').name, 'Tata Ace');
  assert.strictEqual(L.detectVehicle('Tata 407 brake').name, 'Tata 407');
  assert.strictEqual(L.detectVehicle('something else'), null);
});

test('yes / no in Hindi and English, no wins over yes', () => {
  assert.strictEqual(L.yesNo('haan sahi hai'), 'yes');
  assert.strictEqual(L.yesNo('theek nahi'), 'no');
  assert.strictEqual(L.yesNo('हाँ'), 'yes');
  assert.strictEqual(L.yesNo('नहीं'), 'no');
  assert.strictEqual(L.yesNo('hmm'), null);
});

test('phone numbers spoken digit by digit', () => {
  assert.strictEqual(L.parsePhone('nau aath saat chhe paanch char teen do ek zero'), '9876543210');
  assert.strictEqual(L.parsePhone('9876543210'), '9876543210');
  assert.strictEqual(L.parsePhone('12345'), null);
});

test('language of an utterance', () => {
  assert.strictEqual(L.detectLang('there is a noise from the engine'), 'en');
  assert.strictEqual(L.detectLang('engine se awaaz aa rahi hai'), 'hi');
  assert.strictEqual(L.detectLang('इंजन'), 'hi');
});
