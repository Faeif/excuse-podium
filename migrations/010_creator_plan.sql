-- The bigger monthly plan runs next to the card, so somebody who moves up keeps what they paid for.
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS creator_active_until timestamptz;
