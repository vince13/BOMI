-- Row-level security for BOMI-IMPL-012.
-- A read requires hospitality.read at the row's node.
-- Settlements are written only by the stay function.
-- An outage that blocks sale is written only by the hospitality function.
-- A service link that names a food order requires a cross-module write grant.
-- Hospitality grants use access.manage_grants at the same node.
-- No DELETE policies.

REVOKE ALL ON TABLE
  hospitality_room_categories,
  hospitality_rooms,
  hospitality_guests,
  hospitality_reservations,
  hospitality_reservation_cancellations,
  hospitality_room_blocks,
  hospitality_block_releases,
  hospitality_stays,
  hospitality_departures,
  hospitality_stay_settlements,
  hospitality_housekeeping,
  hospitality_maintenance,
  hospitality_guest_requests,
  hospitality_service_links,
  hospitality_permission_grants
FROM PUBLIC;

GRANT SELECT, INSERT ON hospitality_room_categories TO bomi_app;
GRANT SELECT, INSERT ON hospitality_rooms TO bomi_app;
GRANT SELECT, INSERT ON hospitality_guests TO bomi_app;
GRANT SELECT, INSERT ON hospitality_reservations TO bomi_app;
GRANT SELECT, INSERT ON hospitality_reservation_cancellations TO bomi_app;
GRANT SELECT, INSERT ON hospitality_room_blocks TO bomi_app;
GRANT SELECT, INSERT ON hospitality_block_releases TO bomi_app;
GRANT SELECT, INSERT ON hospitality_stays TO bomi_app;
GRANT SELECT, INSERT ON hospitality_departures TO bomi_app;
GRANT SELECT ON hospitality_stay_settlements TO bomi_app;
GRANT SELECT, INSERT ON hospitality_housekeeping TO bomi_app;
GRANT SELECT, INSERT ON hospitality_maintenance TO bomi_app;
GRANT SELECT, INSERT ON hospitality_guest_requests TO bomi_app;
GRANT SELECT, INSERT ON hospitality_service_links TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON hospitality_permission_grants TO bomi_app;

ALTER TABLE hospitality_room_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_room_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_rooms FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_guests FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_reservations FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_reservation_cancellations ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_reservation_cancellations FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_room_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_room_blocks FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_block_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_block_releases FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_stays ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_stays FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_departures ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_departures FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_stay_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_stay_settlements FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_housekeeping ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_housekeeping FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_maintenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_maintenance FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_guest_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_guest_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_service_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_service_links FORCE ROW LEVEL SECURITY;
ALTER TABLE hospitality_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospitality_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY hospitality_room_categories_select ON hospitality_room_categories FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_room_categories_insert ON hospitality_room_categories FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.manage_rooms', scope_type, scope_id));

CREATE POLICY hospitality_rooms_select ON hospitality_rooms FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_rooms_insert ON hospitality_rooms FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.manage_rooms', scope_type, scope_id));

CREATE POLICY hospitality_guests_select ON hospitality_guests FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_guests_insert ON hospitality_guests FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_guest', scope_type, scope_id));

CREATE POLICY hospitality_reservations_select ON hospitality_reservations FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_reservations_insert ON hospitality_reservations FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_reservation', scope_type, scope_id));

CREATE POLICY hospitality_reservation_cancellations_select ON hospitality_reservation_cancellations FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_reservation_cancellations_insert ON hospitality_reservation_cancellations FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_reservation', scope_type, scope_id));

CREATE POLICY hospitality_room_blocks_select ON hospitality_room_blocks FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_room_blocks_insert ON hospitality_room_blocks FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_maintenance', scope_type, scope_id));

CREATE POLICY hospitality_block_releases_select ON hospitality_block_releases FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_block_releases_insert ON hospitality_block_releases FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_maintenance', scope_type, scope_id));

CREATE POLICY hospitality_stays_select ON hospitality_stays FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_stays_insert ON hospitality_stays FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_stay', scope_type, scope_id));

CREATE POLICY hospitality_departures_select ON hospitality_departures FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_departures_insert ON hospitality_departures FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_stay', scope_type, scope_id));

CREATE POLICY hospitality_stay_settlements_select ON hospitality_stay_settlements FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));

CREATE POLICY hospitality_housekeeping_select ON hospitality_housekeeping FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_housekeeping_insert ON hospitality_housekeeping FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_housekeeping', scope_type, scope_id));

CREATE POLICY hospitality_maintenance_select ON hospitality_maintenance FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_maintenance_insert ON hospitality_maintenance FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_maintenance', scope_type, scope_id));

CREATE POLICY hospitality_guest_requests_select ON hospitality_guest_requests FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_guest_requests_insert ON hospitality_guest_requests FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_guest', scope_type, scope_id));

CREATE POLICY hospitality_service_links_select ON hospitality_service_links FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.read', scope_type, scope_id));
CREATE POLICY hospitality_service_links_insert ON hospitality_service_links FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.current_actor_holds_hospitality_permission('hospitality.record_stay', scope_type, scope_id));

CREATE POLICY hospitality_permission_grants_select ON hospitality_permission_grants FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY hospitality_permission_grants_insert ON hospitality_permission_grants FOR INSERT TO bomi_app
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false));
CREATE POLICY hospitality_permission_grants_update ON hospitality_permission_grants FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true))
  WITH CHECK (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id() AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, true));
