'use strict';
/*
 * Launch checks. In production (NODE_ENV=production or on Vercel) the server refuses to start with settings that
 * would let strangers sign in as anyone, approve themselves, or lose data. TRIAL_MODE=1 allows a private trial
 * with the demo switches on; it is announced loudly in the log.
 */
function check(env, storageKind) {
  const prod = env.NODE_ENV === 'production' || !!env.VERCEL;
  const errors = []; const warnings = [];
  if (!prod) return { prod, errors, warnings };
  const trial = env.TRIAL_MODE === '1';
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) errors.push('SESSION_SECRET must be set to a long random value (32+ characters), or sign-ins can be forged and are lost on restart.');
  if (!env.ADMIN_PHONES) errors.push('ADMIN_PHONES must name at least one admin phone number, or nobody can approve mechanics, stores and riders.');
  if (env.VERCEL && storageKind === 'file') errors.push('On Vercel the file storage is temporary: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.');
  const demo = [['DEMO_MODE', 'one-tap sign-in as any persona'], ['OTP_DEMO', 'sign-in codes shown on screen'], ['AUTO_APPROVE', 'new mechanics, stores and riders approved without review']]
    .filter(([k]) => env[k] === '1');
  for (const [k, what] of demo) (trial ? warnings : errors).push(`${k}=1 (${what})${trial ? ' is allowed only because TRIAL_MODE=1: never on a public launch.' : ' is not allowed in production. Use TRIAL_MODE=1 only for a private trial.'}`);
  if (storageKind === 'file') warnings.push('File storage works for one server only. Run a single instance and back up the data volume, or use hosted storage.');
  return { prod, errors, warnings };
}

module.exports = { check };
