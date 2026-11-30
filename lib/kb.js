'use strict';
/*
 * Static knowledge for the prototype. Everything here is MOCK DATA meant to
 * show the flow: prices are illustrative, garages are made up, and the
 * diagnosis rules are a small hand-written starter set, not a mechanic.
 */

// Parts orders can only be delivered from the Raipur warehouse for now.
const ORDER_STATE = 'Chhattisgarh';

const STATES = ['Chhattisgarh', 'Madhya Pradesh', 'Odisha', 'Jharkhand', 'Uttar Pradesh', 'Bihar', 'Other'];

// aliases are in the normalised vocabulary produced by public/shared/lang.js
const PARTS = [
  { id: 'clutch_plate', emoji: '⚙️', hi: 'क्लच प्लेट', en: 'Clutch plate', price: 1850, aliases: ['clutch plate', 'clutch'] },
  { id: 'clutch_bearing', emoji: '🔘', hi: 'क्लच बेयरिंग', en: 'Clutch release bearing', price: 650, aliases: ['clutch bearing', 'release bearing', 'clutch release bearing', 'clutch'] },
  { id: 'brake_pad', emoji: '🛑', hi: 'ब्रेक पैड / लाइनर', en: 'Brake pad / liner', price: 950, aliases: ['brake pad', 'brake liner', 'brake shoe', 'liner', 'brake'] },
  { id: 'brake_fluid', emoji: '💧', hi: 'ब्रेक ऑयल', en: 'Brake fluid', price: 260, aliases: ['brake fluid', 'brake oil', 'brake'] },
  { id: 'engine_oil', emoji: '🛢️', hi: 'इंजन ऑयल (15W40)', en: 'Engine oil 15W40', price: 1700, aliases: ['engine oil', '15w40', 'oil'] },
  { id: 'oil_filter', emoji: '🔩', hi: 'ऑयल फिल्टर', en: 'Oil filter', price: 260, aliases: ['oil filter', 'oil'] },
  { id: 'air_filter', emoji: '🌬️', hi: 'एयर फिल्टर', en: 'Air filter', price: 420, aliases: ['air filter'] },
  { id: 'fuel_filter', emoji: '⛽', hi: 'फ्यूल फिल्टर', en: 'Fuel filter', price: 380, aliases: ['fuel filter', 'diesel filter'] },
  { id: 'battery', emoji: '🔋', hi: 'बैटरी 12V', en: 'Battery 12V', price: 5200, aliases: ['battery'] },
  { id: 'starter_motor', emoji: '🔌', hi: 'सेल्फ मोटर', en: 'Starter motor', price: 4800, aliases: ['starter motor', 'self motor', 'starter', 'self'] },
  { id: 'radiator_hose', emoji: '🧯', hi: 'रेडिएटर पाइप', en: 'Radiator hose', price: 520, aliases: ['radiator hose', 'hose pipe', 'hose'] },
  { id: 'coolant', emoji: '🧊', hi: 'कूलेंट', en: 'Coolant 5L', price: 650, aliases: ['coolant', 'radiator coolant', 'antifreeze'] },
  { id: 'water_pump', emoji: '🚰', hi: 'वाटर पंप', en: 'Water pump', price: 2600, aliases: ['water pump'] },
  { id: 'thermostat', emoji: '🌡️', hi: 'थर्मोस्टैट', en: 'Thermostat', price: 340, aliases: ['thermostat'] },
  { id: 'silencer', emoji: '🔇', hi: 'साइलेंसर', en: 'Silencer', price: 3200, aliases: ['silencer', 'exhaust'] },
  { id: 'shock_absorber', emoji: '🪛', hi: 'शॉक एब्ज़ॉर्बर', en: 'Shock absorber', price: 2100, aliases: ['shock absorber', 'shocker', 'shock'] },
  { id: 'leaf_spring', emoji: '〰️', hi: 'कमानी पत्ता', en: 'Leaf spring', price: 3900, aliases: ['leaf spring', 'patta', 'spring'] },
  { id: 'wheel_bearing', emoji: '⭕', hi: 'व्हील बेयरिंग', en: 'Wheel bearing', price: 780, aliases: ['wheel bearing', 'bearing'] },
  { id: 'tyre', emoji: '🛞', hi: 'टायर', en: 'Tyre', price: 6900, aliases: ['tyre'] },
];

const GARAGES = [
  { name: 'Sharma Motors', area: 'Urla Industrial Area, Raipur', rating: 4.5 },
  { name: 'Satnami Auto Works', area: 'Bhanpuri, Raipur', rating: 4.2 },
  { name: 'Transport Nagar Truck Care', area: 'Transport Nagar, Raipur', rating: 4.4 },
];

