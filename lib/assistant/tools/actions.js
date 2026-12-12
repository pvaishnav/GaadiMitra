'use strict';
/*
 * The tools that act: request a mechanic, place a parts order. Both go through the app's own API handlers (ctx.api), so
 * ownership, prices, stock, the minimum order and the one-open-request rule are checked in one place.
 *
 * They run only after the person approves (humanInTheLoopMiddleware in lib/assistant/agent.js). A call that is not valid
 * (no location, a part that does not fit, under the minimum order) is not shown for approval: it runs at once, does
 * nothing and returns the reason, so the model can fix it or explain.
 */
const { tool } = require('langchain');
const z = require('zod');
const KB = require('../../kb');
const parts = require('./parts');
const { T, out, firstName } = require('./common');

const GATED = ['request_mechanic', 'place_parts_order'];

function validateMechanic(a, ctx) {
  if (ctx.persona !== 'customer') return { ok: false, error: 'not_for_mechanics', detail: 'A mechanic cannot request another mechanic here.' };
  const problem = T(a && a.problem, 300);
  if (problem.length < 3) return { ok: false, error: 'problem_required', detail: 'Say the problem in a few words.' };
  const landmark = T(a && a.landmark, 120);
  if (!ctx.loc && landmark.length < 3) return { ok: false, error: 'no_location', detail: 'No GPS location from the app. Ask them to allow location, or for a landmark or area (e.g. "Tatibandh chowk, Raipur") and pass it as landmark.' };
  return { ok: true, problem, landmark, vehicle: T(a.vehicle || ctx.vehicle, 60), sos: a.urgency === 'sos' };
}

function validate(name, args, ctx) {
  if (name === 'request_mechanic') return validateMechanic(args, ctx);
  if (name === 'place_parts_order') return parts.validateOrder(args, ctx);
  return { ok: false, error: 'unknown_action' };
}

const dayOf = (delivery) => new Date(Date.now() + 5.5 * 3600000 + { today: 0, tomorrow: 1, dayafter: 2 }[delivery || 'tomorrow'] * 86400000).toISOString().slice(0, 10);

/** What the confirm sheet shows: everything the person agrees to, computed here (never the model's numbers). */
async function preview(name, args, ctx) {
  const v = validate(name, args, ctx);
  if (!v.ok) return { kind: name, ok: false, error: v.error, detail: v.detail };
  if (name === 'request_mechanic') {
    let nearby = null;
    if (ctx.loc) {
      const r = await ctx.api('GET', `/api/mechanics/nearby?lat=${ctx.loc.lat}&lng=${ctx.loc.lng}`).catch(() => null);
      if (r && r.data) { const m = r.data.mechanics || []; nearby = { online: r.data.count, nearestKm: m[0] ? m[0].km : null, nearestEta: m[0] ? m[0].eta : null }; }
    }
    return { kind: 'mechanic', ok: true, problem: v.problem, vehicle: v.vehicle || null, where: ctx.loc ? 'gps' : v.landmark, sos: v.sos, nearby };
  }
  return { kind: 'order', ok: true, vehicle: v.vehicle || null, delivery: v.delivery, deliveryDate: dayOf(v.delivery), quote: !!v.quote,
    lines: v.lines.map((l) => ({ code: l.code, name: l.name, nameHi: l.name_hi || null, spec: l.spec || null, qty: l.qty, unitPrice: l.unitPrice, total: l.total })),
    itemsTotal: v.itemsTotal, deliveryFee: v.deliveryFee, total: v.total, where: ctx.loc ? 'gps' : 'saved' };
}

