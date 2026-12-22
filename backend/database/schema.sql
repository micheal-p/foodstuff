-- Foodstuff marketplace schema.
-- Written in a portable subset: migrate.php adapts the AUTO-INCREMENT keys for MySQL.

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL UNIQUE,
  email VARCHAR(191) UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  google_id VARCHAR(64),                              -- set when they sign in with Google
  whatsapp VARCHAR(20),                               -- WhatsApp number (often the same as phone)
  marketing_email INTEGER NOT NULL DEFAULT 0,         -- agreed to deals & greetings by email
  marketing_sms INTEGER NOT NULL DEFAULT 0,
  role VARCHAR(20) NOT NULL DEFAULT 'customer',      -- customer | admin | catalog | support | dispatch | rider
  state VARCHAR(40),
  city VARCHAR(120),
  phone_verified_at VARCHAR(32),
  wallet_balance INTEGER NOT NULL DEFAULT 0,          -- naira
  points INTEGER NOT NULL DEFAULT 0,
  is_guest INTEGER NOT NULL DEFAULT 0,                 -- checked out without an account
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE otp_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  code_hash VARCHAR(255) NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at VARCHAR(32) NOT NULL,
  used_at VARCHAR(32),
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at VARCHAR(32) NOT NULL,
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE stalls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug VARCHAR(120) NOT NULL UNIQUE,
  code VARCHAR(20),                                   -- public vendor code, e.g. V-007
  archived INTEGER NOT NULL DEFAULT 0,                -- deleted but kept for past orders (not the same as paused)
  name VARCHAR(160) NOT NULL,
  short_name VARCHAR(80) NOT NULL,
  market VARCHAR(160) NOT NULL,
  city VARCHAR(80) NOT NULL,
  story TEXT,
  image VARCHAR(255),
  cover VARCHAR(255),
  rating DECIMAL(3,1) NOT NULL DEFAULT 5.0,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  customers_count INTEGER NOT NULL DEFAULT 0,
  on_time_pct INTEGER NOT NULL DEFAULT 95,
  delivery_min INTEGER NOT NULL DEFAULT 1,
  delivery_max INTEGER NOT NULL DEFAULT 2,
  category_id INTEGER,                                -- the one kind of thing this vendor sells
  specialties VARCHAR(255),
  hours VARCHAR(120),
  lat DECIMAL(9,6),
  lng DECIMAL(9,6),
  active INTEGER NOT NULL DEFAULT 1,
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  types TEXT                                          -- kinds sold in it, e.g. "Parboiled rice, Ofada rice"
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stall_id INTEGER NOT NULL,
  category_id INTEGER,
  group_key VARCHAR(120) NOT NULL,                    -- same item across stores, e.g. "palm-oil-5l"
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(191) NOT NULL UNIQUE,
  description TEXT,
  origin VARCHAR(160),
  image VARCHAR(255),
  ships_from VARCHAR(160),
  delivery_min INTEGER NOT NULL DEFAULT 1,
  delivery_max INTEGER NOT NULL DEFAULT 2,
  delivery_zones VARCHAR(255),                        -- states, e.g. "Lagos,Ogun,Oyo"
  tags VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'live',         -- live | draft
  featured INTEGER NOT NULL DEFAULT 0,
  allow_swap INTEGER NOT NULL DEFAULT 1,
  low_stock_at INTEGER NOT NULL DEFAULT 10,
  rating DECIMAL(3,1) NOT NULL DEFAULT 4.8,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  sold_count INTEGER NOT NULL DEFAULT 0,
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE product_variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  measure VARCHAR(80) NOT NULL,                       -- "1 mudu", "paint bucket", "50kg bag"
  price INTEGER NOT NULL,
  stock_before INTEGER,                               -- stock when marked out of stock (restored by "Back in stock")
  price_max INTEGER,                                  -- perishables: market price range price..price_max (we charge the top)
  bulk_price INTEGER,
  stock INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  path VARCHAR(255) NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE stars (
  user_id INTEGER NOT NULL,
  stall_id INTEGER NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  PRIMARY KEY (user_id, stall_id)
);

