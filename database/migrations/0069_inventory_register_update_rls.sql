-- Allow inventory.manage to update stock item and location registers (edit, archive).

GRANT UPDATE ON inventory_items TO bomi_app;
GRANT UPDATE ON inventory_locations TO bomi_app;

CREATE POLICY inventory_items_update ON inventory_items
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.manage', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.manage', scope_type, scope_id)
  );

CREATE POLICY inventory_locations_update ON inventory_locations
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.manage', scope_type, scope_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission('inventory.manage', scope_type, scope_id)
  );