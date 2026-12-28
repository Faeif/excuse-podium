-- Writing with the AI is paid with bought coins. Everyone gets a few to try it with, once.
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS ai_trial_balance integer NOT NULL DEFAULT 20 CHECK (ai_trial_balance >= 0);
ALTER TABLE wallet_ledger ADD COLUMN IF NOT EXISTS delta_ai_trial integer NOT NULL DEFAULT 0;
