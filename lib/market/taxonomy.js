'use strict';
/*
 * What the marketplace sells and for which vehicles.
 *  - Vehicle types: car, two-wheeler, commercial. Each has makes and models; a listing's fitment names
 *    { type, make, model, yearFrom, yearTo } or says it is universal.
 *  - Categories: two levels. Each top category has the platform commission and the usual GST rate and HSN,
 *    which a seller can change per listing (an admin must confirm any rate that differs from the category's).
 *    Rates follow the GST rate schedules as revised with effect from 22 Sep 2025 (Notification 9/2025-CT(Rate)): most motor-vehicle
 *    parts (8708), tyres (4011), batteries (8507) and lighting are 18%. Have your CA confirm the rates and HSN codes for your goods.
 */
const catalog = require('./catalog');

const VEHICLE_TYPES = [
  { id: 'car', en: 'Car', hi: 'कार' },
  { id: 'bike', en: 'Bike & scooter', hi: 'बाइक और स्कूटर' },
  { id: 'cv', en: 'Commercial vehicle', hi: 'कमर्शियल गाड़ी' },
];

const MAKES = {
  car: {
    'Maruti Suzuki': ['Alto', 'Alto K10', 'S-Presso', 'Wagon R', 'Celerio', 'Swift', 'Dzire', 'Baleno', 'Ignis', 'Ciaz', 'Ertiga', 'XL6', 'Brezza', 'Fronx', 'Grand Vitara', 'Jimny', 'Eeco', 'Omni', 'Gypsy'],
    Hyundai: ['Santro', 'Grand i10', 'Grand i10 Nios', 'i20', 'Aura', 'Xcent', 'Verna', 'Venue', 'Exter', 'Creta', 'Alcazar', 'Tucson'],
    Tata: ['Tiago', 'Tigor', 'Altroz', 'Punch', 'Nexon', 'Harrier', 'Safari', 'Indica', 'Indigo', 'Nano', 'Sumo'],
    Mahindra: ['Bolero', 'Bolero Neo', 'Scorpio', 'Scorpio-N', 'XUV300', 'XUV 3XO', 'XUV500', 'XUV700', 'Thar', 'Marazzo', 'KUV100', 'TUV300'],
    Honda: ['Amaze', 'City', 'Jazz', 'WR-V', 'Elevate', 'Brio', 'Civic'],
    Toyota: ['Innova', 'Innova Crysta', 'Innova Hycross', 'Fortuner', 'Glanza', 'Urban Cruiser Hyryder', 'Etios', 'Corolla Altis'],
    Kia: ['Sonet', 'Seltos', 'Carens', 'Carnival'],
    Renault: ['Kwid', 'Triber', 'Kiger', 'Duster'],
    Nissan: ['Magnite', 'Micra', 'Sunny', 'Terrano'],
    Volkswagen: ['Polo', 'Vento', 'Virtus', 'Taigun'],
    Skoda: ['Rapid', 'Slavia', 'Kushaq', 'Octavia'],
    MG: ['Hector', 'Astor', 'ZS EV', 'Comet EV'],
    Ford: ['Figo', 'Aspire', 'EcoSport', 'Endeavour'],
    Chevrolet: ['Beat', 'Spark', 'Cruze', 'Enjoy'],
  },
  bike: {
    Hero: ['Splendor Plus', 'HF Deluxe', 'Passion', 'Glamour', 'Super Splendor', 'Xtreme 160R', 'Xpulse 200', 'Destini 125', 'Pleasure+', 'Maestro Edge'],
    Honda: ['Activa', 'Activa 125', 'Dio', 'Shine', 'SP 125', 'Unicorn', 'Hornet 2.0', 'CB350', 'Livo'],
    Bajaj: ['Platina', 'CT 100', 'Pulsar 125', 'Pulsar 150', 'Pulsar NS200', 'Pulsar N160', 'Avenger', 'Dominar 400', 'Chetak'],
    TVS: ['Jupiter', 'Ntorq 125', 'XL100', 'Apache RTR 160', 'Apache RTR 200', 'Raider 125', 'Star City+', 'Radeon', 'Sport', 'iQube'],
    'Royal Enfield': ['Classic 350', 'Bullet 350', 'Hunter 350', 'Meteor 350', 'Himalayan', 'Interceptor 650', 'Continental GT 650'],
    Yamaha: ['FZ', 'FZ-S', 'R15', 'MT-15', 'Fascino', 'Ray ZR'],
    Suzuki: ['Access 125', 'Burgman Street', 'Gixxer', 'Avenis'],
    KTM: ['Duke 200', 'Duke 390', 'RC 200', 'RC 390'],
    Ola: ['S1', 'S1 Pro', 'S1 Air'],
    Ather: ['450X', '450S', 'Rizta'],
  },
  cv: {
    Tata: ['Ace', 'Ace Gold', 'Intra V30', 'Yodha', 'Magic', '407', 'LPT 1109', 'Signa', 'Ultra', 'Prima'],
    Mahindra: ['Bolero Pik-Up', 'Bolero Maxx', 'Supro', 'Jeeto', 'Treo', 'Furio', 'Blazo'],
    'Ashok Leyland': ['Dost', 'Bada Dost', 'Partner', 'Ecomet', 'Boss', '1616'],
    Eicher: ['Pro 2049', 'Pro 2059', 'Pro 3015', 'Pro 6028'],
    BharatBenz: ['1015R', '1215R', '1617R', '2823R'],
    Bajaj: ['RE', 'Maxima', 'Maxima Cargo'],
    Piaggio: ['Ape', 'Ape City', 'Ape Xtra', 'Porter 700'],
    Maruti: ['Super Carry', 'Eeco Cargo'],
  },
};

