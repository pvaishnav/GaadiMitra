'use strict';
// Marketplace money rules on their own: GST inside prices, settlement deductions, TDS exemption.
const test = require('node:test');
const assert = require('node:assert');
const money = require('../lib/market/money');

test('GST inside a price, split by state', () => {
  const t = money.totals([{ listingId: 'a', price: 1180, qty: 2, gstRate: 18 }], 118, false);
  assert.deepStrictEqual([t.itemsTotal, t.taxable, t.gst, t.cgst, t.sgst, t.igst, t.total], [2360, 2100, 378, 189, 189, 0, 2478]);
  assert.strictEqual(money.totals([{ listingId: 'a', price: 1180, qty: 1, gstRate: 18 }], 0, true).igst, 180);
});

test('settlement: TCS only from registered sellers; refunds come off the line', () => {
  const lines = [{ listingId: 'a', total: 1180, gstRate: 18, commissionPct: 10 }];
  const reg = money.settle({ lines, shippingFee: 50, shippingCost: 50 });
  assert.deepStrictEqual([reg.commission, reg.commissionGst, reg.tcs, reg.tds, reg.net], [118, 21, 5, 1, 1180 - 118 - 21 - 5 - 1]);
  assert.strictEqual(money.settle({ lines, shippingFee: 50, shippingCost: 50, registered: false }).tcs, 0);
  const back = money.settle({ lines, shippingFee: 0, shippingCost: 50, refunded: 1180, refundedLines: { a: 1180 } });
  assert.strictEqual(back.net, -50, 'a fully returned free-delivery order costs the seller the courier');
});

test('TDS 194-O exemption: individuals and HUFs with PAN up to ₹5 lakh a year', () => {
  assert.strictEqual(money.tdsExempt({ entityType: 'individual', pan: 'ABCPK1234L' }, 400000, 100000), true);
  assert.strictEqual(money.tdsExempt({ entityType: 'individual', pan: 'ABCPK1234L' }, 400000, 100001), false);
  assert.strictEqual(money.tdsExempt({ entityType: 'company', pan: 'AAACG1234A' }, 0, 1000), false);
  assert.strictEqual(money.tdsExempt({ entityType: 'huf', pan: null }, 0, 1000), false);
});

test('TDS catches up on the whole year when an individual crosses ₹5 lakh', () => {
  const ind = { entityType: 'individual', pan: 'ABCPK1234L' };
  assert.strictEqual(money.tdsForBatch(ind, 499000, 0, 1000, 1), 0, 'exactly at the limit: none');
  assert.strictEqual(money.tdsForBatch(ind, 499000, 0, 2000, 2), 501, '0.1% of ₹5,01,000, nothing deducted before');
  assert.strictEqual(money.tdsForBatch(ind, 600000, 600, 100000), 100, 'after crossing: the batch\'s share');
  const co = { entityType: 'company', pan: 'AAACG1234A' };
  assert.strictEqual(money.tdsForBatch(co, 0, 0, 1000), 1);
  assert.strictEqual(money.tdsForBatch(co, 400, 0, 400), 1, 'rounded on the year, not per order: 0.4 + 0.4 is not 0');
});
