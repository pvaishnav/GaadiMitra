'use strict';
// Stock, minimum order and delivery fee, returns and refunds, GST invoices.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const os = require('os');
const path = require('path');

const refunds = []; let failRefunds = 0;
const fakeRzp = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    const m = req.url.match(/^\/v1\/payments\/([^/]+)\/refund$/);
    if (m && failRefunds > 0) { failRefunds--; res.writeHead(500); return res.end('{}'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    if (m) { const o = JSON.parse(b); refunds.push({ payment: m[1], amount: o.amount }); return res.end(JSON.stringify({ id: 'rfnd_' + crypto.randomBytes(4).toString('hex'), amount: o.amount })); }
    const o = JSON.parse(b); res.end(JSON.stringify({ id: 'order_' + crypto.randomBytes(6).toString('hex'), amount: o.amount, currency: 'INR', status: 'created' }));
  });
});
process.env.DATA_DIR = path.join(os.tmpdir(), 'gm-test-ops-' + process.pid);
require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.env.ADMIN_PHONES = '9000000001'; process.env.ACCOUNTANT_PHONES = '9000000002';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key'; process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
process.env.NO_SWEEPER = '1'; process.env.OTP_IP_LIMIT = '300';
process.env.MIN_ORDER_RS = '200'; process.env.DELIVERY_FEE_RS = '40'; process.env.FREE_DELIVERY_ABOVE_RS = '1000';
process.env.SELLER_NAME = 'Gaadi Mitra Traders'; process.env.SELLER_GSTIN = '22AAAAA0000A1Z5'; process.env.SELLER_ADDRESS = 'Transport Nagar, Raipur';
delete process.env.AUTO_APPROVE;
const server = require('../server');
let base;
test.before(async () => { await new Promise((r) => fakeRzp.listen(0, '127.0.0.1', r)); process.env.RAZORPAY_API_BASE = 'http://127.0.0.1:' + fakeRzp.address().port; await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port; });
test.after(() => { server.close(); fakeRzp.close(); });

