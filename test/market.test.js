'use strict';
// Marketplace: sellers, moderation, search by vehicle, multi-seller checkout, payments, shipping, returns, reviews, payouts.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const os = require('os');
const path = require('path');

const refunds = []; const rzRefundLists = {}; let rzOrders = 0; let failOrders = 0; let refundStatus = 'processed'; const rzPayments = {}; const captures = [];
const fakeRzp = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    if (failOrders > 0 && req.url === '/v1/orders') { failOrders--; res.writeHead(500); return res.end('{}'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    const m = req.url.match(/^\/v1\/payments\/([^/]+)\/refund$/);
    if (m) { const o = JSON.parse(b); refunds.push({ payment: m[1], amount: o.amount }); return res.end(JSON.stringify({ id: 'rfnd_' + refunds.length, status: refundStatus })); }
    const cap = req.url.match(/^\/v1\/payments\/([^/]+)\/capture$/);
    if (cap) { captures.push(cap[1]); rzPayments[cap[1]].status = 'captured'; return res.end(JSON.stringify(rzPayments[cap[1]])); }
    const list = req.url.match(/^\/v1\/payments\/([^/]+)\/refunds\?/);
    if (list) return res.end(JSON.stringify({ items: rzRefundLists[list[1]] || [] }));
    const get = req.url.match(/^\/v1\/payments\/([^/]+)$/);
    if (get) return res.end(JSON.stringify(rzPayments[get[1]] || {}));
    rzOrders++; const o = JSON.parse(b); res.end(JSON.stringify({ id: 'order_mk' + rzOrders, amount: o.amount, currency: 'INR', status: 'created' }));
  });
});
process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-market-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
Object.assign(process.env, {
  ADMIN_PHONES: '9000000001', ACCOUNTANT_PHONES: '9000000002', RAZORPAY_KEY_ID: 'rzp_test_key', RAZORPAY_KEY_SECRET: 'rzp_test_secret', RAZORPAY_WEBHOOK_SECRET: 'whsec',
  NO_SWEEPER: '1', OTP_IP_LIMIT: '300', SHIPPING_PROVIDER: 'sandbox', SHIPROCKET_WEBHOOK_TOKEN: 'shiptok', MARKET_SEARCH_CACHE_MS: '0', MARKET_SWEEP_MS: '0', API_PER_MIN: '5000', MARKET_UNREGISTERED_SELLERS: '1', MARKET_COD_MAX_RS: '5000',
});
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => { await new Promise((r) => fakeRzp.listen(0, '127.0.0.1', r)); process.env.RAZORPAY_API_BASE = 'http://127.0.0.1:' + fakeRzp.address().port; await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.close(); fakeRzp.close(); });

const call = (cookie) => async (p, body, headers) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(headers || {}) }, body: body ? JSON.stringify(body) : undefined });
  const buf = Buffer.from(await r.arrayBuffer()); const t = buf.toString('utf8'); let data; try { data = JSON.parse(t); } catch (e) { data = t; }
  return { status: r.status, data, type: r.headers.get('content-type'), headers: r.headers, buf };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 7)]).toString('base64');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest('hex');

let admin, acct, sA, sB, buyer, other;
const pickupRaipur = { name: 'Auto Spares Raipur', phone: '9844411111', line1: 'Transport Nagar', city: 'Raipur', state: 'Chhattisgarh', pin: '492001' };
const pickupPune = { name: 'Pune Accessories', phone: '9844422222', line1: 'Bhosari MIDC', city: 'Pune', state: 'Maharashtra', pin: '411026' };
const profile = (pickup, gstin, extra) => ({ business: pickup.name + ' Pvt Ltd', displayName: pickup.name, gstin, pickup, upi: 'seller@okhdfc', acceptTerms: true, entityType: 'company', ...(gstin ? {} : { enrolmentId: 'EN22ABCPK1234L' }), ...extra });
const compliance = { unitPrice: null, manufacturer: { name: 'Bosch Ltd', address: 'Hosur Road, Bengaluru 560030' }, netQty: '1 set (4 pads)', mfgDate: '2026-09', consumerCare: '1800-123-4567, care@example.in' };
const pads = { origin: 'India', compliance, attrs: { axle: 'front', material: 'ceramic' }, oemNumbers: ['55810M68K00'], crossRefs: [{ brand: 'TVS Girling', partNo: 'TG-1180' }], title: 'Front brake pads set for Swift', brand: 'Bosch', partNo: 'BP-SW-01', category: 'brakes', sub: 'pads', price: 1180, mrp: 1500, stock: 5, weightKg: 1.2, fitment: [{ type: 'car', make: 'Maruti Suzuki', model: 'Swift', yearFrom: 2011, yearTo: 2024 }], description: 'Ceramic pads' };
const covers = { origin: 'India', compliance: { ...compliance, netQty: '1 set' }, title: 'Universal PU seat covers, black', brand: 'Elegant', category: 'accessories', sub: 'seat-covers', price: 3540, mrp: 4999, stock: 2, universal: true, gstRate: 18 };
const helmet = { origin: 'India', compliance: { ...compliance, netQty: '1 N', bisLicence: 'CM/L-1234567' }, attrs: { size: 'M', style: 'full-face' }, title: 'ISI full-face helmet, matte black', brand: 'Steelbird', category: 'accessories', sub: 'helmets', price: 1499, stock: 10, fitment: [{ type: 'bike' }] };
let L = {};

test('sellers: apply, KYC gates approval, validation', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner'); acct = await signIn('9000000002', 'customer', 'Accounts');
  sA = await signIn('9844411111', 'shop', 'Raipur Spares'); sB = await signIn('9844422222', 'shop', 'Pune Accessories');
  buyer = await signIn('9811100701', 'customer', 'Asha Buyer'); other = await signIn('9811100702', 'customer', 'Other');
  assert.strictEqual((await sA.api('/api/market/seller/listings')).data.error, 'not_a_seller');
  assert.strictEqual((await sA.api('/api/market/seller/profile', profile(pickupRaipur, '27AAAAA0000A1Z5'))).data.error, 'gstin_state_mismatch');
  assert.strictEqual((await sA.api('/api/market/seller/profile', profile(pickupRaipur, '', { pan: '' }))).data.error, 'gstin_or_pan_required');
  assert.strictEqual((await sA.api('/api/market/seller/profile', { ...profile(pickupRaipur, '22AAAAA0000A1Z5'), acceptTerms: false })).data.error, 'accept_terms');
  assert.strictEqual((await sA.api('/api/market/seller/profile', profile(pickupRaipur, '22AAAAA0000A1Z5', { pan: 'ZZZZZ9999Z' }))).data.error, 'pan_gstin_mismatch');
  const a = await sA.api('/api/market/seller/profile', profile(pickupRaipur, '22AAAAA0000A1Z5', { freeShipAbove: 5000 }));
  assert.strictEqual(a.status, 200); assert.strictEqual(a.data.seller.status, 'pending'); assert.strictEqual(a.data.seller.state, '22');
  await sB.api('/api/market/seller/profile', profile(pickupPune, '27ABCDE1234F1Z5', { pan: 'ABCDE1234F', upi: '', bank: { name: 'Pune Acc', account: '123456789012', ifsc: 'HDFC0001234' } }));
  assert.strictEqual((await sB.api('/api/market/seller/profile')).data.seller.bank.account, 'XXXX9012', 'bank number is masked to the seller');
  assert.strictEqual((await buyer.api('/api/market/admin/sellers')).status, 403);
  assert.strictEqual((await admin.api('/api/market/admin/sellers/' + sA.user.id, { action: 'approve' })).data.error, 'kyc_not_verified');
  for (const s of [sA, sB]) {
    await s.api('/api/kyc', { idType: 'aadhaar', idLast4: '4321', legalName: s.user.name, businessName: s.user.name, address: 'Somewhere road', city: 'City', front: PNG });
    await admin.api('/api/admin/kyc/' + s.user.id, { action: 'verify' });
    assert.strictEqual((await admin.api('/api/market/admin/sellers/' + s.user.id, { action: 'approve' })).data.seller.status, 'approved');
  }
});

