-- SC-NOT H1: storefront notification data foundation, dedicated roles and permission seed.
-- Additive migration. Does not modify any accepted 0001-0035 object except the permission
-- catalogue seed below. RLS, grants and policies are applied by database/functions/006 and
-- database/policies/031. No hosted apply is performed by this file.
--
-- Roles:
--   bomi_notification_owner  - NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS;
--                              owns SECURITY DEFINER notification functions.
--   bomi_notification_worker - NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
--                              function-only caller group for the worker functions.
-- Migration admin prerequisites: CREATEROLE to create the two roles if absent (with
-- BYPASSRLS when creating bomi_notification_owner), membership in
-- bomi_notification_owner WITH INHERIT/SET to create functions in that role's schema
-- grant, and CREATE on public (database/schema owner). Like 0035, these are
-- deployment-time migration prerequisites, not runtime application grants.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111189', 'commerce.notification.read', 'Read commerce notifications', 'shared', 'Read redacted storefront notification settings, delivery log, attempts, preferences, suppressions and built-in template catalogue at one organisational node.'),
  ('11111111-1111-4111-8111-111111111190', 'commerce.notification.operate', 'Operate commerce notifications', 'shared', 'Change storefront notification settings, requeue or cancel eligible notifications and manage transactional preferences and manual suppressions at one organisational node.')
ON CONFLICT DO NOTHING;

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_notification_owner') THEN
    CREATE ROLE bomi_notification_owner
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_notification_worker') THEN
    CREATE ROLE bomi_notification_worker
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$roles$;

-- Fail closed if pre-existing roles have unsafe/unexpected attributes.
DO $validate_role_attributes$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_notification_owner'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = true
       )
  ) THEN
    RAISE EXCEPTION 'bomi_notification_owner must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_notification_worker'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_notification_worker must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
  -- The migration must never create or alter a login worker role.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_notification_worker_login'
       AND NOT (
         rolcanlogin = true AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
         AND rolreplication = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_notification_worker_login must be LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION'
      USING ERRCODE = '42501';
  END IF;
  -- The owner-created worker login must not hold memberships in any other role.
  IF EXISTS (
    SELECT 1
      FROM pg_catalog.pg_auth_members AS membership
      JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = membership.member
      JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = membership.roleid
     WHERE member_role.rolname = 'bomi_notification_worker_login'
       AND granted_role.rolname <> 'bomi_notification_worker'
  ) THEN
    RAISE EXCEPTION 'bomi_notification_worker_login must be a member of bomi_notification_worker only'
      USING ERRCODE = '42501';
  END IF;
END
$validate_role_attributes$;

-- Explicitly remove pre-existing memberships that could let application/login roles assume
-- notification owner or worker privileges.
DO $revoke_memberships$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_app', 'bomi_login', 'anon', 'authenticated', 'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format('REVOKE bomi_notification_worker FROM %I', role_name);
      EXECUTE pg_catalog.format('REVOKE bomi_notification_owner FROM %I', role_name);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_notification_worker_login') THEN
    EXECUTE 'REVOKE bomi_notification_owner FROM bomi_notification_worker_login';
    EXECUTE 'GRANT bomi_notification_worker TO bomi_notification_worker_login';
  END IF;
END
$revoke_memberships$;
REVOKE bomi_notification_owner FROM bomi_notification_worker;

REVOKE ALL ON SCHEMA bomi FROM bomi_notification_owner, bomi_notification_worker;
REVOKE ALL ON SCHEMA public FROM bomi_notification_owner, bomi_notification_worker;
GRANT USAGE, CREATE ON SCHEMA bomi TO bomi_notification_owner;
GRANT USAGE ON SCHEMA bomi TO bomi_notification_worker;
GRANT USAGE ON SCHEMA public TO bomi_notification_owner;

CREATE TABLE IF NOT EXISTS commerce_notification_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  email_enabled boolean NOT NULL DEFAULT true,
  sms_enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, storefront_id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

COMMENT ON TABLE commerce_notification_settings IS
  'Per-tenant/storefront notification switch. Absent row or enabled=false disables all intent capture. Default-disabled and mock-channel only in the initial SC-NOT scope.';

CREATE TABLE IF NOT EXISTS commerce_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  order_id uuid NOT NULL,
  order_event_id uuid NOT NULL,
  order_public_reference text NOT NULL CHECK (order_public_reference ~ '^ORD-[A-F0-9]{8,16}$'),
  customer_id uuid,
  event_code text NOT NULL CHECK (event_code IN (
    'order_placed',
    'status_confirmed',
    'status_preparing',
    'status_ready',
    'status_out_for_delivery',
    'status_completed',
    'status_cancelled',
    'status_rejected'
  )),
  channel text NOT NULL CHECK (channel IN ('email', 'sms')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'processing', 'sent', 'retry_scheduled', 'failed',
    'dead_letter', 'suppressed', 'cancelled'
  )),
  recipient_masked text NOT NULL CHECK (length(btrim(recipient_masked)) > 0),
  template_code text NOT NULL CHECK (template_code IN ('order_status_email_v1', 'order_status_sms_v1')),
  template_version text NOT NULL DEFAULT '1' CHECK (length(btrim(template_version)) > 0),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0 AND attempt_count <= 100),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts >= 1 AND max_attempts <= 20),
  requeue_count integer NOT NULL DEFAULT 0 CHECK (requeue_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_expires_at timestamptz,
  processing_started_at timestamptz,
  provider_message_id text,
  provider_outcome text,
  safe_error_code text,
  suppressed_reason text,
  sent_at timestamptz,
  failed_at timestamptz,
  dead_letter_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (provider_message_id IS NULL OR length(provider_message_id) <= 200),
  CHECK (safe_error_code IS NULL OR safe_error_code ~ '^[a-z0-9_]{1,64}$'),
  CHECK (suppressed_reason IS NULL OR suppressed_reason ~ '^[a-z0-9_]{1,64}$'),
  CHECK (lease_token IS NULL OR lease_expires_at IS NOT NULL),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES commerce_orders (tenant_id, id),
  FOREIGN KEY (order_event_id) REFERENCES commerce_order_events (id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES commerce_customers (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS commerce_notifications_intent_unique
  ON commerce_notifications (tenant_id, order_id, order_event_id, event_code, channel);

CREATE INDEX IF NOT EXISTS commerce_notifications_due_idx
  ON commerce_notifications (status, next_attempt_at, id);

CREATE INDEX IF NOT EXISTS commerce_notifications_lease_idx
  ON commerce_notifications (status, lease_expires_at)
  WHERE status = 'processing';

CREATE INDEX IF NOT EXISTS commerce_notifications_storefront_idx
  ON commerce_notifications (tenant_id, storefront_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS commerce_notifications_order_idx
  ON commerce_notifications (tenant_id, order_public_reference);

COMMENT ON TABLE commerce_notifications IS
  'Notification intent and delivery state. Stores no raw recipient, rendered body, token, internal note or operator identity.';

CREATE TABLE IF NOT EXISTS commerce_notification_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  notification_id uuid NOT NULL,
  attempt_no integer NOT NULL CHECK (attempt_no >= 1 AND attempt_no <= 100),
  outcome text NOT NULL CHECK (outcome IN (
    'accepted', 'mock_accepted', 'transient_failure', 'mock_transient_failure',
    'permanent_failure', 'mock_permanent_failure', 'outcome_unknown', 'mock_outcome_unknown',
    'lease_expired', 'lease_expired_attempts_exhausted', 'suppressed'
  )),
  provider_message_id text,
  error_code text,
  retry_after_seconds integer,
  next_attempt_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (provider_message_id IS NULL OR length(provider_message_id) <= 200),
  CHECK (error_code IS NULL OR error_code ~ '^[a-z0-9_]{1,64}$'),
  CHECK (retry_after_seconds IS NULL OR (retry_after_seconds >= 0 AND retry_after_seconds <= 86400)),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, notification_id) REFERENCES commerce_notifications (tenant_id, id)
);

COMMENT ON TABLE commerce_notification_attempts IS
  'Append-only notification attempt evidence. Holds bounded safe outcome/reason codes only; no raw recipient, body or provider error text.';

CREATE INDEX IF NOT EXISTS commerce_notification_attempts_notification_idx
  ON commerce_notification_attempts (tenant_id, notification_id, attempt_no);

CREATE TABLE IF NOT EXISTS commerce_notification_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'sms')),
  category text NOT NULL DEFAULT 'order_status' CHECK (category = 'order_status'),
  opted_out boolean NOT NULL,
  source text NOT NULL CHECK (source IN ('customer_link', 'operator')),
  updated_by uuid REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, storefront_id, customer_id, channel, category),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES commerce_customers (tenant_id, id)
);