// commissionPct of the item price (GST included); gst and hsn are the usual values for the category
const CATEGORIES = [
  { id: 'engine', en: 'Engine parts', hi: 'इंजन पार्ट्स', commissionPct: 8, gst: 18, hsn: '8409', sub: [['filters', 'Filters', 'फ़िल्टर'], ['belts', 'Belts & hoses', 'बेल्ट और होज़'], ['gaskets', 'Gaskets & seals', 'गैस्केट'], ['ignition', 'Spark plugs & ignition', 'स्पार्क प्लग'], ['cooling', 'Cooling & radiator', 'कूलिंग'], ['fuel', 'Fuel system', 'फ्यूल सिस्टम']] },
  { id: 'brakes', en: 'Brakes', hi: 'ब्रेक', commissionPct: 8, gst: 18, hsn: '8708', sub: [['pads', 'Brake pads & shoes', 'ब्रेक पैड'], ['discs', 'Discs & drums', 'डिस्क और ड्रम'], ['brake-hydraulics', 'Cylinders & lines', 'सिलेंडर और पाइप']] },
  { id: 'suspension', en: 'Suspension & steering', hi: 'सस्पेंशन और स्टीयरिंग', commissionPct: 8, gst: 18, hsn: '8708', sub: [['shocks', 'Shock absorbers', 'शॉक एब्ज़ॉर्बर'], ['steering', 'Steering parts', 'स्टीयरिंग'], ['bushes', 'Bushes & mounts', 'बुश और माउंट'], ['bearings', 'Bearings', 'बेयरिंग']] },
  { id: 'transmission', en: 'Clutch & transmission', hi: 'क्लच और गियर', commissionPct: 8, gst: 18, hsn: '8708', sub: [['clutch', 'Clutch kits', 'क्लच किट'], ['gearbox', 'Gearbox parts', 'गियरबॉक्स'], ['chain', 'Chain & sprocket', 'चेन स्प्रॉकेट']] },
  { id: 'electrical', en: 'Electrical & lighting', hi: 'बिजली और लाइट', commissionPct: 10, gst: 18, hsn: '8512', sub: [['batteries', 'Batteries', 'बैटरी'], ['lights', 'Headlights & bulbs', 'हेडलाइट और बल्ब'], ['horns', 'Horns', 'हॉर्न'], ['starter', 'Starters & alternators', 'स्टार्टर'], ['wiring', 'Switches & wiring', 'स्विच और वायरिंग']] },
  { id: 'body', en: 'Body parts', hi: 'बॉडी पार्ट्स', commissionPct: 10, gst: 18, hsn: '8708', sub: [['bumpers', 'Bumpers & grilles', 'बम्पर'], ['mirrors', 'Mirrors', 'शीशे'], ['glass', 'Automotive glass', 'गाड़ी का कांच'], ['wipers', 'Wipers', 'वाइपर'], ['panels', 'Panels & doors', 'पैनल और दरवाज़े']] },
  { id: 'tyres', en: 'Tyres & wheels', hi: 'टायर और पहिए', commissionPct: 6, gst: 18, hsn: '4011', sub: [['tyres', 'Tyres', 'टायर'], ['tubes', 'Tubes', 'ट्यूब'], ['alloys', 'Wheels & alloys', 'व्हील']] },
  { id: 'oils', en: 'Oils & fluids', hi: 'तेल और फ़्लूइड', commissionPct: 7, gst: 18, hsn: '2710', sub: [['engine-oil', 'Engine oil', 'इंजन ऑयल'], ['coolant', 'Coolant', 'कूलेंट'], ['brake-fluid', 'Brake fluid', 'ब्रेक फ़्लूइड'], ['grease', 'Grease & lubricants', 'ग्रीस']] },
  { id: 'accessories', en: 'Accessories', hi: 'एक्सेसरीज़', commissionPct: 15, gst: 18, hsn: '8708', sub: [['seat-covers', 'Seat covers', 'सीट कवर'], ['mats', 'Floor mats', 'मैट'], ['infotainment', 'Music & screens', 'म्यूज़िक सिस्टम'], ['covers', 'Body covers', 'बॉडी कवर'], ['interior', 'Interior', 'इंटीरियर'], ['exterior', 'Exterior & styling', 'एक्सटीरियर'], ['helmets', 'Helmets & riding gear', 'हेलमेट']] },
  { id: 'care', en: 'Car & bike care', hi: 'गाड़ी की सफ़ाई', commissionPct: 12, gst: 18, hsn: '3405', sub: [['cleaning', 'Wash & polish', 'वॉश और पॉलिश'], ['tools', 'Tools & garage', 'औज़ार'], ['emergency', 'Emergency kit', 'इमरजेंसी किट'], ['electronics', 'Dashcams, chargers, tyre inflators', 'डैशकैम और चार्जर']] },
];