const call = (cookie) => async (p, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch (e) { data = t; } return { status: r.status, data, type: r.headers.get('content-type') };
};
async function signIn(phone, role, name) {
  const otp = await call()('/api/auth/otp', { phone });
  const r = await fetch(base + '/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, code: otp.data.devCode, name, role }) });
  assert.strictEqual(r.status, 200);
  return { api: call(r.headers.get('set-cookie').split(';')[0]), user: (await r.json()).user };
}
const RAIPUR = { lat: 21.2514, lng: 81.6296 };
let admin, acct, wh, shop2, rider, cust;
const order = (who, code, qty) => who.api('/api/orders', { state: 'Chhattisgarh', catalogueCode: code, qty, vehicle: 'Tata 407', loc: RAIPUR });

test('setup: warehouse, a partner store, a rider and a customer', async () => {
  admin = await signIn('9000000001', 'customer', 'Owner'); acct = await signIn('9000000002', 'customer', 'Accounts');
  wh = await signIn('9844400001', 'shop', 'Raipur Warehouse'); shop2 = await signIn('9844400002', 'shop', 'Partner Store'); rider = await signIn('9855500001', 'rider', 'Rider');
  cust = await signIn('9811100601', 'customer', 'Buyer');
  for (const p of [wh, shop2, rider]) await admin.api('/api/admin/users/' + p.user.id, { approved: true });
  await admin.api('/api/admin/users/' + wh.user.id, { isWarehouse: true });
  await wh.api('/api/me', { loc: { lat: 21.28, lng: 81.67 }, radiusKm: 150 }); await shop2.api('/api/me', { loc: { lat: 21.26, lng: 81.64 }, radiusKm: 30 });
});

test('minimum order and delivery fee: small orders pay delivery, big orders are free, tiny orders are refused', async () => {
  const tiny = await order(cust, 'CI-25-723', 1); // a ₹3 lock knob
  assert.strictEqual(tiny.status, 409); assert.strictEqual(tiny.data.error, 'below_minimum'); assert.strictEqual(tiny.data.min, 200);
  const small = (await order(cust, 'CI-28-5415', 1)).data; // fuel tank cap about ₹223
  assert.strictEqual(small.deliveryFee, 40); assert.strictEqual(small.total, small.itemsTotal + 40);
  const big = (await order(cust, 'CI-40-9751', 2)).data; // 2 x ₹1,094
  assert.deepStrictEqual([big.itemsTotal, big.deliveryFee, big.total], [2188, 0, 2188]);
  for (const o of [small, big]) await cust.api(`/api/orders/${o.id}/status`, { status: 'cancelled' });
});

test('stock: a store that has run out is skipped; accepting reserves; cancelling puts it back', async () => {
  assert.deepStrictEqual((await shop2.api('/api/shop/stock', { rows: [{ code: 'CI-40-9751', qty: 3 }, { code: 'ci-28-5415', qty: 10 }, { code: 'NOT-A-PART', qty: 1 }] })).data, { saved: 2, rejected: ['NOT-A-PART'] });
  await wh.api('/api/shop/stock', { rows: [{ code: 'CI-40-9751', qty: 1 }] }); // the warehouse has only one
  const two = (await order(cust, 'CI-40-9751', 2)).data;
  assert.strictEqual(two.offer.shop.id, shop2.user.id, 'two pieces: the warehouse has one, so the partner store gets the offer');
  assert.strictEqual((await shop2.api(`/api/orders/${two.id}/offer`, { action: 'accept' })).data.status, 'placed');
  assert.strictEqual((await shop2.api('/api/shop/stock')).data.find((x) => x.code === 'CI-40-9751').qty, 1, '3 minus the 2 reserved');
  await cust.api(`/api/orders/${two.id}/status`, { status: 'cancelled' });
  assert.strictEqual((await shop2.api('/api/shop/stock')).data.find((x) => x.code === 'CI-40-9751').qty, 3, 'cancelled before dispatch: stock returns');
  await shop2.api('/api/shop/stock', { rows: [{ code: 'CI-40-9751', qty: 0 }] });
  const none = (await order(cust, 'CI-40-9751', 2)).data; // warehouse has 1, partner 0
  assert.strictEqual(none.status, 'no_store', 'nobody can supply it');
  await wh.api('/api/shop/stock', { rows: [{ code: 'CI-40-9751', qty: null }] }); // no figure = not tracked = always available
  const ok = (await order(cust, 'CI-40-9751', 2)).data;
  assert.strictEqual(ok.offer.shop.warehouse, true);
  await cust.api(`/api/orders/${ok.id}/status`, { status: 'cancelled' });
});

let delivered;
// at the door: the rider collects what is due, then enters the customer's code
const dcode = async (id) => {
  const o = (await cust.api('/api/orders/' + id)).data;
  if (o.due > 0) await rider.api('/api/payments/offline', { contextType: 'order', contextId: id, amount: o.due, method: 'cash' });
  return { status: 'delivered', code: o.deliveryCode };
};
test('delivered warehouse order: GST invoice with consecutive numbers', async () => {
  const o = (await order(cust, 'CI-40-9751', 2)).data;
  await wh.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  // paid online, then delivered
  const pay = (await cust.api('/api/payments/razorpay/order', { contextType: 'order', contextId: o.id })).data;
  const sig = crypto.createHmac('sha256', 'rzp_test_secret').update(pay.orderId + '|pay_ops1').digest('hex');
  await cust.api('/api/payments/razorpay/verify', { razorpay_order_id: pay.orderId, razorpay_payment_id: 'pay_ops1', razorpay_signature: sig });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'packed' });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id });
  await rider.api(`/api/orders/${o.id}/status`, await dcode(o.id));
  delivered = o;
  assert.strictEqual((await shop2.api(`/api/orders/${o.id}/invoice`)).status, 403, 'only the buyer, the seller and staff');
  const inv = await cust.api(`/api/orders/${o.id}/invoice`);
  assert.strictEqual(inv.status, 200); assert.match(inv.type, /text\/html/);
  assert.match(inv.data, /GM\/\d\d-\d\d\/00001/); assert.match(inv.data, /22AAAAA0000A1Z5/); assert.match(inv.data, /CGST 9%/);
  assert.match(inv.data, /₹1,854\.00/, 'taxable value: 2 x ₹927'); assert.match(inv.data, /₹167\.00/, 'GST ₹334 split into ₹167 CGST and ₹167 SGST');
  assert.strictEqual((await cust.api(`/api/orders/${o.id}/invoice`)).data.match(/GM\/\d\d-\d\d\/\d+/)[0], inv.data.match(/GM\/\d\d-\d\d\/\d+/)[0], 'the number is fixed once issued');
  assert.doesNotMatch(inv.data.replace('<script src="/invoice.js"></script>', ''), /<script|\son\w+=/i, 'no other script or inline handler (CSP): only the print helper from our own origin');
  const o2 = (await order(cust, 'CI-40-9751', 1)).data; await wh.api(`/api/orders/${o2.id}/offer`, { action: 'accept' });
  await wh.api(`/api/orders/${o2.id}/status`, { status: 'packed' }); await wh.api(`/api/orders/${o2.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id }); await rider.api(`/api/orders/${o2.id}/status`, await dcode(o2.id));
  assert.match((await cust.api(`/api/orders/${o2.id}/invoice`)).data, /GM\/\d\d-\d\d\/00002/, 'consecutive');
});

test('returns: window, fault vs no-fault refund, stock back, real Razorpay refund, wrong-fit report', async () => {
  const mine = (await cust.api('/api/orders/' + delivered.id)).data;
  assert.strictEqual(mine.returnOpen, true);
  assert.strictEqual((await cust.api(`/api/orders/${delivered.id}/return`, { reason: 'because' })).data.error, 'bad_reason');
  assert.strictEqual((await shop2.api(`/api/orders/${delivered.id}/return`, { reason: 'wrong_fit' })).status, 404);
  const ret = (await cust.api(`/api/orders/${delivered.id}/return`, { reason: 'wrong_fit', qty: 1, note: 'does not fit my 407' })).data;
  assert.strictEqual(ret.refundDue, 1094, 'one piece, no restocking fee, no delivery fee to refund on a partial return');
  assert.strictEqual((await cust.api(`/api/orders/${delivered.id}/return`, { reason: 'damaged' })).data.error, 'return_exists');
  assert.strictEqual((await cust.api(`/api/returns/${ret.id}/decide`, { action: 'approve' })).status, 404, 'the customer cannot approve their own return');
  assert.strictEqual((await acct.api(`/api/returns/${ret.id}/refund`, {})).data.error, 'bad_transition', 'not before the part is back');
  assert.strictEqual((await wh.api(`/api/returns/${ret.id}/decide`, { action: 'approve' })).data.status, 'approved');
  await wh.api('/api/shop/stock', { rows: [{ code: 'CI-40-9751', qty: 5 }] });
  assert.strictEqual((await wh.api(`/api/returns/${ret.id}/received`, { resellable: true })).data.status, 'received');
  assert.strictEqual((await wh.api('/api/shop/stock')).data.find((x) => x.code === 'CI-40-9751').qty, 6, 'a resellable part goes back on the shelf');
  assert.strictEqual((await wh.api(`/api/returns/${ret.id}/refund`, {})).status, 403, 'only the accountant or owner refunds money');
  failRefunds = 1;
  const failed = await acct.api(`/api/returns/${ret.id}/refund`, {});
  assert.deepStrictEqual([failed.status, failed.data.error], [502, 'refund_failed']);
  const stuck = (await acct.api('/api/returns')).data.find((x) => x.id === ret.id);
  assert.deepStrictEqual([stuck.status, !!stuck.refundError], ['received', true], 'the failure is shown and the return can be retried');
  const rf = (await acct.api(`/api/returns/${ret.id}/refund`, {})).data;
  assert.deepStrictEqual([rf.status, rf.refundAmount, rf.refundMethod], ['refunded', 1094, 'razorpay']);
  assert.deepStrictEqual(refunds, [{ payment: 'pay_ops1', amount: 109400 }], 'Razorpay was asked for exactly ₹1,094');
  assert.strictEqual((await acct.api(`/api/returns/${ret.id}/refund`, {})).status, 409, 'cannot refund twice');
  const rep = (await admin.api('/api/admin/returns/report')).data;
  assert.deepStrictEqual([rep.returns, rep.byReason.wrong_fit, rep.wrongFit[0].code, rep.wrongFit[0].vehicles['Tata 407']], [1, 1, 'CI-40-9751', 1], 'wrong-fit returns point at catalogue entries to fix');
  assert.strictEqual((await call()('/api/returns')).status, 401);
});

test('returns: "not needed" costs a restocking fee, and the window closes', async () => {
  const o = (await order(cust, 'CI-40-9751', 1)).data; await wh.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'packed' }); await wh.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id }); await rider.api(`/api/orders/${o.id}/status`, await dcode(o.id));
  await wh.api('/api/payments/offline', { contextType: 'order', contextId: o.id, amount: 1094, method: 'cash' });
  const r = (await cust.api(`/api/orders/${o.id}/return`, { reason: 'not_needed' })).data;
  assert.strictEqual(r.refundDue, Math.round(1094 * 0.9), '10% restocking fee');
  await wh.api(`/api/returns/${r.id}/decide`, { action: 'approve' }); await wh.api(`/api/returns/${r.id}/received`, { resellable: false });
  assert.strictEqual((await acct.api(`/api/returns/${r.id}/refund`, {})).data.error, 'reference_required_for_manual_refund', 'cash is refunded by hand and needs a reference');
  const done = (await acct.api(`/api/returns/${r.id}/refund`, { reference: 'cash handed back, receipt 12' })).data;
  assert.deepStrictEqual([done.status, done.refundMethod], ['refunded', 'manual']);
  // an old delivery can no longer be returned
  const store = require('../lib/store'); const old = (await order(cust, 'CI-40-9751', 1)).data;
  await wh.api(`/api/orders/${old.id}/offer`, { action: 'accept' }); await wh.api(`/api/orders/${old.id}/status`, { status: 'packed' }); await wh.api(`/api/orders/${old.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id }); await rider.api(`/api/orders/${old.id}/status`, await dcode(old.id));
  await store.update('orders', old.id, { deliveredAt: new Date(Date.now() - 9 * 86400000).toISOString() });
  assert.strictEqual((await cust.api(`/api/orders/${old.id}/return`, { reason: 'wrong_fit' })).data.error, 'return_closed');
});

