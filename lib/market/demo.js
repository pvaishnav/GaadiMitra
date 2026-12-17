'use strict';
/*
 * Demo marketplace (DEMO_MODE=1 only): the demo warehouse and Sharma Auto Parts become approved sellers with
 * listings for cars, bikes and commercial vehicles, so the market has something to browse on a pitch.
 */
const now = () => new Date().toISOString();
const f = (type, make, model, yearFrom, yearTo) => ({ type, make: make || null, model: model || null, yearFrom: yearFrom || null, yearTo: yearTo || null });

const ITEMS = [
  ['warehouse', { title: 'Clutch plate and pressure plate kit, Tata Ace', brand: 'Valeo', partNo: 'VAL-ACE-CK', oemNumbers: ['278525200103'], attrs: { diameterMm: 180, kit: 'plate+pressure' }, category: 'transmission', sub: 'clutch', price: 2450, mrp: 3100, gstRate: 18, hsn: '8708', stock: 14, weightKg: 3.2, fitment: [f('cv', 'Tata', 'Ace', 2005), f('cv', 'Tata', 'Ace Gold', 2017)] }],
  ['warehouse', { title: 'Front brake pads, Maruti Swift / Dzire', brand: 'Bosch', partNo: 'F002H23', oemNumbers: ['55810M68K00', '55810-77R00'], crossRefs: [{ brand: 'TVS Girling', partNo: 'TG-1180' }], attrs: { axle: 'front', material: 'ceramic' }, positions: ['front'], category: 'brakes', sub: 'pads', price: 1180, mrp: 1520, gstRate: 18, hsn: '8708', stock: 40, weightKg: 1.1, fitment: [f('car', 'Maruti Suzuki', 'Swift', 2011), f('car', 'Maruti Suzuki', 'Dzire', 2012)] }],
  ['warehouse', { title: 'Engine oil 10W-30 synthetic blend, 3.5 L', brand: 'Castrol', partNo: 'MAG-10W30', attrs: { viscosity: '10W-30', base: 'semi-synthetic', spec: 'API SN', volumeL: 3.5 }, category: 'oils', sub: 'engine-oil', price: 1599, mrp: 1890, gstRate: 18, hsn: '2710', stock: 60, weightKg: 3.6, universal: true }],
  ['warehouse', { title: 'Oil filter, Hyundai i10 / i20 / Venue petrol', brand: 'Purolator', partNo: 'PUR-OF-HY1', oemNumbers: ['26300-35505'], attrs: { filterType: 'oil' }, category: 'engine', sub: 'filters', price: 245, mrp: 320, gstRate: 18, hsn: '8421', stock: 120, weightKg: 0.3, fitment: [f('car', 'Hyundai', 'Grand i10'), f('car', 'Hyundai', 'i20'), f('car', 'Hyundai', 'Venue')] }],
  ['warehouse', { title: 'Car battery 35 Ah with 55-month warranty', brand: 'Amaron', partNo: 'AAM-FL-555', attrs: { capacityAh: 35, voltage: '12', chemistry: 'smf', terminal: 'left-positive' }, category: 'electrical', sub: 'batteries', price: 4199, mrp: 5299, gstRate: 18, hsn: '8507', stock: 9, weightKg: 10, warrantyMonths: 55, returnable: false, fitment: [f('car', 'Maruti Suzuki', 'Alto'), f('car', 'Maruti Suzuki', 'Wagon R'), f('car', 'Maruti Suzuki', 'Celerio')] }],
  ['warehouse', { title: 'Shock absorber rear pair, Mahindra Bolero Pik-Up', brand: 'Gabriel', partNo: 'GAB-BPU-R', attrs: { axle: 'rear', kind: 'gas' }, positions: ['rear'], category: 'suspension', sub: 'shocks', price: 2899, mrp: 3600, gstRate: 18, hsn: '8708', stock: 6, weightKg: 4.5, fitment: [f('cv', 'Mahindra', 'Bolero Pik-Up', 2008)] }],
  ['warehouse', { title: 'Tubeless tyre 155/80 R13', brand: 'MRF', partNo: 'ZVTV-155', attrs: { width: 155, aspect: 80, rim: 13, construction: 'radial', tube: 'tubeless', loadIndex: 79, speed: 'T' }, category: 'tyres', sub: 'tyres', price: 3650, mrp: 4300, gstRate: 18, hsn: '4011', stock: 20, weightKg: 7, fitment: [f('car', 'Maruti Suzuki', 'Alto'), f('car', 'Maruti Suzuki', 'S-Presso'), f('car', 'Renault', 'Kwid')] }],
  ['warehouse', { title: 'Chain sprocket kit, Hero Splendor Plus', brand: 'Rolon', partNo: 'ROL-SPL-KIT', attrs: { pitch: '428', links: 116 }, category: 'transmission', sub: 'chain', price: 899, mrp: 1150, gstRate: 18, hsn: '8714', stock: 35, weightKg: 1.4, fitment: [f('bike', 'Hero', 'Splendor Plus'), f('bike', 'Hero', 'HF Deluxe')] }],
  ['shop', { title: 'PU leather seat covers, full set, black and red', brand: 'Elegant', category: 'accessories', sub: 'seat-covers', price: 3540, mrp: 4999, gstRate: 18, hsn: '9401', stock: 8, weightKg: 2.8, fitment: [f('car', 'Maruti Suzuki', 'Swift'), f('car', 'Hyundai', 'Grand i10 Nios'), f('car', 'Tata', 'Nexon')] }],
  ['shop', { title: '7D floor mats, custom fit, beige', brand: 'Autofurnish', category: 'accessories', sub: 'mats', price: 2199, mrp: 3499, gstRate: 18, hsn: '5705', stock: 12, weightKg: 3, fitment: [f('car', 'Hyundai', 'Creta', 2020), f('car', 'Kia', 'Seltos', 2019)] }],
  ['shop', { title: 'Dash camera, 1080p front, night vision, 64 GB', brand: 'Qubo', category: 'care', sub: 'electronics', price: 2990, mrp: 4990, gstRate: 18, hsn: '8525', stock: 15, weightKg: 0.4, universal: true, warrantyMonths: 12 }],
  ['shop', { title: 'Digital tyre inflator, 12 V, auto cut-off', brand: 'Michelin', category: 'care', sub: 'electronics', price: 2499, mrp: 3500, gstRate: 18, hsn: '8414', stock: 10, weightKg: 1.2, universal: true, warrantyMonths: 12 }],
  ['shop', { title: 'ISI full-face helmet, matte black, M', brand: 'Steelbird', attrs: { size: 'M', style: 'full-face' }, category: 'accessories', sub: 'helmets', price: 1399, mrp: 1799, gstRate: 18, hsn: '6506', stock: 25, weightKg: 1.3, fitment: [f('bike')] }],
  ['shop', { title: 'LED headlight bulb H4, 6000 K, pair', brand: 'Philips', partNo: 'PH-H4-LED', attrs: { bulb: 'H4', tech: 'led', watts: 30 }, category: 'electrical', sub: 'lights', price: 2350, mrp: 2990, gstRate: 18, hsn: '8539', stock: 18, weightKg: 0.3, fitment: [f('car', 'Maruti Suzuki', 'Swift'), f('car', 'Mahindra', 'Bolero'), f('bike', 'Royal Enfield', 'Classic 350')] }],
  ['shop', { title: 'Car wash and wax shampoo, 1 L', brand: '3M', category: 'care', sub: 'cleaning', price: 449, mrp: 550, gstRate: 18, hsn: '3405', stock: 50, weightKg: 1.1, universal: true }],
  ['shop', { title: 'Air horn, twin tone, 12 V, commercial', brand: 'Roots', category: 'electrical', sub: 'horns', price: 1250, mrp: 1500, gstRate: 18, hsn: '8512', stock: 22, weightKg: 0.9, fitment: [f('cv')] }],
];