test('listings: validation, images, moderation, edits go back to review', async () => {
  assert.strictEqual((await sA.api('/api/market/seller/listings', { ...pads, price: 1600 })).data.error, 'price_above_mrp');
  assert.strictEqual((await sA.api('/api/market/seller/listings', { ...pads, fitment: [] })).data.error, 'fitment_required');
  assert.strictEqual((await sA.api('/api/market/seller/listings', { ...pads, fitment: [{ type: 'car', make: 'Maruti Suzuki', model: 'Nonexistent' }] })).data.error, 'bad_fitment');
  assert.strictEqual((await sA.api('/api/market/seller/media', { dataUrl: 'data:image/jpeg;base64,' + PNG.split(',')[1] })).data.error, 'bad_image', 'label must match bytes');
  const img = (await sA.api('/api/market/seller/media', { dataUrl: PNG })).data;
  covers.images = helmet.images = pads.images = [img.id]; // review needs a photo
  const got = await call()(img.url);
  assert.strictEqual(got.type, 'image/png'); assert.match(got.headers.get('cache-control'), /immutable/);
  const bare = await sA.api('/api/market/seller/listings', { ...pads, compliance: {}, attrs: {} });
  assert.strictEqual(bare.data.error, 'listing_incomplete');
  assert.ok(['attr:axle', 'compliance:manufacturer', 'compliance:netQty', 'compliance:mfgDate', 'compliance:consumerCare'].every((m) => bare.data.missing.includes(m)), JSON.stringify(bare.data.missing));
  assert.ok((await sA.api('/api/market/seller/listings', { ...helmet, compliance: { ...helmet.compliance, bisLicence: '' } })).data.missing.includes('compliance:bisLicence'), 'helmets need a BIS licence');
  assert.ok((await sA.api('/api/market/seller/listings', { ...pads, partType: 'genuine' })).data.missing.includes('compliance:brandAuth'), 'a genuine-part claim needs the brand authorisation');
  const p = await sA.api('/api/market/seller/listings', { ...pads, images: [img.id] });
  assert.strictEqual(p.status, 201); assert.strictEqual(p.data.listing.status, 'pending');
  L.pads = p.data.listing.id;
  assert.strictEqual((await call()('/api/market/listings/' + L.pads)).status, 404, 'not public before review');
  assert.strictEqual((await sB.api('/api/market/seller/listings', covers)).data.error, 'bad_image', 'another seller\'s photo cannot be used');
  const imgB = (await sB.api('/api/market/seller/media', { dataUrl: PNG })).data;
  covers.images = helmet.images = [imgB.id];
  L.covers = (await sB.api('/api/market/seller/listings', covers)).data.listing.id;
  L.helmet = (await sB.api('/api/market/seller/listings', helmet)).data.listing.id;
  const queue = (await admin.api('/api/market/admin/listings')).data.items;
  assert.strictEqual(queue.length, 3);
  assert.strictEqual((await admin.api('/api/market/admin/listings/' + L.helmet, { action: 'reject' })).data.error, 'reason_required');
  for (const id of Object.values(L)) assert.strictEqual((await admin.api('/api/market/admin/listings/' + id, { action: 'approve' })).data.listing.status, 'live');
  const pub = (await call()('/api/market/listings/' + L.pads)).data;
  assert.strictEqual(pub.listing.price, 1180); assert.strictEqual(pub.listing.off, 21); assert.strictEqual(pub.seller.displayName, 'Auto Spares Raipur');
  assert.strictEqual(pub.listing.sku, undefined, 'seller-only fields are hidden');
  // price/stock edit stays live; a content edit goes back to review
  assert.strictEqual((await sB.api('/api/market/seller/listings/' + L.helmet, { price: 1399, stock: 10 })).data.listing.status, 'live');
  const ed = (await sB.api('/api/market/seller/listings/' + L.helmet, { title: 'ISI full-face helmet, gloss red' })).data;
  assert.strictEqual(ed.listing.status, 'pending', JSON.stringify(ed)); assert.strictEqual(ed.review, true, JSON.stringify(ed));
  await admin.api('/api/market/admin/listings/' + L.helmet, { action: 'approve' });
  assert.strictEqual((await sA.api('/api/market/seller/listings/' + L.helmet, { stock: 1 })).status, 404, 'cannot edit another seller\'s listing');
});

test('search: words, vehicle fitment, filters, sort, facets', async () => {
  const s = async (q) => (await call()('/api/market/search?' + q)).data;
  assert.deepStrictEqual((await s('q=brake pads')).items.map((x) => x.id), [L.pads]);
  assert.strictEqual((await s('q=bp-sw-01')).items[0].id, L.pads, 'part number');
  const swift = (await s('vtype=car&make=Maruti+Suzuki&model=Swift&year=2018')).items.map((x) => x.id).sort();
  assert.deepStrictEqual(swift, [L.pads, L.covers].sort(), 'fits Swift 2018 plus universal');
  assert.ok(!(await s('vtype=car&make=Maruti+Suzuki&model=Swift&year=2008')).items.some((x) => x.id === L.pads), 'outside the years');
  assert.ok((await s('vtype=bike')).items.some((x) => x.id === L.helmet));
  assert.ok(!(await s('vtype=bike')).items.some((x) => x.id === L.pads));
  assert.deepStrictEqual((await s('sort=price_asc')).items.map((x) => x.price), [1180, 1399, 3540]);
  assert.deepStrictEqual((await s('max=2000')).items.length, 2);
  const f = await s('cat=accessories');
  assert.deepStrictEqual(f.facets.brands.map((b) => b.id).sort(), ['Elegant', 'Steelbird']);
  assert.strictEqual((await s('seller=' + sB.user.id)).total, 2);
  assert.strictEqual((await call()('/api/market/sellers/' + sB.user.id)).data.count, 2);
});

let addr, group;
test('cart and quote: one order per seller, interstate IGST, free shipping rule, own listings refused', async () => {
  assert.strictEqual((await sA.api('/api/market/cart', { listingId: L.pads, qty: 1 })).data.error, 'own_listing');
  assert.strictEqual((await buyer.api('/api/market/cart', { listingId: L.covers, qty: 3 })).data.error, 'low_stock');
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 2 });
  const cart = (await buyer.api('/api/market/cart', { listingId: L.covers, qty: 1 })).data;
  assert.strictEqual(cart.itemsTotal, 2 * 1180 + 3540);
  assert.strictEqual((await buyer.api('/api/market/addresses', { name: 'Asha', phone: '9811100701', line1: 'Civil Lines', city: 'Raipur', state: 'Nowhere', pin: '492001' })).data.error, 'bad_state');
  addr = (await buyer.api('/api/market/addresses', { name: 'Asha', phone: '9811100701', line1: 'Civil Lines', city: 'Raipur', state: 'Chhattisgarh', pin: '492001' })).data.address;
  assert.strictEqual((await other.api('/api/market/quote', { addressId: addr.id })).data.error, 'address_not_found');
  const q = (await buyer.api('/api/market/quote', { addressId: addr.id })).data;
  assert.strictEqual(q.orders.length, 2);
  const a = q.orders.find((o) => o.seller.id === sA.user.id); const b = q.orders.find((o) => o.seller.id === sB.user.id);
  assert.strictEqual(a.interstate, false); assert.strictEqual(b.interstate, true, 'Pune to Raipur');
  assert.strictEqual(a.shippingFee, 45 + 35 * 4, 'sandbox: 2.4 kg = 5 slabs within the state');
  assert.strictEqual(b.shippingFee, 65);
  assert.strictEqual(q.total, a.total + b.total);
  assert.strictEqual(q.cod, false, 'above the COD limit');
});

test('checkout online: stock reserved, total guard, Razorpay capture places both orders', async () => {
  assert.strictEqual((await buyer.api('/api/market/checkout', { addressId: addr.id, payMethod: 'cod' })).data.error, 'cod_not_allowed');
  assert.strictEqual((await buyer.api('/api/market/checkout', { addressId: addr.id, expectTotal: 1 })).data.error, 'total_changed');
  const c = await buyer.api('/api/market/checkout', { addressId: addr.id });
  assert.strictEqual(c.status, 201); group = c.data;
  assert.strictEqual(group.orderIds.length, 2); assert.strictEqual(group.razorpay.amount, group.total * 100);
  assert.strictEqual((await call()('/api/market/listings/' + L.covers)).data.listing.stock, 1, 'reserved');
  assert.strictEqual((await buyer.api('/api/market/cart')).data.lines.length, 0, 'cart emptied');
  assert.strictEqual((await sA.api('/api/market/seller/orders')).data.items.length, 0, 'sellers do not see unpaid orders');
  rzPayments.pay_1 = { id: 'pay_1', order_id: group.razorpay.orderId, amount: group.total * 100, currency: 'INR', status: 'authorized' }; // capture is not automatic: the server captures it
  const sig = hmac('rzp_test_secret', group.razorpay.orderId + '|pay_1');
  assert.strictEqual((await other.api('/api/payments/razorpay/verify', { razorpay_order_id: group.razorpay.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sig })).status, 403);
  assert.strictEqual((await buyer.api('/api/payments/razorpay/verify', { razorpay_order_id: group.razorpay.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sig })).status, 200);
  assert.deepStrictEqual(captures, ['pay_1'], 'an authorized payment is captured before the orders are placed');
  // the webhook for the same capture counts once
  const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: group.razorpay.orderId, amount: group.total * 100, method: 'upi' } } } });
  const wh = await fetch(base + '/api/payments/razorpay/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': hmac('whsec', raw) }, body: raw });
  assert.strictEqual(wh.status, 200);
  const mine = (await buyer.api('/api/market/orders/mine')).data.items;
  assert.deepStrictEqual(mine.map((o) => [o.status, o.paid]), [['placed', true], ['placed', true]]);
  assert.strictEqual((await other.api('/api/market/orders/' + group.orderIds[0])).status, 404);
});