test('the invoice is fixed at delivery: a GSTIN added later does not rewrite it; an out-of-state GSTIN means IGST', async () => {
  assert.strictEqual((await cust.api('/api/me', { gstin: '123' })).data.error, 'bad_gstin');
  assert.strictEqual((await cust.api('/api/me', { gstin: '22BBBBB1111B1Z6' })).status, 200);
  const old = (await cust.api(`/api/orders/${delivered.id}/invoice`)).data;
  assert.match(old, /Unregistered buyer/, 'issued before the GSTIN was added: unchanged');
  const deliver = async () => {
    const o = (await order(cust, 'CI-40-9751', 1)).data;
    await wh.api(`/api/orders/${o.id}/offer`, { action: 'accept' }); await wh.api(`/api/orders/${o.id}/status`, { status: 'packed' });
    await wh.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id }); await rider.api(`/api/orders/${o.id}/status`, await dcode(o.id));
    return (await cust.api(`/api/orders/${o.id}/invoice`)).data;
  };
  const local = await deliver();
  assert.match(local, /GSTIN: 22BBBBB1111B1Z6/); assert.match(local, /CGST 9%/); assert.match(local, /Place of supply: Chhattisgarh \(22\)/);
  await cust.api('/api/me', { gstin: '27CCCCC2222C1Z7' });
  const inter = await deliver();
  assert.match(inter, /Place of supply: Maharashtra \(27\)/); assert.match(inter, /IGST 18%/); assert.doesNotMatch(inter, /CGST/);
  assert.match(inter, /Inter-state supply: IGST charged/);
  await cust.api('/api/me', { gstin: '' });
});