COMMENT ON TABLE commerce_notification_preferences IS
  'Transactional order-status notification preference per tenant/storefront/customer/channel. Separate from legal consent and marketing consent.';

CREATE INDEX IF NOT EXISTS commerce_notification_preferences_storefront_idx
  ON commerce_notification_preferences (tenant_id, storefront_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS commerce_notification_suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'sms')),
  recipient_hash text NOT NULL CHECK (recipient_hash ~ '^[a-f0-9]{64}$'),
  recipient_masked text NOT NULL CHECK (length(btrim(recipient_masked)) > 0),
  reason text NOT NULL CHECK (reason IN ('hard_bounce', 'complaint', 'manual')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_by uuid REFERENCES user_accounts (id),
  revoked_by uuid REFERENCES user_accounts (id),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (status <> 'revoked' OR revoked_at IS NOT NULL),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS commerce_notification_suppressions_one_active
  ON commerce_notification_suppressions (tenant_id, channel, recipient_hash)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS commerce_notification_suppressions_tenant_idx
  ON commerce_notification_suppressions (tenant_id, channel, status);

COMMENT ON TABLE commerce_notification_suppressions IS
  'Provider/manual suppression keyed by server-side keyed HMAC recipient hash. No raw recipient is stored. Revoked rows are retained.';

CREATE TABLE IF NOT EXISTS commerce_notification_opt_out_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  storefront_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  notification_id uuid,
  channel text NOT NULL CHECK (channel IN ('email', 'sms')),
  category text NOT NULL DEFAULT 'order_status' CHECK (category = 'order_status'),
  purpose text NOT NULL DEFAULT 'order_status_opt_out' CHECK (purpose = 'order_status_opt_out'),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (expires_at > created_at),
  CHECK (used_at IS NULL OR used_at >= created_at),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES commerce_customers (tenant_id, id),
  FOREIGN KEY (tenant_id, notification_id) REFERENCES commerce_notifications (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS commerce_notification_opt_out_tokens_lookup_idx
  ON commerce_notification_opt_out_tokens (storefront_id, token_hash);

COMMENT ON TABLE commerce_notification_opt_out_tokens IS
  'SHA-256 hash of single-use, storefront-bound, bounded-expiry opt-out tokens. No raw token is stored.';

-- Idempotent additive migration: re-running skips existing tables/indexes and ignores
-- duplicate permission rows, while functions 006 and policies 031 reconcile grants/ACL.
-- No destructive down migration.
