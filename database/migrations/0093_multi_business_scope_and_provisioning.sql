-- Tranche 2: descendant-scope operating context, group reporting check, business activation lifecycle.

CREATE OR REPLACE FUNCTION bomi.scope_business_id(
  p_tenant_id uuid,
  p_scope_type text,
  p_scope_id uuid
)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN p_scope_type = 'business' THEN p_scope_id
    WHEN p_scope_type = 'brand' THEN (
      SELECT node.business_id
        FROM brands AS node
       WHERE node.tenant_id = p_tenant_id AND node.id = p_scope_id
    )
    WHEN p_scope_type = 'branch' THEN (
      SELECT node.business_id
        FROM branches AS node
       WHERE node.tenant_id = p_tenant_id AND node.id = p_scope_id
    )
    WHEN p_scope_type = 'location' THEN (
      SELECT branch.business_id
        FROM locations AS node
        JOIN branches AS branch
          ON branch.tenant_id = node.tenant_id AND branch.id = node.branch_id
       WHERE node.tenant_id = p_tenant_id AND node.id = p_scope_id
    )
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION bomi.actor_has_operational_grant_for_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  WITH grants AS (
    SELECT g.scope_type, g.scope_id
      FROM access_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM workforce_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM workflow_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM evidence_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM finance_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM procurement_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM inventory_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM asset_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM fb_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM hospitality_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM construction_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM reporting_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
    UNION ALL
    SELECT g.scope_type, g.scope_id FROM ai_permission_grants AS g
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id() AND g.status = 'active'
  )
  SELECT EXISTS (
    SELECT 1
      FROM grants AS g
     WHERE bomi.scope_business_id(bomi.current_tenant_id(), g.scope_type, g.scope_id) = p_business_id
  );
$$;

CREATE OR REPLACE FUNCTION bomi.actor_may_operate_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM businesses AS b
     WHERE b.id = p_business_id
       AND b.tenant_id = bomi.current_tenant_id()
       AND b.status = 'active'
       AND (
         b.owner_user_account_id = bomi.current_user_account_id()
         OR bomi.actor_has_operational_grant_for_business(p_business_id)
       )
  );
$$;

CREATE OR REPLACE FUNCTION bomi.actor_may_view_group_reporting()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM access_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND g.scope_type = 'tenant'
       AND g.scope_id IS NULL
       AND p.code = 'shared.view_group_reporting'
  );
$$;

CREATE OR REPLACE FUNCTION bomi.scope_within_operating_business(
  p_scope_type text,
  p_scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '') IS NULL THEN true
    WHEN p_scope_type IN ('tenant', 'legal_entity') THEN false
    WHEN p_scope_id IS NULL THEN false
    ELSE bomi.scope_business_id(
      bomi.current_tenant_id(),
      p_scope_type,
      p_scope_id
    ) = NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '')::uuid
  END;
$$;

