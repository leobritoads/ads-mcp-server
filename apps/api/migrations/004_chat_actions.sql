CREATE TABLE IF NOT EXISTS chat_actions (
  id uuid PRIMARY KEY,
  proposed_by uuid NOT NULL REFERENCES app_users(id),
  decided_by uuid REFERENCES app_users(id),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES client_ad_accounts(id) ON DELETE CASCADE,
  kind varchar(32) NOT NULL CHECK (kind IN ('pause_campaign')),
  campaign_id varchar(32) NOT NULL,
  reason text NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'succeeded', 'uncertain', 'rejected')),
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS chat_actions_context_idx ON chat_actions (client_id, account_id, created_at DESC);
