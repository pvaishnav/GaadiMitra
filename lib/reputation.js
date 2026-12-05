'use strict';
/*
 * Reputation = app score (what the person does on the platform) blended with ratings from other people.
 *   points   0-100 from role-specific activity (see WEIGHTS)
 *   app      points / 20, on the same 0-5 scale as star ratings
 *   overall  w * ratings + (1 - w) * app, where ratings are smoothed toward 4.0 and w grows from 0.2 (no
 *            ratings yet) to 0.7 (20+ ratings): new people lean on their app score, established people on reviews
 *   tier     Bronze < 35, Silver < 60, Gold < 80, Platinum 80+. Gold and Platinum need verified KYC.
 * Referral tiers: more KYC-verified referrals and onboarded customers earn more points, with diminishing steps.
 */
const WEIGHTS = {
  mechanic: { kyc: 25, profile: 10, work: 20, reliability: 15, referrals: 15, onboarded: 15 },
  shop: { kyc: 25, profile: 10, work: 25, reliability: 25, referrals: 15 },
  rider: { kyc: 30, profile: 10, work: 35, reliability: 10, referrals: 15 },
  customer: { profile: 20, work: 25, reliability: 35, referrals: 20 },
};
const WORK_TARGET = { mechanic: 50, shop: 100, rider: 150, customer: 10 }; // completed jobs / orders for full work points
const REF_STEPS = [[0, 0], [1, 0.4], [3, 0.7], [6, 0.9], [10, 1]]; // verified referrals -> share of referral points
const ONB_STEPS = [[0, 0], [1, 0.2], [5, 0.5], [15, 0.8], [30, 1]];

const step = (steps, n) => { let v = 0; steps.forEach(([k, s]) => { if (n >= k) v = s; }); return v; };
const round1 = (n) => Math.round(n * 10) / 10;

function compute(role, s, ratingSum, ratingCount) {
  const W = WEIGHTS[role] || WEIGHTS.customer;
  const parts = {};
  if (W.kyc) parts.kyc = s.kycVerified ? W.kyc : 0;
  if (W.profile) parts.profile = Math.round(W.profile * Math.min(1, (s.profileDone || 0) / (s.profileTotal || 1)));
  parts.work = Math.round(W.work * Math.min(1, (s.worked || 0) / (WORK_TARGET[role] || 20)));
  // reliability: share of accepted work that was finished; no history yet counts as neutral 60%
  parts.reliability = Math.round(W.reliability * (s.attempted > 0 ? s.worked / s.attempted : 0.6));
  parts.referrals = Math.round(W.referrals * step(REF_STEPS, s.verifiedRefs || 0));
  if (W.onboarded) parts.onboarded = Math.round(W.onboarded * step(ONB_STEPS, s.onboarded || 0));
  const points = Math.min(100, Object.values(parts).reduce((a, b) => a + b, 0));
  const app = round1(points / 20);
  const n = ratingCount || 0;
  const smoothed = ((ratingSum || 0) + 4.0 * 5) / (n + 5);
  const w = 0.2 + 0.5 * Math.min(n / 20, 1);
  const overall = round1(Math.min(5, w * smoothed + (1 - w) * app));
  let tier = points >= 80 ? 'platinum' : points >= 60 ? 'gold' : points >= 35 ? 'silver' : 'bronze';
  if (!s.kycVerified && role !== 'customer' && (tier === 'gold' || tier === 'platinum')) tier = 'silver';
  return { points, app, overall, tier, parts };
}

module.exports = { compute, WEIGHTS, REF_STEPS, ONB_STEPS, step };
