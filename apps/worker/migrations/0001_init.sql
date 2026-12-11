-- LoadCraft 3D — initial D1 schema (SPEC §7.2)
CREATE TABLE IF NOT EXISTS licenses (
  license_key TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('day_pass', 'pro_monthly', 'pro_annual')),
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'revoked')),
  provider TEXT NOT NULL CHECK (provider IN ('dodo', 'razorpay', 'manual')),
  provider_customer_id TEXT,
  provider_subscription_id TEXT,
  currency TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  received_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shared_plans (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS checkout_sessions (
  session_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  tier TEXT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'expired')),
  license_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
