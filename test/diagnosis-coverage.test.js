'use strict';
// The expanded voice diagnosis: what drivers actually say, in Hinglish, Devanagari and English.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const L = require('../public/shared/lang.js');
const E = require('../lib/engine');
const KB = require('../lib/kb');
const C = require('../lib/catalogue');

const pick = (s) => { const p = E._pick(L.normalize(s)); return p ? p.id : null; };

const SAID = {
  fire: ['gaadi mein aag lag gayi', 'wire jal raha hai jalne ki gandh aa rahi', 'गाड़ी में आग लग गई', 'there is a fire under the bonnet'],
  gas_smell: ['gas ki smell aa rahi hai', 'cng leak ho raha', 'गैस की बदबू आ रही है'],
  smoke: ['इंजन से धुआं', 'bonnet se dhuan nikal raha', 'smoke coming from engine'],
  fuel_leak: ['diesel leak ho raha hai', 'tanki se diesel gir raha hai', 'petrol ki gandh aa rahi hai'],
  tyre_burst: ['tyre phat gaya chalte chalte', 'टायर फट गया', 'tyre burst on highway'],
  stuck_throttle: ['race atak gaya', 'accelerator phas gaya hai', 'एक्सीलेटर अटक गया'],
  brake: ['brake pe awaaz aati hai', 'ब्रेक कम लग रहा है', 'brake pedal naram hai'],
  handbrake: ['hand brake kaam nahi kar raha', 'हैंड ब्रेक नहीं पकड़ रहा', 'parking brake not holding'],
  air_brake: ['air pressure nahi ban raha', 'compressor se hawa nahi ban rahi', 'air leak ho raha hai'],
  clutch: ['clutch slip ho raha hai', 'क्लच भारी हो गया है', 'clutch pedal is hard'],
  gearbox: ['gear nahi lag raha', 'गियर फंस रहा है', 'gear nikal jata hai chalte hue', 'gearbox se awaaz'],
  drive_noise: ['neeche se ghur ghur awaaz', 'wheel se awaaz aa rahi hai', 'propeller shaft se khat awaaz'],
  overheat: ['engine garam ho raha hai', 'इंजन गरम हो रहा है', 'radiator ka paani kam ho jata hai'],
  knock: ['engine se khat khat awaaz', 'tappet ki awaaz', 'इंजन से खटखट आवाज'],
  exhaust_smoke: ['silencer se kala dhuan', 'साइलेंसर से सफेद धुआं', 'black smoke from exhaust'],
  power_loss: ['pickup nahi hai', 'chadhai par gaadi kheench nahi rahi', 'पिकअप कम है', 'power kam ho gaya'],
  stalling: ['chalte chalte band ho jati hai', 'गाड़ी चलते चलते बंद हो जाती है', 'engine stalls at signal'],
  misfire: ['missing ho rahi hai', 'cng par missing', 'engine misfire'],
  oil_leak: ['oil tapak raha hai', 'इंजन से तेल टपक रहा है', 'oil leak under the engine'],
  oil_warning: ['oil ki batti jal rahi hai', 'oil light on hai', 'ऑयल की बत्ती जल रही है'],
  adblue: ['adblue ki light jal rahi', 'यूरिया खत्म हो गया', 'def warning aur power cut'],
  engine_light: ['engine light jal rahi hai', 'check engine light on', 'इंजन की बत्ती जल रही है'],
  exhaust: ['silencer se tez awaaz', 'silencer phat phat kar raha'],
  mileage: ['mileage kam ho gaya', 'average kam de rahi hai', 'माइलेज कम हो गया'],
  start: ['gaadi start nahi ho rahi', 'गाड़ी स्टार्ट नहीं हो रही', 'subah thand mein start nahi hoti', 'vehicle will not start'],
  charging: ['battery baar baar baith jati hai', 'बैटरी चार्ज नहीं हो रही', 'dynamo charge nahi kar raha'],
  belt_noise: ['engine se chee chee awaaz', 'belt ki awaaz aa rahi', 'squeal noise from engine'],
  steering: ['steering bhari ho gaya', 'स्टीयरिंग ढीला है', 'gaadi ek taraf kheenchti hai'],
  vibration: ['gaadi hil rahi hai', 'vibration at speed', 'गाड़ी कांप रही है'],
  suspension: ['gaadi mein jhatka lagta hai', 'kamani ka patta toot gaya', 'shocker kharab'],
  cabin: ['cabin bahut hilta hai', 'केबिन लॉक खराब है', 'cabin shaking while driving'],
  puncture: ['tyre puncture ho gaya', 'टायर में पंचर है', 'tyre mein hawa nahi rukti'],
  headlight: ['headlight nahi jal rahi', 'हेडलाइट नहीं जल रही', 'light dim hai', 'light jal nahi rahi hai'],
  indicator: ['indicator tez blink kar raha', 'इंडिकेटर नहीं जल रहा', 'blinker not working'],
  rear_lights: ['brake light nahi jal rahi', 'reverse light kaam nahi kar rahi', 'ब्रेक लाइट नहीं जल रही'],
  horn: ['horn nahi baj raha', 'हॉर्न धीमा है', 'horn not working'],
  wiper: ['wiper nahi chal raha', 'वाइपर साफ नहीं करता', 'wiper blade streaks'],
  gauges: ['speedometer kaam nahi kar raha', 'diesel meter ki sui nahi hilti', 'fuel gauge not working'],
  window: ['खिड़की का शीशा ऊपर नहीं जा रहा', 'window glass neeche gir gaya', 'shisha upar nahi ho raha', 'power window switch kharab'],
  door: ['darwaza nahi khul raha', 'दरवाज़ा बंद नहीं होता', 'door handle toot gaya'],
  mirror: ['side mirror toot gaya', 'साइड मिरर ढीला है', 'mirror broken'],
  key: ['chabi nahi ghoom rahi', 'steering lock phas gaya', 'चाबी फंस गई है'],
  caps: ['diesel tank ka dhakkan kho gaya', 'tanki ka dhakkan toot gaya', 'tank cap lost'],
  cables: ['accelerator cable toot gayi', 'bonnet nahi khul raha', 'race cable bhari hai'],
  seat_belt: ['seat belt kharab hai', 'सीट बेल्ट लॉक नहीं होती'],
};