function build(ctx) {
  const list = [];
  if (ctx.persona === 'customer') {
    list.push(tool(async (a) => {
      const v = validateMechanic(a, ctx);
      if (!v.ok) return out({ done: false, error: v.error, detail: v.detail });
      try {
        const r = await ctx.api('POST', '/api/jobs', { problem: v.problem, vehicle: v.vehicle, loc: ctx.loc || undefined, landmark: v.landmark || undefined, approx: !ctx.loc,
          state: ctx.state, sos: v.sos, light: ['red', 'amber', 'green'].includes(a.light) ? a.light : undefined, source: 'agent' });
        const j = r.data;
        return out({ done: true, job: { id: j.id, status: j.status, mechanics_notified: j.reach ? j.reach.n : null, radius_km: j.reach ? j.reach.km : null },
          note: 'The request is out. Tell them a mechanic usually accepts within minutes, they will see him on the map, and his number appears once he accepts.',
          sources: [{ id: `job:${j.id}`, kind: 'job', title: `Repair job ${j.id} (requested)` }] });
      } catch (e) {
        if (e && e.code === 'active_job_exists') return out({ done: false, error: 'active_job_exists', job_id: e.extra && e.extra.jobId, detail: 'They already have an open request: give its status (get_my_jobs_and_orders) instead of a new one.', sources: e.extra && e.extra.jobId ? [{ id: `job:${e.extra.jobId}`, kind: 'job', title: `Repair job ${e.extra.jobId}` }] : undefined });
        throw e;
      }
    }, {
      name: 'request_mechanic',
      description: 'Send a repair request to mechanics near the person (they come to the vehicle). The person sees a confirmation with the details and must approve before anything is sent; you will get the result or their refusal. Use it when they need hands-on help at the vehicle and want it (or in an emergency, offer it). Needs their GPS location or a landmark.',
      schema: z.object({
        problem: z.string().describe('the problem in a few words, in the person\'s language, as the mechanic should read it'),
        vehicle: z.string().optional().describe('exactly as said, with the variant'),
        urgency: z.enum(['normal', 'sos']).describe('sos only for an emergency on the road: it reaches more mechanics, farther away'),
        light: z.enum(['red', 'amber', 'green']).optional().describe('the urgency colour from your diagnosis, if any'),
        landmark: z.string().optional().describe('only when the app has no GPS: the place in their words'),
      }),
    }));
  }

  list.push(tool(async (a) => {
    const v = parts.validateOrder(a, ctx);
    if (!v.ok) return out({ done: false, error: v.error, detail: v.detail });
    const r = await ctx.api('POST', '/api/orders', {
      items: v.lines.map((l) => (l.kind === 'part' ? { partId: l.code, qty: l.qty } : { catalogueCode: l.code, qty: l.qty })),
      delivery: v.delivery, loc: ctx.loc || undefined, vehicle: v.vehicle, state: ctx.state, source: 'agent' });
    const o = r.data;
    return out({ done: true, order: { id: o.id, status: o.status, total_inr: o.total, delivery_date: o.deliveryDate, mode: o.mode, store: o.offer && o.offer.shop ? T(o.offer.shop.name, 40) : null },
      note: o.status === 'quoting' ? 'Stores will send quotes (usually within 30 minutes); they pick one in the order screen.' : o.status === 'no_store' ? 'No store can serve it right now: say so and suggest a nearby shop.' : 'The order is with the store; they can follow it in Orders.',
      sources: [{ id: `order:${o.id}`, kind: 'order', title: `Parts order ${o.id} (${o.status})` }] });
  }, {
    name: 'place_parts_order',
    description: `Order parts for delivery to the person (billed to them; delivered in ${KB.ORDER_STATE} only). The person sees a confirmation with each part, price, delivery fee, total and day, and must approve; you get the result or their refusal. Use part codes from search_parts that fit their vehicle; quantity only as they said (default 1). A part without a fixed price is ordered on its own and stores quote it. For a driver, do not order a part that the vehicle needs to be driven to fit when it is not safe to drive: a mechanic should come instead.`,
    schema: z.object({
      items: z.array(z.object({ code: z.string().describe('a code from search_parts'), qty: z.number().describe('as they said; default 1') })).describe('1 to 10 parts'),
      vehicle: z.string().describe('the vehicle the parts are for, exactly as said'),
      delivery: z.enum(['today', 'tomorrow', 'dayafter']).optional(),
    }),
  }));
  return list;
}

module.exports = { build, validate, preview, GATED, firstName };
