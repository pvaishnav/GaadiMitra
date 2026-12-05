# Multi-item orders, stores in several cities, and who delivers

## The rule: one cart, one owner

A cart is served by **one owner**: either one store that has every item, or a store that tops up from the **same owner's** nearby stores. It is never split between different owners.

Why: one seller means one invoice, one payment, one delivery, one person to blame and to rate, and simple returns. Splitting across owners multiplies all of that, and across cities it multiplies delivery cost too.

**How the app chooses** (`planCart` in `lib/platform.js`). For each store that can deliver to the customer (inside its delivery radius, or any warehouse):

1. If it has every line (or does not track a line, which counts as available), it is a candidate with no transfers.
2. Missing lines are taken from another store of the same owner within `NEARBY_KM` (default 40 km). That is a **transfer**: the owner moves the part between their own stores, and **packing waits** until the delivering store taps "Parts have arrived" (`POST /api/orders/:id/transfers-arrived`).
3. Candidates are ranked: the warehouse company first, then by distance to the customer plus `TRANSFER_PENALTY_KM` (30 km) per transfer. A nearby store with one transfer therefore beats a store 100 km away that has everything.
4. The first candidate gets the offer. If it does not answer in `OFFER_MINUTES` or does not have the stock when it accepts, the next gets it.

If no owner can cover the whole cart, the order is refused with `409 cart_not_coverable` and the exact lines that are the problem. The customer can remove them or order them separately; the voice flow offers to drop them and place the rest.

Details:

- A cart holds up to 20 lines; the same part added twice is merged.
- A part without a price (a catalogue part the store must quote) is ordered on its own (`409 order_separately` in a cart).
- `MIN_ORDER_RS`, `DELIVERY_FEE_RS` and `FREE_DELIVERY_ABOVE_RS` apply once to the whole cart.
- A line is never split across stores: each line comes whole from the delivering store or from one transfer store.
- Returns are per line (`code` in `POST /api/orders/:id/return`); one open return per order at a time.

## Owners with many stores

- An owner signs in once and can **add stores** (name, city, location, delivery radius) from the store screen, then **switch** between them. Each store has its own stock, orders, returns and location.
- Behind the scenes a branch is a store record (`ST-…`) owned by the owner's account; the main store keeps the owner's user id, so older data still works. The app sends the chosen store in the `x-store` header on `/api/shop/*` requests; the server honours it only for stores that account owns and refuses others with `403 not_your_store`.
- Up to 25 branches per owner. Closing a branch (`POST /api/shop/stores/:id` with `closed: true`) takes it out of planning.
- Alerts for any of the owner's stores reach the owner's phone.
- Admin approval and "warehouse" status apply to the owner and all their branches.
- **Not built yet for stores in different states:** each state needs its own GST registration, and a sale across states uses IGST, not CGST and SGST. The app serves Chhattisgarh only today. Set a store's own GSTIN in its profile and check this with your CA before opening a store in another state.

## Stock per store

- Each store has its own quantities. A part with no figure for a store is "not tracked" and always counts as available. Start by tracking only fast-moving parts.
- Every change (a count, a sale, a transfer, a cancellation, a return, a rollback) is written to a **stock ledger** the store can view (`GET /api/shop/ledger`, "Stock history" on the store screen).
- Reserving a cart is all-or-nothing: if any line cannot be reserved, the lines already taken go back.
- Stock lives in a per-store map in the app's own storage today (no row limit). [`db/schema.sql`](../db/schema.sql) is the relational design for when you run several servers, with the database refusing negative stock.

## Delivery: store riders now, a fleet later (a decision, not built)

Today the delivering store assigns its own rider, who delivers one order at a time. Options as the network grows:

| Option | Cost shape | Good when | Watch out for |
| --- | --- | --- | --- |
| **Store riders (now)** | Salary or per-trip pay, fixed | Short city distances, a few orders a day per store | Idle time; a rider is stuck on one store |
| **On-demand courier, pay per delivery** | Variable: no cost without orders | You want no fixed cost; far or rare deliveries; peak days | Per-trip price may exceed your delivery fee; quality varies |
| **Own fleet that collects from several stores and delivers** | Mostly fixed: vehicles, riders, a dispatcher, fuel, a hub | Many orders a day across several cities, and you want same-day service | High opex before density; empty runs; needs routing software |

**Recommendation for now:** keep store riders for the city, and add an on-demand courier only for far or occasional deliveries. Do not build a fleet until orders per day per city justify it, because it turns a variable cost into a fixed one before you know the demand.

**Break-even test** (fill in with real quotes):

> Monthly fleet cost ÷ (deliveries per month) = cost per delivery. A fleet beats per-delivery couriers only when that is lower than the courier's per-delivery price **and** delivery fees plus margin cover it.

**What adding a courier or fleet would need in the code:** an adapter like the credit one (quote, book, tracking webhook), called when a store marks an order "packed" instead of choosing an own rider. The order already carries the items (`lines`), the delivery location and the delivering store (`shopId`), so the hook is small. It is not built because of the opex trade-off above.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `NEARBY_KM` | 40 | How close two stores of one owner must be to top each other up |
| `TRANSFER_PENALTY_KM` | 30 | How much a transfer counts against a store when ranking, in km |
| `OFFER_MINUTES` | 10 | Time a store has to accept |
| `MIN_ORDER_RS`, `DELIVERY_FEE_RS`, `FREE_DELIVERY_ABOVE_RS` | 200 / 40 / 1000 | Applied once to the whole cart |