async function seedMarket(store, ids) {
  if (await store.get('sellers', ids.warehouse)) return;
  const pick = { warehouse: { name: 'Gaadi Mitra Warehouse', business: 'Gaadi Mitra Traders Pvt Ltd', gstin: '22AAACG1234A1Z5', pin: '492001', line1: 'Transport Nagar' },
    shop: { name: 'Sharma Auto Parts', business: 'Sharma Auto Parts', gstin: '22ABCPS1234B1Z2', pin: '492004', line1: 'Pandri Market' } };
  for (const [k, p] of Object.entries(pick)) {
    await store.add('sellers', { id: ids[k], userId: ids[k], business: p.business, displayName: p.name, gstin: p.gstin, pan: p.gstin.slice(2, 12), state: '22',
      pickup: { name: p.name, phone: '9300000001', line1: p.line1, line2: '', city: 'Raipur', state: 'Chhattisgarh', pin: p.pin }, upi: 'seller@okicici', bank: null,
      freeShipAbove: k === 'warehouse' ? 999 : null, returnDays: 7, acceptedTerms: true, entityType: k === 'warehouse' ? 'company' : 'individual', status: 'approved', payoutTo: { upi: 'seller@okicici' }, rev: 1, pickupNickname: 'GM-demo-' + k, rating: null, createdAt: now() });
  }
  for (const [k, l] of ITEMS) {
    const id = await store.nextId('LS');
    const sub = l.sub;
    const compliance = { manufacturer: { name: l.brand + ' (India) Pvt Ltd', address: 'Demo address, India' }, packer: null, importer: null, netQty: sub === 'engine-oil' ? '3.5 L' : '1 N', mfgDate: '2026-08',
      consumerCare: '1800-000-0000', bisLicence: ['tyres', 'helmets'].includes(sub) ? 'CM/L-1234567' : null, hazmat: sub === 'batteries' ? 'battery-lead-acid' : 'none', brandAuth: false, brandAuthDoc: null };
    await store.add('listings', { id, sellerId: ids[k], partNo: '', sku: '', description: '', highlights: [], specs: {}, condition: 'new', dims: { l: 30, b: 20, h: 12 }, universal: false, fitment: [], images: [], warrantyMonths: 0, returnable: true,
      oemNumbers: [], crossRefs: [], partType: 'aftermarket', positions: [], attrs: {}, compliance, conditionNote: '',
      ...l, status: 'live', sold: Math.round(Math.random() * 40), rating: null, createdAt: now() });
  }
}

module.exports = { seedMarket };