test('a disputed cash payment stops counting until staff decide', async () => {
  const o = (await order(cust, 'CI-40-9751', 1)).data; await wh.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'packed' }); await wh.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id });
  await rider.api(`/api/orders/${o.id}/status`, await dcode(o.id));
  const p = (await cust.api('/api/payments')).data.find((x) => x.contextId === o.id);
  assert.strictEqual(p.status, 'recorded');
  assert.strictEqual((await cust.api(`/api/payments/${p.id}/dispute`, { note: 'never paid' })).data.status, 'disputed');
  assert.strictEqual((await cust.api('/api/orders/' + o.id)).data.due, p.amount, 'the amount is due again');
  assert.strictEqual((await acct.api(`/api/payments/${p.id}/reconcile`, {})).data.error, 'resolve_dispute_first');
  assert.strictEqual((await cust.api(`/api/payments/${p.id}/resolve`, { valid: true })).status, 403, 'the customer cannot decide');
  assert.strictEqual((await acct.api(`/api/payments/${p.id}/resolve`, { valid: true })).data.status, 'confirmed');
  assert.strictEqual((await cust.api('/api/orders/' + o.id)).data.due, 0);
});

test('cancelling after packing or payment: the store or staff cancel with a reason, stock comes back, the rider is let go, paid money is owed back', async () => {
  await wh.api('/api/shop/stock', { rows: [{ code: 'CI-40-9751', qty: 5 }] });
  const o = (await order(cust, 'CI-40-9751', 1)).data;
  assert.strictEqual(o.deliveryDate, new Date(Date.now() + 5.5 * 3600000 + 86400000).toISOString().slice(0, 10), 'the due day is stored as a date in India');
  await wh.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'packed' });
  await rider.api('/api/rider/status', { online: true, lat: 21.28, lng: 81.67 });
  // the customer cannot cancel packed parts directly; they ask, the store decides
  let v = (await cust.api('/api/orders/' + o.id)).data;
  assert.deepStrictEqual([v.canCancel, v.canRequestCancel], [false, true]);
  assert.strictEqual((await cust.api(`/api/orders/${o.id}/status`, { status: 'cancelled' })).data.error, 'bad_transition');
  assert.strictEqual((await cust.api(`/api/orders/${o.id}/status`, { status: 'cancel_request' })).data.error, 'reason_required');
  await cust.api(`/api/orders/${o.id}/status`, { status: 'cancel_request', reason: 'Fixed it myself' });
  assert.strictEqual((await wh.api('/api/orders/' + o.id)).data.canDecideCancel, true);
  assert.strictEqual((await wh.api(`/api/orders/${o.id}/status`, { status: 'cancel_declined', reason: 'Already on the way' })).data.cancelRequest.decided, 'declined');
  // the store cannot fulfil: a reason is needed once accepted; stock goes back
  const before = (await wh.api('/api/shop/stock')).data.find((x) => x.code === 'CI-40-9751').qty;
  assert.strictEqual((await wh.api(`/api/orders/${o.id}/status`, { status: 'cancelled' })).data.error, 'reason_required');
  const cx = (await wh.api(`/api/orders/${o.id}/status`, { status: 'cancelled', reason: 'Damaged in the godown' })).data;
  assert.deepStrictEqual([cx.status, cx.cancelReason, cx.riderId || null], ['cancelled', 'Damaged in the godown', null]);
  assert.strictEqual((await wh.api('/api/shop/stock')).data.find((x) => x.code === 'CI-40-9751').qty, before + 1, 'stock released');
  // a paid order that the store cancels shows the money as owed back
  const p = (await order(cust, 'CI-40-9751', 1)).data;
  await wh.api(`/api/orders/${p.id}/offer`, { action: 'accept' });
  const cash = (await wh.api('/api/payments/offline', { contextType: 'order', contextId: p.id, amount: 1094, method: 'cash' })).data;
  await cust.api(`/api/payments/${cash.id}/confirm`, {});
  assert.strictEqual((await cust.api('/api/orders/' + p.id)).data.canCancel, false, 'paid: the customer asks instead');
  await admin.api(`/api/orders/${p.id}/status`, { status: 'cancelled', reason: 'Out of stock everywhere' });
  const paidView = (await cust.api('/api/orders/' + p.id)).data;
  assert.deepStrictEqual([paidView.status, paidView.refundOwed, paidView.due], ['cancelled', 1094, 0]);
  assert.strictEqual((await cust.api('/api/payments/offline', { contextType: 'order', contextId: p.id, amount: 10, method: 'upi_direct', reference: '412345670000' })).data.error, 'order_closed');
  // staff pay it back in parts; the same reference twice is one refund, even when sent together
  await Promise.all([acct.api(`/api/admin/orders/${p.id}/refund`, { amount: 600, reference: 'UPI 5551' }), acct.api(`/api/admin/orders/${p.id}/refund`, { amount: 600, reference: 'UPI 5551' })]);
  let after = (await cust.api('/api/orders/' + p.id)).data;
  assert.deepStrictEqual([after.refunded, after.refundOwed, after.refunds.length], [600, 494, 1]);
  await acct.api(`/api/admin/orders/${p.id}/refund`, { reference: 'UPI 5552' });
  after = (await cust.api('/api/orders/' + p.id)).data;
  assert.deepStrictEqual([after.refunded, after.refundOwed], [1094, 0]);
});