let oA, oB;
test('seller flow: accept, ship (sandbox AWB, GST invoice), courier webhook delivers', async () => {
  oA = (await sA.api('/api/market/seller/orders')).data.items[0]; oB = (await sB.api('/api/market/seller/orders')).data.items[0];
  assert.strictEqual((await sA.api(`/api/market/seller/orders/${oA.id}/ship`, {})).data.error, 'bad_state');
  assert.strictEqual((await sA.api(`/api/market/seller/orders/${oB.id}/accept`, {})).status, 404);
  for (const [s, o] of [[sA, oA], [sB, oB]]) {
    assert.strictEqual((await s.api(`/api/market/seller/orders/${o.id}/accept`, {})).data.order.status, 'accepted');
    const sh = (await s.api(`/api/market/seller/orders/${o.id}/ship`, {})).data.order;
    assert.strictEqual(sh.status, 'shipped'); assert.match(sh.awb, /^SBX/); assert.match(sh.invoiceNo, /\/\d\d-\d\d\/00001$/);
  }
  const inv = (await buyer.api(`/api/market/orders/${oB.id}/invoice`)).data.invoice;
  assert.strictEqual(inv.interstate, true); assert.ok(inv.igst > 0); assert.strictEqual(inv.cgst, 0);
  const invA = (await buyer.api(`/api/market/orders/${oA.id}/invoice`)).data.invoice;
  assert.ok(Math.abs(invA.cgst - invA.sgst) <= 0.01); assert.strictEqual(invA.igst, 0);
  assert.ok(Math.abs(invA.taxable + invA.cgst + invA.sgst - invA.total) < 0.02, 'tax adds up');
  const awb = (await buyer.api('/api/market/orders/' + oA.id)).data.order.awb;
  assert.strictEqual((await call()('/api/market/shipping/webhook', { awb, current_status: 'DELIVERED' }, { 'x-api-key': 'nope' })).status, 401);
  await call()('/api/market/shipping/webhook', { awb, current_status: 'DELIVERED' }, { 'x-api-key': 'shiptok' });
  assert.strictEqual((await buyer.api('/api/market/orders/' + oA.id)).data.order.status, 'delivered');
  assert.strictEqual((await sB.api(`/api/market/seller/orders/${oB.id}/delivered`, {})).data.order.status, 'delivered', 'sandbox courier');
});

test('reviews: verified buyers only, once', async () => {
  assert.strictEqual((await other.api('/api/market/reviews', { orderId: oA.id, listingId: L.pads, stars: 5 })).data.error, 'buy_first');
  assert.strictEqual((await buyer.api('/api/market/reviews', { orderId: oA.id, listingId: L.pads, stars: 4, text: 'Good fit' })).status, 201);
  assert.strictEqual((await buyer.api('/api/market/reviews', { orderId: oA.id, listingId: L.pads, stars: 1 })).data.error, 'already_reviewed');
  const l = (await call()('/api/market/listings/' + L.pads)).data;
  assert.deepStrictEqual(l.listing.rating, { avg: 4, n: 1 }); assert.strictEqual(l.reviews.length, 1);
});

test('returns: changed mind pays the restocking fee; refund goes back through Razorpay', async () => {
  assert.strictEqual((await buyer.api(`/api/market/orders/${oB.id}/return`, { reason: 'nope' })).data.error, 'bad_reason');
  const r = (await buyer.api(`/api/market/orders/${oB.id}/return`, { reason: 'changed_mind' })).data;
  assert.strictEqual(r.fee, 354); assert.strictEqual(r.refund, 3540 - 354);
  assert.strictEqual((await buyer.api(`/api/market/orders/${oB.id}/return`, { reason: 'damaged' })).data.error, 'return_open');
  assert.strictEqual((await sA.api(`/api/market/returns/${r.returnId}/approve`, {})).status, 404);
  await sB.api(`/api/market/returns/${r.returnId}/approve`, {});
  await sB.api(`/api/market/returns/${r.returnId}/received`, { resellable: true });
  assert.deepStrictEqual(refunds.at(-1), { payment: 'pay_1', amount: (3540 - 354) * 100 });
  assert.strictEqual((await call()('/api/market/listings/' + L.covers)).data.listing.stock, 2, 'back in stock');
});

test('payouts: only after the return window; commission, TCS and TDS deducted; marked paid', async () => {
  assert.strictEqual((await sA.api('/api/market/admin/payouts/due')).status, 403);
  assert.strictEqual((await acct.api('/api/market/admin/payouts/due')).data.items.length, 0, 'inside the 7-day window');
  const st = require('../lib/store');
  const past = new Date(Date.now() - 8 * 86400000).toISOString();
  for (const o of [oA, oB]) await st.update('mk_orders', o.id, { deliveredAt: past, returnBy: past });
  const due = (await acct.api('/api/market/admin/payouts/due')).data.items;
  const dA = due.find((x) => x.seller.id === sA.user.id);
  // 2 x 1180 brakes (18% GST) at 8% = 189 commission, 34 GST on it; TCS 0.5% of taxable (2360/1.18 = 2000 -> 10); TDS 0.1% of 2545 -> 3
  assert.deepStrictEqual([dA.itemsTotal, dA.commission, dA.commissionGst, dA.tcs, dA.tds], [2360, 189, 34, 10, 3]);
  assert.strictEqual(dA.net, 2360 + 185 - 185 - 189 - 34 - 10 - 3);
  const dB = due.find((x) => x.seller.id === sB.user.id);
  assert.strictEqual(dB.itemsTotal, 354, 'only the restocking fee stays with the seller');
  const pr = (await acct.api('/api/market/admin/payouts', { sellerId: sA.user.id })).data; const p = pr.payout; assert.ok(p, JSON.stringify(pr));
  assert.strictEqual(p.amount, dA.net);
  assert.strictEqual(p.taxPan, 'AAAAA0000A', 'the taxpayer is fixed on the payout when it is posted');
  assert.strictEqual((await acct.api('/api/market/admin/payouts', { sellerId: sA.user.id })).data.error, 'nothing_due', 'an order is paid out once');
  assert.strictEqual((await acct.api(`/api/market/admin/payouts/${p.id}/paid`, {})).data.error, 'ref_required');
  assert.strictEqual((await acct.api(`/api/market/admin/payouts/${p.id}/paid`, { ref: 'UTR123' })).data.payout.status, 'paid');
  const csv = await acct.api('/api/market/admin/payouts.csv');
  assert.match(csv.type, /text\/csv/); assert.match(csv.data, /UTR123/);
  assert.strictEqual((await sA.api('/api/market/seller/payouts')).data.payouts[0].status, 'paid');
});

test('COD, cancellation gives stock back, unpaid orders expire, races on the last unit', async () => {
  await buyer.api('/api/market/cart', { listingId: L.helmet, qty: 1 });
  const cod = (await buyer.api('/api/market/checkout', { addressId: addr.id, payMethod: 'cod' })).data;
  assert.strictEqual(cod.payMethod, 'cod');
  const o = (await buyer.api('/api/market/orders/' + cod.orderIds[0])).data.order;
  assert.strictEqual(o.status, 'placed'); assert.strictEqual(o.paid, false);
  assert.strictEqual((await call()('/api/market/listings/' + L.helmet)).data.listing.stock, 9);
  assert.strictEqual((await buyer.api(`/api/market/orders/${o.id}/cancel`, {})).data.order.status, 'cancelled');
  assert.strictEqual((await call()('/api/market/listings/' + L.helmet)).data.listing.stock, 10);
  // the last two units of seat covers: two buyers at once, only one gets them
  await buyer.api('/api/market/cart', { listingId: L.covers, qty: 2 });
  await other.api('/api/market/cart', { listingId: L.covers, qty: 2 });
  const a2 = (await other.api('/api/market/addresses', { name: 'O', phone: '9811100702', line1: 'MG Road', city: 'Bengaluru', state: 'Karnataka', pin: '560001' })).data.address;
  const [x, y] = await Promise.all([buyer.api('/api/market/checkout', { addressId: addr.id }), other.api('/api/market/checkout', { addressId: a2.id })]);
  assert.deepStrictEqual([x.status, y.status].sort(), [201, 409]);
  const win = x.status === 201 ? x.data : y.data;
  assert.strictEqual((await call()('/api/market/listings/' + L.covers)).data.listing.stock, 0);
  // not paid in time: cancelled, stock returns
  const st = require('../lib/store');
  await st.update('mk_orders', win.orderIds[0], { expiresAt: new Date(Date.now() - 1000).toISOString() });
  await st.kvDel('mksweep');
  await buyer.api('/api/market/orders/mine');
  assert.strictEqual((await st.get('mk_orders', win.orderIds[0])).status, 'cancelled');
  assert.strictEqual((await call()('/api/market/listings/' + L.covers)).data.listing.stock, 2);
});

