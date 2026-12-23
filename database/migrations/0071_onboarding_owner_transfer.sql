-- Allow audited onboarding session owner transfer by tenant access administrators.

CREATE TABLE onboarding_session_owner_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  session_id uuid NOT NULL,
  previous_owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  new_owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  changed_by_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  owner_contact_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(owner_contact_snapshot) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, session_id) REFERENCES onboarding_sessions (tenant_id, id)
);

COMMENT ON TABLE onboarding_session_owner_transfers IS
  'Append-only record when onboarding session login owner changes (e.g. acquisition). changed_by is the access administrator who performed the transfer.';

CREATE INDEX onboarding_session_owner_transfers_session_idx
  ON onboarding_session_owner_transfers (tenant_id, session_id, created_at DESC);

GRANT SELECT, INSERT ON onboarding_session_owner_transfers TO bomi_app;

ALTER TABLE onboarding_session_owner_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_session_owner_transfers FORCE ROW LEVEL SECURITY;

CREATE POLICY onboarding_owner_transfers_select ON onboarding_session_owner_transfers
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_session_owner_transfers.session_id
        AND session.tenant_id = onboarding_session_owner_transfers.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

CREATE POLICY onboarding_owner_transfers_insert ON onboarding_session_owner_transfers
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND changed_by_user_account_id = bomi.current_user_account_id()
    AND EXISTS (
      SELECT 1 FROM onboarding_sessions AS session
      WHERE session.id = onboarding_session_owner_transfers.session_id
        AND session.tenant_id = onboarding_session_owner_transfers.tenant_id
        AND bomi.organisation_scope_exists(session.tenant_id, session.scope_type, session.scope_id)
    )
  );

DO $patch$
DECLARE
  definition text;
  needle text := $needle$
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.id IS DISTINCT FROM OLD.id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id THEN
      RAISE EXCEPTION 'onboarding tenant, id, owner cannot change' USING ERRCODE = '42501';
    END IF;
$needle$;
  replacement text := $repl$
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'onboarding tenant or id cannot change' USING ERRCODE = '42501';
    END IF;
    IF NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id THEN
      IF pg_catalog.current_setting('bomi.onboarding_owner_transfer', true) IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'onboarding owner cannot change' USING ERRCODE = '42501';
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.tenant_memberships AS membership
        WHERE membership.tenant_id = NEW.tenant_id
          AND membership.user_account_id = NEW.owner_user_account_id
          AND membership.status = 'active'
      ) THEN
        RAISE EXCEPTION 'onboarding owner must be an active member' USING ERRCODE = '42501';
      END IF;
    END IF;
$repl$;
BEGIN
  definition := pg_catalog.pg_get_functiondef('bomi.enforce_onboarding_session_write()'::pg_catalog.regprocedure);
  IF definition LIKE '%bomi.onboarding_owner_transfer%' THEN
    RETURN;
  END IF;
  IF position(needle in definition) = 0 THEN
    RAISE EXCEPTION '0071: expected onboarding session owner guard not found';
  END IF;
  definition := replace(definition, needle, replacement);
  EXECUTE definition;
END
$patch$;