'use strict';
/*
 * Diagnosis knowledge for trucks, tempos, pickups and autos. Rules are written for the Raipur pilot and
 * MUST be reviewed by working mechanics before launch (see docs/DIAGNOSIS_RULES.md for how to review).
 *
 * Cost model. Each likely cause carries the parts it needs and a narrow labour range for a light vehicle.
 *   parts  - a part with `cat` is priced from the supplier price list: the median price (list - discount
 *            + GST) of matching catalogue parts that fit THIS vehicle, so no size factor is applied.
 *            Parts without `cat` (clutch plates, filters, oils...) use the sample `price` x size factor.
 *   labour - range x vehicle-size factor.
 *   estimate = parts (+/- 8%) + labour, rounded.
 */

// Parts orders can only be delivered from the Raipur warehouse for now.
const ORDER_STATE = 'Chhattisgarh';
const STATES = ['Karnataka', 'Chhattisgarh', 'Madhya Pradesh', 'Odisha', 'Jharkhand', 'Uttar Pradesh', 'Bihar', 'Other'];

// Vehicle-size factors for sample-priced parts and for labour.
const PART_FACTOR = { three: 0.6, light: 1, medium: 1.35, heavy: 1.8 };
const LABOUR_FACTOR = { three: 0.7, light: 1, medium: 1.25, heavy: 1.5 };

/*
 * Parts. `price` = SAMPLE price for a light vehicle incl. GST, used when the price list has no match.
 * `cat` = which catalogue / price-list parts this is (regex on the part name and spec, upper case).
 * aliases are in the normalised vocabulary of public/shared/lang.js.
 */