/*
 * Symptoms. keywords are [word, weight]. `danger` keywords mean "stop now".
 * Causes carry a tag ('hot' / 'always') so the follow-up answer can reorder them.
 */
const SYMPTOMS = [
  {
    id: 'fire', hi: 'आग या जलने की गंध', en: 'Fire or burning smell', alwaysDanger: true,
    keywords: [['aag', 3], ['fire', 3], ['jal rahi', 3], ['jalne', 2], ['burning', 2]],
    causes: [
      { hi: 'बिजली के तार में शॉर्ट सर्किट', en: 'Electrical short circuit' },
      { hi: 'डीज़ल या तेल का रिसाव', en: 'Fuel or oil leak' },
    ],
    cost: null, parts: ['battery'],
  },
  {
    id: 'smoke', hi: 'इंजन से धुआं', en: 'Smoke from engine', alwaysDanger: true,
    keywords: [['dhuan', 3], ['smoke', 3]],
    causes: [
      { hi: 'इंजन ऑयल जल रहा है (पिस्टन रिंग घिसी)', en: 'Burning engine oil (worn piston rings)' },
      { hi: 'कूलेंट सिलेंडर में जा रहा है (हेड गैसकेट)', en: 'Coolant leaking into cylinder (head gasket)' },
      { hi: 'एयर फिल्टर या इंजेक्टर की दिक्कत (काला धुआं)', en: 'Choked air filter or injector (black smoke)' },
    ],
    cost: [1500, 18000], parts: ['air_filter', 'engine_oil'],
  },
  {
    id: 'brake', hi: 'ब्रेक की दिक्कत', en: 'Brake problem', light: 'amber',
    keywords: [['brake', 3], ['pedal', 1], ['liner', 1]],
    danger: ['brake fail', 'brake nahi', 'brake kaam', 'pedal nahi', 'pedal floor'],
    causes: [
      { hi: 'ब्रेक पैड या लाइनर घिस गया', en: 'Worn brake pads or liners' },
      { hi: 'ब्रेक ऑयल कम है या लीक हो रहा है', en: 'Low brake fluid or a leak' },
      { hi: 'ब्रेक लाइन में हवा', en: 'Air in the brake line' },
    ],
    cost: [800, 4500], parts: ['brake_pad', 'brake_fluid'],
  },
  {
    id: 'clutch', hi: 'क्लच की दिक्कत', en: 'Clutch problem', light: 'amber',
    keywords: [['clutch', 3], ['gear nahi', 2], ['gear', 1], ['slip', 2], ['pickup kam', 1]],
    causes: [
      { hi: 'क्लच प्लेट घिस गई', en: 'Worn clutch plate', tag: 'always' },
      { hi: 'प्रेशर प्लेट कमज़ोर', en: 'Weak pressure plate' },
      { hi: 'क्लच बेयरिंग खराब', en: 'Faulty release bearing', tag: 'always' },
    ],
    cost: [2000, 9500], parts: ['clutch_plate', 'clutch_bearing'],
  },
  {
    id: 'overheat', hi: 'इंजन गरम हो रहा है', en: 'Engine overheating', light: 'amber', askWhen: false,
    keywords: [['garam', 2], ['overheat', 3], ['heat', 2], ['temperature', 2], ['temp', 1], ['ubal', 2], ['steam', 2], ['paani', 1], ['radiator', 2], ['coolant', 1]],
    danger: ['steam', 'ubal', 'bhaap'],
    causes: [
      { hi: 'कूलेंट कम है या रिस रहा है', en: 'Low coolant or a leak', tag: 'hot' },
      { hi: 'रेडिएटर या पाइप जाम', en: 'Blocked radiator or hose', tag: 'hot' },
      { hi: 'थर्मोस्टैट या वाटर पंप खराब', en: 'Failed thermostat or water pump' },
    ],
    cost: [500, 5000], parts: ['coolant', 'radiator_hose', 'water_pump', 'thermostat'],
  },
  {
    id: 'knock', hi: 'इंजन से खट-खट की आवाज़', en: 'Knocking noise from engine', light: 'amber', askWhen: true,
    keywords: [['khat', 3], ['knock', 3], ['tak-tak', 2], ['tak tak', 2], ['tapping', 2], ['tappet', 3], ['thak-thak', 2], ['engine', 0.5], ['awaaz', 0.5]],
    causes: [
      { hi: 'इंजन ऑयल कम या पुराना', en: 'Low or old engine oil', tag: 'hot' },
      { hi: 'टैपेट / वाल्व का गैप बिगड़ा', en: 'Tappet or valve clearance off', tag: 'hot' },
      { hi: 'इंजन बेयरिंग घिस गई', en: 'Worn engine bearings', tag: 'always' },
    ],
    cost: [1500, 7500], parts: ['engine_oil', 'oil_filter'],
  },
  {
    id: 'start', hi: 'गाड़ी स्टार्ट नहीं हो रही', en: 'Vehicle will not start', light: 'amber',
    keywords: [['start nahi', 3], ['chalu nahi', 3], ['start', 2], ['self', 2], ['battery', 2], ['dhakka', 2], ['click', 1]],
    causes: [
      { hi: 'बैटरी कमज़ोर', en: 'Weak battery' },
      { hi: 'सेल्फ मोटर खराब', en: 'Starter motor fault' },
      { hi: 'फ्यूल फिल्टर जाम या डीज़ल लाइन में हवा', en: 'Blocked fuel filter or air in the diesel line' },
    ],
    cost: [800, 5500], parts: ['battery', 'starter_motor', 'fuel_filter'],
  },
  {
    id: 'vibration', hi: 'गाड़ी हिल रही है', en: 'Vibration / shaking', light: 'amber',
    keywords: [['hil', 2], ['vibration', 3], ['kaanp', 2], ['balancing', 2], ['pull', 1], ['tyre', 1]],
    causes: [
      { hi: 'व्हील बैलेंसिंग या अलाइनमेंट', en: 'Wheel balancing or alignment' },
      { hi: 'व्हील बेयरिंग घिसी', en: 'Worn wheel bearing' },
      { hi: 'टायर असमान घिसा', en: 'Uneven tyre wear' },
    ],
    cost: [300, 3000], parts: ['wheel_bearing', 'tyre'],
  },
  {
    id: 'suspension', hi: 'झटके / सस्पेंशन', en: 'Jerks / suspension', light: 'amber',
    keywords: [['jhatka', 3], ['khadkhad', 2], ['spring', 2], ['shock', 2], ['patta', 2]],
    causes: [
      { hi: 'शॉक एब्ज़ॉर्बर खराब', en: 'Worn shock absorber' },
      { hi: 'कमानी का पत्ता टूटा', en: 'Broken leaf spring' },
      { hi: 'बुश घिसे हुए', en: 'Worn bushes' },
    ],
    cost: [1200, 6500], parts: ['shock_absorber', 'leaf_spring'],
  },
  {
    id: 'exhaust', hi: 'साइलेंसर से तेज़ आवाज़', en: 'Loud exhaust', light: 'green',
    keywords: [['silencer', 3], ['phat', 2], ['dhamaka', 2], ['exhaust', 2]],
    causes: [
      { hi: 'साइलेंसर में छेद या लीक', en: 'Hole or leak in the silencer' },
      { hi: 'एग्जॉस्ट पाइप का जोड़ ढीला', en: 'Loose exhaust joint' },
    ],
    cost: [600, 3500], parts: ['silencer'],
  },
  {
    id: 'mileage', hi: 'माइलेज कम हो गया', en: 'Poor mileage', light: 'green',
    keywords: [['mileage', 3], ['average', 3], ['diesel zyada', 3], ['kam chal', 1]],
    causes: [
      { hi: 'एयर फिल्टर जाम', en: 'Choked air filter' },
      { hi: 'इंजेक्टर गंदे', en: 'Dirty injectors' },
      { hi: 'टायर में हवा कम', en: 'Low tyre pressure' },
    ],
    cost: [300, 3500], parts: ['air_filter', 'fuel_filter'],
  },
];

