-- One-way keyed HMAC hashes of normalized mailboxes that already received one-time free grants
-- (welcome Play Bonus, AI Trial, first-topup x2). Stores zero raw email PII so deleting an account
-- cannot be abused to farm free coins repeatedly.
CREATE TABLE IF NOT EXISTS claimed_free_grants (
  email_hash TEXT PRIMARY KEY,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
