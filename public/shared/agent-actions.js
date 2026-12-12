/*
 * The buttons the chat agent may offer (runs in Node and in the browser).
 *
 * One table for both sides: the server checks which types exist, who may get them and writes every button label from
 * here (never the model's words); the client draws the icon and label and runs the action. Every turn the client sends
 * the types it can run; the server offers nothing else, so an older installed app never shows a button it cannot act on.
 * A client that sends no list gets LEGACY only.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GMAgentActions = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const ACTIONS = {
    call_mechanic: { icon: 'wrench', roles: ['customer'], label: { hi: 'मैकेनिक बुलाएँ', en: 'Call a mechanic' } },
    open_job: { icon: 'route', roles: ['customer', 'mechanic'], label: { hi: 'अपना काम देखें', en: 'Open your job' },
      billed: { hi: 'पिछला काम पूरा करें', en: 'Finish your last job' } },
    order_part: { icon: 'box', roles: ['customer', 'mechanic'], label: { hi: '{name} मँगाएँ', en: 'Order {name}' },
      priced: { hi: '{name} मँगाएँ · {price}', en: 'Order {name} · {price}' } },
    open_orders: { icon: 'clock', roles: ['customer', 'mechanic'], hash: '#/orders', label: { hi: 'मेरे ऑर्डर देखें', en: 'See my orders' } },
    nearby_garages: { icon: 'pin', roles: ['customer'], hash: '#/garages', label: { hi: 'पास के गैराज खोजें', en: 'Find nearby garages' } },
    open_service_book: { icon: 'book', roles: ['customer'], hash: '#/garage', label: { hi: 'सर्विस बुक खोलें', en: 'Open service book' } },
    join_waitlist: { icon: 'bell', roles: ['customer'], label: { hi: 'मेरे इलाके में पार्ट आने पर बताएँ', en: 'Tell me when parts reach my area' } },
  };
  const TYPES = Object.keys(ACTIONS);
  const LEGACY = ['call_mechanic', 'open_job'];
  const money = (n) => '₹' + Number(n).toLocaleString('en-IN');

  /** The button text for an action, in 'hi' or 'en'. params: order_part { name: {hi, en}, price }, open_job { status }. */
  function label(type, lang, params) {
    const a = ACTIONS[type]; if (!a) return '';
    const l = lang === 'en' ? 'en' : 'hi'; const p = params || {};
    if (type === 'open_job' && p.status === 'billed') return a.billed[l];
    if (type === 'order_part') {
      const name = (p.name && (p.name[l] || p.name.en)) || '';
      return (p.price ? a.priced[l] : a.label[l]).replace('{name}', name).replace('{price}', p.price ? money(p.price) : '').trim();
    }
    return a.label[l];
  }
  /** The types a person in this role may be offered. */
  const forRole = (role) => TYPES.filter((t) => ACTIONS[t].roles.includes(role));

  return { ACTIONS, TYPES, LEGACY, label, forRole };
});
