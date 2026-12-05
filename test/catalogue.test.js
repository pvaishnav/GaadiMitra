'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../lib/catalogue');
const E = require('../lib/engine');

test('the CI catalogue is loaded', () => {
  assert.ok(C.count > 3500, 'expected thousands of parts, got ' + C.count);
});

test('spoken orders find the right part for the named vehicle', () => {
  const r = C.search('Tata Ace ke liye fuel tank cap');
  assert.strictEqual(r[0].fit, 'exact');
  assert.ok(r.some((p) => p.code === 'CI-28-5415'));
  const hi = C.search('टाटा एस के लिए क्लच केबल');
  assert.ok(hi.length && hi.every((p) => /CLUTCH|GEAR/.test(p.name) && p.fit === 'exact'));
});

test('parts for one vehicle are never offered for another', () => {
  const r = C.search('shock absorber', 't407');
  assert.ok(r.length);
  r.forEach((p) => assert.ok(p.fit === 'universal' || /407/.test(p.name + ' ' + p.spec + ' ' + p.fitsText), p.code));
});

test('fit levels: exact, related model, universal', () => {
  const bolero = C.forVehicle('bolero');
  assert.ok(bolero.some((p) => p.fit === 'exact'));
  assert.ok(bolero.some((p) => p.fit === 'related'), 'Bolero SUV parts are flagged as related, not exact');
  const bajaj = C.forVehicle('bajaj').filter((p) => p.fit === 'exact');
  assert.ok(bajaj.length > 20 && bajaj.every((p) => p.source === 'price_list'), 'Bajaj parts come only from the price list (the PDF catalogue had none)');
});

test('diagnosis lists catalogue parts that fit the vehicle', () => {
  const d = E.diagnose({ text: 'gaadi mein jhatka lagta hai', vehicleText: 'Tata 407', state: 'Chhattisgarh' });
  assert.ok(d.catalogue.some((p) => p.code === 'CI-40-9751'), 'front shock absorber for Tata 407');
  const c = E.diagnose({ text: 'clutch slip', vehicleText: 'Tata Ace' });
  assert.ok(c.catalogue.length && c.catalogue.every((p) => p.fit === 'exact'));
});

test('order parsing returns catalogue matches when our priced list has none', () => {
  const o = E.parseOrder('Tata Ace ke liye fuel tank cap');
  assert.strictEqual(o.matches.length, 0);
  assert.strictEqual(o.catalogue[0].fit, 'exact');
});

test('prices: list price from the supplier list plus GST, optional markup, none for TBC parts', () => {
  const P = require('../lib/prices.json');
  assert.strictEqual(P.effective, '2026-10-01');
  const cap = C.get('CI-28-1802');
  assert.strictEqual(cap.price.list, 51, 'list price is kept, to show struck through');
  assert.strictEqual(cap.price.discountPct, 15);
  assert.strictEqual(cap.price.base, Math.round(51 * 0.85), 'customer price before GST: list - 15%');
  assert.strictEqual(cap.price.gstRate, 0.18);
  assert.strictEqual(cap.price.total, Math.round(Math.round(51 * 0.85) * 1.18), 'GST is extra, on the discounted price');
  const shock = C.get('CI-40-9751');
  assert.deepStrictEqual([shock.price.list, shock.price.base, shock.price.total], [1090, 927, 1094]);
  process.env.PRICE_DISCOUNT_PCT = '20';
  assert.strictEqual(C.get('CI-40-9751').price.base, 872);
  process.env.PRICE_DISCOUNT_PCT = '0';
  assert.strictEqual(C.get('CI-40-9751').price.base, 1090);
  delete process.env.PRICE_DISCOUNT_PCT;
  assert.strictEqual(C.get('CI-28-8815').price, null, 'price on request / not listed: no price');
  const pl = C.get('PL-5302');
  assert.match(pl.name, /BAJAJ/);
  assert.ok(pl.price.total > 0 && pl.source === 'price_list');
  assert.ok(C.prices.priced > 4500);
  // a part listed twice with different prices uses the higher one
  assert.strictEqual(C.priceOf('32260').list, 1000);
});
