'use strict';
/*
 * WhatsApp lifecycle notifications on the Meta Cloud API (same credentials as the OTP sender in
 * lib/auth.js). Job and order events get a WhatsApp copy alongside the FCM push, in the user's
 * language, using the same message texts (lib/push.js TEXT).
 *
 * Business-initiated WhatsApp messages must use approved templates; free text only works inside
 * the 24-hour service window that opens when the user last messaged us (an OTP counts). Meta
 * rejects sends outside the window — we log and drop them; the FCM push still went out.
 *
 * Testing without credentials: WHATSAPP_NOTIFY_DEMO=1 records every message in the `wa_outbox`
 * table instead of sending, so the whole pipeline can be verified locally and in tests.
 */
const { TEXT } = require('./push');
const { log } = require('./log');

const configured = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
const demo = () => process.env.WHATSAPP_NOTIFY_DEMO === '1';
const enabled = () => configured() || demo();

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : ''));

/** The message a lifecycle event becomes: a bold headline plus the filled body line. */
function message(kind, vars, lang) {
  const t = (TEXT[kind] || TEXT.newJob)[lang === 'en' ? 'en' : 'hi'];
  return `*Gaadi Mitra — ${t[0]}*\n${fill(t[1], vars || {})}`;
}

async function send(phone, text) {
  const base = (process.env.WHATSAPP_API_BASE || 'https://graph.facebook.com/v21.0').replace(/\/$/, '');
  const r = await fetch(`${base}/${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID)}/messages`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.WHATSAPP_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: '91' + phone, type: 'text', text: { body: text.slice(0, 1000) } }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('whatsapp ' + r.status);
}

/**
 * Fire-and-forget: sends a WhatsApp copy of a lifecycle event to each user id. Never throws and
 * never delays the caller — failures are logged only. Language follows the user's most recent
 * registered device, Hindi by default.
 */
async function notify(store, uids, kind, vars) {
  if (!enabled()) return;
  const ids = [...new Set((Array.isArray(uids) ? uids : [uids]).filter(Boolean))];
  for (const id of ids) {
    try {
      const u = await store.get('users', id);
      if (!u || !u.phone || u.blocked || u.deleted || u.waOptOut) continue;
      const devs = (await store.kvGet('devices:' + id)) || [];
      const text = message(kind, vars, devs[0] && devs[0].lang);
      if (demo() && !configured()) {
        await store.add('wa_outbox', { id: await store.nextId('WA'), to: u.phone, kind, lang: (devs[0] && devs[0].lang) || 'hi', text, at: new Date().toISOString() });
        continue;
      }
      await send(u.phone, text);
    } catch (e) { log('warn', 'whatsapp notify failed', { err: e.message, kind }); }
  }
}

module.exports = { configured, demo, enabled, message, notify, send };