CREATE OR REPLACE FUNCTION bomi.authorised_operating_contexts(p_user_account_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  tenant_legal_name text,
  business_id uuid,
  business_name text,
  arrangement text,
  is_business_owner boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH member_tenants AS (
    SELECT m.tenant_id, t.legal_name AS tenant_legal_name
      FROM tenant_memberships AS m
      JOIN tenants AS t ON t.id = m.tenant_id
     WHERE m.user_account_id = p_user_account_id
       AND m.status = 'active'
       AND t.status = 'active'
  ),
  candidate_businesses AS (
    SELECT b.tenant_id, b.id AS business_id, b.name AS business_name,
           (b.owner_user_account_id = p_user_account_id) AS is_business_owner
      FROM businesses AS b
      JOIN member_tenants AS mt ON mt.tenant_id = b.tenant_id
     WHERE b.status = 'active'
  ),
  accessible AS (
    SELECT cb.*
      FROM candidate_businesses AS cb
     WHERE cb.is_business_owner
        OR EXISTS (
          SELECT 1
            FROM access_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id
             AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
        OR EXISTS (
          SELECT 1 FROM workforce_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
        OR EXISTS (
          SELECT 1 FROM workflow_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
        OR EXISTS (
          SELECT 1 FROM procurement_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
        OR EXISTS (
          SELECT 1 FROM inventory_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
        OR EXISTS (
          SELECT 1 FROM finance_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
        OR EXISTS (
          SELECT 1 FROM construction_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
        OR EXISTS (
          SELECT 1 FROM fb_permission_grants AS g
           WHERE g.tenant_id = cb.tenant_id AND g.actor_user_account_id = p_user_account_id
             AND g.status = 'active'
             AND bomi.scope_business_id(cb.tenant_id, g.scope_type, g.scope_id) = cb.business_id
        )
  ),
  tenant_business_counts AS (
    SELECT tenant_id, COUNT(*)::int AS cnt FROM accessible GROUP BY tenant_id
  )
  SELECT a.tenant_id, mt.tenant_legal_name, a.business_id, a.business_name,
         CASE WHEN tbc.cnt > 1 THEN 'model_a' ELSE 'model_b' END AS arrangement,
         a.is_business_owner
    FROM accessible AS a
    JOIN member_tenants AS mt ON mt.tenant_id = a.tenant_id
    JOIN tenant_business_counts AS tbc ON tbc.tenant_id = a.tenant_id
   ORDER BY mt.tenant_legal_name, a.business_name, a.business_id;
$$;

CREATE TABLE business_activation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initiator_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  arrangement text NOT NULL CHECK (arrangement IN ('model_a', 'model_b')),
  host_tenant_id uuid NOT NULL REFERENCES tenants (id),
  provisioned_tenant_id uuid NULL REFERENCES tenants (id),
  onboarding_session_id uuid NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'awaiting_review', 'provisioning', 'active', 'suspended', 'failed')),
  owner_confirmed_at timestamptz NULL,
  owner_confirmed_by uuid NULL REFERENCES user_accounts (id),
  last_error text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (arrangement = 'model_a' AND provisioned_tenant_id IS NULL)
    OR (arrangement = 'model_b')
  )
);

CREATE INDEX business_activation_requests_host_idx
  ON business_activation_requests (host_tenant_id, status, updated_at DESC);

GRANT SELECT, INSERT, UPDATE ON business_activation_requests TO bomi_app;

ALTER TABLE business_activation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_activation_requests FORCE ROW LEVEL SECURITY;

CREATE POLICY business_activation_requests_select ON business_activation_requests
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(host_tenant_id)
    AND host_tenant_id = bomi.current_tenant_id()
    AND (
      initiator_user_account_id = bomi.current_user_account_id()
      OR EXISTS (
        SELECT 1 FROM access_permission_grants AS g
          JOIN permissions AS p ON p.id = g.permission_id
         WHERE g.tenant_id = business_activation_requests.host_tenant_id
           AND g.actor_user_account_id = bomi.current_user_account_id()
           AND g.status = 'active'
           AND g.scope_type = 'tenant' AND g.scope_id IS NULL
           AND p.code = 'access.manage_grants'
      )
    )
  );

CREATE POLICY business_activation_requests_insert ON business_activation_requests
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(host_tenant_id)
    AND host_tenant_id = bomi.current_tenant_id()
    AND initiator_user_account_id = bomi.current_user_account_id()
    AND EXISTS (
      SELECT 1 FROM access_permission_grants AS g
        JOIN permissions AS p ON p.id = g.permission_id
       WHERE g.tenant_id = host_tenant_id
         AND g.actor_user_account_id = bomi.current_user_account_id()
         AND g.status = 'active'
         AND g.scope_type = 'tenant' AND g.scope_id IS NULL
         AND p.code = 'shared.initiate_business_activation'
    )
  );

CREATE POLICY business_activation_requests_update ON business_activation_requests
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(host_tenant_id)
    AND host_tenant_id = bomi.current_tenant_id()
    AND (
      initiator_user_account_id = bomi.current_user_account_id()
      OR EXISTS (
        SELECT 1 FROM access_permission_grants AS g
          JOIN permissions AS p ON p.id = g.permission_id
         WHERE g.tenant_id = business_activation_requests.host_tenant_id
           AND g.actor_user_account_id = bomi.current_user_account_id()
           AND g.status = 'active'
           AND g.scope_type = 'tenant' AND g.scope_id IS NULL
           AND p.code = 'access.manage_grants'
      )
    )
  );

CREATE OR REPLACE FUNCTION bomi.record_business_activation_audit(target_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor uuid;
  host_tenant uuid;
  v_arrangement text;
BEGIN
  actor := bomi.current_user_account_id();
  host_tenant := bomi.current_tenant_id();
  IF actor IS NULL OR host_tenant IS NULL OR NOT bomi.is_active_member(host_tenant) THEN
    RAISE EXCEPTION 'business activation audit requires an active tenant member actor' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.actor_may_initiate_business_activation() THEN
    RAISE EXCEPTION 'business activation audit requires initiation grant' USING ERRCODE = '42501';
  END IF;
  IF target_request_id IS NULL THEN
    RAISE EXCEPTION 'business activation audit requires request id' USING ERRCODE = '23502';
  END IF;
  IF EXISTS (
    SELECT 1 FROM audit_events AS audit_row
     WHERE audit_row.tenant_id = host_tenant
       AND audit_row.action = 'business_activation_owner_confirmed'
       AND audit_row.object_type = 'business_activation_request'
       AND audit_row.object_id = target_request_id
  ) THEN
    RETURN;
  END IF;
  SELECT r.arrangement
    INTO v_arrangement
    FROM business_activation_requests AS r
   WHERE r.id = target_request_id
     AND r.host_tenant_id = host_tenant
     AND r.initiator_user_account_id = actor
     AND r.owner_confirmed_by = actor
     AND r.owner_confirmed_at IS NOT NULL
     AND r.arrangement IN ('model_a', 'model_b');
  IF v_arrangement IS NULL THEN
    RAISE EXCEPTION 'business activation audit request is not owner-confirmed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    host_tenant,
    actor,
    'business_activation_owner_confirmed',
    'business_activation_request',
    target_request_id,
    jsonb_build_object('arrangement', v_arrangement)
  );
END;
$$;

CREATE OR REPLACE FUNCTION bomi.actor_may_initiate_business_activation()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM access_permission_grants AS g
      JOIN permissions AS p ON p.id = g.permission_id
     WHERE g.tenant_id = bomi.current_tenant_id()
       AND g.actor_user_account_id = bomi.current_user_account_id()
       AND g.status = 'active'
       AND g.scope_type = 'tenant' AND g.scope_id IS NULL
       AND p.code = 'shared.initiate_business_activation'
  );