CREATE TABLE restock_alerts (
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  label VARCHAR(40) NOT NULL DEFAULT 'Home',
  recipient VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  line VARCHAR(255) NOT NULL,
  area VARCHAR(120),
  city VARCHAR(80) NOT NULL,
  state VARCHAR(40) NOT NULL DEFAULT 'Lagos',
  landmark VARCHAR(255),
  instructions VARCHAR(255),
  lat DECIMAL(9,6),
  lng DECIMAL(9,6),
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE promo_codes (
  code VARCHAR(40) PRIMARY KEY,
  kind VARCHAR(20) NOT NULL,                          -- free_delivery | percent | amount
  value INTEGER NOT NULL DEFAULT 0,
  first_order_only INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE riders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  bike_plate VARCHAR(40) NOT NULL,
  city VARCHAR(80) NOT NULL,
  rating DECIMAL(3,1) NOT NULL DEFAULT 4.8,
  photo VARCHAR(255),
  whatsapp VARCHAR(20),
  user_id INTEGER,                                    -- the rider's sign-in account (rider app)
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref VARCHAR(20) NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  address_json TEXT NOT NULL,
  delivery_slot VARCHAR(80) NOT NULL,
  substitution VARCHAR(20) NOT NULL DEFAULT 'swap',   -- swap | refund | call
  subtotal INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  service_fee INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  promo_code VARCHAR(40),
  payment_method VARCHAR(20) NOT NULL,                -- paystack | wallet
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | paid | failed | refunded
  paystack_ref VARCHAR(80) UNIQUE,
  status VARCHAR(30) NOT NULL DEFAULT 'pending_payment',
  -- pending_payment | paid | packing | awaiting_rider | on_the_way | delivered | cancelled
  rider_id INTEGER,
  dispatch_no VARCHAR(40),
  delivery_code VARCHAR(6) NOT NULL,
  code_tries INTEGER NOT NULL DEFAULT 0,               -- wrong delivery codes entered; locked at 5
  paid_at VARCHAR(32),
  delivered_at VARCHAR(32),
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_item_id INTEGER,                               -- bought at a sale price
  order_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  variant_id INTEGER NOT NULL,
  stall_id INTEGER NOT NULL,
  name VARCHAR(160) NOT NULL,
  measure VARCHAR(80) NOT NULL,
  image VARCHAR(255),
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL
);

CREATE TABLE order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  status VARCHAR(30) NOT NULL,
  note VARCHAR(255),
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind VARCHAR(20) NOT NULL,                          -- order | store | offer | ticket | payment
  title VARCHAR(160) NOT NULL,
  body VARCHAR(255) NOT NULL,
  link VARCHAR(255),
  image VARCHAR(255),
  read_at VARCHAR(32),
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref VARCHAR(20) NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  order_id INTEGER,
  subject VARCHAR(160) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open',         -- open | in_review | waiting | resolved
  priority VARCHAR(10) NOT NULL DEFAULT 'normal',
  assignee_id INTEGER,
  created_at VARCHAR(32) NOT NULL,
  updated_at VARCHAR(32) NOT NULL
);

CREATE TABLE ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  is_staff INTEGER NOT NULL DEFAULT 0,
  body TEXT,
  image VARCHAR(255),
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE wallet_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,                            -- positive = credit, negative = debit
  reason VARCHAR(160) NOT NULL,
  created_at VARCHAR(32) NOT NULL
);

-- Delivery price an admin set for an area, from one store. area '*' = everywhere else in that state.
CREATE TABLE delivery_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stall_id INTEGER NOT NULL,
  state VARCHAR(40) NOT NULL,
  area VARCHAR(80) NOT NULL,
  fee INTEGER NOT NULL,
  updated_at VARCHAR(32) NOT NULL
);

-- Extra on delivery at busy times: +percent and/or +amount, by state, days, hours or dates.
CREATE TABLE delivery_surges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(80) NOT NULL,
  percent INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL DEFAULT 0,
  states VARCHAR(255),
  days VARCHAR(20),
  time_from VARCHAR(5),
  time_to VARCHAR(5),
  starts_at VARCHAR(32),
  ends_at VARCHAR(32),
  active INTEGER NOT NULL DEFAULT 1,
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,                         -- e.g. "Farmers Monday"
  tagline VARCHAR(200),
  image VARCHAR(255),
  days VARCHAR(20),                                   -- weekdays it runs, 1 = Monday ... 7 = Sunday, e.g. "1"
  starts_on VARCHAR(10),                              -- optional first and last date (YYYY-MM-DD)
  ends_on VARCHAR(10),
  open_from VARCHAR(5) NOT NULL DEFAULT '06:00',      -- Lagos time
  open_to VARCHAR(5) NOT NULL DEFAULT '20:00',
  active INTEGER NOT NULL DEFAULT 0,
  created_at VARCHAR(32) NOT NULL
);