const PARTS = [
  // --- clutch, gears, driveline (not in the supplier list: sample prices) ---
  { id: 'clutch_plate', icon: 'gear', hi: 'क्लच प्लेट', en: 'Clutch plate', price: 1850, aliases: ['clutch plate', 'clutch'] },
  { id: 'pressure_plate', icon: 'gear', hi: 'प्रेशर प्लेट', en: 'Pressure plate', price: 2400, aliases: ['pressure plate'] },
  { id: 'clutch_bearing', icon: 'bearing', hi: 'क्लच बेयरिंग', en: 'Clutch release bearing', price: 650, aliases: ['clutch bearing', 'release bearing', 'clutch release bearing'] },
  { id: 'clutch_cable', icon: 'hose', hi: 'क्लच केबल', en: 'Clutch cable', price: 420, cat: /^CLUTCH CABLE/, aliases: ['clutch cable'] },
  { id: 'gear_cable', icon: 'hose', hi: 'गियर केबल', en: 'Gear shift cable', price: 900, cat: /^GEAR (SHIFT(ING)? |SELECTOR )?CABLE/, aliases: ['gear cable'] },
  { id: 'gear_lever_bush', icon: 'gear', hi: 'गियर लीवर बुश / नॉब', en: 'Gear lever bush / knob', price: 250, cat: /^GEAR LEVER/, aliases: ['gear lever', 'gear knob', 'gear lever bush'] },
  { id: 'gearbox_oil', icon: 'drop', hi: 'गियर ऑयल', en: 'Gearbox oil', price: 850, aliases: ['gear oil', 'gearbox oil'] },
  { id: 'gearbox_bearing_kit', icon: 'bearing', hi: 'गियरबॉक्स बेयरिंग किट', en: 'Gearbox bearing kit', price: 2600, aliases: ['gearbox bearing'] },
  { id: 'uj_cross', icon: 'gear', hi: 'यूजे क्रॉस (प्रोपेलर शाफ्ट)', en: 'UJ cross (propeller shaft)', price: 650, aliases: ['uj cross', 'cross', 'propeller'] },
  { id: 'diff_oil', icon: 'drop', hi: 'डिफरेंशियल ऑयल', en: 'Differential oil', price: 700, aliases: ['differential oil', 'diff oil'] },
  // --- brakes ---
  { id: 'brake_pad', icon: 'brake', hi: 'ब्रेक पैड / लाइनर', en: 'Brake pad / liner', price: 950, aliases: ['brake pad', 'brake liner', 'brake shoe', 'liner'] },
  { id: 'brake_fluid', icon: 'drop', hi: 'ब्रेक ऑयल', en: 'Brake fluid', price: 260, aliases: ['brake fluid', 'brake oil'] },
  { id: 'brake_shoe_spring', icon: 'spring', hi: 'ब्रेक शू स्प्रिंग', en: 'Brake shoe spring', price: 120, cat: /^BRAKE SHOE SPRING/, aliases: ['brake spring', 'brake shoe spring'] },
  { id: 'master_cylinder', icon: 'brake', hi: 'ब्रेक मास्टर सिलेंडर', en: 'Brake master cylinder', price: 1800, aliases: ['master cylinder'] },
  { id: 'wheel_cylinder', icon: 'brake', hi: 'व्हील सिलेंडर', en: 'Wheel cylinder', price: 480, aliases: ['wheel cylinder'] },
  { id: 'parking_cable', icon: 'hose', hi: 'हैंड ब्रेक केबल', en: 'Parking brake cable', price: 450, cat: /^(PARKING|HAND) BRAKE CABLE/, aliases: ['hand brake cable', 'parking brake cable', 'parking cable'] },
  { id: 'air_dryer', icon: 'filter', hi: 'एयर ड्रायर कार्ट्रिज', en: 'Air dryer cartridge', price: 2400, aliases: ['air dryer'] },
  { id: 'unloader_valve', icon: 'pump', hi: 'अनलोडर वाल्व', en: 'Compressor unloader valve', price: 1500, aliases: ['unloader valve'] },
  // --- engine ---
  { id: 'engine_oil', icon: 'drop', hi: 'इंजन ऑयल (15W40)', en: 'Engine oil 15W40', price: 1700, aliases: ['engine oil', '15w40'] },
  { id: 'oil_filter', icon: 'filter', hi: 'ऑयल फिल्टर', en: 'Oil filter', price: 260, aliases: ['oil filter'] },
  { id: 'air_filter', icon: 'filter', hi: 'एयर फिल्टर', en: 'Air filter', price: 420, aliases: ['air filter'] },
  { id: 'fuel_filter', icon: 'filter', hi: 'फ्यूल फिल्टर', en: 'Fuel filter', price: 380, aliases: ['fuel filter', 'diesel filter'] },
  { id: 'air_hose', icon: 'hose', hi: 'एयर फिल्टर / टर्बो पाइप', en: 'Air intake / turbo hose', price: 1100, cat: /^AIR FILTER HOSE|^TURBO HOSE/, aliases: ['air hose', 'turbo hose', 'air filter hose'] },
  { id: 'lift_pump', icon: 'pump', hi: 'डीज़ल लिफ्ट पंप', en: 'Diesel lift pump', price: 950, aliases: ['lift pump', 'feed pump'] },
  { id: 'glow_plug', icon: 'bolt', hi: 'ग्लो प्लग', en: 'Glow plug', price: 450, aliases: ['glow plug'] },
  { id: 'spark_plug', icon: 'bolt', hi: 'स्पार्क प्लग', en: 'Spark plug', price: 160, aliases: ['spark plug', 'plug'] },
  { id: 'ignition_coil', icon: 'bolt', hi: 'इग्निशन कॉइल', en: 'Ignition coil', price: 950, aliases: ['ignition coil', 'coil'] },
  { id: 'oil_sump_gasket', icon: 'engine', hi: 'ऑयल संप गैसकेट', en: 'Oil sump gasket', price: 350, aliases: ['sump gasket'] },
  { id: 'oil_seal', icon: 'engine', hi: 'ऑयल सील', en: 'Oil seal', price: 280, aliases: ['oil seal'] },
  { id: 'oil_cap', icon: 'drop', hi: 'इंजन ऑयल ढक्कन', en: 'Engine oil cap', price: 90, cat: /^(ENGINE )?OIL (FILLER )?CAP/, aliases: ['oil cap'] },
  { id: 'oil_pressure_switch', icon: 'bolt', hi: 'ऑयल प्रेशर स्विच', en: 'Oil pressure switch', price: 250, cat: /^OIL PRESSURE SWITCH/, aliases: ['oil pressure switch'] },
  { id: 'head_gasket', icon: 'engine', hi: 'हेड गैसकेट', en: 'Head gasket set', price: 1650, aliases: ['head gasket', 'gasket'] },
  { id: 'piston_rings', icon: 'engine', hi: 'पिस्टन रिंग सेट', en: 'Piston ring set', price: 2200, aliases: ['piston ring', 'piston rings', 'piston'] },
  { id: 'engine_bearing_set', icon: 'bearing', hi: 'इंजन बेयरिंग सेट', en: 'Engine bearing set', price: 2600, aliases: ['engine bearing'] },
  { id: 'fan_belt', icon: 'gear', hi: 'फैन बेल्ट', en: 'Fan belt', price: 450, aliases: ['fan belt', 'belt'] },
  { id: 'belt_tensioner', icon: 'gear', hi: 'बेल्ट टेंशनर', en: 'Belt tensioner', price: 1200, aliases: ['tensioner'] },
  { id: 'adblue', icon: 'drop', hi: 'एडब्लू (20 लीटर)', en: 'AdBlue (20 L)', price: 1300, aliases: ['adblue', 'urea', 'def'] },
  { id: 'adblue_cap', icon: 'drop', hi: 'एडब्लू टंकी ढक्कन', en: 'AdBlue tank cap', price: 150, cat: /^ADBLUE TANK CAP|UREA TANK CAP/, aliases: ['adblue cap'] },
  // --- cooling ---
  { id: 'radiator_hose', icon: 'hose', hi: 'रेडिएटर पाइप', en: 'Radiator hose', price: 200, cat: /^RADIATOR (PIPE|HOSE)/, aliases: ['radiator hose', 'radiator pipe', 'hose pipe', 'hose'] },
  { id: 'radiator_cap', icon: 'drop', hi: 'रेडिएटर ढक्कन', en: 'Radiator cap', price: 90, cat: /^RADIATOR CAP/, aliases: ['radiator cap'] },
  { id: 'coolant', icon: 'drop', hi: 'कूलेंट', en: 'Coolant 5L', price: 650, aliases: ['coolant', 'radiator coolant', 'antifreeze'] },
  { id: 'water_pump', icon: 'pump', hi: 'वाटर पंप', en: 'Water pump', price: 2600, aliases: ['water pump'] },
  { id: 'thermostat', icon: 'thermo', hi: 'थर्मोस्टैट', en: 'Thermostat', price: 340, aliases: ['thermostat'] },
  { id: 'temp_sensor', icon: 'thermo', hi: 'टेम्परेचर सेंसर', en: 'Temperature sensor', price: 300, cat: /^TEMP(E)?RATURE (SENSOR|SWITCH|SENDER)|^MPFI THERMOSTATE? SENSOR/, aliases: ['temperature sensor', 'temp sensor'] },
  // --- starting and charging ---
  { id: 'battery', icon: 'battery', hi: 'बैटरी 12V', en: 'Battery 12V', price: 5200, aliases: ['battery'] },
  { id: 'battery_terminal', icon: 'battery', hi: 'बैटरी टर्मिनल', en: 'Battery terminal', price: 120, aliases: ['battery terminal', 'terminal'] },
  { id: 'starter_motor', icon: 'bolt', hi: 'सेल्फ मोटर', en: 'Starter motor', price: 4800, aliases: ['starter motor', 'self motor', 'starter', 'self'] },
  { id: 'alternator', icon: 'bolt', hi: 'डायनमो / अल्टरनेटर', en: 'Alternator (dynamo)', price: 5200, aliases: ['alternator', 'dynamo'] },
  { id: 'ignition_switch', icon: 'key', hi: 'इग्निशन स्विच', en: 'Ignition switch', price: 450, cat: /^IGNITION (STARTER )?SWITCH/, aliases: ['ignition switch', 'ignition'] },
  { id: 'steering_lock', icon: 'key', hi: 'स्टीयरिंग लॉक (चाबी)', en: 'Steering lock with keys', price: 650, cat: /^STEERING LOCK/, aliases: ['steering lock'] },
  { id: 'starter_button', icon: 'bolt', hi: 'स्टार्टर बटन', en: 'Starter push switch', price: 120, cat: /^PUSH STARTER|^STARTER (SWITCH|BUTTON)/, aliases: ['starter button', 'push starter'] },
  { id: 'main_switch', icon: 'bolt', hi: 'मेन लाइन स्विच', en: 'Main line (battery) switch', price: 160, cat: /^MAIN (LINE )?SWITCH/, aliases: ['main switch', 'main line switch'] },
  // --- lights, horn, wiper, electrical (the warehouse stocks these) ---
  { id: 'headlight_bulb', icon: 'light', hi: 'हेडलाइट बल्ब', en: 'Headlight bulb', price: 180, aliases: ['headlight bulb', 'bulb'] },
  { id: 'headlight_relay', icon: 'bolt', hi: 'हेडलाइट रिले', en: 'Headlight relay / connector', price: 220, cat: /^HEAD LAMP (CONNECTOR WITH )?RELAY/, aliases: ['headlight relay', 'relay'] },
  { id: 'headlight_switch', icon: 'bolt', hi: 'हेडलाइट स्विच', en: 'Headlight switch', price: 250, cat: /^HEAD ?LIGHT SWITCH|DIPPER SWITCH|^SWITCH DIPPER/, aliases: ['headlight switch', 'light switch'] },
  { id: 'flasher', icon: 'bolt', hi: 'इंडिकेटर फ्लैशर', en: 'Indicator flasher', price: 160, cat: /FLASHER/, aliases: ['flasher'] },
  { id: 'indicator_bulb', icon: 'light', hi: 'इंडिकेटर बल्ब', en: 'Indicator bulb', price: 40, aliases: ['indicator bulb'] },
  { id: 'side_indicator', icon: 'light', hi: 'साइड इंडिकेटर', en: 'Side indicator lamp', price: 150, cat: /^SIDE INDICATOR/, aliases: ['side indicator'] },
  { id: 'horn', icon: 'speaker', hi: 'हॉर्न', en: 'Horn', price: 450, cat: /^(SUPER |T\.T\.? |WIND TONE )?HORN(?! RELAY)(?!.*SWITCH)/, aliases: ['horn'] },
  { id: 'horn_relay', icon: 'bolt', hi: 'हॉर्न रिले', en: 'Horn relay', price: 160, cat: /^HORN RELAY/, aliases: ['horn relay'] },
  { id: 'horn_switch', icon: 'bolt', hi: 'हॉर्न स्विच', en: 'Horn switch', price: 120, cat: /HORN SWITCH|HORN BUTTON/, aliases: ['horn switch', 'horn button'] },
  { id: 'wiper_blade', icon: 'wiper', hi: 'वाइपर ब्लेड', en: 'Wiper blade (pair)', price: 320, cat: /^WIPER BLADE/, aliases: ['wiper blade', 'blade'] },
  { id: 'wiper_motor', icon: 'wiper', hi: 'वाइपर मोटर', en: 'Wiper motor', price: 2200, cat: /^WIPER MOTOR/, aliases: ['wiper motor'] },
  { id: 'wiper_switch', icon: 'bolt', hi: 'वाइपर स्विच', en: 'Wiper switch', price: 220, cat: /^WIPER.*SWITCH/, aliases: ['wiper switch'] },
  { id: 'wiper_linkage', icon: 'wiper', hi: 'वाइपर लिंकेज', en: 'Wiper linkage', price: 900, cat: /^WIPER (LINKAGE|WHEEL BOX)/, aliases: ['wiper linkage', 'linkage'] },
  { id: 'stop_light_switch', icon: 'bolt', hi: 'ब्रेक लाइट स्विच', en: 'Stop (brake) light switch', price: 150, cat: /^STOP LIGHT SWITCH|^BRAKE (LIGHT )?SWITCH/, aliases: ['brake light switch', 'stop light switch'] },
  { id: 'reverse_switch', icon: 'bolt', hi: 'रिवर्स लाइट स्विच', en: 'Reverse light switch', price: 180, cat: /^REVERSE LIGHT SWITCH/, aliases: ['reverse switch', 'reverse light switch'] },
  // --- doors, windows, mirrors, body (the warehouse stocks these) ---
  { id: 'window_regulator', icon: 'window', hi: 'खिड़की रेगुलेटर', en: 'Window regulator', price: 950, cat: /^WINDOW REGULATOR|^W\.R\.? ASSY/, aliases: ['window regulator', 'regulator'] },
  { id: 'window_handle', icon: 'window', hi: 'खिड़की हैंडल', en: 'Window winder handle', price: 60, cat: /^W\.R\.? HANDLE|^WINDOW (WINDER|HANDLE)/, aliases: ['window handle', 'winder'] },
  { id: 'power_window_switch', icon: 'bolt', hi: 'पावर विंडो स्विच', en: 'Power window switch', price: 650, cat: /^POWER WINDOW SWITCH|^P\.W\.S/, aliases: ['power window switch', 'window switch'] },
  { id: 'door_handle_outer', icon: 'door', hi: 'दरवाज़े का बाहरी हैंडल', en: 'Outer door handle', price: 220, cat: /^OUTER (NON-)?(LOCKING )?HANDLE|^O\/S (DOOR )?HANDLE|^(NON-)?LOCKING HANDLE|^DOOR HANDLE/, aliases: ['door handle', 'outer handle'] },
  { id: 'door_latch', icon: 'door', hi: 'डोर लैच', en: 'Door latch', price: 350, cat: /^DOOR LATCH/, aliases: ['door latch', 'latch'] },
  { id: 'door_lock', icon: 'key', hi: 'दरवाज़े का लॉक (चाबी)', en: 'Door lock with keys', price: 320, cat: /^DOOR LOCK/, aliases: ['door lock'] },
  { id: 'side_mirror', icon: 'mirror', hi: 'साइड मिरर', en: 'Side view mirror', price: 450, cat: /^SIDE (VIEW )?MIRROR(?! ROD)|^ORVM/, aliases: ['side mirror', 'mirror'] },
  { id: 'mirror_glass', icon: 'mirror', hi: 'मिरर का कांच', en: 'Mirror glass', price: 150, cat: /^SUB MIRROR|^MIRROR GLASS/, aliases: ['mirror glass'] },
  { id: 'fuel_tank_cap', icon: 'drop', hi: 'डीज़ल टंकी ढक्कन', en: 'Fuel tank cap', price: 220, cat: /^(FUEL|DIESEL) TANK CAP|^F\.T\.? ?CAP/, aliases: ['tank cap', 'fuel tank cap', 'diesel cap'] },
  { id: 'bonnet_cable', icon: 'hose', hi: 'बोनट केबल / लॉक', en: 'Bonnet cable / lock', price: 280, cat: /^BONNET (CABLE|LOCK|RELEASE)/, aliases: ['bonnet cable', 'bonnet lock'] },
  { id: 'cabin_shocker', icon: 'shock', hi: 'केबिन शॉकर', en: 'Cabin shock absorber', price: 1800, cat: /^CABIN SHOCK/, aliases: ['cabin shocker', 'cabin shock'] },
  { id: 'cabin_lock', icon: 'key', hi: 'केबिन लॉक', en: 'Cabin lock', price: 450, cat: /^CABIN LOCK|CABIN LATCH/, aliases: ['cabin lock'] },
  { id: 'seat_belt', icon: 'box', hi: 'सीट बेल्ट', en: 'Seat belt', price: 650, cat: /SEAT BELT/, aliases: ['seat belt'] },
  // --- cables and gauges ---
  { id: 'accelerator_cable', icon: 'hose', hi: 'एक्सीलेटर (रेस) केबल', en: 'Accelerator cable', price: 380, cat: /^(FRICTION FREE )?ACC(ELERATOR|\.) CABLE/, aliases: ['accelerator cable', 'race cable', 'accelerator'] },
  { id: 'speedo_cable', icon: 'hose', hi: 'स्पीडोमीटर केबल', en: 'Speedometer cable', price: 350, cat: /^SPEEDO ?METER CABLE|^SPEED CABLE/, aliases: ['speedometer cable', 'meter cable'] },
  { id: 'speed_sensor', icon: 'bolt', hi: 'स्पीड सेंसर', en: 'Speed sensor', price: 900, cat: /^SPEEDO ?METER SENSOR/, aliases: ['speed sensor'] },
  { id: 'fuel_gauge_unit', icon: 'bolt', hi: 'फ्यूल गेज टैंक यूनिट', en: 'Fuel gauge tank unit', price: 650, cat: /^TANK UNIT|FUEL GAUGE/, aliases: ['fuel gauge', 'tank unit'] },
  // --- steering, suspension, wheels ---
  { id: 'power_steering_oil', icon: 'drop', hi: 'पावर स्टीयरिंग ऑयल', en: 'Power steering oil', price: 350, aliases: ['steering oil'] },
  { id: 'tie_rod_end', icon: 'wrench', hi: 'टाई रॉड एंड', en: 'Tie rod end', price: 700, aliases: ['tie rod', 'tie rod end'] },
  { id: 'king_pin_kit', icon: 'wrench', hi: 'किंग पिन किट', en: 'King pin kit', price: 1400, aliases: ['king pin'] },
  { id: 'shock_absorber', icon: 'shock', hi: 'शॉक एब्ज़ॉर्बर', en: 'Shock absorber', price: 650, cat: /^SHOCK ABSORBER(?! COMPRESSION)|^(FRONTT?|REAR|RR) SHOCKER/, aliases: ['shock absorber', 'shocker', 'shock'] },
  { id: 'leaf_spring', icon: 'spring', hi: 'कमानी पत्ता', en: 'Leaf spring', price: 3900, aliases: ['leaf spring', 'patta'] },
  { id: 'bush_kit', icon: 'bearing', hi: 'बुश किट', en: 'Bush kit', price: 650, aliases: ['bush', 'bush kit'] },
  { id: 'wheel_bearing', icon: 'bearing', hi: 'व्हील बेयरिंग', en: 'Wheel bearing', price: 780, aliases: ['wheel bearing', 'bearing'] },
  { id: 'tyre', icon: 'tyre', hi: 'टायर', en: 'Tyre', price: 6900, aliases: ['tyre'] },
  { id: 'tube', icon: 'tyre', hi: 'ट्यूब', en: 'Tube', price: 650, aliases: ['tube'] },
  { id: 'silencer', icon: 'muffler', hi: 'साइलेंसर', en: 'Silencer', price: 3200, aliases: ['silencer', 'exhaust'] },
];

