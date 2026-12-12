/*
 * What to do in an emergency (runs in Node and in the browser): one source for the rules, the chat agent, the step-by-step
 * wizard, the stop card and what is spoken.
 *
 * plan() decides the kind of emergency (brake, throttle, steering, tyre, fire, heat), whether the vehicle is still moving and,
 * for brakes, the brake system. Moving and stopped need different first steps: with the brakes gone and the vehicle moving,
 * switching the engine off takes away the power steering and the brake help. Hydraulic and air brakes differ too: pumping a
 * hydraulic pedal can bring pressure back, pumping an air-brake pedal uses up the air (the spring brakes come on by themselves
 * as the pressure falls). When the system is not known, the steps say what to do for each.
 * html() draws the card body from a plan; the client wraps it (the wizard's danger screen and the chat's stop card).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GMEmergency = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // whole words in Hindi, Hinglish and English (no look-behind: older phone browsers lack it)
  const W = (alts) => new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(?:${alts})(?=$|[^\\p{L}\\p{M}\\p{N}])`, 'iu');

  /** Still moving and not stopping. */
  const MOVING = W('chal rahi|chal raha|chal rahe|chalti|chalte|chalte chalte|moving|driving|i.m driving|speed mein|speed me|speed pe|highway pe|highway par|on the highway|downhill|going down|utraai pe|utrai pe|utraai par|dhalaan pe|dhalan pe|ढलान|उतराई'
    + '|ruk nahi rahi|ruk nahi raha|ruk nahi rahe|ruk nahi|ruk hi nahi|rukti nahi|rukta nahi|nahi ruk rahi|nahi ruk raha|nahi ruk'
    + '|tham nahi|tham hi nahi|tham nahi rahi|thamti nahi|thamta nahi|nahi tham rahi|nahi tham raha|nahi tham'
    + '|rok nahi pa raha|rok nahi pa rahi|rok nahi pa rahe|rok nahi paa raha|rok nahi paa rahi|rok nahi sakta|rok nahi saka|rok nahi pa'
    + '|control nahi|control mein nahi|control me nahi|kabu nahi|kaabu nahi|qabu nahi|won.t stop|will not stop|wont stop|can.t stop|cannot stop|not stopping'
    + '|won.t slow|not slowing|out of control|चल रही|चल रहा|चलते|चलती|रुक नहीं|नहीं रुक|थम नहीं|नहीं थम|रोक नहीं पा|कंट्रोल नहीं|काबू नहीं');
  /** Already stopped: the usual "stop, engine off" steps apply. */
  const STOPPED = W('rok di|rok diya|rok li|rok liya|roka hai|ruk gayi|ruk gaya|ruk gai|ruk gaye|parked|park ki|park kar|park hai|khadi hai|khada hai|khadi ki|khadi kar di'
    + '|side mein laga|side me laga|side laga|i stopped|i have stopped|i.ve stopped|stopped the (?:vehicle|truck|car|gaadi)|pulled over|is stopped|now stopped|has stopped now'
    + '|रोक दी|रोक दिया|रोक ली|रुक गई|रुक गया|रुक गयी|खड़ी है|खड़ा है|खड़ी कर|पार्क');
  const AIR = W('air brake|air brakes|airbrake|air-brake|air pressure|air ka pressure|hawa ka pressure|low air|air low|air warning|air ki warning|pressure gir|pressure kam|pressure dropping'
    + '|pressure is dropping|pressure drop|pressure low|buzzer|air tank|air tanki|एयर ब्रेक|एयर प्रेशर|हवा का प्रेशर|प्रेशर गिर|प्रेशर कम|बज़र|बजर');
  const HYD = W('brake oil|brake fluid|brake ka oil|brake ka tel|pedal neeche|pedal niche|pedal zameen|pedal floor|to the floor|soft pedal|pedal soft|pedal naram|spongy'
    + '|ब्रेक ऑयल|ब्रेक का तेल|पैडल नीचे|पैडल ज़मीन|पैडल जमीन');
  // by vehicle: buses and heavy trucks are air-braked; pickups, small trucks, autos hydraulic
  const AIR_VEH = W('bus|बस|tipper|trailer|lpt|signa|prima|ecomet|blazo|bharatbenz|bharat benz|1109|1110|1212|1412|1613|1618|2518|3118|3718|4018|4923|multi.?axle|10 wheel|12 wheel|10 tyre|12 tyre|dumper|hcv');
  const HYD_VEH = W('ace|dost|bolero|super carry|supro|maxximo|jeeto|intra|yodha|pickup|pik.?up|tempo|auto|chhota hathi|magic|iris|eeco|ape|407|709|टाटा एस|छोटा हाथी|बोलेरो|ऑटो');

  /** hydraulic | air | unknown, from what was said first, then the vehicle. */
  function brakeSystem(text, vehicle, vehicleClass) {
    const t = String(text || ''); const v = String(vehicle || '');
    if (AIR.test(t)) return 'air';
    if (HYD.test(t)) return 'hydraulic';
    if (vehicleClass === 'heavy' || AIR_VEH.test(v) || AIR_VEH.test(t)) return 'air';
    if (vehicleClass === 'light' || vehicleClass === 'three' || HYD_VEH.test(v) || HYD_VEH.test(t)) return 'hydraulic';
    return 'unknown';
  }

  /**
   * Moving now? Said in time order: the LATEST mention decides ("I parked five minutes ago. Now I am driving downhill… will not stop" is
   * moving; "brake fail, gaadi ruk nahi rahi thi, ab rok di" has stopped). "Will not stop" counts as moving.
   */
  const lastAt = (re, text) => { const g = new RegExp(re.source, 'giu'); let m; let at = -1; while ((m = g.exec(text))) { at = m.index; if (g.lastIndex === m.index) g.lastIndex++; } return at; };
  function isMoving(text) { const t = String(text || ''); const mv = lastAt(MOVING, t); return mv >= 0 && mv > lastAt(STOPPED, t); }

  /** brake | throttle | steering | tyre | fire | heat | generic, from the rules' symptom id, else from the words. */
  function kindOf(symptomId, text) {
    const s = String(symptomId || ''); const t = String(text || '');
    if (/brake/.test(s)) return 'brake';
    if (s === 'stuck_throttle') return 'throttle';
    if (/steering/.test(s)) return 'steering';
    if (/tyre/.test(s)) return 'tyre';
    if (/^(fire|smoke|fuel_leak|gas_smell)$/.test(s)) return 'fire';
    if (s === 'overheat') return 'heat';
    if (/brake|ब्रेक|pedal|पैडल|ruk nahi|nahi ruk|tham nahi|nahi tham|won.t stop|will not stop|wont stop|रुक नहीं|थम नहीं/i.test(t)) return 'brake';
    if (/accelerator|race atak|race fas|throttle|stuck pedal|एक्सीलेटर|रेस अटक/i.test(t)) return 'throttle';
    if (/steering|स्टीयरिंग/i.test(t)) return 'steering';
    if (/tyre|tire|टायर|tayar|puncture|burst|phat/i.test(t)) return 'tyre';
    if (/fire|aag|smoke|dhuan|dhua|flame|burning|jal raha|jal rahi|आग|धुआं|धुआँ|जल रहा|जल रही|fuel leak|gas/i.test(t)) return 'fire';
    if (/overheat|garam|steam|bhaap|ubal|गरम|भाप|उबल/i.test(t)) return 'heat';
    return 'generic';
  }

  // ---------------------------------------------------------------- what to do (Hindi first) ----
  const P = (hi, en) => ({ hi, en });
  const MOVE = {
    brake_hydraulic: [
      P('इंजन बंद मत कीजिए: स्टीयरिंग और ब्रेक की मदद चली जाएगी।', 'Do not switch off the engine: you would lose the power steering and the brake help.'),
      P('ब्रेक पैडल जल्दी-जल्दी दबाइए।', 'Pump the brake pedal fast.'),
      P('एक-एक करके गियर नीचे कीजिए।', 'Shift down one gear at a time.'),
      P('हैंडब्रेक धीरे-धीरे खींचिए, एक झटके में नहीं।', 'Pull the handbrake slowly, not all at once.'),
      P('हैज़र्ड लाइट जलाइए, हॉर्न बजाते रहिए; खुली जगह, चढ़ाई या कच्चे किनारे की ओर ले जाइए।', 'Hazard lights on, keep the horn going; steer to an open place, an uphill slope or the soft shoulder.'),
    ],
    brake_air: [
      P('इंजन चालू रखिए। ब्रेक बार-बार मत दबाइए: इससे हवा और खत्म होती है।', 'Keep the engine running. Do not pump the brake: pumping uses up the air.'),
      P('पैडल एक बार मज़बूती से दबाइए और दबाए रखिए।', 'Press the pedal once, firmly, and hold it.'),
      P('एक-एक करके गियर नीचे कीजिए; एग्ज़ॉस्ट ब्रेक हो तो लगाइए।', 'Shift down one gear at a time; use the exhaust brake if you have one.'),
      P('हैज़र्ड लाइट जलाइए, हॉर्न बजाइए; खाली किनारे या चढ़ाई की ओर ले जाइए।', 'Hazard lights on, horn; steer to a clear shoulder or an uphill run-off.'),
      P('प्रेशर गिरने पर स्प्रिंग ब्रेक अपने-आप लगेंगे: स्टीयरिंग सीधा और मज़बूती से पकड़े रहिए।', 'As the pressure falls the spring brakes come on by themselves: hold the steering straight and firm.'),
    ],
    brake_unknown: [
      P('इंजन बंद मत कीजिए।', 'Do not switch off the engine.'),
      P('पैडल नरम हो तो जल्दी-जल्दी दबाइए। एयर ब्रेक की लो-एयर चेतावनी जली हो तो बार-बार मत दबाइए: एक बार मज़बूती से दबाकर रखिए।', 'If the pedal is soft, pump it fast. If the low-air warning is on, do not pump: press firmly once and hold.'),
      P('एक-एक करके गियर नीचे कीजिए।', 'Shift down one gear at a time.'),
      P('हैंडब्रेक धीरे-धीरे खींचिए, एक झटके में नहीं।', 'Pull the handbrake slowly, not all at once.'),
      P('हैज़र्ड लाइट जलाइए, हॉर्न बजाइए; खुली जगह या चढ़ाई की ओर ले जाइए।', 'Hazard lights on, horn; steer to an open place or an uphill slope.'),
    ],
    throttle: [
      P('क्लच पूरा दबाइए या गियर न्यूट्रल में कीजिए।', 'Press the clutch fully or shift to neutral.'),
      P('ब्रेक मज़बूती से लगाइए।', 'Brake firmly.'),
      P('हैज़र्ड लाइट जलाइए और किनारे लगाइए।', 'Hazard lights on and pull to the side.'),
      P('गाड़ी रुक जाए तब इंजन बंद कीजिए।', 'Switch off the engine only once the vehicle has stopped.'),
    ],
    // a fuel leak, smoke or fire while moving: pull over first (a sudden engine-off in traffic is its own danger), then off and away
    fire: [
      P('हैज़र्ड लाइट जलाइए और जितनी जल्दी हो सके सुरक्षित किनारे रुकिए।', 'Hazard lights on and pull over safely as soon as you can.'),
      P('रुकते ही इंजन बंद कीजिए और चाबी निकालिए।', 'Once stopped, switch off the engine and take the key out.'),
      P('सब लोग उतरकर गाड़ी से दूर हटिए।', 'Everyone out and away from the vehicle.'),
      P('बीड़ी-सिगरेट या आग पास न लाइए; आग दिखे तो 101 पर कॉल कीजिए।', 'Keep cigarettes and flames away; if you see fire, call 101.'),
    ],
    control: [
      P('स्टीयरिंग दोनों हाथों से मज़बूती से पकड़िए।', 'Hold the steering firmly with both hands.'),
      P('एक्सीलेटर छोड़िए, ब्रेक ज़ोर से मत दबाइए।', 'Ease off the accelerator and do not brake hard.'),
      P('हैज़र्ड लाइट जलाइए, धीरे-धीरे रफ़्तार कम करके किनारे लगाइए।', 'Hazard lights on, slow down gradually and pull to the side.'),
      P('रुकने के बाद ही इंजन बंद कीजिए।', 'Switch off the engine only once you have stopped.'),
    ],
  };
  const SAY_MOVING = {
    brake_hydraulic: P('इंजन बंद मत कीजिए। ब्रेक पैडल जल्दी-जल्दी दबाइए, एक-एक गियर नीचे कीजिए, हैंडब्रेक धीरे खींचिए।', 'Do not switch off the engine. Pump the brake fast, shift down one gear at a time, pull the handbrake slowly.'),
    brake_air: P('इंजन चालू रखिए, ब्रेक बार-बार मत दबाइए। एक बार मज़बूती से दबाकर रखिए और गियर नीचे कीजिए।', 'Keep the engine running and do not pump the brake. Press it once, firmly, hold it, and shift down.'),
    brake_unknown: P('इंजन बंद मत कीजिए। पैडल नरम हो तो जल्दी-जल्दी दबाइए, लो-एयर चेतावनी हो तो एक बार दबाकर रखिए। गियर नीचे कीजिए।', 'Do not switch off the engine. Soft pedal: pump it fast; low-air warning: press once, firmly, and hold. Shift down.'),
    throttle: P('क्लच दबाइए या न्यूट्रल कीजिए और ब्रेक लगाइए। रुकने के बाद इंजन बंद कीजिए।', 'Press the clutch or shift to neutral and brake. Switch off once stopped.'),
    control: P('स्टीयरिंग मज़बूती से पकड़िए, एक्सीलेटर छोड़िए, धीरे-धीरे किनारे लगाइए।', 'Hold the steering firmly, ease off the accelerator and pull to the side slowly.'),
    fire: P('हैज़र्ड लाइट जलाइए, सुरक्षित किनारे रुकिए, फिर इंजन बंद करके गाड़ी से दूर हटिए।', 'Hazard lights on, pull over safely, then switch off and get away from the vehicle.'),
  };
  const AFTER = {
    any: P('रुकने के बाद: इंजन बंद, हैज़र्ड लाइट, पीछे चेतावनी तिकोन, और मैकेनिक को वहीं बुलाइए।', 'Once stopped: engine off, hazard lights, warning triangle behind, and call a mechanic to you.'),
    air: P('रुकने के बाद: पहियों के आगे पत्थर या गुटका लगाइए, हैज़र्ड लाइट, पीछे तिकोन, और मैकेनिक को वहीं बुलाइए।', 'Once stopped: chock the wheels, hazard lights, warning triangle behind, and call a mechanic to you.'),
  };
  const STOP1 = P('गाड़ी तुरंत किसी सुरक्षित जगह रोक दीजिए।', 'Stop the vehicle in a safe place right now.');
  const STOP2 = P('इंजन बंद कीजिए। गाड़ी मत चलाइए।', 'Switch off the engine. Do not drive.');
  const HAZ = {
    fire: P('गाड़ी से दूर हटिए। बीड़ी-सिगरेट या आग पास न लाइए।', 'Move away from the vehicle. Keep cigarettes and flames away.'),
    brake: P('हैज़र्ड लाइट जलाइए, पीछे चेतावनी तिकोन रखिए।', 'Turn on the hazard lights and put the warning triangle behind.'),
    tyre: P('धीरे से किनारे लगाइए, हैज़र्ड लाइट जलाइए।', 'Pull over slowly and turn on the hazard lights.'),
    heat: P('रेडिएटर का ढक्कन गरम इंजन पर मत खोलिए।', 'Do not open the radiator cap while the engine is hot.'),
    generic: P('हैज़र्ड लाइट जलाइए और सड़क से हटकर खड़े रहिए।', 'Turn on the hazard lights and stand off the road.'),
  };
  const SAY_STOP = P('खतरा है: गाड़ी तुरंत सुरक्षित जगह रोकें और इंजन बंद करें।', 'Danger: stop the vehicle in a safe place now and switch off the engine.');
  const SAY_FIRE = P('खतरा है: गाड़ी तुरंत रोकें, इंजन बंद करें और गाड़ी से दूर हटें।', 'Danger: stop the vehicle now, switch off the engine and move away from it.');
  const TITLE = {
    wontStop: P('गाड़ी रुक नहीं रही: पहले यह कीजिए', "The vehicle won't stop: do this first"),
    now: P('अभी ये कीजिए', 'Do this now'),
    stop: P('रुकिए', 'Stop'),
  };
  const UI = {
    call112: P('112 पर कॉल', 'Call 112'), call101: P('101 फ़ायर', '101 Fire'),
    help: P('मैकेनिक को यहाँ बुलाएँ', 'Call a mechanic to me'), why: P('क्यों? (वजह और खर्च)', 'Why? (causes and cost)'),
  };

  /**
   * One emergency: { kind, moving, system, key, title, steps: {hi: [], en: []}, say: {hi, en}, after: {hi, en} | null, call101 }.
   * o = { text, symptomId, vehicle, vehicleClass, moving (true / false to force), extra: {hi, en} (a specific line from the model) }
   */
  function plan(o) {
    const x = o || {};
    const text = String(x.text || '');
    const kind = kindOf(x.symptomId, text);
    const canMove = ['brake', 'throttle', 'steering', 'tyre', 'fire'].includes(kind);
    const moving = canMove && (x.moving != null ? !!x.moving : isMoving(text));
    const system = kind === 'brake' ? (x.symptomId === 'air_brake' ? 'air' : brakeSystem(text, x.vehicle, x.vehicleClass)) : null;
    if (moving) {
      const key = kind === 'brake' ? 'brake_' + system : kind === 'throttle' ? 'throttle' : kind === 'fire' ? 'fire' : 'control';
      const steps = MOVE[key];
      return { kind, moving: true, system, key, title: kind === 'brake' || kind === 'throttle' ? TITLE.wontStop : TITLE.now,
        steps: { hi: steps.map((s) => s.hi), en: steps.map((s) => s.en) }, say: SAY_MOVING[key], after: kind === 'fire' ? null : system === 'air' ? AFTER.air : AFTER.any, call101: kind === 'fire' };
    }
    const base = [STOP1, STOP2, HAZ[kind] || HAZ.generic];
    const steps = [...base, ...ownLine(x.extra, base)];
    return { kind, moving: false, system, key: 'stop', title: TITLE.stop, steps: { hi: steps.map((s) => s.hi), en: steps.map((s) => s.en) },
      say: kind === 'fire' ? SAY_FIRE : SAY_STOP, after: null, call101: kind === 'fire' };
  }
  /**
   * The model's own line, minus what the steps already say: "Stop the vehicle and switch off the engine. Do not open the radiator cap."
   * keeps only the radiator cap. A sentence is a repeat when most of its words are already in the steps.
   */
  function ownLine(extra, base) {
    if (!extra || !extra.hi || !extra.en) return [];
    const words = (s) => String(s).toLowerCase().match(/[a-z]{4,}/g) || [];
    const known = new Set(base.flatMap((s) => words(s.en)));
    const repeat = (en) => { const w = words(en); return !w.length || w.filter((y) => known.has(y)).length / w.length >= 0.6; };
    const split = (s) => (String(s).match(/[^.!?।]+[.!?।]*/g) || []).map((y) => y.trim()).filter(Boolean); // no lookbehind: older phone browsers
    const hi = split(extra.hi); const en = split(extra.en);
    if (hi.length !== en.length) return repeat(extra.en) ? [] : [extra];
    const keep = en.map((y, i) => [hi[i], y]).filter(([, y]) => !repeat(y));
    return keep.length ? [{ hi: keep.map((k) => k[0]).join(' '), en: keep.map((k) => k[1]).join(' ') }] : [];
  }
  /** The old field shape ("moving": brake | throttle | other) for screens that still read it. */
  const movingKey = (e) => (e && e.moving ? (e.kind === 'brake' ? 'brake' : e.kind === 'throttle' ? 'throttle' : 'other') : null);

  /**
   * The card's head and body from a plan (the caller wraps it in its section). d = the diagnosis (symptom, vehicle, causes);
   * h = { lang, esc, icon(name, size), sign(light), money, price(cost) (optional), vName (optional), help: show "call a mechanic" }.
   */
  function html(e, d, h) {
    const lang = h.lang === 'en' ? 'en' : 'hi';
    const L = (o) => (o ? o[lang] || o.en : '');
    const esc = h.esc;
    const sym = d && d.symptom ? L(d.symptom) : '';
    const veh = d && d.vehicle && !String(sym).toLowerCase().includes(String(d.vehicle).toLowerCase()) ? (h.vName ? h.vName(d.vehicle) : d.vehicle) : '';
    const price = (c) => (!c || !c.cost ? '' : h.price ? h.price(c.cost) : h.money(c.cost.min) + '–' + h.money(c.cost.max));
    const causes = (d && d.causes) || [];
    return `<div class="board-head">${h.sign('red')}<div><div class="board-sub">${esc(sym)}${veh ? ' · ' + esc(veh) : ''}</div><h2 class="board-verdict" role="alert">${esc(L(e.title))}</h2></div></div>
      <div class="board-body"><ol class="danger-steps">${(e.steps[lang] || e.steps.en).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        ${e.after ? `<p class="danger-after">${esc(L(e.after))}</p>` : ''}
        <div class="danger-hazard"><a href="tel:112">${h.icon('phone', 20)}${esc(L(UI.call112))}</a>${e.call101 ? `<a href="tel:101">${h.icon('phone', 20)}${esc(L(UI.call101))}</a>` : ''}</div>
        ${h.help ? `<button class="btn big danger-call" type="button" data-help>${h.icon('hazard', 24)}<span>${esc(L(UI.help))}</span></button>` : ''}
        ${causes.length && !e.moving ? `<details class="fold"><summary>${esc(L(UI.why))}</summary><ol class="causes">${causes.map((c, i) => `<li><span class="n">${i + 1}</span><div><div class="cause-text">${esc(L(c))}</div></div><span class="cause-price">${esc(price(c))}</span></li>`).join('')}</ol></details>` : ''}
      </div>`;
  }

  return { plan, html, movingKey, brakeSystem, kindOf, isMoving, MOVING, STOPPED, SAY_STOP, AFTER };
});
