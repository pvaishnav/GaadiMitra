'use strict';
/*
 * Razorpay (UPI, cards, net banking, wallets) for online payments.
 *  - The server creates a Razorpay order for the amount it calculates itself (never the client's number).
 *  - The checkout result is accepted only if its signature checks out with the key secret.
 *  - The webhook (payment.captured / payment.failed) is the final word and is signature-checked too.
 * Without RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, online payment is switched off and the app
 * offers cash and other offline payments only.
 */
const crypto = require('crypto');
const { safeEqual } = require('./security');

const API = () => (process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com').replace(/\/+$/, '');
const enabled = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
const keyId = () => process.env.RAZORPAY_KEY_ID || null;

async function createOrder({ amountRupees, receipt, notes }) {
  const auth = Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64');
  const r = await fetch(API() + '/v1/orders', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: Math.round(amountRupees * 100), currency: 'INR', receipt: String(receipt).slice(0, 40), notes: notes || {} }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Object.assign(new Error('razorpay_order_failed'), { status: 502, detail: r.status });
  return r.json();
}

/** Refund part or all of a captured payment (amount in rupees). */
async function refund(paymentId, amountRupees, notes) {
  const auth = Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString('base64');
  const r = await fetch(API() + '/v1/payments/' + encodeURIComponent(paymentId) + '/refund', {
    method: 'POST', headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: Math.round(amountRupees * 100), notes: notes || {} }), signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Object.assign(new Error('razorpay_refund_failed'), { status: 502, detail: r.status });
  return r.json();
}

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

/** Signature from Checkout: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
function verifyCheckout(orderId, paymentId, signature) {
  if (!enabled() || !orderId || !paymentId || !signature) return false;
  return safeEqual(hmac(process.env.RAZORPAY_KEY_SECRET, orderId + '|' + paymentId), String(signature));
}

/** Webhook signature: HMAC_SHA256(raw request body, webhook secret). */
function verifyWebhook(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  return safeEqual(hmac(secret, rawBody), String(signature));
}

const OFFLINE_METHODS = ['cash', 'upi_direct', 'bank_transfer', 'cheque'];

module.exports = { enabled, keyId, createOrder, refund, verifyCheckout, verifyWebhook, OFFLINE_METHODS, hmac };