const GARAGES = [
  { name: 'Sharma Motors', area: 'Urla Industrial Area, Raipur', rating: 4.5 },
  { name: 'Satnami Auto Works', area: 'Bhanpuri, Raipur', rating: 4.2 },
  { name: 'Transport Nagar Truck Care', area: 'Transport Nagar, Raipur', rating: 4.4 },
];

/*
 * Symptoms.
 *  keywords  [phrase, weight]: a phrase matches at the start of words, so "oil" never matches "boil".
 *            "a ~ b" means a, then b within a few words ("brake bilkul nahi lag raha" matches "brake ~ nahi").
 *  unless    phrases that rule the symptom out ("light nahi jal rahi" is not a fire).
 *  danger    phrases that mean "stop now"; alwaysDanger = every report is "stop now".
 *  causes    most likely first. `hints` move a cause to the top when the driver says them;
 *            `tag` ('hot' / 'always') lets the follow-up answer reorder them.
 *  parts     [[partId, qty]], labour [min, max] for a light vehicle, kept narrow (about 30%).
 */
const SYMPTOMS = [
  // ============================================================ stop now ====
  {
    id: 'fire', group: 'danger', hi: 'आग या जलने की गंध', en: 'Fire or burning smell', alwaysDanger: true,
    keywords: [['aag', 4], ['fire', 4], ['burning', 3], ['jal gaya', 3], ['jalne ~ gandh', 4], ['jal ~ gandh', 4], ['jal rahi', 2], ['jalne', 2], ['wire ~ jal', 4], ['chingari', 4], ['sparking', 3]],
    unless: ['light ~ jal', 'headlight ~ jal', 'batti ~ jal', 'indicator ~ jal', 'bulb ~ jal', 'nahi jal', 'jal nahi', 'engine light', 'oil light'],
    causes: [
      { hi: 'बिजली के तार में शॉर्ट सर्किट', en: 'Electrical short circuit' },
      { hi: 'डीज़ल या तेल का रिसाव', en: 'Fuel or oil leak' },
    ],
    parts: [],
  },
  {
    id: 'gas_smell', group: 'danger', hi: 'गैस (CNG) की गंध', en: 'Gas (CNG) smell', alwaysDanger: true,
    keywords: [['gas ~ gandh', 5], ['gas ~ smell', 5], ['gas leak', 5], ['cng leak', 5], ['cng ~ gandh', 5], ['gas ~ leak', 5], ['lpg ~ leak', 5], ['lpg ~ gandh', 5],
      ['gas ~ nikal', 5], ['cng ~ nikal', 5], ['lpg ~ nikal', 5], ['cng ~ pipe ~ phat', 6]],
    causes: [
      { hi: 'CNG पाइप या फिटिंग से रिसाव', en: 'Leak at a CNG pipe or fitting' },
      { hi: 'CNG रेगुलेटर या वाल्व खराब', en: 'Faulty CNG regulator or valve' },
    ],
    parts: [],
  },
  {
    id: 'fuel_leak', group: 'danger', hi: 'डीज़ल / पेट्रोल का रिसाव या गंध', en: 'Fuel leak or fuel smell', alwaysDanger: true,
    keywords: [['diesel ~ leak', 5], ['petrol ~ leak', 5], ['fuel ~ leak', 5], ['diesel ~ tapak', 5], ['petrol ~ tapak', 5], ['fuel ~ tapak', 5], ['diesel ~ gir', 4],
      ['petrol ~ gir', 4], ['diesel ~ gandh', 5], ['petrol ~ gandh', 5], ['fuel ~ gandh', 5], ['tanki ~ leak', 5], ['tanki ~ tapak', 5],
      ['diesel ~ nikal', 4], ['petrol ~ nikal', 4], ['fuel ~ nikal', 4],
      // a burst fuel line: "diesel pipe phat gaya", "fuel line burst"
      ['diesel ~ pipe ~ phat', 6], ['fuel ~ pipe ~ phat', 6], ['petrol ~ pipe ~ phat', 6], ['diesel ~ phat', 5], ['fuel line ~ burst', 6], ['fuel pipe ~ burst', 6], ['diesel ~ pipe ~ toot', 6], ['fuel ~ pipe ~ toot', 6]],
    unless: ['mileage', 'average', 'kharcha', 'zyada lag', 'jyada lag'],
    causes: [
      { hi: 'डीज़ल पाइप या फिटिंग से रिसाव', en: 'Leak at a fuel pipe or fitting' },
      { hi: 'टंकी या फ्यूल फिल्टर से रिसाव', en: 'Leak at the fuel tank or filter' },
    ],
    parts: [],
  },
  {
    id: 'smoke', group: 'danger', hi: 'बोनट / इंजन से धुआं', en: 'Smoke from the engine bay', alwaysDanger: true,
    keywords: [['dhuan', 3], ['smoke', 3], ['bonnet ~ dhuan', 4]],
    causes: [
      { hi: 'इंजन पर तेल या कूलेंट गिरकर जल रहा है', en: 'Oil or coolant burning on the hot engine' },
      { hi: 'बिजली के तार गरम होकर जल रहे हैं', en: 'Overheating wiring' },
    ],
    parts: [],
  },
  {
    id: 'tyre_burst', group: 'danger', hi: 'टायर फटा', en: 'Tyre burst', alwaysDanger: true,
    keywords: [['tyre ~ phat', 5], ['tyre burst', 5], ['tyre ~ burst', 5], ['tyre ~ fat', 5], ['tyre ~ blast', 5], ['tyre ~ blowout', 5], ['tyre ~ blow out', 5]],
    causes: [{ hi: 'टायर फट गया: गाड़ी धीरे से किनारे रोकें; स्टेपनी हो तो लगाएं, वरना मैकेनिक या पंचर वाले को बुलाएं', en: 'Burst tyre: slow down and pull over; fit the spare if the vehicle has one, otherwise call a mechanic or puncture shop', parts: [['tyre', 1]], labour: [250, 350] }],
    parts: ['tyre'],
  },
  {
    id: 'stuck_throttle', group: 'danger', hi: 'रेस (एक्सीलेटर) अटक गया', en: 'Accelerator stuck', alwaysDanger: true,
    keywords: [['accelerator ~ atak', 6], ['accelerator ~ phas', 6], ['accelerator ~ jaam', 6], ['race ~ atak', 6]],
    causes: [{ hi: 'एक्सीलेटर केबल फंसी या टूटी', en: 'Accelerator cable jammed or frayed', parts: [['accelerator_cable', 1]], labour: [250, 350] }],
    parts: ['accelerator_cable'],
  },

  // ============================================================== brakes ====
  {
    id: 'brake', group: 'brakes', hi: 'ब्रेक की दिक्कत', en: 'Brake problem', light: 'amber',
    keywords: [['brake', 3], ['pedal', 1], ['liner', 1], ['pedal ~ zameen', 3], ['pedal ~ floor', 3], ['pedal ~ neeche tak', 3], ['gaadi ~ ruk nahi', 4], ['gaadi ~ nahi ruk', 4],
      ['will not stop', 4], ['wont stop', 4], ['gaadi ~ nahi tham', 4], ['gaadi ~ tham nahi', 4], ['not stopping', 4]],
    unless: ['hand brake', 'parking brake', 'brake light', 'air pressure', 'engine ~ not ~ stop', 'engine ~ band nahi', 'key off'],
    // "no brakes", "brakes not working", "gaadi ruk nahi rahi", "will not stop": said many ways, all stop-now
    danger: ['brake ~ fail', 'brake ~ nahi', 'brake kaam ~ nahi', 'pedal ~ floor', 'pedal ~ neeche tak', 'pedal ~ zameen', 'brake ~ nahi lag',
      'no brake', 'brake ~ not', 'will not stop', 'wont stop', 'ruk ~ nahi', 'nahi ~ ruk', 'tham ~ nahi', 'nahi ~ tham', 'not stopping', 'brake ~ free', 'pedal ~ free'],
    causes: [
      { hi: 'ब्रेक पैड या लाइनर घिस गया', en: 'Worn brake pads or liners', hints: ['awaaz', 'chee', 'seeti', 'ghis'], parts: [['brake_pad', 1]], labour: [350, 480] },
      { hi: 'ब्रेक ऑयल कम है या लीक हो रहा है', en: 'Low brake fluid or a leak', hints: ['tapak', 'leak', 'oil', 'kam'], parts: [['brake_fluid', 1]], labour: [420, 580] },
      { hi: 'ब्रेक लाइन में हवा (पेडल नरम)', en: 'Air in the brake line (soft pedal)', hints: ['naram', 'soft', 'neeche', 'spongy'], parts: [['brake_fluid', 1]], labour: [280, 380] },
      { hi: 'व्हील सिलेंडर लीक / एक तरफ ब्रेक', en: 'Leaking wheel cylinder (pulls to one side)', hints: ['taraf', 'kheench', 'side'], parts: [['wheel_cylinder', 1], ['brake_fluid', 1]], labour: [450, 600] },
      { hi: 'मास्टर सिलेंडर खराब', en: 'Faulty master cylinder', parts: [['master_cylinder', 1], ['brake_fluid', 1]], labour: [650, 850] },
      { hi: 'ब्रेक शू स्प्रिंग ढीली या टूटी', en: 'Loose or broken brake shoe spring', hints: ['khadkhad', 'khat'], parts: [['brake_shoe_spring', 2]], labour: [350, 450] },
    ],
    parts: ['brake_pad', 'brake_fluid', 'brake_shoe_spring'],
  },
  {
    id: 'handbrake', group: 'brakes', hi: 'हैंड ब्रेक काम नहीं कर रहा', en: 'Hand brake not holding', light: 'amber',
    keywords: [['hand brake', 5], ['parking brake', 5], ['handbrake', 5]],
    causes: [
      { hi: 'हैंड ब्रेक केबल ढीली (एडजस्ट)', en: 'Slack hand brake cable (adjust)', labour: [200, 280] },
      { hi: 'हैंड ब्रेक केबल टूटी या जाम', en: 'Broken or seized hand brake cable', hints: ['toot', 'jaam', 'atak'], parts: [['parking_cable', 1]], labour: [350, 450] },
    ],
    parts: ['parking_cable'],
  },
  {
    id: 'air_brake', group: 'brakes', hi: 'एयर प्रेशर नहीं बन रहा (एयर ब्रेक)', en: 'Air pressure not building (air brakes)', light: 'amber',
    // only with air-brake evidence: a pressure said of the cooling system, the oil, a tyre or the fuel rail is not the air brakes
    keywords: [['air pressure', 5], ['air ~ nahi ban', 5], ['hawa ~ nahi ban', 5], ['hawa ~ pressure', 5], ['air leak', 4], ['compressor', 3], ['air brake', 5], ['low air', 5], ['air tank', 4], ['buzzer', 3],
      ['brake ~ pressure', 4], ['air ~ gauge', 4], ['air ~ meter', 4]],
    unless: ['coolant', 'cooling', 'radiator', 'oil pressure', 'oil ka pressure', 'tyre', 'tire', 'rail pressure', 'fuel pressure', 'pressure test', 'pressure cap', 'tyre pressure'],
    // falling air pressure with brakes going, or a vehicle that will not stop: stop-now (the steps are for air brakes)
    danger: ['pressure ~ gir', 'brake ~ nahi', 'pressure ~ drop', 'low air', 'will not stop', 'wont stop', 'not stopping', 'ruk ~ nahi', 'nahi ~ ruk', 'tham ~ nahi', 'nahi ~ tham', 'brake ~ fail', 'brake ~ not'],
    causes: [
      { hi: 'एयर पाइप या कपलिंग से लीक', en: 'Leak at an air pipe or coupling', hints: ['leak', 'seeti', 'awaaz'], labour: [450, 600] },
      { hi: 'कंप्रेसर अनलोडर वाल्व खराब', en: 'Faulty compressor unloader valve', parts: [['unloader_valve', 1]], labour: [700, 900] },
      { hi: 'एयर ड्रायर जाम (पानी आ रहा)', en: 'Choked air dryer (water in the tanks)', hints: ['paani'], parts: [['air_dryer', 1]], labour: [450, 600] },
    ],
    parts: ['air_dryer', 'unloader_valve'],
  },

  // ============================================================= clutch and gears ====
  {
    id: 'clutch', group: 'transmission', hi: 'क्लच की दिक्कत', en: 'Clutch problem', light: 'amber',
    keywords: [['clutch', 3], ['slip', 2], ['clutch ~ slip', 5], ['clutch ~ bhari', 4], ['clutch ~ hard', 4]], // a clutch that slips: no pickup on a climb is the clutch
    unless: ['clutch cable ~ chahiye'],
    causes: [
      { hi: 'क्लच प्लेट घिस गई', en: 'Worn clutch plate', tag: 'always', hints: ['slip', 'pickup', 'jal', 'gandh'], parts: [['clutch_plate', 1]], labour: [1200, 1500] },
      { hi: 'क्लच केबल खिंची, जाम या टूटी (पेडल भारी)', en: 'Stretched, stiff or broken clutch cable (heavy pedal)', hints: ['bhari', 'hard', 'tight', 'toot', 'cable', 'pedal'], parts: [['clutch_cable', 1]], labour: [300, 400] },
      { hi: 'प्रेशर प्लेट कमज़ोर', en: 'Weak pressure plate', parts: [['pressure_plate', 1]], labour: [1200, 1500] },
      { hi: 'क्लच बेयरिंग खराब (दबाने पर आवाज़)', en: 'Faulty release bearing (noise when pressed)', tag: 'always', hints: ['awaaz', 'chee', 'ghur'], parts: [['clutch_bearing', 1]], labour: [1050, 1300] },
    ],
    parts: ['clutch_plate', 'clutch_cable', 'clutch_bearing'],
  },
  {
    id: 'gearbox', group: 'transmission', hi: 'गियर नहीं लग रहा / गियर की दिक्कत', en: 'Gear shifting problem', light: 'amber',
    keywords: [['gear', 2], ['gear ~ nahi', 4], ['gear ~ phas', 4], ['gear ~ hard', 4], ['gear ~ tight', 4], ['gear ~ nikal', 4], ['gearbox', 4]],
    causes: [
      { hi: 'गियर केबल खिंची या टूटी', en: 'Stretched or broken gear cable', hints: ['nahi lag', 'tight', 'hard', 'phas', 'toot'], parts: [['gear_cable', 1]], labour: [450, 600] },
      { hi: 'गियर लीवर बुश घिसा (लीवर ढीला)', en: 'Worn gear lever bush (loose lever)', hints: ['dheela', 'hil', 'knob'], parts: [['gear_lever_bush', 1]], labour: [200, 280] },
      { hi: 'गियर ऑयल कम (आवाज़ के साथ)', en: 'Low gearbox oil (with noise)', hints: ['awaaz', 'ghur'], parts: [['gearbox_oil', 1]], labour: [150, 220] },
      { hi: 'गियरबॉक्स बेयरिंग / सिंक्रो घिसा (गियर निकल जाता है)', en: 'Worn gearbox bearings / synchro (jumps out of gear)', hints: ['nikal'], parts: [['gearbox_bearing_kit', 1]], labour: [3800, 4800] },
    ],
    parts: ['gear_cable', 'gear_lever_bush', 'gearbox_oil'],
  },
  {
    id: 'drive_noise', group: 'transmission', hi: 'चलते समय नीचे से आवाज़', en: 'Noise from underneath while driving', light: 'amber',
    keywords: [['ghur', 3], ['humming', 3], ['wheel ~ awaaz', 4], ['tyre ~ awaaz', 3], ['neeche ~ awaaz', 4], ['propeller', 4], ['cross', 2], ['differential', 4]],
    causes: [
      { hi: 'व्हील बेयरिंग घिसी (घुर्र-घुर्र)', en: 'Worn wheel bearing (humming)', hints: ['ghur', 'humming', 'wheel', 'tyre'], parts: [['wheel_bearing', 1]], labour: [580, 750] },
      { hi: 'प्रोपेलर शाफ्ट का यूजे क्रॉस घिसा (गाड़ी उठाते समय खट)', en: 'Worn propeller shaft UJ cross (clunk when pulling away)', hints: ['khat', 'start', 'chalate', 'cross'], parts: [['uj_cross', 1]], labour: [500, 650] },
      { hi: 'डिफरेंशियल ऑयल कम', en: 'Low differential oil', hints: ['differential', 'peeche'], parts: [['diff_oil', 1]], labour: [150, 220] },
    ],
    parts: ['wheel_bearing', 'uj_cross', 'diff_oil'],
  },

  // ============================================================== engine ====
  {
    id: 'overheat', group: 'engine', hi: 'इंजन गरम हो रहा है', en: 'Engine overheating', light: 'amber',
    keywords: [['garam', 2], ['overheat', 3], ['heat', 2], ['temperature', 2], ['temp', 1], ['ubal', 2], ['steam', 2], ['paani ~ kam', 2], ['radiator', 2], ['coolant', 2], ['paani ~ tapak', 3], ['temperature ~ red', 6], ['temp ~ red', 6], ['temperature ~ laal', 6], ['temp ~ laal', 6], ['temperature ~ lal', 6], ['temp ~ lal', 6], ['temperature ~ full', 6], ['temp ~ full', 6], ['temperature ~ h par', 6], ['temp ~ h par', 6], ['temperature ~ upar tak', 6], ['temp ~ upar tak', 6], ['temperature ~ high', 4]],
    unless: ['temperature meter ~ nahi', 'radiator cap ~ chahiye'],
    // the temperature needle in the red (full, at H, right up): stop and switch off before the engine seizes
    danger: ['steam', 'ubal', 'bhaap', 'temperature ~ red', 'temp ~ red', 'temperature ~ laal', 'temp ~ laal', 'temperature ~ lal', 'temp ~ lal', 'temperature ~ full', 'temp ~ full', 'temperature ~ h par', 'temp ~ h par', 'temperature ~ upar tak', 'temp ~ upar tak'],
    causes: [
      { hi: 'कूलेंट कम है या रिस रहा है', en: 'Low coolant or a leak', tag: 'hot', hints: ['tapak', 'leak', 'kam'], parts: [['coolant', 1]], labour: [180, 260] },
      { hi: 'रेडिएटर पाइप जाम या फटा', en: 'Blocked or split radiator hose', tag: 'hot', hints: ['pipe', 'hose', 'phat'], parts: [['radiator_hose', 1]], labour: [320, 440] },
      { hi: 'रेडिएटर ढक्कन खराब (पानी उड़ जाता है)', en: 'Faulty radiator cap (coolant boils off)', hints: ['cap', 'dhakkan'], parts: [['radiator_cap', 1]], labour: [50, 100] },
      { hi: 'थर्मोस्टैट खराब', en: 'Failed thermostat', parts: [['thermostat', 1]], labour: [380, 500] },
      { hi: 'फैन बेल्ट ढीली या टूटी', en: 'Loose or broken fan belt', hints: ['belt', 'fan'], parts: [['fan_belt', 1]], labour: [200, 280] },
      { hi: 'वाटर पंप खराब', en: 'Failed water pump', parts: [['water_pump', 1]], labour: [650, 850] },
    ],
    parts: ['coolant', 'radiator_hose', 'radiator_cap', 'thermostat'],
  },
  {
    id: 'knock', group: 'engine', hi: 'इंजन से खट-खट की आवाज़', en: 'Knocking noise from engine', light: 'amber', askWhen: true,
    keywords: [['khat', 3], ['knock', 3], ['tak-tak', 2], ['tak tak', 2], ['tapping', 2], ['tappet', 3], ['thak-thak', 2], ['engine ~ awaaz', 2]],
    causes: [
      { hi: 'इंजन ऑयल कम या पुराना', en: 'Low or old engine oil', tag: 'hot', parts: [['engine_oil', 1], ['oil_filter', 1]], labour: [250, 350] },
      { hi: 'टैपेट / वाल्व का गैप बिगड़ा', en: 'Tappet or valve clearance off', tag: 'hot', hints: ['tappet', 'tak'], labour: [750, 1000] },
      { hi: 'इंजन बेयरिंग घिस गई', en: 'Worn engine bearings', tag: 'always', parts: [['engine_bearing_set', 1]], labour: [8000, 10000] },
    ],
    parts: ['engine_oil', 'oil_filter'],
  },
  {
    id: 'exhaust_smoke', group: 'engine', hi: 'साइलेंसर से धुआं (काला / सफेद / नीला)', en: 'Smoke from the exhaust (black / white / blue)', light: 'amber',
    keywords: [['silencer ~ dhuan', 6], ['exhaust ~ dhuan', 6], ['kala dhuan', 6], ['safed dhuan', 6], ['neela dhuan', 6], ['black smoke', 6], ['white smoke', 6], ['blue smoke', 6], ['dhuan ~ silencer', 6],
      // exhaust smoke said the other way round ("smoke from exhaust, black"): a fuel / boost / oil problem, not a fire
      ['smoke ~ exhaust', 6], ['exhaust ~ smoke', 6], ['dhuan ~ exhaust', 6], ['smoke ~ silencer', 6], ['silencer ~ smoke', 6],
      ['smoke ~ black', 5], ['smoke ~ white', 5], ['smoke ~ blue', 5], ['dhuan ~ kala', 5], ['dhuan ~ safed', 5], ['dhuan ~ neela', 5]],
    causes: [
      // white smoke, a misfire or no pickup on a diesel is unburnt fuel first, checked cheapest first (water separator, filter and air
      // lock, then the injectors); glow plugs only for a cold-start problem; a head gasket only when coolant is going
      { hi: 'डीज़ल में पानी या हवा, या फ्यूल फिल्टर जाम (पहले वाटर सेपरेटर देखें)', en: 'Water or air in the diesel, or a choked fuel filter (check the water separator first)', hints: ['miss', 'misfire', 'missing', 'pickup', 'jhatka'], parts: [['fuel_filter', 1]], labour: [220, 320] },
      { hi: 'इंजेक्टर लीक या अटका हुआ (लीक-ऑफ टेस्ट)', en: 'Leaking or sticking injector (leak-off test)', hints: ['miss', 'misfire', 'missing', 'pickup', 'jhatka'], labour: [900, 1300] },
      { hi: 'काला धुआं: एयर फिल्टर जाम या इंजेक्टर गंदे', en: 'Black smoke: choked air filter or dirty injectors', hints: ['kala', 'black'], parts: [['air_filter', 1]], labour: [150, 250] },
      { hi: 'नीला धुआं: इंजन ऑयल जल रहा (पिस्टन रिंग)', en: 'Blue smoke: burning engine oil (piston rings)', hints: ['neela', 'blue'], parts: [['piston_rings', 1]], labour: [6500, 8500] },
      { hi: 'ग्लो प्लग कमज़ोर (सिर्फ़ ठंडे इंजन पर स्टार्ट में मिस)', en: 'Weak glow plugs (misfire only on a cold start)', hints: ['thand', 'thanda', 'thande', 'cold', 'subah'], parts: [['glow_plug', 1]], labour: [150, 250] },
      { hi: 'कूलेंट जल रहा (हेड गैसकेट): सिर्फ़ तब जब कूलेंट घटता रहे', en: 'Coolant burning (head gasket): only if the coolant keeps dropping', hints: ['coolant', 'kulent', 'meetha', 'meethi', 'sweet', 'bubble', 'bulbule', 'milky', 'कूलेंट'], parts: [['head_gasket', 1]], labour: [3500, 4500] },
    ],
    parts: ['air_filter', 'engine_oil'],
  },
  {
    id: 'power_loss', group: 'engine', hi: 'पिकअप / पावर कम', en: 'Low power / poor pickup', light: 'amber',
    keywords: [['pickup ~ nahi', 4], ['pickup ~ kam', 4], ['power ~ kam', 4], ['power ~ nahi', 4], ['kheench ~ nahi', 4], ['dum ~ nahi', 4], ['chadhai', 3], ['load ~ nahi', 3], ['speed ~ nahi', 3]],
    causes: [
      { hi: 'एयर फिल्टर जाम', en: 'Choked air filter', parts: [['air_filter', 1]], labour: [120, 180] },
      { hi: 'फ्यूल फिल्टर जाम', en: 'Blocked fuel filter', hints: ['jhatka', 'band'], parts: [['fuel_filter', 1]], labour: [220, 320] },
      { hi: 'एयर / टर्बो पाइप लीक (सीटी की आवाज़)', en: 'Leaking air / turbo hose (whistling)', hints: ['seeti', 'whistle', 'turbo'], parts: [['air_hose', 1]], labour: [250, 350] },
      { hi: 'क्लच स्लिप (रेस बढ़ती है, गाड़ी नहीं)', en: 'Clutch slipping (revs rise, speed does not)', hints: ['race', 'rpm', 'accelerator', 'slip'], parts: [['clutch_plate', 1]], labour: [1200, 1500] },
      { hi: 'इंजेक्टर गंदे (सफ़ाई)', en: 'Dirty injectors (cleaning)', labour: [950, 1250] },
    ],
    parts: ['air_filter', 'fuel_filter', 'air_hose'],
  },
  {
    id: 'stalling', group: 'engine', hi: 'चलते-चलते बंद हो जाती है', en: 'Engine stalls / switches off', light: 'amber',
    keywords: [['band ~ ho ~ jati', 5], ['band ~ ho ~ jata', 5], ['chalte ~ band', 5], ['bujh', 4], ['stall', 4], ['off ~ ho ~ jati', 4], ['idle', 2]],
    causes: [
      { hi: 'डीज़ल लाइन में हवा या फ्यूल फिल्टर जाम', en: 'Air in the diesel line or blocked fuel filter', parts: [['fuel_filter', 1]], labour: [220, 320] },
      { hi: 'डीज़ल लिफ्ट पंप कमज़ोर', en: 'Weak diesel lift pump', parts: [['lift_pump', 1]], labour: [350, 450] },
      { hi: 'टंकी ढक्कन का छेद बंद (डीज़ल नहीं खिंचता)', en: 'Blocked fuel cap vent (fuel starves)', hints: ['tank', 'dhakkan', 'cap'], parts: [['fuel_tank_cap', 1]], labour: [50, 100] },
      { hi: 'आइडल सेटिंग बिगड़ी', en: 'Idle speed set too low', hints: ['idle', 'khadi'], labour: [200, 280] },
    ],
    parts: ['fuel_filter', 'lift_pump', 'fuel_tank_cap'],
  },
  {
    id: 'misfire', group: 'engine', hi: 'मिसिंग / झटके से चल रही (पेट्रोल-CNG)', en: 'Misfiring (petrol / CNG)', light: 'amber',
    keywords: [['missing', 4], ['misfire', 4], ['plug', 2], ['cng ~ jhatka', 4], ['cng ~ missing', 5]],
    causes: [
      { hi: 'स्पार्क प्लग गंदा या घिसा', en: 'Dirty or worn spark plug', parts: [['spark_plug', 1]], labour: [80, 120] },
      { hi: 'इग्निशन कॉइल कमज़ोर', en: 'Weak ignition coil', parts: [['ignition_coil', 1]], labour: [200, 280] },
      { hi: 'CNG किट की ट्यूनिंग', en: 'CNG kit needs tuning', hints: ['cng', 'gas'], labour: [300, 400] },
    ],
    parts: ['spark_plug', 'ignition_coil'],
  },
  {
    id: 'oil_leak', group: 'engine', hi: 'इंजन ऑयल टपक रहा है', en: 'Engine oil leak', light: 'amber',
    keywords: [['oil ~ tapak', 5], ['oil ~ leak', 5], ['oil ~ gir', 4], ['oil ~ nikal', 4], ['oil ~ beh', 4]],
    unless: ['brake oil', 'gear oil', 'steering oil'],
    causes: [
      { hi: 'ऑयल संप (नीचे की टंकी) का गैसकेट', en: 'Oil sump gasket', hints: ['neeche'], parts: [['oil_sump_gasket', 1]], labour: [450, 600] },
      { hi: 'क्रैंक / कैम ऑयल सील घिसी', en: 'Worn crank or cam oil seal', parts: [['oil_seal', 1]], labour: [600, 800] },
      { hi: 'ऑयल ढक्कन ढीला या खराब', en: 'Loose or faulty oil filler cap', hints: ['upar', 'dhakkan', 'cap'], parts: [['oil_cap', 1]], labour: [30, 60] },
      { hi: 'ऑयल फिल्टर ढीला', en: 'Loose oil filter', hints: ['filter'], parts: [['oil_filter', 1]], labour: [80, 120] },
    ],
    parts: ['oil_sump_gasket', 'oil_seal', 'oil_cap'],
  },
  {
    id: 'oil_warning', group: 'engine', hi: 'ऑयल की बत्ती जल रही है', en: 'Oil pressure warning light', light: 'amber',
    keywords: [['oil light', 6], ['oil ~ batti', 6], ['oil pressure', 5], ['oil ~ indicator', 5]],
    causes: [
      { hi: 'इंजन ऑयल कम: तुरंत जाँचें, कम हो तो इंजन बंद रखें', en: 'Low engine oil: check now; if low, do not run the engine', parts: [['engine_oil', 1], ['oil_filter', 1]], labour: [250, 350] },
      { hi: 'ऑयल प्रेशर स्विच खराब (ऑयल ठीक है फिर भी बत्ती)', en: 'Faulty oil pressure switch (light on with oil OK)', hints: ['theek', 'bhara', 'full'], parts: [['oil_pressure_switch', 1]], labour: [120, 180] },
    ],
    parts: ['engine_oil', 'oil_pressure_switch'],
  },
  {
    id: 'adblue', group: 'engine', hi: 'एडब्लू / यूरिया की बत्ती (BS6), पावर कट', en: 'AdBlue / DEF warning (BS6), power cut', light: 'amber',
    keywords: [['adblue', 6], ['urea', 5], ['def', 3], ['dpf', 4], ['scr', 4], ['power cut', 3]],
    causes: [
      { hi: 'एडब्लू खत्म या कम', en: 'AdBlue empty or low', hints: ['khatam', 'kam'], parts: [['adblue', 1]], labour: [50, 100] },
      { hi: 'घटिया / पानी मिला एडब्लू (टंकी साफ़ करें)', en: 'Poor or diluted AdBlue (clean the tank)', hints: ['naya', 'dala', 'bhara'], parts: [['adblue', 1]], labour: [600, 800] },
      { hi: 'एडब्लू सेंसर या डोज़र की खराबी (स्कैन)', en: 'AdBlue sensor or doser fault (scan)', labour: [800, 1100] },
      { hi: 'एडब्लू टंकी का ढक्कन खराब (गंदगी जा रही)', en: 'Faulty AdBlue tank cap (dirt getting in)', hints: ['dhakkan', 'cap'], parts: [['adblue_cap', 1]], labour: [30, 60] },
    ],
    parts: ['adblue', 'adblue_cap'],
  },
  {
    id: 'engine_light', group: 'engine', hi: 'इंजन (चेक इंजन) की बत्ती जल रही है', en: 'Check-engine light on', light: 'amber',
    keywords: [['engine light', 6], ['check engine', 6], ['engine ~ batti', 6], ['malfunction', 4], ['warning light', 4]],
    causes: [
      { hi: 'किसी सेंसर की खराबी: स्कैन करवाएं', en: 'A sensor fault: get the codes scanned', labour: [300, 400] },
      { hi: 'टेम्परेचर सेंसर खराब', en: 'Faulty temperature sensor', hints: ['garam', 'temperature'], parts: [['temp_sensor', 1]], labour: [150, 220] },
    ],
    parts: ['temp_sensor'],
  },
  {
    id: 'exhaust', group: 'engine', hi: 'साइलेंसर से तेज़ आवाज़', en: 'Loud exhaust', light: 'green',
    keywords: [['silencer', 3], ['phat', 2], ['dhamaka', 2], ['exhaust', 2]],
    causes: [
      { hi: 'साइलेंसर में छेद या लीक (वेल्डिंग)', en: 'Hole or leak in the silencer (welding)', labour: [500, 650] },
      { hi: 'एग्जॉस्ट पाइप का जोड़ ढीला', en: 'Loose exhaust joint', labour: [180, 240] },
    ],
    parts: ['silencer'],
  },
  {
    id: 'mileage', group: 'engine', hi: 'माइलेज कम हो गया', en: 'Poor mileage', light: 'green',
    keywords: [['mileage', 3], ['average', 3], ['diesel ~ zyada', 3], ['kam chal', 1]],
    causes: [
      { hi: 'एयर फिल्टर जाम', en: 'Choked air filter', parts: [['air_filter', 1]], labour: [120, 180] },
      { hi: 'इंजेक्टर गंदे (सफ़ाई)', en: 'Dirty injectors (cleaning)', labour: [950, 1250] },
      { hi: 'टायर में हवा कम', en: 'Low tyre pressure', hints: ['tyre', 'hawa'], labour: [20, 70] },
      { hi: 'ब्रेक जाम रहता है (पहिया गरम)', en: 'Dragging brake (hot wheel)', hints: ['brake', 'garam', 'pahiya'], parts: [['brake_shoe_spring', 2]], labour: [300, 400] },
    ],
    parts: ['air_filter', 'fuel_filter'],
  },

  // ===================================================== starting and charging ====
  {
    id: 'start', group: 'electrical', hi: 'गाड़ी स्टार्ट नहीं हो रही', en: 'Vehicle will not start', light: 'amber',
    keywords: [['start ~ nahi', 4], ['chalu ~ nahi', 4], ['start', 2], ['self', 2], ['dhakka', 2], ['click', 1]],
    causes: [
      { hi: 'बैटरी कमज़ोर (सेल्फ धीरे घूमता है / टिक-टिक)', en: 'Weak battery (slow crank / clicking)', hints: ['click', 'tik', 'dheere', 'battery'], parts: [['battery', 1]], labour: [120, 200] },
      { hi: 'बैटरी टर्मिनल ढीले या जंग लगे', en: 'Loose or corroded battery terminals', hints: ['kabhi', 'dhakka'], parts: [['battery_terminal', 2]], labour: [80, 150] },
      { hi: 'सेल्फ मोटर खराब (बैटरी ठीक, सेल्फ नहीं घूमता)', en: 'Starter motor fault (battery OK, no crank)', hints: ['self'], parts: [['starter_motor', 1]], labour: [450, 620] },
      { hi: 'डीज़ल लाइन में हवा या फ्यूल फिल्टर जाम (घूमता है पर चालू नहीं)', en: 'Air in the diesel line or blocked filter (cranks, no start)', hints: ['ghoom'], parts: [['fuel_filter', 1]], labour: [220, 320] },
      { hi: 'ठंड में: ग्लो प्लग खराब', en: 'Cold mornings: failed glow plugs', hints: ['thanda', 'subah', 'sardi'], parts: [['glow_plug', 2]], labour: [300, 400] },
      { hi: 'इग्निशन स्विच खराब (चाबी घुमाने पर कुछ नहीं)', en: 'Faulty ignition switch (nothing when the key turns)', hints: ['key', 'kuch nahi'], parts: [['ignition_switch', 1]], labour: [150, 220] },
      { hi: 'मेन लाइन स्विच / स्टार्टर बटन खराब', en: 'Faulty main line switch or starter button', hints: ['switch', 'button', 'main'], parts: [['main_switch', 1]], labour: [100, 160] },
    ],
    parts: ['battery', 'starter_motor', 'fuel_filter', 'ignition_switch'],
  },
  {
    id: 'charging', group: 'electrical', hi: 'बैटरी चार्ज नहीं हो रही / बार-बार बैठ जाती है', en: 'Battery not charging / keeps going flat', light: 'amber',
    keywords: [['battery ~ charge', 5], ['battery ~ baith', 5], ['battery ~ khatam', 5], ['battery ~ down', 5], ['charging', 4], ['battery ~ light', 5], ['dynamo', 4], ['alternator', 4]],
    causes: [
      { hi: 'डायनमो / अल्टरनेटर चार्ज नहीं कर रहा', en: 'Alternator (dynamo) not charging', hints: ['light', 'batti', 'dynamo', 'alternator'], parts: [['alternator', 1]], labour: [450, 600] },
      { hi: 'फैन बेल्ट ढीली (डायनमो नहीं घूमता)', en: 'Loose fan belt (alternator slipping)', hints: ['belt', 'chee', 'seeti'], parts: [['fan_belt', 1]], labour: [200, 280] },
      { hi: 'बैटरी पुरानी (चार्ज नहीं पकड़ती)', en: 'Old battery (will not hold charge)', hints: ['purani', 'saal'], parts: [['battery', 1]], labour: [120, 200] },
      { hi: 'टर्मिनल ढीले या जंग', en: 'Loose or corroded terminals', parts: [['battery_terminal', 2]], labour: [80, 150] },
    ],
    parts: ['alternator', 'fan_belt', 'battery'],
  },
  {
    id: 'belt_noise', group: 'engine', hi: 'इंजन से चीं-चीं / सीटी की आवाज़', en: 'Squealing belt noise', light: 'green',
    keywords: [['chee', 3], ['seeti', 3], ['squeal', 4], ['belt ~ awaaz', 5]],
    unless: ['brake'],
    causes: [
      { hi: 'फैन बेल्ट ढीली या घिसी', en: 'Loose or worn fan belt', parts: [['fan_belt', 1]], labour: [200, 280] },
      { hi: 'बेल्ट टेंशनर खराब', en: 'Faulty belt tensioner', hints: ['khadkhad', 'tensioner'], parts: [['belt_tensioner', 1]], labour: [350, 450] },
    ],
    parts: ['fan_belt', 'belt_tensioner'],
  },

  // ===================================================== steering, suspension, wheels ====
  {
    id: 'steering', group: 'chassis', hi: 'स्टीयरिंग की दिक्कत', en: 'Steering problem', light: 'amber',
    keywords: [['steering', 3], ['ek taraf ~ kheench', 4], ['kheench ~ taraf', 4]],
    unless: ['steering lock', 'steering oil ~ chahiye'],
    // 'free ho gaya', 'toot gaya', 'kat nahi raha': the steering no longer turns the wheels
    danger: ['steering ~ free ho', 'steering ~ free ~ gaya', 'steering ~ toot', 'steering ~ kat ~ nahi', 'steering ~ nahi ~ kat', 'steering ~ jaam', 'steering ~ lock ho', 'steering ~ nahi ghoom', 'steering ~ fail', 'steering ~ kaam ~ nahi', 'steering ~ ghoom ~ nahi', 'steering ~ not ~ turn', 'steering ~ not ~ work'],
    causes: [
      { hi: 'पावर स्टीयरिंग ऑयल कम (भारी स्टीयरिंग)', en: 'Low power steering oil (heavy steering)', hints: ['bhari', 'hard', 'tight'], parts: [['power_steering_oil', 1]], labour: [150, 220] },
      { hi: 'टाई रॉड एंड / बॉल जॉइंट घिसा (ढीला, खट-खट)', en: 'Worn tie rod end / ball joint (play, clunking)', hints: ['dheela', 'khat', 'khadkhad', 'play', 'free', 'toot', 'loose', 'kat'], parts: [['tie_rod_end', 1]], labour: [350, 450] },
      { hi: 'व्हील अलाइनमेंट बिगड़ा (एक तरफ खींचती)', en: 'Wheel alignment out (pulls to one side)', hints: ['taraf', 'kheench'], labour: [400, 550] },
      { hi: 'किंग पिन बुश घिसा (स्टीयरिंग कांपता है)', en: 'Worn king pin bush (steering wobble)', hints: ['kaanp', 'hil'], parts: [['king_pin_kit', 1]], labour: [900, 1150] },
    ],
    parts: ['power_steering_oil', 'tie_rod_end', 'king_pin_kit'],
  },
  {
    id: 'vibration', group: 'chassis', hi: 'गाड़ी हिल रही है', en: 'Vibration / shaking', light: 'amber',
    keywords: [['hil', 2], ['vibration', 3], ['kaanp', 2], ['balancing', 2], ['tyre', 1]],
    causes: [
      { hi: 'व्हील बैलेंसिंग या अलाइनमेंट', en: 'Wheel balancing or alignment', labour: [500, 650] },
      { hi: 'व्हील बेयरिंग घिसी', en: 'Worn wheel bearing', parts: [['wheel_bearing', 1]], labour: [580, 750] },
      { hi: 'टायर असमान घिसा', en: 'Uneven tyre wear', parts: [['tyre', 1]], labour: [200, 300] },
      { hi: 'प्रोपेलर शाफ्ट का यूजे क्रॉस (तेज़ी पर कंपन)', en: 'Propeller shaft UJ cross (vibrates at speed)', hints: ['speed', 'tez'], parts: [['uj_cross', 1]], labour: [500, 650] },
    ],
    parts: ['wheel_bearing', 'tyre', 'uj_cross'],
  },
  {
    id: 'suspension', group: 'chassis', hi: 'झटके / सस्पेंशन', en: 'Jerks / suspension', light: 'amber',
    keywords: [['jhatka', 3], ['khadkhad', 2], ['spring', 2], ['shock', 2], ['patta', 2]],
    unless: ['cabin ~ jhatka', 'cabin ~ hil'],
    causes: [
      { hi: 'शॉक एब्ज़ॉर्बर खराब (जोड़ी)', en: 'Worn shock absorbers (pair)', hints: ['shock', 'uchhal'], parts: [['shock_absorber', 2]], labour: [620, 800] },
      { hi: 'कमानी का पत्ता टूटा', en: 'Broken leaf spring', hints: ['patta', 'toot', 'jhuk'], parts: [['leaf_spring', 1]], labour: [1050, 1350] },
      { hi: 'बुश घिसे हुए', en: 'Worn bushes', hints: ['khadkhad', 'chu'], parts: [['bush_kit', 1]], labour: [520, 680] },
    ],
    parts: ['shock_absorber', 'leaf_spring'],
  },
  {
    id: 'cabin', group: 'chassis', hi: 'केबिन हिलता है / केबिन लॉक', en: 'Cabin shaking / cabin lock (trucks)', light: 'green',
    keywords: [['cabin', 3], ['cabin ~ hil', 5], ['cabin ~ jhatka', 5], ['cabin ~ lock', 5]],
    causes: [
      { hi: 'केबिन शॉकर खराब', en: 'Worn cabin shock absorber', hints: ['hil', 'jhatka', 'uchhal'], parts: [['cabin_shocker', 1]], labour: [300, 400] },
      { hi: 'केबिन लॉक / लैच ढीला', en: 'Loose cabin lock or latch', hints: ['lock', 'khadkhad', 'khul'], parts: [['cabin_lock', 1]], labour: [200, 280] },
    ],
    parts: ['cabin_shocker', 'cabin_lock'],
  },
  {
    id: 'puncture', group: 'chassis', hi: 'पंचर / टायर में हवा नहीं रुकती', en: 'Puncture / tyre losing air', light: 'green',
    keywords: [['puncture', 5], ['hawa ~ nikal', 4], ['hawa ~ kam', 3], ['flat', 3], ['tube', 2], ['hawa ~ nahi ruk', 4]],
    causes: [
      { hi: 'पंचर (मरम्मत)', en: 'Puncture (repair)', labour: [100, 150] },
      { hi: 'ट्यूब फटी (नई ट्यूब)', en: 'Split tube (new tube)', hints: ['tube', 'phat'], parts: [['tube', 1]], labour: [120, 180] },
      { hi: 'वाल्व से हवा निकल रही', en: 'Leaking valve', hints: ['valve', 'dheere'], labour: [60, 100] },
    ],
    parts: ['tube', 'tyre'],
  },

  // ===================================================== lights, horn, wiper ====
  {
    id: 'headlight', group: 'electrical', hi: 'हेडलाइट नहीं जल रही / धीमी', en: 'Headlight not working / dim', light: 'amber',
    keywords: [['headlight', 4], ['light ~ nahi', 3], ['batti ~ nahi', 3], ['light ~ dim', 4], ['light ~ kam', 3], ['dipper', 3]],
    unless: ['brake light', 'reverse light', 'oil light', 'engine light', 'indicator'],
    causes: [
      { hi: 'बल्ब फ्यूज़ (एक लाइट बंद)', en: 'Blown bulb (one light out)', hints: ['ek'], parts: [['headlight_bulb', 1]], labour: [60, 100] },
      { hi: 'हेडलाइट रिले / कनेक्टर खराब (दोनों बंद या धीमी)', en: 'Faulty headlight relay or connector (both out or dim)', hints: ['dono', 'dim', 'kam', 'dheemi'], parts: [['headlight_relay', 1]], labour: [100, 150] },
      { hi: 'हेडलाइट स्विच खराब', en: 'Faulty headlight switch', hints: ['switch', 'dipper'], parts: [['headlight_switch', 1]], labour: [120, 180] },
    ],
    parts: ['headlight_bulb', 'headlight_relay', 'headlight_switch'],
  },
  {
    id: 'indicator', group: 'electrical', hi: 'इंडिकेटर नहीं जल रहा / तेज़ झपकता है', en: 'Indicator not working / blinks fast', light: 'green',
    keywords: [['indicator', 4], ['blinker', 4], ['hazard', 3], ['turn signal', 4], ['pointer', 3]],
    causes: [
      { hi: 'फ्लैशर खराब (दोनों तरफ बंद)', en: 'Faulty flasher (both sides dead)', hints: ['dono', 'kuch nahi', 'band'], parts: [['flasher', 1]], labour: [60, 100] },
      { hi: 'इंडिकेटर बल्ब फ्यूज़ (तेज़ झपकता है)', en: 'Blown indicator bulb (blinks fast)', hints: ['tez', 'fast', 'jaldi', 'ek'], parts: [['indicator_bulb', 1]], labour: [40, 80] },
      { hi: 'साइड इंडिकेटर लैंप टूटा', en: 'Broken side indicator lamp', hints: ['side', 'toot'], parts: [['side_indicator', 1]], labour: [60, 100] },
    ],
    parts: ['flasher', 'indicator_bulb', 'side_indicator'],
  },
  {
    id: 'rear_lights', group: 'electrical', hi: 'ब्रेक लाइट / रिवर्स लाइट नहीं जल रही', en: 'Brake light / reverse light not working', light: 'green',
    keywords: [['brake light', 6], ['stop light', 6], ['reverse light', 6], ['peeche ~ light', 4]],
    causes: [
      { hi: 'ब्रेक लाइट स्विच खराब', en: 'Faulty stop (brake) light switch', hints: ['brake', 'stop'], parts: [['stop_light_switch', 1]], labour: [100, 150] },
      { hi: 'रिवर्स लाइट स्विच खराब', en: 'Faulty reverse light switch', hints: ['reverse'], parts: [['reverse_switch', 1]], labour: [150, 220] },
      { hi: 'बल्ब फ्यूज़', en: 'Blown bulb', parts: [['indicator_bulb', 1]], labour: [40, 80] },
    ],
    parts: ['stop_light_switch', 'reverse_switch'],
  },
  {
    id: 'horn', group: 'electrical', hi: 'हॉर्न नहीं बज रहा / धीमा', en: 'Horn not working / weak', light: 'green',
    keywords: [['horn', 4], ['pom', 2]],
    causes: [
      { hi: 'हॉर्न खराब', en: 'Faulty horn', hints: ['dheema', 'kam', 'kharab'], parts: [['horn', 1]], labour: [100, 150] },
      { hi: 'हॉर्न रिले खराब', en: 'Faulty horn relay', hints: ['relay', 'kabhi'], parts: [['horn_relay', 1]], labour: [80, 120] },
      { hi: 'हॉर्न स्विच / बटन खराब', en: 'Faulty horn switch or button', hints: ['button', 'switch', 'dabane'], parts: [['horn_switch', 1]], labour: [80, 120] },
    ],
    parts: ['horn', 'horn_relay', 'horn_switch'],
  },
  {
    id: 'wiper', group: 'electrical', hi: 'वाइपर की दिक्कत', en: 'Wiper problem', light: 'green',
    keywords: [['wiper', 4]],
    causes: [
      { hi: 'वाइपर ब्लेड घिसा (लकीरें, आवाज़)', en: 'Worn wiper blades (streaks, noise)', hints: ['saaf', 'lakeer', 'awaaz', 'ghis'], parts: [['wiper_blade', 1]], labour: [30, 60] },
      { hi: 'वाइपर मोटर खराब (बिल्कुल नहीं चलता)', en: 'Failed wiper motor (does not move)', hints: ['nahi chal', 'band'], parts: [['wiper_motor', 1]], labour: [300, 400] },
      { hi: 'वाइपर लिंकेज ढीला (एक ही चलता है)', en: 'Loose wiper linkage (only one moves)', hints: ['ek', 'dheela'], parts: [['wiper_linkage', 1]], labour: [300, 400] },
      { hi: 'वाइपर स्विच खराब', en: 'Faulty wiper switch', hints: ['switch'], parts: [['wiper_switch', 1]], labour: [80, 120] },
    ],
    parts: ['wiper_blade', 'wiper_motor', 'wiper_linkage'],
  },
  {
    id: 'gauges', group: 'electrical', hi: 'मीटर (स्पीडो / फ्यूल / तापमान) काम नहीं कर रहा', en: 'Gauge not working (speedo / fuel / temperature)', light: 'green',
    keywords: [['speedometer', 5], ['meter ~ nahi', 4], ['fuel meter', 5], ['fuel gauge', 5], ['diesel meter', 5], ['sui ~ nahi', 4], ['temperature meter', 5], ['speed ~ nahi ~ dikh', 5]],
    unless: ['temperature ~ red', 'temp ~ red', 'temperature ~ laal', 'temp ~ laal', 'temperature ~ lal', 'temp ~ lal', 'temperature ~ full', 'temp ~ full', 'temperature ~ h par', 'temp ~ h par', 'temperature ~ upar tak', 'temp ~ upar tak'], // a needle in the red is the engine, not the gauge
    causes: [
      { hi: 'स्पीडोमीटर केबल टूटी', en: 'Broken speedometer cable', hints: ['speedometer', 'speed', 'km'], parts: [['speedo_cable', 1]], labour: [200, 280] },
      { hi: 'स्पीड सेंसर खराब (नई गाड़ियां)', en: 'Faulty speed sensor (newer vehicles)', hints: ['sensor', 'digital'], parts: [['speed_sensor', 1]], labour: [200, 280] },
      { hi: 'फ्यूल गेज की टैंक यूनिट खराब', en: 'Faulty fuel gauge tank unit', hints: ['fuel', 'diesel', 'tank'], parts: [['fuel_gauge_unit', 1]], labour: [300, 400] },
      { hi: 'टेम्परेचर सेंसर खराब', en: 'Faulty temperature sensor', hints: ['temperature', 'garam'], parts: [['temp_sensor', 1]], labour: [150, 220] },
    ],
    parts: ['speedo_cable', 'fuel_gauge_unit', 'temp_sensor'],
  },

  // ===================================================== doors, windows, body ====
  {
    id: 'window', group: 'body', hi: 'खिड़की का शीशा ऊपर-नीचे नहीं हो रहा', en: 'Window glass will not go up or down', light: 'green',
    keywords: [['window', 4], ['mirror ~ upar', 5], ['mirror ~ neeche', 5], ['glass ~ upar', 5], ['glass ~ neeche', 5], ['power window', 5]],
    causes: [
      { hi: 'विंडो रेगुलेटर टूटा', en: 'Broken window regulator', hints: ['gir', 'atak', 'phas', 'nahi'], parts: [['window_regulator', 1]], labour: [300, 400] },
      { hi: 'खिड़की का हैंडल टूटा / फिसलता', en: 'Broken or slipping window handle', hints: ['handle'], parts: [['window_handle', 1]], labour: [30, 60] },
      { hi: 'पावर विंडो स्विच खराब', en: 'Faulty power window switch', hints: ['switch', 'button', 'power'], parts: [['power_window_switch', 1]], labour: [100, 150] },
    ],
    parts: ['window_regulator', 'window_handle', 'power_window_switch'],
  },
  {
    id: 'door', group: 'body', hi: 'दरवाज़ा नहीं खुल रहा / बंद नहीं हो रहा / लॉक', en: 'Door will not open, close or lock', light: 'green',
    keywords: [['door', 3], ['door ~ khul', 5], ['door ~ band', 5], ['door ~ lock', 5], ['handle ~ toot', 4], ['door handle', 5]],
    unless: ['door ~ mirror', 'cabin ~ lock'],
    causes: [
      { hi: 'बाहर का हैंडल टूटा', en: 'Broken outer handle', hints: ['handle', 'bahar', 'toot'], parts: [['door_handle_outer', 1]], labour: [150, 220] },
      { hi: 'डोर लैच खराब (बंद नहीं होता / खुल जाता है)', en: 'Faulty door latch (will not shut / pops open)', hints: ['band nahi', 'khul jata', 'latch'], parts: [['door_latch', 1]], labour: [250, 350] },
      { hi: 'दरवाज़े का लॉक / चाबी खराब', en: 'Faulty door lock or key', hints: ['lock', 'key'], parts: [['door_lock', 1]], labour: [150, 220] },
    ],
    parts: ['door_handle_outer', 'door_latch', 'door_lock'],
  },
  {
    id: 'mirror', group: 'body', hi: 'साइड मिरर टूटा / ढीला', en: 'Side mirror broken or loose', light: 'green',
    keywords: [['side mirror', 5], ['mirror', 3], ['mirror ~ toot', 5]],
    unless: ['mirror ~ upar', 'mirror ~ neeche'],
    causes: [
      { hi: 'साइड मिरर पूरा बदलें', en: 'Replace the side mirror', hints: ['toot', 'gir', 'dheela'], parts: [['side_mirror', 1]], labour: [60, 100] },
      { hi: 'सिर्फ़ मिरर का कांच टूटा', en: 'Only the mirror glass is broken', hints: ['kaanch', 'glass'], parts: [['mirror_glass', 1]], labour: [40, 80] },
    ],
    parts: ['side_mirror', 'mirror_glass'],
  },
  {
    id: 'key', group: 'body', hi: 'चाबी नहीं घूम रही / स्टीयरिंग लॉक', en: 'Key will not turn / steering lock', light: 'green',
    keywords: [['key ~ nahi ~ ghoom', 6], ['key ~ phas', 5], ['key ~ toot', 5], ['steering lock', 5], ['ignition', 3], ['key ~ kho', 5]],
    causes: [
      { hi: 'स्टीयरिंग लॉक जाम / चाबी घिसी', en: 'Jammed steering lock / worn key', hints: ['steering', 'phas', 'ghoom'], parts: [['steering_lock', 1]], labour: [250, 350] },
      { hi: 'इग्निशन स्विच खराब', en: 'Faulty ignition switch', hints: ['ignition', 'start'], parts: [['ignition_switch', 1]], labour: [150, 220] },
    ],
    parts: ['steering_lock', 'ignition_switch'],
  },
  {
    id: 'caps', group: 'body', hi: 'ढक्कन खो गया / टूटा (डीज़ल टंकी, रेडिएटर, ऑयल)', en: 'Lost or broken cap (fuel tank, radiator, oil)', light: 'green',
    keywords: [['tank ~ cap', 5], ['cap ~ kho', 5], ['cap ~ toot', 5], ['tank ~ dhakkan', 5], ['diesel ~ chori', 5]],
    causes: [
      { hi: 'डीज़ल टंकी का ढक्कन (चाबी वाला चोरी रोकता है)', en: 'Fuel tank cap (a locking one stops diesel theft)', hints: ['tank', 'diesel', 'chori', 'fuel'], parts: [['fuel_tank_cap', 1]], labour: [20, 50] },
      { hi: 'रेडिएटर ढक्कन', en: 'Radiator cap', hints: ['radiator'], parts: [['radiator_cap', 1]], labour: [20, 50] },
      { hi: 'इंजन ऑयल ढक्कन', en: 'Engine oil cap', hints: ['oil'], parts: [['oil_cap', 1]], labour: [20, 50] },
    ],
    parts: ['fuel_tank_cap', 'radiator_cap', 'oil_cap'],
  },
  {
    id: 'cables', group: 'body', hi: 'एक्सीलेटर / बोनट केबल टूटी या जाम', en: 'Accelerator or bonnet cable broken / stiff', light: 'amber',
    keywords: [['accelerator', 4], ['bonnet ~ nahi ~ khul', 6], ['bonnet ~ cable', 6], ['race cable', 6]],
    causes: [
      { hi: 'एक्सीलेटर केबल टूटी या भारी', en: 'Broken or stiff accelerator cable', hints: ['accelerator', 'race', 'bhari', 'toot'], parts: [['accelerator_cable', 1]], labour: [250, 350] },
      { hi: 'बोनट केबल / लॉक खराब', en: 'Faulty bonnet cable or lock', hints: ['bonnet'], parts: [['bonnet_cable', 1]], labour: [250, 350] },
    ],
    parts: ['accelerator_cable', 'bonnet_cable'],
  },
  {
    id: 'seat_belt', group: 'body', hi: 'सीट बेल्ट खराब', en: 'Seat belt faulty', light: 'green',
    keywords: [['seat belt', 6]],
    causes: [{ hi: 'सीट बेल्ट बदलें (लॉक नहीं होता / फटी)', en: 'Replace the seat belt (will not lock / torn)', parts: [['seat_belt', 1]], labour: [150, 220] }],
    parts: ['seat_belt'],
  },
];

