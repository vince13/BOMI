-- Row-level security for BOMI-IMPL-008.
-- A read requires the domain read permission at the row's node.
-- Goods receipts and stock movements are written only by their functions.
-- A deferred constraint rejects a receipt that does not record matching stock,
-- and rejects a movement that would take stock on hand below zero.
-- Supply grants use access.manage_grants at the same node.
-- No DELETE policies.

REVOKE ALL ON TABLE
  procurement_suppliers,
  procurement_requisitions,
  procurement_orders,
  procurement_receipts,
  procurement_invoice_matches,
  procurement_permission_grants,
  inventory_items,
  inventory_locations,
  inventory_movements,
  inventory_counts,
  inventory_permission_grants,
  assets,
  asset_permission_grants
FROM PUBLIC;

GRANT SELECT, INSERT ON procurement_suppliers TO bomi_app;
GRANT SELECT, INSERT ON procurement_requisitions TO bomi_app;
GRANT SELECT, INSERT ON procurement_orders TO bomi_app;
GRANT SELECT ON procurement_receipts TO bomi_app;
GRANT SELECT, INSERT ON procurement_invoice_matches TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON procurement_permission_grants TO bomi_app;
GRANT SELECT, INSERT ON inventory_items TO bomi_app;
GRANT SELECT, INSERT ON inventory_locations TO bomi_app;
GRANT SELECT ON inventory_movements TO bomi_app;
GRANT SELECT, INSERT ON inventory_counts TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON inventory_permission_grants TO bomi_app;
GRANT SELECT, INSERT ON assets TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON asset_permission_grants TO bomi_app;

ALTER TABLE procurement_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_suppliers FORCE ROW LEVEL SECURITY;
ALTER TABLE procurement_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_requisitions FORCE ROW LEVEL SECURITY;
ALTER TABLE procurement_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE procurement_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE procurement_invoice_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_invoice_matches FORCE ROW LEVEL SECURITY;
ALTER TABLE procurement_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement_permission_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_locations FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_counts FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_permission_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets FORCE ROW LEVEL SECURITY;
ALTER TABLE asset_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY procurement_suppliers_select ON procurement_suppliers
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.read', scope_type, scope_id)
  );
CREATE POLICY procurement_suppliers_insert ON procurement_suppliers
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.manage_suppliers', scope_type, scope_id)
  );

CREATE POLICY procurement_requisitions_select ON procurement_requisitions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.read', scope_type, scope_id)
  );
CREATE POLICY procurement_requisitions_insert ON procurement_requisitions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.request', scope_type, scope_id)
  );

CREATE POLICY procurement_orders_select ON procurement_orders
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.read', scope_type, scope_id)
  );
CREATE POLICY procurement_orders_insert ON procurement_orders
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.order', scope_type, scope_id)
  );

CREATE POLICY procurement_receipts_select ON procurement_receipts
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.read', scope_type, scope_id)
  );

CREATE POLICY procurement_invoice_matches_select ON procurement_invoice_matches
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.read', scope_type, scope_id)
  );
CREATE POLICY procurement_invoice_matches_insert ON procurement_invoice_matches
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('procurement.match_invoice', scope_type, scope_id)
  );

CREATE POLICY inventory_items_select ON inventory_items
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.read', scope_type, scope_id)
  );
CREATE POLICY inventory_items_insert ON inventory_items
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.manage', scope_type, scope_id)
  );

CREATE POLICY inventory_locations_select ON inventory_locations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.read', scope_type, scope_id)
  );
CREATE POLICY inventory_locations_insert ON inventory_locations
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.manage', scope_type, scope_id)
  );

CREATE POLICY inventory_movements_select ON inventory_movements
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.read', scope_type, scope_id)
  );

CREATE POLICY inventory_counts_select ON inventory_counts
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.read', scope_type, scope_id)
  );
CREATE POLICY inventory_counts_insert ON inventory_counts
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.count', scope_type, scope_id)
  );

CREATE POLICY assets_select ON assets
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('asset.read', scope_type, scope_id)
  );
CREATE POLICY assets_insert ON assets
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('asset.register', scope_type, scope_id)
  );

CREATE POLICY procurement_permission_grants_select ON procurement_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY procurement_permission_grants_insert ON procurement_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY procurement_permission_grants_update ON procurement_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

CREATE POLICY inventory_permission_grants_select ON inventory_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY inventory_permission_grants_insert ON inventory_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY inventory_permission_grants_update ON inventory_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

CREATE POLICY asset_permission_grants_select ON asset_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY asset_permission_grants_insert ON asset_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY asset_permission_grants_update ON asset_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
