-- Workstream G — SC-ORD order operations foundations.
-- Additive. Reuses commerce_orders/commerce_order_events and existing order permissions.
-- No payment, notification or dispatch provider is introduced.

ALTER TABLE commerce_orders
  ADD COLUMN assigned_user_account_id uuid REFERENCES user_accounts (id);

CREATE INDEX commerce_orders_tenant_status_idx
  ON commerce_orders (tenant_id, status, placed_at DESC, id);

CREATE INDEX commerce_orders_branch_placed_idx
  ON commerce_orders (tenant_id, branch_id, placed_at DESC, id)
  WHERE branch_id IS NOT NULL;

CREATE INDEX commerce_orders_fulfilment_idx
  ON commerce_orders (tenant_id, fulfilment_method, placed_at DESC, id);

CREATE INDEX commerce_orders_assigned_idx
  ON commerce_orders (tenant_id, assigned_user_account_id, placed_at DESC, id)
  WHERE assigned_user_account_id IS NOT NULL;

CREATE OR REPLACE FUNCTION bomi.enforce_commerce_order_assignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.assigned_user_account_id IS NOT NULL
     AND NOT bomi.account_is_active_member(NEW.tenant_id, NEW.assigned_user_account_id)
  THEN
    RAISE EXCEPTION 'assigned order operator is not an active tenant member'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER commerce_orders_assignment_guard
  BEFORE INSERT OR UPDATE OF assigned_user_account_id ON commerce_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_commerce_order_assignment();

CREATE OR REPLACE FUNCTION bomi.commerce_order_operators(target_business uuid DEFAULT NULL)
RETURNS TABLE (
  user_account_id uuid,
  display_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT tm.user_account_id,
         COALESCE(
           (
             SELECT NULLIF(btrim(wm.legal_name), '')
               FROM public.workforce_members AS wm
              WHERE wm.tenant_id = tm.tenant_id
                AND wm.user_account_id = tm.user_account_id
                AND wm.status = 'active'
              ORDER BY wm.created_at, wm.id
              LIMIT 1
           ),
           'Team member'
         ) AS display_name
    FROM public.tenant_memberships AS tm
    JOIN public.user_accounts AS ua
      ON ua.id = tm.user_account_id
     AND ua.status = 'active'
   WHERE tm.tenant_id = bomi.current_tenant_id()
     AND tm.status = 'active'
     AND EXISTS (
       SELECT 1
         FROM public.commerce_permission_grants AS caller_grant
         JOIN public.permissions AS caller_permission
           ON caller_permission.id = caller_grant.permission_id
        WHERE caller_grant.tenant_id = bomi.current_tenant_id()
          AND caller_grant.actor_user_account_id = bomi.current_user_account_id()
          AND caller_grant.status = 'active'
          AND caller_permission.code = 'commerce.order.manage'
          AND (
            (caller_grant.scope_type = 'tenant' AND caller_grant.scope_id IS NULL)
            OR (
              target_business IS NOT NULL
              AND caller_grant.scope_type = 'business'
              AND caller_grant.scope_id = target_business
            )
          )
     )
     AND EXISTS (
       SELECT 1
         FROM public.commerce_permission_grants AS candidate_grant
         JOIN public.permissions AS candidate_permission
           ON candidate_permission.id = candidate_grant.permission_id
        WHERE candidate_grant.tenant_id = tm.tenant_id
          AND candidate_grant.actor_user_account_id = tm.user_account_id
          AND candidate_grant.status = 'active'
          AND candidate_permission.code IN ('commerce.order.read', 'commerce.order.manage')
          AND (
            (candidate_grant.scope_type = 'tenant' AND candidate_grant.scope_id IS NULL)
            OR (
              target_business IS NOT NULL
              AND candidate_grant.scope_type = 'business'
              AND candidate_grant.scope_id = target_business
            )
          )
     )
   ORDER BY display_name, tm.user_account_id
$$;

CREATE OR REPLACE FUNCTION bomi.commerce_variant_committed_quantity(target_variant uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT COALESCE(sum(order_line.quantity), 0)::integer
    FROM public.commerce_order_lines AS order_line
    JOIN public.commerce_orders AS customer_order
      ON customer_order.id = order_line.order_id
     AND customer_order.tenant_id = order_line.tenant_id
   WHERE order_line.tenant_id = bomi.current_tenant_id()
     AND order_line.variant_id = target_variant
     AND customer_order.status NOT IN ('cancelled', 'rejected')
$$;

REVOKE ALL ON FUNCTION bomi.enforce_commerce_order_assignment() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_order_operators(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.commerce_variant_committed_quantity(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.commerce_order_operators(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.commerce_variant_committed_quantity(uuid) TO bomi_app;

COMMENT ON COLUMN commerce_orders.assigned_user_account_id IS
  'Optional internal operator assignment. Displayed as a team label, never as a customer-facing identifier.';
