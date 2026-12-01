-- Row-level security for BOMI-IMPL-009.
-- A read requires food_and_beverage.read at the row's node.
-- Production, waste, and settlement are written only by their functions.
-- A service order that names hospitality or construction requires a cross-module write grant.
-- Food grants use access.manage_grants at the same node.
-- No DELETE policies.

REVOKE ALL ON TABLE
  fb_products,
  fb_recipe_lines,
  fb_menus,
  fb_menu_products,
  fb_production_batches,
  fb_production_consumptions,
  fb_service_orders,
  fb_service_lines,
  fb_service_settlements,
  fb_dispatches,
  fb_returns,
  fb_waste_records,
  fb_permission_grants
FROM PUBLIC;

GRANT SELECT, INSERT ON fb_products TO bomi_app;
GRANT SELECT, INSERT ON fb_recipe_lines TO bomi_app;
GRANT SELECT, INSERT ON fb_menus TO bomi_app;
GRANT SELECT, INSERT ON fb_menu_products TO bomi_app;
GRANT SELECT ON fb_production_batches TO bomi_app;
GRANT SELECT ON fb_production_consumptions TO bomi_app;
GRANT SELECT, INSERT ON fb_service_orders TO bomi_app;
GRANT SELECT, INSERT ON fb_service_lines TO bomi_app;
GRANT SELECT ON fb_service_settlements TO bomi_app;
GRANT SELECT, INSERT ON fb_dispatches TO bomi_app;
GRANT SELECT, INSERT ON fb_returns TO bomi_app;
GRANT SELECT ON fb_waste_records TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON fb_permission_grants TO bomi_app;

ALTER TABLE fb_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_products FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_recipe_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_recipe_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_menus FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_menu_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_menu_products FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_production_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_production_batches FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_production_consumptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_production_consumptions FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_service_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_service_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_service_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_service_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_service_settlements FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_dispatches FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_returns FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_waste_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_waste_records FORCE ROW LEVEL SECURITY;
ALTER TABLE fb_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY fb_products_select ON fb_products FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_products_insert ON fb_products FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.manage_catalogue', scope_type, scope_id));

CREATE POLICY fb_recipe_lines_select ON fb_recipe_lines FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_recipe_lines_insert ON fb_recipe_lines FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.manage_catalogue', scope_type, scope_id));

CREATE POLICY fb_menus_select ON fb_menus FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_menus_insert ON fb_menus FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.manage_catalogue', scope_type, scope_id));

CREATE POLICY fb_menu_products_select ON fb_menu_products FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_menu_products_insert ON fb_menu_products FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.manage_catalogue', scope_type, scope_id));

CREATE POLICY fb_production_batches_select ON fb_production_batches FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_production_consumptions_select ON fb_production_consumptions FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));

CREATE POLICY fb_service_orders_select ON fb_service_orders FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_service_orders_insert ON fb_service_orders FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.record_service', scope_type, scope_id));

CREATE POLICY fb_service_lines_select ON fb_service_lines FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_service_lines_insert ON fb_service_lines FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.record_service', scope_type, scope_id));

CREATE POLICY fb_service_settlements_select ON fb_service_settlements FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));

CREATE POLICY fb_dispatches_select ON fb_dispatches FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_dispatches_insert ON fb_dispatches FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.record_dispatch', scope_type, scope_id));

CREATE POLICY fb_returns_select ON fb_returns FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));
CREATE POLICY fb_returns_insert ON fb_returns FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.record_return', scope_type, scope_id));

CREATE POLICY fb_waste_records_select ON fb_waste_records FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_fb_permission('food_and_beverage.read', scope_type, scope_id));

CREATE POLICY fb_permission_grants_select ON fb_permission_grants FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY fb_permission_grants_insert ON fb_permission_grants FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false));
CREATE POLICY fb_permission_grants_update ON fb_permission_grants FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false));