test('every common problem is recognised from what drivers actually say', () => {
  const misses = [];
  for (const [id, phrases] of Object.entries(SAID)) for (const s of phrases) { const got = pick(s); if (got !== id) misses.push(`"${s}" -> ${got} (expected ${id})`); }
  assert.deepStrictEqual(misses, []);
  assert.deepStrictEqual(KB.SYMPTOMS.map((s) => s.id).filter((id) => !SAID[id]), [], 'every problem has test phrases');
});

test('no false alarms: lights, oil lights and window glass are not fires, leaks or mirrors', () => {
  assert.notStrictEqual(pick('headlight nahi jal rahi'), 'fire');
  assert.notStrictEqual(pick('batti nahi jal rahi'), 'fire');
  assert.strictEqual(E.diagnose({ text: 'brake light nahi jal rahi', vehicleText: 'Tata Ace' }).status, 'ok', 'a brake LIGHT is not a brake failure');
  assert.strictEqual(pick('oil ki batti jal rahi hai'), 'oil_warning');
  assert.strictEqual(pick('shisha upar nahi ho raha'), 'window');
  assert.strictEqual(pick('steering lock phas gaya'), 'key');
  assert.strictEqual(E.diagnose({ text: 'steering lock phas gaya', vehicleText: 'Tata Ace' }).status, 'ok');
  assert.strictEqual(pick('pani boil ho raha'), null, '"oil" must not match inside "boil"');
  assert.strictEqual(pick('hello how are you'), null);
});

test('stop-now problems skip every question and show nothing to buy when there is nothing to repair', () => {
  for (const s of ['gas ki smell aa rahi hai', 'race atak gaya', 'tyre phat gaya', 'brake bilkul nahi lag raha', 'steering jaam ho gaya', 'radiator se bhaap nikal rahi']) {
    const d = E.diagnose({ text: s });
    assert.strictEqual(d.status, 'danger', s);
    assert.strictEqual(d.light, 'red', s);
  }
  assert.deepStrictEqual(E.diagnose({ text: 'gaadi mein aag lag gayi' }).catalogue, []);
  assert.deepStrictEqual(E.diagnose({ text: 'gas leak ho raha' }).catalogue, []);
});