// Picture buttons shown after two failed attempts (noisy place, unclear speech).
const SYMPTOM_CHIPS = [
  { id: 'knock', emoji: '🔧', hi: 'इंजन आवाज़', en: 'Engine noise', text: 'engine se khat khat awaaz' },
  { id: 'brake', emoji: '🛑', hi: 'ब्रेक', en: 'Brake', text: 'brake ki dikkat' },
  { id: 'clutch', emoji: '⚙️', hi: 'क्लच', en: 'Clutch', text: 'clutch slip ho raha hai' },
  { id: 'overheat', emoji: '🌡️', hi: 'गरम हो रहा', en: 'Overheating', text: 'engine garam ho raha hai' },
  { id: 'smoke', emoji: '💨', hi: 'धुआं', en: 'Smoke', text: 'engine se dhuan' },
  { id: 'start', emoji: '🔋', hi: 'स्टार्ट नहीं', en: "Won't start", text: 'gaadi start nahi ho rahi' },
  { id: 'vibration', emoji: '🛞', hi: 'हिल रही', en: 'Shaking', text: 'gaadi hil rahi hai' },
  { id: 'suspension', emoji: '〰️', hi: 'झटके', en: 'Jerks', text: 'gaadi mein jhatka lagta hai' },
];

module.exports = { ORDER_STATE, STATES, PARTS, GARAGES, SYMPTOMS, SYMPTOM_CHIPS };
