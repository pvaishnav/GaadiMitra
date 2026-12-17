'use strict';
/*
 * Pan-India courier through Shiprocket (SHIPROCKET_EMAIL + SHIPROCKET_PASSWORD of an API user).
 * Without them, or with SHIPPING_PROVIDER=sandbox, a built-in rate card and fake AWB numbers are used,
 * so checkout, labels and tracking can be tried end to end.
 *
 *   rate({ fromPin, toPin, weightKg, cod })        -> { fee, etdDays, courierId, courier }
 *   createShipment({ order, seller, address })     -> { shipmentId, awb, courier, labelUrl }
 *   statusOf(webhookBody)                          -> 'shipped' | 'delivered' | 'rto' | 'cancelled' | null
 */
const log = require('../log');

const API = () => (process.env.SHIPROCKET_API_BASE || 'https://apiv2.shiprocket.in').replace(/\/+$/, '');
const live = () => process.env.SHIPPING_PROVIDER !== 'sandbox' && !!(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD);
const PIN = /^[1-9]\d{5}$/;

let token = null; let tokenAt = 0;
async function auth() {
  if (token && Date.now() - tokenAt < 8 * 86400000) return token; // tokens last 10 days
  const r = await fetch(API() + '/v1/external/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.SHIPROCKET_EMAIL, password: process.env.SHIPROCKET_PASSWORD }), signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Object.assign(new Error('shipping_auth_failed'), { status: 502 });
  token = (await r.json()).token; tokenAt = Date.now();
  return token;
}
async function call(method, p, body) {
  const r = await fetch(API() + p, {
    method, headers: { Authorization: 'Bearer ' + await auth(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  if (r.status === 401) { token = null; }
  if (!r.ok) { log('warn', 'shiprocket error', { path: p, status: r.status }); throw Object.assign(new Error('shipping_failed'), { status: 502, detail: r.status }); }
  return r.json();
}

// Sandbox rate card: per 0.5 kg slab, same state cheaper than across states; COD adds a fee.
function sandboxRate({ fromPin, toPin, weightKg, cod, surface }) {
  const slabs = Math.max(1, Math.ceil((weightKg || 0.5) / 0.5));
  const sameZone = String(fromPin).slice(0, 2) === String(toPin).slice(0, 2);
  const base = sameZone ? 45 : 65; const more = sameZone ? 35 : 50;
  return { fee: base + more * (slabs - 1) + (cod ? 40 : 0), etdDays: (sameZone ? 2 : 5) + (surface ? 2 : 0), courierId: 0, courier: surface ? 'Sandbox Surface' : 'Sandbox Express' };
}

async function rate(q) {
  if (!PIN.test(String(q.fromPin)) || !PIN.test(String(q.toPin))) return null;
  if (!live()) return sandboxRate(q);
  const qs = new URLSearchParams({ pickup_postcode: q.fromPin, delivery_postcode: q.toPin, weight: String(Math.max(0.1, q.weightKg || 0.5)), cod: q.cod ? '1' : '0' });
  const out = await call('GET', '/v1/external/courier/serviceability/?' + qs);
  // dangerous goods (batteries, fluids, aerosols) go only by surface couriers
  const list = ((out && out.data && out.data.available_courier_companies) || []).filter((c) => !q.surface || c.is_surface === true || c.mode === 0 || /surface/i.test(String(c.courier_name || '')));
  if (!list.length) return null; // the pincode is not served (by surface, for dangerous goods)
  const rec = out.data.recommended_courier_company_id;
  const best = list.find((c) => c.courier_company_id === rec) || list.slice().sort((a, b) => a.rate - b.rate)[0];
  if (q.surface && best === undefined) return null;
  return { fee: Math.ceil(Number(best.rate) + (q.cod ? Number(best.cod_charges || 0) : 0)), etdDays: Number(best.estimated_delivery_days) || null, courierId: best.courier_company_id, courier: best.courier_name };
}

/**
 * Books the courier in stages that can be retried: the Shiprocket order (once: `prev.shipmentId` is reused), the AWB,
 * then pickup and label. Returns what it has; an order counts as shipped only once it has an AWB.
 */
async function createShipment({ order, seller, address, prev }) {
  if (!live()) {
    const awb = 'SBX' + String(order.id).replace(/\D/g, '').padStart(9, '0');
    return { shipmentId: 'sbx-' + order.id, awb, courier: 'Sandbox Express', labelUrl: null, sandbox: true };
  }
  let shipmentId = prev && prev.shipmentId; let srOrderId = prev && prev.srOrderId;
  if (!shipmentId) { // a timed-out earlier try may have created it: look it up by our order id before creating again
    const found = await lookup(order.id);
    if (found) ({ shipmentId, srOrderId } = found);
  }
  if (!shipmentId) {
    const created = await call('POST', '/v1/external/orders/create/adhoc', {
      order_id: order.id, order_date: order.createdAt.slice(0, 16).replace('T', ' '), pickup_location: (order.invoiceSeller && order.invoiceSeller.pickupNickname) || seller.pickupNickname || 'Primary',
      billing_customer_name: address.name, billing_last_name: '', billing_address: address.line1, billing_address_2: address.line2 || '',
      billing_city: address.city, billing_pincode: address.pin, billing_state: address.state, billing_country: 'India', billing_phone: address.phone,
      shipping_is_billing: true,
      order_items: order.items.map((i) => ({ name: i.title.slice(0, 100), sku: i.sku || i.listingId, units: i.qty, selling_price: i.price, hsn: i.hsn || '' })),
      payment_method: order.payMethod === 'cod' ? 'COD' : 'Prepaid', sub_total: order.itemsTotal, shipping_charges: order.shippingFee,
      length: order.dims.l, breadth: order.dims.b, height: order.dims.h, weight: order.weightKg,
    });
    shipmentId = String(created.shipment_id); srOrderId = created.order_id ? String(created.order_id) : null;
  }
  let awb = prev && prev.awb; let courier = prev && prev.courier;
  if (!awb) {
    const awbOut = await call('POST', '/v1/external/courier/assign/awb', { shipment_id: shipmentId, ...(order.courierId ? { courier_id: order.courierId } : {}) }).catch(() => null);
    const d = (awbOut && awbOut.response && awbOut.response.data) || {};
    awb = d.awb_code || null; courier = d.courier_name || null;
  }
  if (!awb) return { shipmentId, srOrderId, awb: null };
  return { shipmentId, srOrderId, awb, courier, ...(await finishBooking({ ...prev, shipmentId })) };
}

/** Pickup request and label, each retried on its own until it has worked (a failure here leaves the AWB in place). */
async function finishBooking(sh) {
  if (!live() || sh.sandbox || sh.self) return { pickupScheduled: true, labelUrl: sh.labelUrl || null };
  const pickup = sh.pickupScheduled ? { pickup_status: 1 } : await call('POST', '/v1/external/courier/generate/pickup', { shipment_id: [sh.shipmentId] }).catch(() => null);
  const label = sh.labelUrl ? { label_url: sh.labelUrl } : await call('POST', '/v1/external/courier/generate/label', { shipment_id: [sh.shipmentId] }).catch(() => null);
  return { pickupScheduled: !!(pickup && pickup.pickup_status), labelUrl: (label && label.label_url) || null };
}

/** Our order or return id as Shiprocket knows it (the channel order id), to resume after a call whose answer was lost. */
async function lookup(ref, strict) {
  const out = strict ? await call('GET', '/v1/external/orders?search=' + encodeURIComponent(ref)) // an error here must not read as "no booking"
    : await call('GET', '/v1/external/orders?search=' + encodeURIComponent(ref)).catch(() => null);
  const hit = out && Array.isArray(out.data) && out.data.find((x) => String(x.channel_order_id) === String(ref));
  const sh = hit && hit.shipments && hit.shipments[0];
  return sh ? { shipmentId: String(sh.id), srOrderId: String(hit.id), awb: sh.awb || null, courier: sh.courier || null } : null;
}

/** Cancels a Shiprocket order that was booked for an order we cancelled before it shipped. */
async function cancelShipment(sh) {
  if (!live() || !sh || sh.sandbox || sh.self) return true;
  let id = sh.srOrderId;
  if (!id) { const found = await lookup(sh.ref, true); if (!found) return true; id = found.srOrderId; } // looked up and not there: nothing to call off
  if (!id) return true;
  await call('POST', '/v1/external/orders/cancel', { ids: [Number(id)] });
  return true;
}

/** A reverse pickup from the buyer back to the seller for an approved return; resumes an earlier booking (`prev`) that got no AWB. */
async function createReturn({ ret, order, seller, prev }) {
  if (!live()) return { awb: 'SBXR' + String(ret.id).replace(/\D/g, '').padStart(8, '0'), courier: 'Sandbox Express', sandbox: true };
  let had = prev && prev.shipmentId ? prev : await lookup(ret.id);
  if (had && had.shipmentId && !had.awb) {
    const awbOut = await call('POST', '/v1/external/courier/assign/awb', { shipment_id: had.shipmentId, is_return: 1 }).catch(() => null);
    const d = (awbOut && awbOut.response && awbOut.response.data) || {};
    had = { ...had, awb: d.awb_code || null, courier: d.courier_name || had.courier || null };
  }
  if (had && had.shipmentId) return { shipmentId: had.shipmentId, srOrderId: had.srOrderId || null, awb: had.awb || null, courier: had.courier || null };
  const a = order.address; const p = seller.pickup;
  const out = await call('POST', '/v1/external/orders/create/return', {
    order_id: ret.id, order_date: new Date().toISOString().slice(0, 10), pickup_customer_name: a.name, pickup_address: a.line1, pickup_address_2: a.line2 || '', pickup_city: a.city,
    pickup_state: a.state, pickup_country: 'India', pickup_pincode: a.pin, pickup_phone: a.phone,
    shipping_customer_name: seller.displayName, shipping_address: p.line1, shipping_city: p.city, shipping_state: p.state, shipping_country: 'India', shipping_pincode: p.pin, shipping_phone: p.phone,
    order_items: ret.lines.map((l) => ({ name: l.title.slice(0, 100), sku: l.listingId, units: l.qty, selling_price: l.price })),
    payment_method: 'Prepaid', sub_total: ret.value, length: order.dims.l, breadth: order.dims.b, height: order.dims.h, weight: order.weightKg,
  });
  return { shipmentId: out.shipment_id ? String(out.shipment_id) : null, srOrderId: out.order_id ? String(out.order_id) : null, awb: out.awb_code || null, courier: out.courier_name || null };
}

/** Registers a seller's pickup address with Shiprocket once; returns the pickup location name to use on their orders. */
async function addPickup(seller, version) {
  // a new name for each approved address: Shiprocket keeps old locations, so an old name would still point at the old address
  const nickname = ('GM-' + String(seller.id).replace(/\W/g, '') + '-v' + (version || 1)).slice(0, 36);
  if (!live()) return nickname;
  const p = seller.pickup;
  await call('POST', '/v1/external/settings/company/addpickup', {
    pickup_location: nickname, name: seller.displayName.slice(0, 50), email: process.env.SHIPROCKET_PICKUP_EMAIL || process.env.SHIPROCKET_EMAIL, phone: p.phone,
    address: (p.line1 + (p.line2 ? ', ' + p.line2 : '')).padEnd(10, ' ').slice(0, 80), city: p.city, state: p.state, country: 'India', pin_code: p.pin,
  }).catch(async (e) => {
    if (Number(e.detail) !== 422) throw e;
    // 422: the name exists. Accept it only if it is this address (an earlier try of this same approval created it)
    const list = await call('GET', '/v1/external/settings/company/pickup');
    const rows = (list && list.data && list.data.shipping_address) || [];
    const mine = rows.find((x) => x.pickup_location === nickname);
    if (!mine || String(mine.pin_code) !== String(p.pin)) throw Object.assign(new Error('pickup_mismatch'), { status: 502 });
  });
  return nickname;
}

/** Shiprocket's tracking webhook: map its status words to ours. RTO is split: started (on its way back) and delivered (back with the seller). */
function statusOf(body) {
  const st = String((body && (body.current_status || body.shipment_status)) || '').toUpperCase().trim();
  if (!st) return null;
  if (/^RTO[ _-]?DELIVERED$/.test(st)) return 'rto_delivered';
  if (/^RTO/.test(st)) return 'rto_started';
  if (st === 'DELIVERED') return 'delivered';
  if (/^CANCEL/.test(st)) return 'cancelled';
  if (/PICKED UP|IN TRANSIT|SHIPPED|OUT FOR DELIVERY|REACHED|PICKUP/.test(st)) return 'moving';
  return null;
}

module.exports = { live, rate, createShipment, finishBooking, createReturn, cancelShipment, lookup, addPickup, statusOf, sandboxRate, PIN };