test('what the driver says moves the matching cause to the top', () => {
  const top = (s, v) => E.diagnose({ text: s, vehicleText: v || 'Tata Ace', whenText: 'hamesha' }).causes[0].en;
  assert.match(top('brake pedal naram hai'), /Air in the brake line/);
  assert.match(top('brake pe chee chee awaaz'), /Worn brake pads/);
  // white exhaust smoke on a diesel is unburnt fuel first (water separator, filter); the head gasket only when coolant is going
  assert.match(top('silencer se safed dhuan'), /Water or air in the diesel/);
  assert.match(top('silencer se safed dhuan, coolant kam ho raha hai'), /head gasket/);
  assert.match(top('silencer se neela dhuan'), /Blue smoke/);
  assert.match(top('subah thand mein start nahi hoti'), /glow plugs/);
  assert.match(top('indicator tez blink kar raha'), /Blown indicator bulb/);
  assert.match(top('clutch bhari ho gaya'), /clutch cable/);
  assert.match(top('steering ek taraf kheenchti hai'), /alignment/);
  assert.match(top('window ka handle toot gaya'), /window handle/);
});

test('every cause is priced narrowly for autos, small, medium and heavy vehicles', () => {
  const vehicles = [['bajaj', 'three'], ['ace', 'light'], ['t407', 'medium'], ['leyland', 'heavy']];
  const wide = [];
  KB.SYMPTOMS.forEach((s) => s.causes.forEach((c) => vehicles.forEach(([vid, cls]) => {
    const cost = E._causeCost(c, cls, vid);
    if (!cost) return;
    if (!(cost.max > cost.min)) wide.push(`${s.id}/${c.en}/${vid}: ${cost.min}-${cost.max}`);
    if (cost.min >= 300 && cost.max / cost.min > 1.5) wide.push(`${s.id}/${c.en}/${vid}: ${cost.min}-${cost.max}`);
  })));
  assert.deepStrictEqual(wide, []);
});

test('body and electrical problems lead to stocked parts at list prices', () => {
  const d = E.diagnose({ text: 'darwaza nahi khul raha', vehicleText: 'Tata Ace', state: 'Chhattisgarh' });
  assert.strictEqual(d.cost.priceSource, 'list', 'outer handle priced from the supplier list');
  assert.ok(d.catalogue.length >= 2 && d.catalogue.every((p) => p.fit === 'exact' || p.fit === 'universal'));
  const w = E.diagnose({ text: 'window glass upar nahi ja raha', vehicleText: 'Tata 407' });
  assert.ok(w.catalogue.some((p) => /REGULATOR|W\.R/.test(p.name.toUpperCase())));
  const linked = KB.PARTS.filter((p) => p.cat);
  const empty = linked.filter((p) => !['ace', 't407', 'leyland', 'dost', 'eicher', 'bharatbenz', null].some((v) => C.familyPrice(p.cat, v)));
  // these families are simply not in the current supplier list; they fall back to sample prices
  assert.deepStrictEqual(empty.map((p) => p.id).sort(), ['air_hose', 'horn_switch', 'power_window_switch', 'wiper_blade'].sort());
});

test('parts the price list covers are ordered from the catalogue at list price, not at sample prices', () => {
  const o = E.parseOrder('Tata Ace ke liye horn chahiye');
  assert.ok(!o.matches.some((p) => p.id === 'horn'), 'not from the sample list');
  assert.ok(o.catalogue.length && o.catalogue[0].price, 'but from the priced catalogue');
});

test('picture buttons and part icons all exist in the app', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'ui.js'), 'utf8');
  const icons = new Set([...app.slice(app.indexOf('const P = {'), app.indexOf('const ic = ')).matchAll(/\n\s{4}(\w+):/g)].map((m) => m[1]));
  const missing = [...new Set([...KB.SYMPTOM_CHIPS.map((c) => c.icon), ...KB.PARTS.map((p) => p.icon)])].filter((i) => !icons.has(i));
  assert.deepStrictEqual(missing, []);
  KB.SYMPTOM_CHIPS.forEach((c) => assert.strictEqual(pick(c.text), c.id, c.text));
});
