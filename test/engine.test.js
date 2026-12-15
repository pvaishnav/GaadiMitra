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
  assert.strictEqual(d.garages, undefined, 'no made-up garage list: real garages come from /api/garages/nearby');
});

test('the diagnosis never carries an invented garage list (names, ratings)', () => {
  for (const state of ['Chhattisgarh', 'Odisha']) {
    const d = E.diagnose({ text: 'clutch slip ho raha', vehicleText: 'Eicher', state });
    assert.strictEqual(d.garages, undefined);
    assert.strictEqual(d.garagesSoon, undefined);
    assert.ok(!/Sharma Motors|Satnami|Truck Care/.test(JSON.stringify(d)));
  }
});

test('dangerous symptoms skip questions and go red', () => {
  assert.strictEqual(E.diagnose({ text: 'brake nahi lag raha', state: 'Odisha' }).status, 'danger');
  assert.strictEqual(E.diagnose({ text: 'इंजन से धुआं', state: 'Odisha' }).light, 'red');
  assert.strictEqual(E.diagnose({ text: 'gaadi mein aag lag gayi' }).status, 'danger');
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

test('a spoken order says how many: "do clutch plate", "2 piece", "teen nag"; "de do" is not two', () => {
  const o = E.parseOrder('टाटा एस के लिए दो क्लच प्लेट परसों');
  assert.deepStrictEqual([o.vehicle, o.matches[0].id, o.qty, o.delivery], ['Tata Ace', 'clutch_plate', 2, 'dayafter']);
  assert.strictEqual(E.parseOrder('Tata Ace ke liye 3 clutch plate').qty, 3);
  assert.strictEqual(E.parseOrder('clutch plate 4 piece').qty, 4);
  assert.strictEqual(E.parseOrder('teen nag clutch plate').qty, 3);
  assert.strictEqual(E.parseOrder('mujhe de do clutch plate').qty, 1);
  assert.strictEqual(E.parseOrder('clutch plate de do').qty, 1);
  assert.strictEqual(E.parseOrder('Tata 407 ke liye clutch plate').qty, 1, 'a model number is not a quantity');
  assert.strictEqual(E.parseOrder('clutch plate 80 piece').qty, 1, 'more than 50 is not believed');
});

test('call a mechanic: the smoke / fire chip is a stop (112 and 101), and the six first chips are real symptom chips', () => {
  const d = E.diagnose({ text: 'gaadi se dhuan aur aag nikal rahi hai' }); // the words the chip sends to /api/diagnose
  assert.strictEqual(d.status, 'danger');
  assert.strictEqual(d.symptom.id, 'fire');
  const e = require('../public/shared/emergency.js').plan({ symptomId: d.symptom.id, text: 'gaadi se dhuan aur aag nikal rahi hai' });
  assert.deepStrictEqual([e.kind, e.call101], ['fire', true]);
  const ids = require('../lib/kb').SYMPTOM_CHIPS.map((c) => c.id);
  for (const id of ['start', 'puncture', 'brake', 'overheat', 'clutch', 'gearbox']) assert.ok(ids.includes(id), id); // TOP_CHIPS in renderHelp
  assert.ok(ids.length > 6, 'the rest fold behind "More"');
});

test('call a mechanic, signed out: the six vehicle chips are vehicles the app knows (COMMON_VEH in renderHelp)', () => {
  const L = require('../public/shared/lang.js');
  for (const id of ['ace', 'bolero', 'dost', 't407', 'eicher', 'jeeto']) {
    const v = L.VEHICLES.find((x) => x.id === id);
    assert.ok(v && v.name && v.hi, id);
    assert.strictEqual(L.detectVehicle(v.name).id, id, 'the name a chip sends is read back as that vehicle (estimate, mechanic)');
  }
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

test('"clutch fisal raha hai, pickup kam" is the clutch, and asks for the vehicle instead of guessing a Bolero', () => {
  for (const text of ['clutch fisal raha hai, pickup kam', 'क्लच फिसल रहा है, पिकअप कम']) {
    const q = E.diagnose({ text, state: 'Chhattisgarh' });
    assert.strictEqual(q.status, 'need_vehicle', text);
    assert.strictEqual(q.symptom.id, 'clutch', text);
  }
  const d = E.diagnose({ text: 'clutch fisal raha hai, pickup kam', vehicleText: 'Eicher', state: 'Chhattisgarh' });
  assert.strictEqual(d.status, 'ok');
  assert.strictEqual(d.symptom.id, 'clutch');
  assert.strictEqual(d.vehicle, 'Eicher', 'the driver\'s own vehicle stays');
  assert.strictEqual(d.causes[0].en, 'Worn clutch plate');
});
