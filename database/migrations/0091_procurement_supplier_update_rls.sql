-- Allow procurement.manage_suppliers to update supplier registers (edit, archive).

GRANT UPDATE ON procurement_suppliers TO bomi_app;

CREATE POLICY procurement_suppliers_update ON procurement_suppliers
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission(
      'procurement.manage_suppliers',
      scope_type,
      scope_id
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_supply_permission(
      'procurement.manage_suppliers',
      scope_type,
      scope_id
    )
  );