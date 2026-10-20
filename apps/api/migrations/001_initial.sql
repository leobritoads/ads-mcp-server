CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY,
  name varchar(160) NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS client_ad_accounts (
  id uuid PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  platform varchar(16) NOT NULL CHECK (platform IN ('google_ads', 'meta_ads')),
  account_id varchar(32) NOT NULL,
  label varchar(160) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, account_id)
);

CREATE INDEX IF NOT EXISTS client_ad_accounts_client_id_idx ON client_ad_accounts(client_id);