const GST_RATES = [0, 5, 18, 28, 40]; // the slabs from 22 Sep 2025
const catById = new Map(CATEGORIES.map((c) => [c.id, c]));
const subOwner = new Map(CATEGORIES.flatMap((c) => c.sub.map(([s]) => [s, c.id])));

const category = (id) => catById.get(id) || null;
const validSub = (cat, sub) => !sub || subOwner.get(sub) === cat;
const makesOf = (type) => Object.keys(MAKES[type] || {});
const modelsOf = (type, make) => (MAKES[type] && MAKES[type][make]) || [];
const validVehicle = (type, make, model) => !!(MAKES[type] && (!make || MAKES[type][make]) && (!model || modelsOf(type, make).includes(model)));

function meta() {
  return {
    vehicleTypes: VEHICLE_TYPES,
    makes: Object.fromEntries(Object.keys(MAKES).map((t) => [t, makesOf(t)])),
    categories: CATEGORIES.map((c) => ({ id: c.id, en: c.en, hi: c.hi, sub: c.sub.map(([id, en, hi]) => ({ id, en, hi })) })),
    gstRates: GST_RATES,
    attrs: catalog.ATTRS, partTypes: catalog.PART_TYPES, fuels: catalog.FUELS, positions: catalog.POSITIONS, hazmat: catalog.HAZMAT, bisRequired: catalog.BIS_REQUIRED,
  };
}

/** The fitment row that matches the vehicle (null if none). Unset fields on either side match anything; a listing row
 *  that names a fuel, variant or engine fits only that one when the buyer gave it too. A universal listing fits all. */
function fitRow(listing, v) {
  if (!v || !v.type || listing.universal) return listing.universal ? { universal: true } : null;
  const same = (a, b) => !a || !b || String(a).toLowerCase() === String(b).toLowerCase();
  return (listing.fitment || []).find((f) => f.type === v.type && same(f.make, v.make) && same(f.model, v.model)
    && (!v.year || ((!f.yearFrom || v.year >= f.yearFrom) && (!f.yearTo || v.year <= f.yearTo)))
    && same(f.fuel, v.fuel) && same(f.variant, v.variant) && same(f.engine, v.engine)) || null;
}
const fits = (listing, v) => (!v || !v.type ? true : !!fitRow(listing, v));

module.exports = { VEHICLE_TYPES, MAKES, CATEGORIES, GST_RATES, category, validSub, makesOf, modelsOf, validVehicle, meta, fits, fitRow };
