BEGIN;

CREATE TABLE IF NOT EXISTS queue_groups (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100)
);

CREATE TABLE IF NOT EXISTS queue_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_issuer TEXT NOT NULL CHECK (length(btrim(identity_issuer)) > 0),
  identity_subject TEXT NOT NULL CHECK (length(btrim(identity_subject)) > 0),
  display_name TEXT NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 100),
  UNIQUE (identity_issuer, identity_subject)
);

CREATE TABLE IF NOT EXISTS queue_memberships (
  group_id TEXT NOT NULL REFERENCES queue_groups(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES queue_accounts(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('viewer', 'editor', 'admin')),
  PRIMARY KEY (group_id, account_id)
);

CREATE INDEX IF NOT EXISTS queue_memberships_by_account
  ON queue_memberships (account_id, group_id);

CREATE UNIQUE INDEX IF NOT EXISTS queue_memberships_one_admin_per_group
  ON queue_memberships (group_id) WHERE role = 'admin';

INSERT INTO queue_groups (id, name)
VALUES ('shared', 'Shared Queue')
ON CONFLICT (id) DO NOTHING;

COMMIT;