// Picture buttons shown after two failed attempts (noisy place, unclear speech): the 12 most common.
const SYMPTOM_CHIPS = [
  { id: 'start', icon: 'battery', hi: 'स्टार्ट नहीं', en: "Won't start", text: 'gaadi start nahi ho rahi' },
  { id: 'brake', icon: 'brake', hi: 'ब्रेक', en: 'Brake', text: 'brake ki dikkat' },
  { id: 'clutch', icon: 'gear', hi: 'क्लच', en: 'Clutch', text: 'clutch slip ho raha hai' },
  { id: 'gearbox', icon: 'gear', hi: 'गियर', en: 'Gears', text: 'gear nahi lag raha' },
  { id: 'overheat', icon: 'thermo', hi: 'गरम हो रहा', en: 'Overheating', text: 'engine garam ho raha hai' },
  { id: 'knock', icon: 'engine', hi: 'इंजन आवाज़', en: 'Engine noise', text: 'engine se khat khat awaaz' },
  { id: 'power_loss', icon: 'engine', hi: 'पिकअप कम', en: 'Low power', text: 'pickup kam hai' },
  { id: 'puncture', icon: 'tyre', hi: 'पंचर', en: 'Puncture', text: 'tyre puncture ho gaya' },
  { id: 'headlight', icon: 'light', hi: 'लाइट', en: 'Lights', text: 'headlight nahi jal rahi' },
  { id: 'horn', icon: 'speaker', hi: 'हॉर्न', en: 'Horn', text: 'horn nahi baj raha' },
  { id: 'window', icon: 'window', hi: 'खिड़की', en: 'Window', text: 'window ka glass upar nahi ja raha' },
  { id: 'door', icon: 'door', hi: 'दरवाज़ा', en: 'Door', text: 'door nahi khul raha' },
];

module.exports = { ORDER_STATE, STATES, PARTS, GARAGES, SYMPTOMS, SYMPTOM_CHIPS, PART_FACTOR, LABOUR_FACTOR };