async function payGroup(who, g, pid) {
  rzPayments[pid] = { id: pid, order_id: g.razorpay.orderId, amount: g.total * 100, currency: 'INR', status: 'captured' };
  const r = await who.api('/api/payments/razorpay/verify', { razorpay_order_id: g.razorpay.orderId, razorpay_payment_id: pid, razorpay_signature: hmac('rzp_test_secret', g.razorpay.orderId + '|' + pid) });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
}
const stockOf = async (id) => (await call()('/api/market/listings/' + id)).data.listing.stock;
const hook = (awb, st, ts) => call()('/api/market/shipping/webhook', { awb, current_status: st, current_timestamp: ts || st }, { 'x-api-key': 'shiptok' });
let codOrder;

test('checkout is idempotent: a repeated request gets the same order, stock taken once', async () => {
  const before = await stockOf(L.pads);
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 2 });
  const body = { addressId: addr.id, payMethod: 'cod', idemKey: 'k-' + Date.now() };
  const [x, y] = await Promise.all([buyer.api('/api/market/checkout', body), buyer.api('/api/market/checkout', body)]);
  assert.deepStrictEqual([x.status, y.status], [201, 201]);
  assert.strictEqual(x.data.groupId, y.data.groupId);
  assert.strictEqual(await stockOf(L.pads), before - 2);
  codOrder = x.data.orderIds[0];
});

test('cash on delivery: no self-shipping, delivery is not payment, returns are limited to what was bought', async () => {
  await sA.api(`/api/market/seller/orders/${codOrder}/accept`, {});
  assert.strictEqual((await sA.api(`/api/market/seller/orders/${codOrder}/ship`, { selfShip: true, awb: 'X1', courier: 'Own' })).data.error, 'cod_needs_platform_courier');
  const sh = (await sA.api(`/api/market/seller/orders/${codOrder}/ship`, {})).data.order;
  await hook(sh.awb, 'DELIVERED');
  await hook(sh.awb, 'DELIVERED'); // the courier repeats itself
  const o = (await buyer.api('/api/market/orders/' + codOrder)).data.order;
  assert.deepStrictEqual([o.status, o.paid, o.codStatus], ['delivered', false, 'with_courier']);
  assert.strictEqual((await buyer.api(`/api/market/orders/${codOrder}/return`, { reason: 'damaged', lines: [{ listingId: L.pads, qty: 2 }, { listingId: L.pads, qty: 1 }] })).data.error, 'bad_lines', 'duplicate lines add up');
  const r1 = (await buyer.api(`/api/market/orders/${codOrder}/return`, { reason: 'damaged', lines: [{ listingId: L.pads, qty: 1 }] })).data;
  assert.strictEqual((await sA.api(`/api/market/returns/${r1.returnId}/reject`, {})).data.error, 'reason_required');
  const ap = (await sA.api(`/api/market/returns/${r1.returnId}/approve`, {})).data.return;
  assert.match(ap.pickup.awb, /^SBXR/, 'a reverse pickup is booked');
  await sA.api(`/api/market/returns/${r1.returnId}/received`, { resellable: false });
  const o2 = (await buyer.api('/api/market/orders/' + codOrder)).data.order;
  assert.strictEqual(o2.status, 'delivered', 'one of two returned');
  assert.strictEqual(o2.refunded, 1180, 'the buyer paid the courier in cash: that money is owed back');
  assert.strictEqual(o2.refunds[0].status, 'due');
  assert.strictEqual((await buyer.api(`/api/market/orders/${codOrder}/return`, { reason: 'damaged', lines: [{ listingId: L.pads, qty: 2 }] })).data.error, 'bad_lines');
  // payable only after the courier's cash is reconciled
  const st = require('../lib/store');
  const past = new Date(Date.now() - 8 * 86400000).toISOString();
  await st.update('mk_orders', codOrder, { deliveredAt: past, returnBy: past });
  const dueA = async () => ((await acct.api('/api/market/admin/payouts/due')).data.items.find((x) => x.seller.id === sA.user.id) || { orders: 0 }).orders;
  assert.strictEqual(await dueA(), 0);
  assert.strictEqual((await acct.api('/api/market/admin/orders?need=cod')).data.items[0].id, codOrder);
  assert.strictEqual((await acct.api(`/api/market/admin/orders/${codOrder}/refund-done`, { ref: 'NEFT-1' })).data.error, 'cod_not_remitted', 'the cash must reach us before it is paid back');
  assert.strictEqual((await acct.api(`/api/market/admin/orders/${codOrder}/cod-remitted`, { ref: 'SR-REMIT-9' })).data.order.paid, true);
  assert.strictEqual(await dueA(), 0, 'not while the buyer is still owed a refund');
  assert.strictEqual((await acct.api(`/api/market/admin/orders/${codOrder}/refund-done`, { ref: 'NEFT-1' })).data.order.refundDue, 0);
  const due = (await acct.api('/api/market/admin/payouts/due')).data.items.find((x) => x.seller.id === sA.user.id);
  assert.strictEqual(due.itemsTotal, 1180, 'the seller is paid only for the pad that was kept');
});

test('return to origin: buyer refunded once the parcel is back; stock only when the seller confirms it', async () => {
  const before = await stockOf(L.helmet);
  await buyer.api('/api/market/cart', { listingId: L.helmet, qty: 1 });
  const g = (await buyer.api('/api/market/checkout', { addressId: addr.id })).data;
  await payGroup(buyer, g, 'pay_rto');
  const id = g.orderIds[0];
  await sB.api(`/api/market/seller/orders/${id}/accept`, {});
  const awb = (await sB.api(`/api/market/seller/orders/${id}/ship`, {})).data.order.awb;
  const n0 = refunds.length;
  await hook(awb, 'RTO INITIATED');
  assert.strictEqual((await buyer.api('/api/market/orders/' + id)).data.order.status, 'rto');
  assert.strictEqual(refunds.length, n0, 'not refunded while the parcel is still on its way back');
  await hook(awb, 'RTO DELIVERED', 't1'); await hook(awb, 'RTO DELIVERED', 't2');
  assert.strictEqual(refunds.length, n0 + 1, 'refunded once');
  assert.strictEqual(await stockOf(L.helmet), before - 1);
  assert.strictEqual((await sB.api(`/api/market/seller/orders/${id}/rto-received`, { resellable: true })).data.order.rtoClosed, true);
  assert.strictEqual(await stockOf(L.helmet), before);
  assert.strictEqual((await sB.api(`/api/market/seller/orders/${id}/rto-received`, {})).data.error, 'bad_state', 'stock comes back once');
});