test('a return is received first, then the store says whether it can be sold again', async () => {
  const o = (await order(cust, 'CI-40-9751', 1)).data; await wh.api(`/api/orders/${o.id}/offer`, { action: 'accept' });
  await wh.api(`/api/orders/${o.id}/status`, { status: 'packed' }); await wh.api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: rider.user.id }); await rider.api(`/api/orders/${o.id}/status`, await dcode(o.id));
  const r = (await cust.api(`/api/orders/${o.id}/return`, { reason: 'wrong_fit' })).data;
  assert.strictEqual((await wh.api(`/api/returns/${r.id}/condition`, { resellable: true })).data.error, 'bad_transition', 'not before it is back');
  await wh.api(`/api/returns/${r.id}/decide`, { action: 'approve' });
  const got = (await wh.api(`/api/returns/${r.id}/received`, {})).data;
  assert.deepStrictEqual([got.status, got.resellable], ['received', null], 'received, condition not decided yet');
  const before = (await wh.api('/api/shop/stock')).data.find((x) => x.code === 'CI-40-9751').qty;
  assert.strictEqual((await wh.api(`/api/returns/${r.id}/condition`, { resellable: true })).data.resellable, true);
  assert.strictEqual((await wh.api('/api/shop/stock')).data.find((x) => x.code === 'CI-40-9751').qty, before + 1, 'back on the shelf');
  assert.strictEqual((await wh.api(`/api/returns/${r.id}/condition`, { resellable: false })).data.error, 'bad_transition', 'decided once');
});
