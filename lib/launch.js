'use strict';
/*
 * Launch checks. In production (NODE_ENV=production or on Vercel) the server refuses to start with settings that
 * would let strangers sign in as anyone, approve themselves, or lose data. TRIAL_MODE=1 allows a private trial
 * with the demo switches on; it is announced loudly in the log.
 */
function check(env, storageKind, pg) {
  const prod = env.NODE_ENV === 'production' || !!env.VERCEL;
  const errors = []; const warnings = [];
  if (!prod) return { prod, errors, warnings };
  const trial = env.TRIAL_MODE === '1';
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) errors.push('SESSION_SECRET must be set to a long random value (32+ characters), or sign-ins can be forged and are lost on restart.');
  if (!env.ADMIN_PHONES) errors.push('ADMIN_PHONES must name at least one admin phone number, or nobody can approve mechanics, stores and riders.');
  if (env.VERCEL && storageKind === 'file') errors.push('On Vercel the file storage is temporary: set DATABASE_URL to your Supabase pooler URL (or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN without the marketplace).');
  const demo = [['DEMO_MODE', 'one-tap sign-in as any persona'], ['OTP_DEMO', 'sign-in codes shown on screen'], ['AUTO_APPROVE', 'new mechanics, stores and riders approved without review']]
    .filter(([k]) => env[k] === '1');
  for (const [k, what] of demo) (trial ? warnings : errors).push(`${k}=1 (${what})${trial ? ' is allowed only because TRIAL_MODE=1: never on a public launch.' : ' is not allowed in production. Use TRIAL_MODE=1 only for a private trial.'}`);
  if (pg && pg.supabase && !pg.verified) warnings.push('Supabase: the database certificate is not verified. Set PGSSL_CA to the SSL certificate from Supabase > Project settings > Database.');
  if (pg && pg.supabase && env.VERCEL && !pg.pooler) warnings.push('Supabase on Vercel: use the transaction pooler URL (port 6543), or serverless functions can run out of database connections.');
  if (storageKind === 'file') warnings.push('File storage works for one server only. Run a single instance and back up the data volume, or use hosted storage.');
  // The marketplace needs PostgreSQL (atomic money steps, no row cap) and a real courier. Without them in production it is
  // switched off and the rest of the app keeps serving; MARKETPLACE_ENABLED=1 says it must run, so then they are errors.
  let marketOff = null;
  if (env.MARKETPLACE_ENABLED !== '0') {
    const need = [];
    if (storageKind !== 'postgres') need.push('PostgreSQL (set DATABASE_URL)');
    const courier = !!(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD) && env.SHIPPING_PROVIDER !== 'sandbox';
    if (!courier) need.push('a courier (set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD; sandbox shipping makes fake AWB numbers)');
    if (need.length && !trial) {
      const msg = 'The marketplace needs ' + need.join(' and ') + '.';
      if (env.MARKETPLACE_ENABLED === '1') errors.push(msg + ' MARKETPLACE_ENABLED=1 requires them.');
      else { marketOff = msg; warnings.push(msg + ' It is switched off until they are set; the rest of the app runs.'); }
    } else if (need.length) warnings.push('The marketplace needs ' + need.join(' and ') + ': allowed only because TRIAL_MODE=1.');
    if (!marketOff) {
      if (!env.GRIEVANCE_OFFICER_NAME) warnings.push('GRIEVANCE_OFFICER_NAME is not set: the E-Commerce Rules require buyers to see a grievance officer.');
      if (courier && !env.SHIPROCKET_WEBHOOK_TOKEN) warnings.push('SHIPROCKET_WEBHOOK_TOKEN is not set: deliveries will not be marked from courier tracking.');
    }
  }
  return { prod, errors, warnings, marketOff };
}

module.exports = { check };