test('a seller without GSTIN sells only in their state and issues a bill of supply', async () => {
  const sC = await signIn('9844433333', 'shop', 'Small Raipur Shop');
  assert.strictEqual((await sC.api('/api/market/seller/profile', profile({ ...pickupRaipur, phone: '9844433333' }, '', { pan: 'ABCPK1234L', enrolmentId: '' }))).data.error, 'enrolment_id_required');
  await sC.api('/api/market/seller/profile', profile({ ...pickupRaipur, phone: '9844433333' }, '', { pan: 'ABCPK1234L', entityType: 'individual' }));
  await sC.api('/api/kyc', { idType: 'aadhaar', idLast4: '1111', legalName: 'Small Shop', businessName: 'Small Shop', address: 'Somewhere road', city: 'Raipur', front: PNG });
  await admin.api('/api/admin/kyc/' + sC.user.id, { action: 'verify' });
  assert.strictEqual((await admin.api('/api/market/admin/sellers/' + sC.user.id, { action: 'approve' })).data.error, 'enrolment_unverified', 'an admin attests the GST enrolment');
  await admin.api('/api/market/admin/sellers/' + sC.user.id, { action: 'approve', enrolmentVerified: true });
  const imgC = (await sC.api('/api/market/seller/media', { dataUrl: PNG })).data;
  const id = (await sC.api('/api/market/seller/listings', { ...covers, images: [imgC.id], title: 'Steering wheel cover, leather', stock: 5 })).data.listing.id;
  await admin.api('/api/market/admin/listings/' + id, { action: 'approve' });
  for (const x of (await other.api('/api/market/cart')).data.lines) await other.api('/api/market/cart', { listingId: x.listingId, qty: 0 });
  await other.api('/api/market/cart', { listingId: id, qty: 1 });
  const far = (await other.api('/api/market/addresses')).data.items[0];
  assert.strictEqual((await other.api('/api/market/quote', { addressId: far.id })).data.error, 'seller_in_state_only');
  const near = (await other.api('/api/market/addresses', { name: 'O', phone: '9811100702', line1: 'Shankar Nagar', city: 'Raipur', state: 'Chhattisgarh', pin: '492007' })).data.address;
  const q = (await other.api('/api/market/quote', { addressId: near.id, payMethod: 'cod' })).data;
  assert.strictEqual(q.orders[0].gst, 0);
  const g = (await other.api('/api/market/checkout', { addressId: near.id, payMethod: 'cod' })).data;
  await sC.api(`/api/market/seller/orders/${g.orderIds[0]}/accept`, {});
  await sC.api(`/api/market/seller/orders/${g.orderIds[0]}/ship`, {});
  const inv = (await other.api(`/api/market/orders/${g.orderIds[0]}/invoice`)).data.invoice;
  assert.strictEqual(inv.type, 'bill_of_supply'); assert.strictEqual(inv.cgst + inv.sgst + inv.igst, 0);
  assert.strictEqual((await sC.api('/api/market/seller/orders')).data.items[0].settlement.tcs, 0, 'no GST TCS from an unregistered seller');
  // the invoice keeps the seller as they were when it was issued
  await sC.api('/api/market/seller/profile', profile({ ...pickupRaipur, phone: '9844433333' }, '', { pan: 'ABCPK1234L', entityType: 'individual', business: 'Renamed Traders' }));
  assert.strictEqual((await other.api(`/api/market/orders/${g.orderIds[0]}/invoice`)).data.invoice.seller.name, 'Auto Spares Raipur Pvt Ltd');
  assert.strictEqual((await sC.api('/api/market/seller/profile')).data.seller.status, 'pending', 'a new legal name goes back to review');
});

test('changing GST rate or HSN sends a live listing back to review', async () => {
  const ed = (await sA.api('/api/market/seller/listings/' + L.pads, { gstRate: 28 })).data;
  assert.strictEqual(ed.listing.status, 'pending');
  const r0 = (await admin.api('/api/market/admin/listings/' + L.pads, { action: 'approve' })).data;
  assert.deepStrictEqual([r0.error, r0.usual], ['tax_rate_unusual', 18], 'a rate off the category needs an admin to confirm it');
  assert.strictEqual((await admin.api('/api/market/admin/listings/' + L.pads, { action: 'approve', confirmTax: true })).data.listing.status, 'live');
  assert.strictEqual((await admin.api('/api/market/admin/listings/' + L.pads, { action: 'takedown' })).data.error, 'reason_required');
});

test('recovery: late capture keeps a held order, a dead checkout gives back exactly its stock, a stale payout is voided', async () => {
  const st = require('../lib/store');
  // money arrives after the hold time but before any sweep: the order still holds its stock, so it is placed, and a sweep after that leaves it alone
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 1 });
  const g = (await buyer.api('/api/market/checkout', { addressId: addr.id })).data;
  await st.update('mk_orders', g.orderIds[0], { expiresAt: new Date(Date.now() - 1000).toISOString() });
  await payGroup(buyer, g, 'pay_late');
  await st.kvDel('mksweep'); await buyer.api('/api/market/orders/mine');
  assert.strictEqual((await st.get('mk_orders', g.orderIds[0])).status, 'placed');
  // a checkout that died after taking stock: the sweep returns its hold, and only its hold
  const before = await stockOf(L.pads);
  await st.add('mk_groups', { id: 'MG-dead', buyerId: buyer.user.id, orderIds: [], items: [{ listingId: L.pads, qty: 1 }], status: 'reserving', createdAt: new Date(Date.now() - 11 * 60000).toISOString() });
  const l = await st.get('listings', L.pads);
  await st.update('listings', L.pads, { stock: l.stock - 1, holds: { ...(l.holds || {}), 'MG-dead': 1 } });
  await st.kvDel('mksweep'); await buyer.api('/api/market/orders/mine');
  assert.strictEqual(await stockOf(L.pads), before);
  assert.strictEqual((await st.get('mk_groups', 'MG-dead')).status, 'cancelled');
  await st.kvDel('mksweep'); await buyer.api('/api/market/orders/mine');
  assert.strictEqual(await stockOf(L.pads), before, 'given back once');
  // a payout run that stopped after claiming: voided, its claims released
  await st.add('mk_payouts', { id: 'MP-dead', sellerId: sA.user.id, orderIds: [g.orderIds[0]], status: 'allocating', createdAt: new Date(Date.now() - 11 * 60000).toISOString() });
  await st.claim('mkpayout-order:' + g.orderIds[0], 3600, 'MP-dead');
  await st.kvDel('mksweep'); await buyer.api('/api/market/orders/mine');
  assert.strictEqual((await st.get('mk_payouts', 'MP-dead')).status, 'void');
  assert.strictEqual(await st.kvGet('mkpayout-order:' + g.orderIds[0]), null);
});

test('credit notes carry each refunded line at its own GST rate', async () => {
  // pads are now 28% (changed above); add an 18% item from seller A in the same order
  const id = (await sA.api('/api/market/seller/listings', { ...pads, title: 'Rear brake shoes for Swift', partNo: 'BS-SW-02', price: 1280, mrp: 1500, stock: 5 })).data.listing.id;
  await admin.api('/api/market/admin/listings/' + id, { action: 'approve' });
  await sA.api('/api/market/seller/listings/' + L.pads, { stock: 10 });
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 1 }); await buyer.api('/api/market/cart', { listingId: id, qty: 1 });
  const g = (await buyer.api('/api/market/checkout', { addressId: addr.id })).data;
  await payGroup(buyer, g, 'pay_cn');
  const oid = g.orderIds[0];
  await sA.api(`/api/market/seller/orders/${oid}/accept`, {}); await sA.api(`/api/market/seller/orders/${oid}/ship`, {}); await sA.api(`/api/market/seller/orders/${oid}/delivered`, {});
  const r1 = (await buyer.api(`/api/market/orders/${oid}/return`, { reason: 'damaged', lines: [{ listingId: L.pads, qty: 1 }] })).data;
  await sA.api(`/api/market/returns/${r1.returnId}/approve`, {}); await sA.api(`/api/market/returns/${r1.returnId}/received`, {});
  const invx = (await buyer.api(`/api/market/orders/${oid}/invoice`)).data; const cn = invx.invoice && invx.invoice.creditNotes[0]; assert.ok(cn, JSON.stringify([r1, invx, (await buyer.api('/api/market/orders/' + oid)).data.order.refunds]));
  assert.strictEqual(cn.amount, 1180);
  assert.ok(Math.abs(cn.gst - (1180 - 1180 / 1.28)) < 0.02, 'GST at the pads\' own 28%: ' + cn.gst);
  assert.strictEqual((await sA.api(`/api/market/returns/${r1.returnId}/received`, {})).data.error, 'bad_state', 'received once');
});

test('an admin approves the seller revision they reviewed', async () => {
  const s0 = (await sA.api('/api/market/seller/profile')).data.seller;
  await sA.api('/api/market/seller/profile', profile(pickupRaipur, '22AAAAA0000A1Z5', { upi: 'new@okaxis' })); // payout account changed: back to review
  assert.strictEqual((await admin.api('/api/market/admin/sellers/' + sA.user.id, { action: 'approve', rev: s0.rev })).data.error, 'seller_changed');
  const s1 = (await admin.api('/api/market/admin/sellers')).data.items.find((x) => x.id === sA.user.id);
  assert.strictEqual((await admin.api('/api/market/admin/sellers/' + sA.user.id, { action: 'approve', rev: s1.rev })).data.seller.status, 'approved');
});

