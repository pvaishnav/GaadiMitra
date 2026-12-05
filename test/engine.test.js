'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../lib/engine');

test('knocking noise asks vehicle, then when, then diagnoses', () => {
  const text = 'engine se khat-khat ki awaaz aa rahi hai';
  assert.strictEqual(E.diagnose({ text, state: 'Chhattisgarh' }).status, 'need_vehicle');
  assert.strictEqual(E.diagnose({ text, vehicleText: 'Tata Ace', state: 'Chhattisgarh' }).status, 'need_when');
  const d = E.diagnose({ text, vehicleText: 'Tata Ace', whenText: 'garam hone par', state: 'Chhattisgarh' });
  assert.strictEqual(d.status, 'ok');
  assert.strictEqual(d.light, 'amber');
  assert.ok(d.cost.min < d.cost.max);
  assert.strictEqual(d.garages.length, 2);
});

test('dangerous symptoms skip questions and go red', () => {
  assert.strictEqual(E.diagnose({ text: 'brake nahi lag raha', state: 'Odisha' }).status, 'danger');
  assert.strictEqual(E.diagnose({ text: 'इंजन से धुआं', state: 'Odisha' }).light, 'red');
  assert.strictEqual(E.diagnose({ text: 'gaadi mein aag lag gayi' }).status, 'danger');
});

test('garages are only shown where we have them', () => {
  const d = E.diagnose({ text: 'clutch slip ho raha', vehicleText: 'Eicher', state: 'Odisha' });
  assert.deepStrictEqual(d.garages, []);
  assert.strictEqual(d.garagesSoon, true);
});

test('unrelated speech is not diagnosed', () => {
  assert.strictEqual(E.diagnose({ text: 'hello there' }).status, 'unknown');
});

test('heavier vehicles cost more than light ones', () => {
  const a = E.diagnose({ text: 'clutch slip', vehicleText: 'Tata Ace' });
  const b = E.diagnose({ text: 'clutch slip', vehicleText: 'Ashok Leyland' });
  assert.ok(b.cost.max > a.cost.max);
});

test('estimates are built per cause and the headline is the most likely cause', () => {
  const d = E.diagnose({ text: 'clutch slip', vehicleText: 'Tata Ace' });
  assert.deepStrictEqual([d.cost.min, d.cost.max], [2900, 3500]);
  assert.deepStrictEqual(d.cost, d.causes[0].cost);
  assert.ok(d.causes.every((c) => c.cost && c.cost.min < c.cost.max));
});

test('price ranges stay narrow for every cause and every vehicle size', () => {
  const KB = require('../lib/kb');
  const vehicles = ['Bajaj Auto', 'Tata Ace', 'Tata 407', 'Ashok Leyland'];
  KB.SYMPTOMS.forEach((sym) => vehicles.forEach((v) => {
    const d = E.diagnose({ text: sym.keywords[0][0].replace(/ ~ /g, ' '), vehicleText: v, whenText: 'hamesha', state: 'Odisha' });
    if (!d.causes) return;
    d.causes.forEach((c) => {
      if (!c.cost) return;
      assert.ok(c.cost.min >= 0 && c.cost.max > c.cost.min, sym.id + ': max must exceed min');
      if (c.cost.min >= 300) assert.ok(c.cost.max / c.cost.min <= 1.5, `${sym.id}/${v}/${c.en}: ${c.cost.min}-${c.cost.max} is too wide`);
    });
  }));
});

test('a fire has no repair price: stop and get help', () => {
  const d = E.diagnose({ text: 'gaadi mein aag lag gayi' });
  assert.strictEqual(d.cost, null);
  assert.strictEqual(d.light, 'red');
});

test('order parsing picks the clear part, and flags ambiguity', () => {
  const o = E.parseOrder('Tata Ace ke liye clutch plate, kal tak chahiye');
  assert.strictEqual(o.vehicle, 'Tata Ace');
  assert.strictEqual(o.matches[0].id, 'clutch_plate');
  assert.strictEqual(o.clear, true);
  assert.strictEqual(o.delivery, 'tomorrow');
  assert.strictEqual(E.parseOrder('brake').clear, false);
});

test('job parsing splits owner, vehicle, work and amount', () => {
  const j = E.parseJob('Ramesh ki Tata Ace, clutch plate badli, do hazaar');
  assert.strictEqual(j.owner, 'Ramesh');
  assert.strictEqual(j.vehicle, 'Tata Ace');
  assert.strictEqual(j.partId, 'clutch_plate');
  assert.strictEqual(j.amount, 2000);
  assert.deepStrictEqual(j.missing, []);
  assert.deepStrictEqual(E.parseJob('Tata 407 brake liner lagaya 1500').missing, ['owner']);
});
