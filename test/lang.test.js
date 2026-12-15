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

test('Devanagari speech from the browser maps to the same vocabulary', () => {
  const E = require('../lib/engine');
  assert.strictEqual(E.diagnose({ text: 'इंजन से खट खट की आवाज आ रही है', vehicleText: 'टाटा एस', whenText: 'हमेशा' }).symptom.id, 'knock');
  assert.strictEqual(E.diagnose({ text: 'ब्रेक काम नहीं कर रहा' }).status, 'danger');
  assert.strictEqual(E.diagnose({ text: 'इंजन से धुआं निकल रहा है' }).light, 'red');
  assert.strictEqual(E.diagnose({ text: 'गाड़ी स्टार्ट नहीं हो रही', vehicleText: 'ट्रक' }).symptom.id, 'start');
  assert.strictEqual(E.diagnose({ text: 'माइलेज कम हो गया', vehicleText: 'बोलेरो पिकअप' }).symptom.id, 'mileage');
});

test('vehicles carry Hindi names for spoken replies', () => {
  assert.strictEqual(L.detectVehicle('टाटा एस').hi, 'टाटा एस');
  assert.ok(L.VEHICLES.every((v) => v.hi && v.name));
});

test("a woman's voice speaks of itself in the feminine; other people's words stay as they are", () => {
  assert.strictEqual(L.feminine('मैं इस रफ़्तार से बोलूँगा।'), 'मैं इस रफ़्तार से बोलूँगी।');
  assert.strictEqual(L.feminine('एक मिनट, देख रहा हूँ।'), 'एक मिनट, देख रही हूँ।');
  assert.strictEqual(L.feminine('जवाब के बाद मैं फिर सुनूँगा'), 'जवाब के बाद मैं फिर सुनूँगी');
  assert.strictEqual(L.feminine('आवाज़ रिकॉर्ड करता हूं'), 'आवाज़ रिकॉर्ड करती हूं');
  assert.strictEqual(L.feminine('नमस्ते! मैं गाड़ी मित्र हूँ।'), 'नमस्ते! मैं गाड़ी मित्र हूँ।');
  assert.strictEqual(L.feminine('मैकेनिक आ रहा है, वो देगा'), 'मैकेनिक आ रहा है, वो देगा');
  assert.strictEqual(L.feminine('Listening…'), 'Listening…');
});

test('"pickup" next to a weak word is the engine\'s pull, not a Bolero Pickup', () => {
  for (const s of ['clutch fisal raha hai, pickup kam', 'pickup nahi de rahi', 'low pickup', 'pickup weak hai', 'क्लच फिसल रहा है, पिकअप कम']) {
    assert.strictEqual(L.detectVehicle(s), null, s);
  }
  assert.strictEqual(L.detectVehicle('mera pickup band ho gaya').id, 'bolero', 'a pickup that stopped is still the vehicle');
  assert.strictEqual(L.detectVehicle('bolero pickup kam hai').id, 'bolero', 'the model named outright stays the vehicle');
});

test('"fisal / phisal / फिसल" is a slipping clutch', () => {
  assert.strictEqual(L.normalize('clutch fisal raha hai'), 'clutch slip raha hai');
  assert.strictEqual(L.normalize('क्लच फिसल रहा है'), 'clutch slip raha hai');
  assert.strictEqual(L.normalize('kalach phisalti hai'), 'clutch slip hai');
});
