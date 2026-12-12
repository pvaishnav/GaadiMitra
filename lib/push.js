'use strict';
/*
 * Push notifications to the Android and iOS apps through Firebase Cloud Messaging (HTTP v1).
 * Set FCM_SERVICE_ACCOUNT to the Firebase service-account JSON (raw or base64). Without it, push is
 * off and the apps work exactly as before (screens refresh themselves while open).
 * Each person can have up to 5 devices. Tokens that Firebase reports as gone are removed.
 */
const crypto = require('crypto');
const log = require('./log');

let account = null;
function creds() {
  if (account !== null) return account;
  const raw = process.env.FCM_SERVICE_ACCOUNT || '';
  try { account = raw ? JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')) : false; } catch (e) { log('warn', 'FCM_SERVICE_ACCOUNT is not valid JSON'); account = false; }
  return account;
}
const enabled = () => !!(creds() && creds().private_key && creds().client_email && creds().project_id);
const API = () => (process.env.FCM_API_BASE || 'https://fcm.googleapis.com').replace(/\/+$/, '');

let cached = { token: null, exp: 0 };
async function accessToken() {
  if (cached.token && cached.exp > Date.now() + 60000) return cached.token;
  const c = creds();
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: c.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: c.token_uri || 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const jwt = unsigned + '.' + crypto.createSign('RSA-SHA256').update(unsigned).sign(c.private_key).toString('base64url');
  const r = await fetch(c.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }), signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('fcm auth ' + r.status);
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.token;
}

// Short, plain messages in the person's language. {n} etc. are filled in.
const TEXT = {
  newJob: { hi: ['नया काम पास में', '{km} किमी दूर: {problem}'], en: ['New job nearby', '{km} km away: {problem}'] },
  accepted: { hi: ['मैकेनिक आ रहा है', '{name} ने काम लिया, लगभग {eta} मिनट'], en: ['Mechanic on the way', '{name} accepted, about {eta} min'] },
  arrived: { hi: ['मैकेनिक पहुँच गया', '{name} आपकी गाड़ी के पास है'], en: ['Mechanic has arrived', '{name} is at your vehicle'] },
  released: { hi: ['दूसरा मैकेनिक खोज रहे हैं', 'पहले मैकेनिक ने काम छोड़ दिया'], en: ['Finding another mechanic', 'The first mechanic could not come'] },
  billed: { hi: ['बिल तैयार', 'कुल ₹{total}'], en: ['Bill ready', 'Total ₹{total}'] },
  payoutPaid: { hi: ['पैसा भेज दिया', '₹{amount} आपके UPI पर भेजे गए'], en: ['Payout sent', '₹{amount} sent to your UPI'] },
  payoutRejected: { hi: ['भुगतान रुका', '₹{amount} का अनुरोध नहीं हुआ, कारण देखिए'], en: ['Payout not sent', 'Your ₹{amount} request was declined, see why'] },
  payDisputed: { hi: ['पेमेंट पर सवाल', 'ग्राहक ने ₹{amount} के पेमेंट को गलत बताया। हमारी टीम जाँच करेगी।'], en: ['Payment disputed', 'The customer says the ₹{amount} payment is wrong. Our team will check.'] },
  payUpheld: { hi: ['पेमेंट सही माना गया', '₹{amount} का पेमेंट सही पाया गया।'], en: ['Payment confirmed', 'The ₹{amount} payment was found correct.'] },
  payVoided: { hi: ['पेमेंट रद्द', '₹{amount} का पेमेंट नहीं माना गया। रकम फिर से बाकी है।'], en: ['Payment not accepted', 'The ₹{amount} payment was not accepted. It is due again.'] },
  paid: { hi: ['पेमेंट मिला', '₹{amount} मिल गए'], en: ['Payment received', '₹{amount} received'] },
  cancelled: { hi: ['अनुरोध रद्द', 'ग्राहक ने अनुरोध रद्द किया'], en: ['Request cancelled', 'The customer cancelled'] },
  priced: { hi: ['कीमत आ गई', '{part}: ₹{total}'], en: ['Price ready', '{part}: ₹{total}'] },
  dispatched: { hi: ['पार्ट रास्ते में', '{name} लेकर आ रहे हैं। पार्ट मिलने पर ही डिलीवरी कोड {code} बताइए।'], en: ['Part on the way', '{name} is bringing it. Give delivery code {code} only when you have the parts.'] },
  delivered: { hi: ['पार्ट पहुँच गया', '{part}'], en: ['Part delivered', '{part}'] },
  assigned: { hi: ['नई डिलीवरी', '{part}'], en: ['New delivery', '{part}'] },
  riderOffer: { hi: ['डिलीवरी पास में', '{store} · ₹{pay} · {km} किमी दूर'], en: ['Delivery nearby', '{store} · ₹{pay} · {km} km away'] },
  riderAccepted: { hi: ['राइडर आ रहा है', '{name} {part} लेने आ रहे हैं'], en: ['Rider on the way', '{name} is coming to pick up {part}'] },
  riderAtStore: { hi: ['राइडर दुकान पर', '{name} पहुँच गए, पार्ट सौंपिए'], en: ['Rider at your store', '{name} has arrived. Hand over the parts.'] },
  cashReceived: { hi: ['नकद जमा हुआ', '{name} ने ₹{amount} नकद मिलने की पुष्टि की'], en: ['Cash handed over', '{name} confirmed ₹{amount} cash received'] },
  riderReleased: { hi: ['राइडर नहीं आ पाएगा', 'दूसरा राइडर खोज रहे हैं'], en: ['Rider dropped the trip', 'Looking for another rider'] },
  storeOffer: { hi: ['नया ऑर्डर', '{part} × {qty} · {min} मिनट में स्वीकार करें'], en: ['New order', '{part} × {qty} · accept within {min} min'] },
  quoteReq: { hi: ['कीमत बताइए', '{part} × {qty} · {min} मिनट में'], en: ['Quote request', '{part} × {qty} · reply within {min} min'] },
  quoteIn: { hi: ['नई कीमत आई', '{name}: ₹{total}'], en: ['New quote', '{name}: ₹{total}'] },
  quoteWon: { hi: ['आपकी कीमत चुनी गई', '{part}: ₹{total}'], en: ['Your quote won', '{part}: ₹{total}'] },
  storeAccepted: { hi: ['ऑर्डर पक्का', '{name} ने {part} का ऑर्डर लिया'], en: ['Order confirmed', '{name} accepted {part}'] },
  referralOk: { hi: ['रेफरल का इनाम', '{name} का KYC पूरा हुआ, बोनस आपके खाते में'], en: ['Referral bonus', '{name} is verified: bonus added to your wallet'] },
  planOn: { hi: ['प्लान चालू', '{plan}: {n} AI जांच मिलीं'], en: ['Plan active', '{plan}: {n} AI check-ups added'] },
  directJob: { hi: ['नया बिल / काम', '{name} ने आपका काम ऐप में दर्ज किया'], en: ['New job on your account', '{name} added your repair in the app'] },
  returnReq: { hi: ['वापसी का अनुरोध', '{part}'], en: ['Return request', '{part}'] },
  returnDecision: { hi: ['वापसी का फ़ैसला', '{part}: {result}'], en: ['Return decision', '{part}: {result}'] },
  refunded: { hi: ['रिफ़ंड हुआ', '₹{amount} वापस'], en: ['Refund sent', '₹{amount} refunded'] },
  noStore: { hi: ['दुकान नहीं मिली', '{part} अभी पास में उपलब्ध नहीं'], en: ['No store available', '{part} is not available nearby right now'] },
  sos: { hi: ['🚨 इमरजेंसी', '{problem} — {km} किमी दूर. तुरंत जाइए।'], en: ['🚨 SOS breakdown', '{problem} — {km} km away. Rush over.'] },
};
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : ''));