$$;

CREATE OR REPLACE FUNCTION bomi.provision_independent_tenant_for_initiator(p_legal_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor uuid;
  v_host_tenant uuid;
  v_new_tenant uuid;
  v_name text;
BEGIN
  v_actor := bomi.current_user_account_id();
  v_host_tenant := bomi.current_tenant_id();
  IF v_actor IS NULL OR v_host_tenant IS NULL THEN
    RAISE EXCEPTION 'session tenant and actor are required' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.actor_may_initiate_business_activation() THEN
    RAISE EXCEPTION 'business activation is not granted' USING ERRCODE = '42501';
  END IF;
  v_name := btrim(p_legal_name);
  IF v_name = '' OR length(v_name) > 200 THEN
    RAISE EXCEPTION 'legal name is required' USING ERRCODE = '23514';
  END IF;

  INSERT INTO tenants (legal_name, status) VALUES (v_name, 'active') RETURNING id INTO v_new_tenant;

  INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
  VALUES (v_new_tenant, v_actor, 'active')
  ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active';

  INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
  VALUES (
    v_host_tenant,
    v_actor,
    'independent_tenant_provisioned',
    'tenant',
    v_new_tenant,
    jsonb_build_object('provisioned_tenant_id', v_new_tenant)
  );

  RETURN v_new_tenant;
END;
$$;

REVOKE ALL ON FUNCTION bomi.scope_business_id(uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.scope_business_id(uuid, text, uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_has_operational_grant_for_business(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.actor_may_view_group_reporting() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.scope_within_operating_business(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.scope_within_operating_business(text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.actor_may_view_group_reporting() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.record_business_activation_audit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.record_business_activation_audit(uuid) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.actor_may_initiate_business_activation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.actor_may_initiate_business_activation() TO bomi_app;
REVOKE ALL ON FUNCTION bomi.provision_independent_tenant_for_initiator(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.provision_independent_tenant_for_initiator(text) TO bomi_app;