CREATE TABLE sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL,
  variant_id INTEGER NOT NULL,
  price INTEGER NOT NULL,                             -- the sale price
  qty_limit INTEGER NOT NULL DEFAULT 0,               -- how many are for sale each time it runs
  sold INTEGER NOT NULL DEFAULT 0,                    -- sold in the current run
  run_key VARCHAR(10),                                -- date of the run "sold" counts for
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE settings (
  k VARCHAR(60) PRIMARY KEY,
  v TEXT NOT NULL
);

CREATE TABLE rate_limits (
  k VARCHAR(120) PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 0,
  reset_at INTEGER NOT NULL
);

-- Messages waiting to go out (email, push, SMS). bin/worker.php sends them; failed ones are retried.
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel VARCHAR(10) NOT NULL,                       -- email | push | sms
  recipient VARCHAR(500) NOT NULL,                    -- email address, phone, or push subscription id
  user_id INTEGER,
  subject VARCHAR(200),
  body TEXT NOT NULL,                                 -- JSON: what to send
  status VARCHAR(10) NOT NULL DEFAULT 'queued',       -- queued | sending | sent | failed
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error VARCHAR(255),
  broadcast_id INTEGER,
  send_after VARCHAR(32) NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  sent_at VARCHAR(32)
);

-- Phones / browsers that allowed notifications (Web Push).
CREATE TABLE push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  endpoint VARCHAR(500) NOT NULL UNIQUE,
  p256dh VARCHAR(200) NOT NULL,
  auth VARCHAR(60) NOT NULL,
  marketing INTEGER NOT NULL DEFAULT 1,              -- also deals & greetings (not just order updates)
  created_at VARCHAR(32) NOT NULL,
  last_used_at VARCHAR(32)
);

-- Newsletter: anyone can subscribe by email (confirmed by a link), and leave with one click.
CREATE TABLE subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email VARCHAR(191) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',      -- pending | subscribed | unsubscribed
  source VARCHAR(40),
  created_at VARCHAR(32) NOT NULL,
  confirmed_at VARCHAR(32),
  unsubscribed_at VARCHAR(32)
);

-- Messages the admin sends to customers.
CREATE TABLE broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  link VARCHAR(255),
  channels VARCHAR(60) NOT NULL,                      -- inapp,email,push,sms
  audience VARCHAR(255) NOT NULL,                     -- JSON: {"states":[...]}
  kind VARCHAR(20) NOT NULL DEFAULT 'message',        -- message | greeting
  status VARCHAR(20) NOT NULL DEFAULT 'sending',
  counts VARCHAR(255),                                -- JSON: how many per channel
  created_by INTEGER,
  created_at VARCHAR(32) NOT NULL
);

-- Who looked at or changed sensitive things (customer phone numbers, prices, staff roles).
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  action VARCHAR(60) NOT NULL,
  subject VARCHAR(120),
  detail VARCHAR(255),
  ip VARCHAR(64),
  created_at VARCHAR(32) NOT NULL
);

CREATE INDEX idx_products_stall ON products (stall_id);
CREATE INDEX idx_products_group ON products (group_key);
CREATE INDEX idx_variants_product ON product_variants (product_id);
CREATE INDEX idx_orders_user ON orders (user_id);
CREATE INDEX idx_items_order ON order_items (order_id);
CREATE INDEX idx_notifications_user ON notifications (user_id);
CREATE INDEX idx_tickets_user ON tickets (user_id);
CREATE INDEX idx_products_category ON products (category_id);
CREATE INDEX idx_images_product ON product_images (product_id);
CREATE INDEX idx_addresses_user ON addresses (user_id);
CREATE INDEX idx_items_product ON order_items (product_id);
CREATE INDEX idx_events_order ON order_events (order_id);
CREATE INDEX idx_messages_ticket ON ticket_messages (ticket_id);
CREATE INDEX idx_wallet_user ON wallet_transactions (user_id);
CREATE INDEX idx_tokens_user ON tokens (user_id);
CREATE INDEX idx_otp_user ON otp_codes (user_id);
CREATE INDEX idx_rates_stall ON delivery_rates (stall_id);
CREATE INDEX idx_users_google ON users (google_id);
CREATE INDEX idx_outbox_status ON outbox (status, send_after);
CREATE INDEX idx_outbox_broadcast ON outbox (broadcast_id);
CREATE INDEX idx_push_user ON push_subscriptions (user_id);
CREATE INDEX idx_riders_user ON riders (user_id);
CREATE INDEX idx_audit_user ON audit_log (user_id);
CREATE INDEX idx_orders_rider ON orders (rider_id);
