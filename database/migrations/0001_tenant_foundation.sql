-- BOMI-IMPL-001 reviewed SQL migration.
-- Tables only. Row-level security is applied from database/policies after database/functions.
-- Keep database/prisma/schema.prisma in the same change as this file.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $body$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_app') THEN
    CREATE ROLE bomi_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$body$;

ALTER ROLE bomi_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;

CREATE TABLE tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supabase_user_id uuid UNIQUE,
  status text NOT NULL CHECK (status IN ('active', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN user_accounts.supabase_user_id IS
  'Supabase Auth user id. Not a foreign key in local Postgres because auth.users exists only on Supabase. Employment records are a later workforce table and must not be stored here.';

CREATE TABLE tenant_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_account_id)
);

CREATE TABLE organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid REFERENCES user_accounts (id),
  action text NOT NULL,
  object_type text NOT NULL,
  object_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE evidence_objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storage_provider text NOT NULL,
  bucket text NOT NULL,
  object_key text NOT NULL,
  checksum_sha256 text,
  byte_size bigint CHECK (byte_size IS NULL OR byte_size >= 0),
  content_type text,
  created_by uuid REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bucket, object_key)
);

COMMENT ON TABLE evidence_objects IS
  'Metadata and tenant ownership for an object. The object key is not proof of permission. The checksum is not proof that the underlying event happened.';

CREATE INDEX tenant_memberships_user_idx ON tenant_memberships (user_account_id);
CREATE INDEX organisations_tenant_idx ON organisations (tenant_id);
CREATE INDEX audit_events_tenant_idx ON audit_events (tenant_id, occurred_at);
CREATE INDEX evidence_objects_tenant_idx ON evidence_objects (tenant_id);