test('fault injection: a failed checkout is not replayed as a success; an interrupted return receipt finishes once; CSV skips void batches', async () => {
  const st = require('../lib/store');
  await sA.api('/api/market/seller/listings/' + L.pads, { stock: 10 });
  const before = await stockOf(L.pads);
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 1 });
  const body = { addressId: addr.id, idemKey: 'fail-' + Date.now() };
  failOrders = 1;
  assert.strictEqual((await buyer.api('/api/market/checkout', body)).status, 502);
  assert.strictEqual(await stockOf(L.pads), before, 'stock given back');
  const again = await buyer.api('/api/market/checkout', body);
  assert.strictEqual(again.status, 201, 'the same key places the order now, instead of replaying the failure as a success');
  assert.strictEqual((await st.get('mk_groups', again.data.groupId)).status, 'pending_payment');
  await payGroup(buyer, again.data, 'pay_fi');
  const oid = again.data.orderIds[0];
  await sA.api(`/api/market/seller/orders/${oid}/accept`, {}); await sA.api(`/api/market/seller/orders/${oid}/ship`, {}); await sA.api(`/api/market/seller/orders/${oid}/delivered`, {});
  const r1 = (await buyer.api(`/api/market/orders/${oid}/return`, { reason: 'wrong_fit' })).data;
  await sA.api(`/api/market/returns/${r1.returnId}/approve`, {});
  const real = st.nextId; let boom = 1;
  st.nextId = async (prefix) => { if (prefix === 'RF' && boom-- > 0) throw new Error('storage down'); return real.call(st, prefix); };
  const stock0 = await stockOf(L.pads);
  assert.ok((await sA.api(`/api/market/returns/${r1.returnId}/received`, {})).status >= 500, 'the server stops half-way');
  st.nextId = real;
  assert.strictEqual(await stockOf(L.pads), stock0 + 1, 'the stock step was done');
  const n0 = refunds.length;
  assert.strictEqual((await sA.api(`/api/market/returns/${r1.returnId}/received`, {})).data.return.status, 'refunded', 'the retry finishes');
  assert.strictEqual(refunds.length, n0 + 1, 'refunded exactly once');
  assert.strictEqual(await stockOf(L.pads), stock0 + 1, 'stock credited once');
  const o = (await buyer.api('/api/market/orders/' + oid)).data.order;
  assert.deepStrictEqual([o.status, o.refunded], ['returned', o.total - o.shippingFee]);
  const csv = await acct.api('/api/market/admin/payouts.csv');
  assert.strictEqual(csv.status, 200); assert.doesNotMatch(csv.data, /MP-dead/);
});

test('fault injection 2: a crash after the commit replays the same order; a failed receipt write leaves nothing half-done; an early refund webhook is kept', async () => {
  const st = require('../lib/store');
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 1 });
  const body = { addressId: addr.id, payMethod: 'cod', idemKey: 'crash-' + Date.now() };
  const realSet = st.kvSet; let boom = 1;
  st.kvSet = async (k, ...rest) => { if (k.startsWith('mkcart:') && boom-- > 0) throw new Error('storage down'); return realSet.call(st, k, ...rest); };
  const first = await buyer.api('/api/market/checkout', body);
  st.kvSet = realSet;
  assert.ok(first.status >= 500, 'the server fails after the commit');
  const again = await buyer.api('/api/market/checkout', body);
  assert.strictEqual(again.status, 201);
  const groups = (await st.find('mk_groups', { buyerId: buyer.user.id, idemKey: body.idemKey }, 10)).filter((g) => g.status !== 'cancelled');
  assert.strictEqual(groups.length, 1, 'one checkout, not two');
  const oid = again.data.orderIds[0];
  await buyer.api(`/api/market/orders/${oid}/cancel`, {});
  // online order, delivered, returned: the receipt write fails once, then works; the refund comes back "pending" and its webhook arrives first
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 1 });
  const g = (await buyer.api('/api/market/checkout', { addressId: addr.id })).data;
  await payGroup(buyer, g, 'pay_early');
  const o1 = g.orderIds[0];
  await sA.api(`/api/market/seller/orders/${o1}/accept`, {}); await sA.api(`/api/market/seller/orders/${o1}/ship`, {}); await sA.api(`/api/market/seller/orders/${o1}/delivered`, {});
  const r1 = (await buyer.api(`/api/market/orders/${o1}/return`, { reason: 'damaged' })).data;
  await sA.api(`/api/market/returns/${r1.returnId}/approve`, {});
  const realBatch = st.batch; let fail = 1;
  st.batch = async (ops) => { if (fail-- > 0) throw new Error('storage down'); return realBatch.call(st, ops); };
  assert.ok((await sA.api(`/api/market/returns/${r1.returnId}/received`, {})).status >= 500);
  st.batch = realBatch;
  assert.strictEqual((await st.get('mk_returns', r1.returnId)).status, 'approved', 'nothing half-written');
  const nextRefund = 'rfnd_' + (refunds.length + 1);
  const raw = JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { id: nextRefund } } } });
  await fetch(base + '/api/payments/razorpay/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': hmac('whsec', raw) }, body: raw }); // before we know the id
  refundStatus = 'pending';
  assert.strictEqual((await sA.api(`/api/market/returns/${r1.returnId}/received`, {})).data.return.status, 'refunded');
  refundStatus = 'processed';
  const o = (await buyer.api('/api/market/orders/' + o1)).data.order;
  assert.deepStrictEqual(o.refunds.map((x) => x.status), ['processed'], 'the early event was applied');
});

test('recovery 2: a void interrupted before its claims are released is finished; refund flags see every unresolved refund', async () => {
  const st = require('../lib/store');
  await st.add('mk_payouts', { id: 'MP-half', sellerId: sA.user.id, orderIds: ['MO-x1'], status: 'voiding', createdAt: new Date().toISOString() });
  await st.claim('mkpayout-order:MO-x1', 3600, 'MP-half');
  await st.kvDel('mksweep'); await buyer.api('/api/market/orders/mine');
  assert.strictEqual((await st.get('mk_payouts', 'MP-half')).status, 'void');
  assert.strictEqual(await st.kvGet('mkpayout-order:MO-x1'), null);
  // one refund processed by webhook, another still "checking": the order keeps its reconciliation flag and is not payable
  const o = (await st.find('mk_orders', { buyerId: buyer.user.id, status: 'returned' }, 50))[0];
  const refunds = [{ id: 'RF-a', amount: 1, status: 'pending', razorpayRefundId: 'rfnd_x1' }, { id: 'RF-b', amount: 1, status: 'checking' }];
  await st.update('mk_orders', o.id, { refunds, hasRequesting: true });
  await st.kvSet('rzrf:rfnd_x1', { order: o.id, entry: 'RF-a' });
  const raw = JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { id: 'rfnd_x1' } } } });
  await fetch(base + '/api/payments/razorpay/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': hmac('whsec', raw) }, body: raw });
  const after = await st.get('mk_orders', o.id);
  assert.strictEqual(after.hasRequesting, true, 'RF-b is still being checked');
});

test('courier cancels after the AWB: staff resolve it, the buyer is refunded once, stock only if the parcel is back', async () => {
  await sA.api('/api/market/seller/listings/' + L.pads, { stock: 10 });
  const before = await stockOf(L.pads);
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 1 });
  const g = (await buyer.api('/api/market/checkout', { addressId: addr.id })).data;
  await payGroup(buyer, g, 'pay_cc');
  const id = g.orderIds[0];
  await sA.api(`/api/market/seller/orders/${id}/accept`, {});
  const awb = (await sA.api(`/api/market/seller/orders/${id}/ship`, {})).data.order.awb;
  await hook(awb, 'CANCELED');
  assert.ok((await acct.api('/api/market/admin/orders?need=stuck')).data.items.some((o) => o.id === id && o.courierCancelled));
  const n0 = refunds.length;
  const r = (await admin.api(`/api/market/admin/orders/${id}/courier-cancelled`, { restock: true })).data.order;
  assert.strictEqual(r.status, 'cancelled');
  assert.strictEqual(refunds.length, n0 + 1);
  assert.strictEqual(await stockOf(L.pads), before);
  assert.strictEqual((await admin.api(`/api/market/admin/orders/${id}/courier-cancelled`, { restock: true })).data.error, 'bad_state', 'once');
});

