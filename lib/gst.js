'use strict';
/*
 * GST basics for invoices: state codes, the seller's state, the place of supply, and whether a sale is
 * inside one state (CGST + SGST) or between states (IGST). Have your CA confirm the place-of-supply rule for
 * your business; the defaults here follow the common case for goods delivered to the buyer.
 */
const STATES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana',
  '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland',
  '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};
const HOME = '22'; // the app serves Chhattisgarh today
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

const codeOfName = (name) => Object.keys(STATES).find((k) => STATES[k].toLowerCase() === String(name || '').trim().toLowerCase()) || null;
const codeOfGstin = (g) => (g && GSTIN.test(g) && STATES[g.slice(0, 2)] ? g.slice(0, 2) : null);
const label = (code) => `${STATES[code] || code} (${code})`;

/** The seller's state: its GSTIN decides; otherwise the state set on the store; otherwise the home state. */
function sellerState({ gstin, state }) { return codeOfGstin(gstin) || codeOfName(state) || HOME; }

/** Place of supply for goods delivered to the buyer: where delivery ends (the order's state).
 *  A registered buyer billed on its GSTIN is placed in that GSTIN's state. */
function placeOfSupply({ buyerGstin, deliveryState }) { return codeOfGstin(buyerGstin) || codeOfName(deliveryState) || HOME; }

/** Splits the GST inside an amount that includes it: CGST + SGST within a state, IGST across states. */
function split(gst, interstate) {
  if (interstate) return { cgst: 0, sgst: 0, igst: Math.round(gst * 100) / 100 };
  const cgst = Math.round((gst / 2) * 100) / 100;
  return { cgst, sgst: Math.round((gst - cgst) * 100) / 100, igst: 0 };
}

module.exports = { STATES, HOME, GSTIN, codeOfName, codeOfGstin, label, sellerState, placeOfSupply, split };