function make(store) {
  async function devices(uid) { return (await store.kvGet('devices:' + uid)) || []; }
  return {
    enabled,
    async register(uid, token, platform, lang) {
      // one phone, one owner: a shared phone must not keep sending the last person's jobs to the next
      const prev = await store.kvGet('devtok:' + token);
      if (prev && prev !== uid) await store.kvSet('devices:' + prev, (await devices(prev)).filter((d) => d.token !== token));
      await store.kvSet('devtok:' + token, uid);
      const list = (await devices(uid)).filter((d) => d.token !== token);
      list.unshift({ token, platform, lang: lang === 'en' ? 'en' : 'hi', at: new Date().toISOString() });
      await store.kvSet('devices:' + uid, list.slice(0, 5));
    },
    async unregister(uid, token) { await store.kvSet('devices:' + uid, (await devices(uid)).filter((d) => d.token !== token)); },
    /** Fire-and-forget: never throws, never delays the request that caused it. */
    notify(uids, kind, vars, url) {
      if (!enabled()) return;
      const ids = [...new Set((Array.isArray(uids) ? uids : [uids]).filter(Boolean))];
      Promise.all(ids.map(async (uid) => {
        for (const d of await devices(uid)) {
          const [title, body] = (TEXT[kind] || TEXT.newJob)[d.lang].map((s) => fill(s, vars || {}));
          try {
            const r = await fetch(`${API()}/v1/projects/${creds().project_id}/messages:send`, {
              method: 'POST',
              headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' },
              body: JSON.stringify({ message: {
                token: d.token, notification: { title, body }, data: { url: url || '#/me', kind },
                android: { priority: 'high', notification: { channel_id: ['newJob', 'assigned', 'storeOffer', 'quoteReq'].includes(kind) ? 'jobs' : 'updates', sound: 'default' } },
                apns: { payload: { aps: { sound: 'default' } } },
              } }),
              signal: AbortSignal.timeout(10000),
            });
            if (r.status === 404 || r.status === 410) await this.unregister(uid, d.token); // app uninstalled
            else if (!r.ok) log('warn', 'push failed', { status: r.status, kind });
          } catch (e) { log('warn', 'push error', { err: e.message, kind }); }
        }
      })).catch(() => {});
    },
  };
}

module.exports = { make, enabled, TEXT };