test('reconciling a refund with no answer: another seller\'s refund is never taken for ours; an unclaimed match needs staff to name it', async () => {
  const st = require('../lib/store');
  await sA.api('/api/market/seller/listings/' + L.pads, { stock: 10 });
  await buyer.api('/api/market/cart', { listingId: L.pads, qty: 1 });
  const g = (await buyer.api('/api/market/checkout', { addressId: addr.id })).data;
  await payGroup(buyer, g, 'pay_rec');
  const id = g.orderIds[0];
  const o = await st.get('mk_orders', id);
  const old = new Date(Date.now() - 11 * 60000).toISOString();
  await st.update('mk_orders', id, { status: 'cancelled', refunds: [{ id: 'RF-q', amount: o.total, at: old, status: 'checking' }], hasRequesting: true });
  rzRefundLists.pay_rec = [{ id: 'rfnd_other', amount: o.total * 100, status: 'processed', notes: { entry: 'RF-someone-else' } }];
  await st.kvDel('mksweep'); await buyer.api('/api/market/orders/mine');
  assert.strictEqual((await st.get('mk_orders', id)).refunds[0].status, 'checking', 'a refund that belongs to another record is not ours');
  rzRefundLists.pay_rec.push({ id: 'rfnd_dash', amount: o.total * 100, status: 'processed', notes: {} });
  await st.kvDel('mksweep'); await buyer.api('/api/market/orders/mine');
  const e = (await st.get('mk_orders', id)).refunds[0];
  assert.deepStrictEqual([e.status, e.candidate], ['external', 'rfnd_dash']);
  assert.ok((await acct.api('/api/market/admin/orders?need=stuck')).data.items.some((x) => x.id === id));
  assert.strictEqual((await acct.api(`/api/market/admin/orders/${id}/refund-confirmed`, { razorpayRefundId: 'rfnd_other', amount: o.total })).data.error, 'refund_mismatch');
  assert.strictEqual((await acct.api(`/api/market/admin/orders/${id}/refund-confirmed`, { razorpayRefundId: 'rfnd_dash', amount: o.total })).data.order.refunds[0].status, 'processed');
  assert.strictEqual((await admin.api(`/api/market/admin/orders/${id}/courier-cancelled`, {})).data.error, 'bad_state', 'only after the courier reported it');
});

test('catalogue search: part numbers in any spacing, OEM numbers, synonyms, typos, one product with many sellers, attributes, fuel, suggestions', async () => {
  const s = async (q) => (await call()('/api/market/search?' + q)).data;
  // the same pads (brand + part number) from seller B, cheaper: one result, two sellers
  const twin = (await sB.api('/api/market/seller/profile')).data.seller.status === 'approved'
    ? (await sB.api('/api/market/seller/listings', { ...pads, images: helmet.images, price: 1099, fitment: [{ type: 'car', make: 'Maruti Suzuki', model: 'Swift', fuel: 'petrol' }] })).data.listing.id : null;
  if (twin) await admin.api('/api/market/admin/listings/' + twin, { action: 'approve', confirmTax: true });
  const byNo = await s('q=' + encodeURIComponent('bp sw 01'));
  assert.strictEqual(byNo.items[0].partNo, 'BP-SW-01', 'part number with spaces instead of dashes');
  assert.strictEqual(byNo.items[0].offers, 2); assert.strictEqual(byNo.items[0].fromPrice, 1099);
  assert.strictEqual(byNo.items[0].price, 1099, 'the cheapest in-stock offer is shown');
  assert.ok((await s('q=55810-M68-K00')).items.some((x) => x.partNo === 'BP-SW-01'), 'the OEM number it replaces');
  assert.ok((await s('q=TG-1180')).items.some((x) => x.partNo === 'BP-SW-01'), 'another brand\'s equivalent number');
  assert.ok((await s('q=brake+liner')).items.some((x) => x.partNo === 'BP-SW-01'), 'synonym: brake liner = brake pads');
  assert.ok((await s('q=helmat')).items.some((x) => x.title.includes('helmet')), 'one typo');
  assert.ok((await s('q=front&sub=pads&a.axle=front')).items.length >= 1);
  assert.strictEqual((await s('sub=pads&a.axle=rear')).total, 0, 'attribute filter');
  assert.ok((await s('sub=pads')).facets.attrs.axle.some((f) => f.id === 'front'), 'attribute facets for the subcategory');
  const diesel = await s('vtype=car&make=Maruti+Suzuki&model=Swift&fuel=diesel&group=0&q=bp-sw-01');
  assert.ok(!diesel.items.some((x) => x.sellerId === sB.user.id), 'a petrol-only fitment does not show for a diesel Swift');
  const sug = (await call()('/api/market/suggest?q=bp-sw')).data.items;
  assert.ok(sug.some((x) => x.kind === 'part' && x.label === 'BP-SW-01'));
  assert.ok((await call()('/api/market/suggest?q=swi')).data.items.some((x) => x.kind === 'vehicle' && x.model === 'Swift'));
  // product page: other sellers and alternatives
  const pg = (await call()(`/api/market/listings/${L.pads}?vtype=car&make=Maruti+Suzuki&model=Swift&year=2018&fuel=petrol`)).data;
  assert.ok(pg.offers.some((o) => o.price === 1099)); assert.strictEqual(pg.fit.fits, true);
  assert.deepStrictEqual(pg.listing.declarations.manufacturer, compliance.manufacturer, 'Legal Metrology declarations are shown');
  if (twin) await sB.api('/api/market/seller/listings/' + twin, { action: 'delete' });
});

test('bulk upload from CSV: new rows become drafts, known SKUs update, bad rows are reported; dangerous goods ship by surface', async () => {
  const csv = [
    'sku,title,brand,partNo,oemNumbers,category,sub,price,mrp,stock,fitment,attr.capacityAh,attr.voltage,attr.chemistry,manufacturer,manufacturerAddress,netQty,mfgDate,consumerCare,origin,hazmat',
    'BAT-35,"Car battery 35Ah, 12V",Exide,EX-35L,38V,electrical,batteries,4199,5299,5,"car|Maruti Suzuki|Alto|2010|2024|petrol",35,12,smf,Exide Industries,"Kolkata 700020",1 N,2026-08,1800-103-5454,India,none',
    'BAD-1,Too short,Exide,EX-1,,electrical,batteries,0,0,1,,,,,,,,,,,',
  ].join('\n');
  const r = (await sA.api('/api/market/seller/listings/bulk', { csv })).data;
  assert.deepStrictEqual([r.created, r.failed], [1, 1]);
  assert.strictEqual(r.report[1].error, 'bad_price');
  const id = r.report[0].id;
  const l = (await sA.api('/api/market/listings/' + id)).data.listing;
  assert.deepStrictEqual([l.status, l.attrs.capacityAh, l.compliance.hazmat, l.fitment[0].fuel], ['draft', 35, 'battery-lead-acid', 'petrol']);
  const again = (await sA.api('/api/market/seller/listings/bulk', { csv: csv.split('\n').slice(0, 2).join('\n').replace(',5,"car', ',9,"car') })).data;
  assert.deepStrictEqual([again.updated, again.created], [1, 0], 'the SKU updates the same listing');
  // a battery goes to review with a photo, then ships by surface
  const img = (await sA.api('/api/market/seller/media', { dataUrl: PNG })).data;
  await sA.api('/api/market/seller/listings/' + id, { images: [img.id] });
  await sA.api('/api/market/seller/listings/' + id, { action: 'submit' });
  assert.strictEqual((await admin.api('/api/market/admin/listings/' + id, { action: 'approve' })).data.listing.status, 'live');
  for (const x of (await other.api('/api/market/cart')).data.lines) await other.api('/api/market/cart', { listingId: x.listingId, qty: 0 });
  await other.api('/api/market/cart', { listingId: id, qty: 1 });
  const near = (await other.api('/api/market/addresses')).data.items.find((a) => a.state === 'Chhattisgarh');
  const q = (await other.api('/api/market/quote', { addressId: near.id })).data;
  assert.strictEqual(q.orders[0].etdDays, 4, 'surface transport takes longer');
});

