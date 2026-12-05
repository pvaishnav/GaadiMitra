-- Gaadi Mitra: relational design for stores, stock and orders.
-- Not used yet: today the app keeps these in its own JSON store (lib/store.js).
-- Use this when you run more than one server, so the database (not the app) keeps
-- stock from going negative and makes a cart reservation one transaction.
-- Written for PostgreSQL.

CREATE TABLE stores (
  id            TEXT PRIMARY KEY,                -- the owner's user id for the main store, 'ST-…' for a branch
  owner_id      TEXT NOT NULL,                   -- the account that runs the store
  name          TEXT NOT NULL,
  city          TEXT,
  state_code    TEXT NOT NULL DEFAULT 'CG',      -- another state needs its own GSTIN and IGST
  gstin         TEXT,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  radius_km     INTEGER NOT NULL CHECK (radius_km BETWEEN 1 AND 300),
  is_warehouse  BOOLEAN NOT NULL DEFAULT FALSE,  -- inherited from the owner
  closed        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX stores_owner ON stores (owner_id);

-- No row for (store, part) means "not tracked": the part always counts as available.
CREATE TABLE stock (
  store_id   TEXT NOT NULL REFERENCES stores (id),
  code       TEXT NOT NULL,                      -- part id or catalogue code
  qty        INTEGER NOT NULL CHECK (qty >= 0),  -- the database refuses negative stock
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, code)
);

-- Every change to stock, for the store's "Stock history".
CREATE TABLE stock_ledger (
  id        BIGSERIAL PRIMARY KEY,
  store_id  TEXT NOT NULL REFERENCES stores (id),
  code      TEXT NOT NULL,
  delta     INTEGER,                             -- NULL when tracking stopped
  after_qty INTEGER,
  reason    TEXT NOT NULL CHECK (reason IN ('count', 'untrack', 'sale', 'transfer', 'cancel', 'return', 'rollback')),
  order_id  TEXT,
  at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX stock_ledger_store ON stock_ledger (store_id, at DESC);

CREATE TABLE orders (
  id                TEXT PRIMARY KEY,
  customer_id       TEXT NOT NULL,
  owner_id          TEXT,                         -- one cart, one owner
  store_id          TEXT REFERENCES stores (id),  -- the delivering store
  status            TEXT NOT NULL,
  transfer_pending  BOOLEAN NOT NULL DEFAULT FALSE, -- packing waits until parts from the owner's other store arrive
  items_total       INTEGER,
  delivery_fee      INTEGER NOT NULL DEFAULT 0,    -- once per cart
  total             INTEGER,
  delivery_lat      DOUBLE PRECISION,
  delivery_lng      DOUBLE PRECISION,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX orders_owner ON orders (owner_id, created_at DESC);

CREATE TABLE order_lines (
  order_id    TEXT NOT NULL REFERENCES orders (id),
  code        TEXT NOT NULL,
  name        TEXT NOT NULL,
  qty         INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 50),
  unit_price  INTEGER,                            -- NULL until a store quotes it
  from_store  TEXT REFERENCES stores (id),        -- where the stock is taken: the delivering store, or a transfer store
  returned    INTEGER NOT NULL DEFAULT 0 CHECK (returned >= 0 AND returned <= qty),
  PRIMARY KEY (order_id, code)
);

-- Reserving a cart, all or nothing:
--   BEGIN;
--   UPDATE stock SET qty = qty - $qty WHERE store_id = $from AND code = $code;  -- per tracked line; the CHECK fails if short
--   INSERT INTO stock_ledger ...;
--   COMMIT;   -- any failure rolls every line back
