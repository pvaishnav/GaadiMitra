'use strict';
/*
 * Marketplace money. Prices are what the buyer pays, GST included (as printed on the MRP).
 * All amounts are whole rupees except the tax split, kept to paise.
 *
 * What a seller is paid for one order (settle):
 *   items + shipping charged to the buyer
 *   - the courier's cost (the platform books the courier)
 *   - commission (category %, of the item price) and 18% GST on it
 *   - GST TCS (section 52, MARKET_TCS_PCT of the taxable value, default 0.5)
 *   - income-tax TDS (section 194-O, MARKET_TDS_PCT of the gross, default 0.1; none for an individual or HUF seller with a
 *     PAN whose gross through us in the financial year stays within ₹5 lakh: applied per payout, see tdsExempt)
 * Have your CA confirm these rates; they are settings because they change.
 */
const r2 = (n) => Math.round(n * 100) / 100;
const pct = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && v >= 0 ? v : d; };

/** Taxable value and GST inside a GST-inclusive amount. */
function inclusive(amount, rate) {
  const taxable = r2(amount / (1 + rate / 100));
  return { taxable, gst: r2(amount - taxable) };
}

/** One seller's order: line totals, tax per line and in all, and the order total. */
function totals(items, shippingFee, interstate) {
  const lines = items.map((i) => {
    const total = i.price * i.qty;
    const t = inclusive(total, i.gstRate);
    return { ...i, total, taxable: t.taxable, gst: t.gst };
  });
  const itemsTotal = lines.reduce((s, l) => s + l.total, 0);
  // delivery charged with goods takes the rate of the main supply: the highest rate in the order
  const shipRate = Math.max(0, ...items.map((i) => i.gstRate));
  const ship = inclusive(shippingFee, shipRate);
  const taxable = r2(lines.reduce((s, l) => s + l.taxable, 0) + ship.taxable);
  const gst = r2(lines.reduce((s, l) => s + l.gst, 0) + ship.gst);
  const split = interstate ? { cgst: 0, sgst: 0, igst: gst } : { cgst: r2(gst / 2), sgst: r2(gst - r2(gst / 2)), igst: 0 };
  return { lines, itemsTotal, shippingFee, shipTaxable: ship.taxable, shipGst: ship.gst, shipRate, taxable, gst, ...split, total: itemsTotal + shippingFee };
}

/** What the platform keeps and what the seller is paid for one delivered order (after any refund). */
function settle(order) {
  const refunded = order.refunded || 0;
  const kept = (order.lines || []).map((l) => {
    const back = (order.refundedLines || {})[l.listingId] || 0; // rupees refunded on this line
    return { ...l, total: Math.max(0, l.total - back) };
  });
  const itemsTotal = kept.reduce((s, l) => s + l.total, 0);
  const commission = Math.round(kept.reduce((s, l) => s + l.total * (l.commissionPct || 0) / 100, 0));
  const commissionGst = Math.round(commission * 0.18);
  const taxable = kept.reduce((s, l) => s + inclusive(l.total, l.gstRate).taxable, 0);
  // GST TCS is collected only from GST-registered sellers; an enrolled unregistered seller (PAN only) has none
  const tcs = order.registered === false ? 0 : Math.round(taxable * pct('MARKET_TCS_PCT', 0.5) / 100);
  const gross = itemsTotal + (order.shippingFee || 0);
  const tds = Math.round(gross * tdsPct() / 100);
  const shippingCost = order.shippingCost || 0;
  const lineRefunds = Object.values(order.refundedLines || {}).reduce((s, v) => s + v, 0);
  const otherRefund = Math.max(0, refunded - lineRefunds); // e.g. delivery refunded on a full cancellation
  const net = gross - otherRefund - shippingCost - commission - commissionGst - tcs - tds; // may be negative (a return's courier cost): payouts net it against other orders
  return { itemsTotal, shippingFee: order.shippingFee || 0, shippingCost, commission, commissionGst, tcs, tds, net };
}

/** Section 194-O(4): no TDS for an individual or HUF who gave a PAN, while the year's gross through us stays within ₹5 lakh. */
function tdsExempt(seller, yearGrossBefore, batchGross) {
  return !!seller && ['individual', 'huf'].includes(seller.entityType) && !!seller.pan && yearGrossBefore + batchGross <= 500000;
}

const tdsPct = () => pct('MARKET_TDS_PCT', 0.1);

/** TDS to deduct from a payout batch, for one taxpayer (PAN) and year. An individual/HUF with a PAN: none while the year
 *  stays within ₹5 lakh; the batch that crosses it deducts TDS on the whole year's gross less what earlier batches deducted. */
function tdsForBatch(seller, yearGross, yearTds, batchGross) {
  if (tdsExempt(seller, yearGross, batchGross)) return 0;
  // the year's liability, rounded once, less what was already deducted: small orders never round away the tax
  return Math.max(0, Math.round((yearGross + batchGross) * tdsPct() / 100) - yearTds);
}

module.exports = { inclusive, totals, settle, tdsExempt, tdsForBatch, tdsPct, r2 };