test('catalogue fixes: new and used never group, bulk blanks keep stored values, swapped-letter typo, genuine needs an admin check', async () => {
  const s = async (q) => (await call()('/api/market/search?' + q)).data;
  const used = (await sA.api('/api/market/seller/listings', { ...pads, category: 'suspension', sub: 'shocks', attrs: { axle: 'front' }, sku: 'USED-1', condition: 'used', conditionNote: 'Used 6 months, 70% pad left', price: 400 })).data.listing.id;
  const usedNew = (await sA.api('/api/market/seller/listings', { ...pads, category: 'suspension', sub: 'shocks', attrs: { axle: 'front' }, sku: 'NEW-SH', price: 900 })).data.listing.id;
  await admin.api('/api/market/admin/listings/' + usedNew, { action: 'approve', confirmTax: true });
  await admin.api('/api/market/admin/listings/' + used, { action: 'approve', confirmTax: true });
  const g = (await s('q=bp-sw-01')).items;
  const fresh = g.find((x) => x.condition === 'new');
  assert.ok(fresh && fresh.fromPrice > 400, 'a used part never sets the new product\'s price');
  assert.ok(g.some((x) => x.condition === 'used'));
  assert.ok((await s('q=hemlet')).items.some((x) => x.title.includes('helmet')), 'two letters swapped');
  const r = (await sA.api('/api/market/seller/listings/bulk', { csv: 'sku,title,price\nUSED-1,,450' })).data;
  assert.strictEqual(r.updated, 1, JSON.stringify(r.report));
  const l = (await sA.api('/api/market/listings/' + used)).data.listing;
  assert.deepStrictEqual([l.price, l.title, l.conditionNote, l.compliance.netQty], [450, pads.title, 'Used 6 months, 70% pad left', compliance.netQty], 'blank cells keep stored values');
  const img = (await sA.api('/api/market/seller/media', { dataUrl: PNG })).data;
  assert.strictEqual((await sA.api('/api/market/seller/listings', { ...pads, sku: 'GEN-0', partType: 'genuine', compliance: { ...compliance, brandAuth: true, brandAuthDoc: img.id } })).data.error, 'bad_document', 'the letter must be a private upload');
  const doc = (await sA.api('/api/market/seller/media', { dataUrl: PNG, purpose: 'document' })).data;
  assert.strictEqual((await call()(doc.url)).status, 404, 'nobody else can open the brand letter');
  assert.strictEqual((await sB.api(doc.url)).status, 404);
  assert.strictEqual((await admin.api(doc.url)).status, 200);
  assert.match((await sA.api(doc.url)).headers.get('cache-control'), /no-store/);
  assert.strictEqual((await sB.api('/api/market/seller/listings', { ...pads, images: helmet.images, sku: 'GEN-B', partType: 'genuine', compliance: { ...compliance, brandAuth: true, brandAuthDoc: doc.id } })).data.error, 'bad_document', 'another seller cannot use it');
  const gen = (await sA.api('/api/market/seller/listings', { ...pads, sku: 'GEN-1', partType: 'genuine', compliance: { ...compliance, brandAuth: true, brandAuthDoc: doc.id } })).data.listing.id;
  assert.strictEqual((await admin.api('/api/market/admin/listings/' + gen, { action: 'approve', confirmTax: true })).data.error, 'brand_auth_unchecked');
  assert.strictEqual((await admin.api('/api/market/admin/listings/' + gen, { action: 'approve', confirmTax: true, confirmBrand: true })).data.listing.status, 'live');
  for (const id of [used, usedNew, gen]) await sA.api('/api/market/seller/listings/' + id, { action: 'delete' });
});

test('catalogue round 2: years filter fitment, hazmat cannot be lowered, unit price for measured goods, used safety parts refused', async () => {
  const s = async (q) => (await call()('/api/market/search?' + q)).data;
  assert.ok((await s('q=' + encodeURIComponent('brake pad swift 2019'))).items.some((x) => x.partNo === 'BP-SW-01'), 'a year inside the fitment');
  assert.ok(!(await s('q=' + encodeURIComponent('brake pad swift 2005'))).items.some((x) => x.partNo === 'BP-SW-01'), 'a year outside it');
  const oil = { ...pads, title: 'Engine oil 10W-30, 3.5 litre', partNo: '', category: 'oils', sub: 'engine-oil', universal: true, fitment: [], attrs: { viscosity: '10W-30', volumeL: 3.5 }, compliance: { ...compliance, netQty: '3.5 L', hazmat: 'none' } };
  const r2 = (await sA.api('/api/market/seller/listings', { ...oil, compliance: { ...oil.compliance, netQty: '3.5L' } })).data;
  assert.strictEqual(r2.listing.compliance.unitPrice, '₹337.14 per litre', 'worked out from the price, written without a space too');
  assert.ok(r2.listing, JSON.stringify(r2)); assert.strictEqual(r2.listing.compliance.hazmat, 'flammable-liquid', 'a seller cannot mark oil as not dangerous');
  assert.strictEqual((await sA.api('/api/market/seller/listings', { ...pads, condition: 'used', conditionNote: 'Used, good shape left' })).data.error, 'new_only_part');
  assert.ok((await sA.api('/api/market/seller/listings', { ...pads, origin: '' })).data.missing.includes('compliance:origin'));
  const lith = (await sA.api('/api/market/seller/listings', { ...pads, title: 'Lithium battery 12V 7Ah for scooters', category: 'electrical', sub: 'batteries', attrs: { capacityAh: 7, voltage: '12', chemistry: 'lithium-ion' }, compliance: { ...compliance, netQty: '1 N' }, fitment: [{ type: 'bike' }] })).data;
  assert.strictEqual(lith.listing.compliance.hazmat, 'battery-lithium');
  const ctl = require('../lib/market/catalog');
  assert.strictEqual(ctl.unitPriceOf(250, '500ml'), '₹50.00 per 100 ml');
  assert.strictEqual(ctl.unitPriceOf(300, '2x1L'), '₹150.00 per litre'); assert.strictEqual(ctl.unitPriceOf(300, '1,5 L'), '₹200.00 per litre');
  assert.strictEqual((await sA.api('/api/market/seller/listings/' + r2.listing.id, { price: 1400 })).data.listing.compliance.unitPrice, '₹400.00 per litre', 'a quick price edit updates the unit price');
  for (const id of [r2.listing.id, lith.listing.id]) await sA.api('/api/market/seller/listings/' + id, { action: 'delete' });
});

test('one-time catalogue migrations: wipers move, glass without BIS and used safety parts go back to the seller', async () => {
  const st = require('../lib/store');
  const at = new Date().toISOString();
  const base = { sellerId: sA.user.id, brand: 'X', price: 100, mrp: 100, stock: 1, category: 'body', gstRate: 18, hsn: '8708', images: [], fitment: [], universal: true, createdAt: at };
  await st.add('listings', { ...base, id: 'LS-m1', title: 'Wiper blade 22 inch pair', sub: 'glass', status: 'live', condition: 'new' });
  await st.add('listings', { ...base, id: 'LS-m2', title: 'Front windshield glass, Swift', sub: 'glass', status: 'live', condition: 'new', description: 'fits with wiper arm' });
  await st.add('listings', { ...base, id: 'LS-m3', title: 'Used brake pads Swift front', category: 'brakes', sub: 'pads', status: 'paused', condition: 'used' });
  for (const k of ['mkmig:wipers', 'mkmig:glassbis', 'mkmig:newonly', 'mksweep']) await st.kvDel(k);
  await buyer.api('/api/market/orders/mine');
  assert.strictEqual((await st.get('listings', 'LS-m1')).sub, 'wipers');
  assert.deepStrictEqual([(await st.get('listings', 'LS-m2')).sub, (await st.get('listings', 'LS-m2')).status, (await st.get('listings', 'LS-m2')).reason], ['glass', 'rejected', 'glass_needs_bis']);
  assert.strictEqual((await st.get('listings', 'LS-m3')).status, 'rejected');
});

test('search and CSV hardening: model and year on the same row, year-shaped part numbers, letter-digit part numbers must match, bad CSV refused', async () => {
  const ctl = require('../lib/market/catalog');
  const l = { title: 'Front brake pads', brand: 'Bosch', partNo: 'BP-1', fitment: [{ type: 'car', make: 'Maruti Suzuki', model: 'Swift', yearFrom: 2011, yearTo: 2017 }, { type: 'car', make: 'Hyundai', model: 'i20', yearFrom: 2018, yearTo: 2024 }] };
  const ix = ctl.indexOf(l, 'Brakes');
  assert.strictEqual(ctl.scoreOf(ix, l, ctl.parseQuery('swift 2020')), 0, 'Swift rows end in 2017; the 2020 row is an i20');
  assert.ok(ctl.scoreOf(ix, l, ctl.parseQuery('swift 2015')) > 0);
  const y = { title: 'Gasket', brand: 'Victor', partNo: '2019', fitment: [{ type: 'car', yearFrom: 1990, yearTo: 1995 }] };
  assert.ok(ctl.scoreOf(ctl.indexOf(y, 'Engine'), y, ctl.parseQuery('2019')) >= 100, 'a part number that looks like a year');
  assert.strictEqual(ctl.scoreOf(ix, l, ctl.parseQuery('brake pads XK99Z')), 0, 'an unknown letter-digit part number rules it out');
  assert.ok(ctl.scoreOf(ix, l, ctl.parseQuery('brake pads 155')) > 0, 'a bare number is optional');
  assert.strictEqual((await sA.api('/api/market/seller/listings/bulk', { csv: 'sku,title\n"A,broken' })).data.error, 'csv_bad');
  const r = (await sA.api('/api/market/seller/listings/bulk', { csv: 'sku,price\nUSED-X,12abc' })).data;
  assert.strictEqual(r.report[0].error, 'bad_number');
});

test('suspending a seller takes their listings down', async () => {
  await admin.api('/api/market/admin/sellers/' + sB.user.id, { action: 'suspend', reason: 'fake goods' });
  assert.strictEqual((await call()('/api/market/listings/' + L.helmet)).status, 404);
  assert.ok(!(await call()('/api/market/search?cat=accessories')).data.items.some((x) => x.sellerId === sB.user.id));
  assert.strictEqual((await sB.api('/api/market/seller/listings/' + L.helmet, { action: 'resume' })).data.error, 'seller_not_approved', 'a suspended seller cannot put listings back');
});
