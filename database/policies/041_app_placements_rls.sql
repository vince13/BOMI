-- BOMI App Hub WP02 RLS. Apply after 0100 and functions/011.
-- Catalogue/adapters are BOMI-owned seed data. Operator placement writes are permission-gated.
-- Signed storefront sessions can read only channels/placements/installations that are publicly visible.
-- No DELETE is granted on placement records; unpublish is a retained state.

REVOKE ALL ON TABLE
  app_channel_adapters,
  app_channels,
  app_channel_placement_capabilities,
  app_placements,
  app_placement_versions,
  app_placement_events
FROM PUBLIC;

GRANT SELECT ON app_channel_adapters TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON app_channels TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON app_channel_placement_capabilities TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON app_placements TO bomi_app;
GRANT SELECT, INSERT ON app_placement_versions TO bomi_app;
GRANT SELECT, INSERT ON app_placement_events TO bomi_app;

ALTER TABLE app_channel_adapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_channel_adapters FORCE ROW LEVEL SECURITY;
ALTER TABLE app_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_channels FORCE ROW LEVEL SECURITY;
ALTER TABLE app_channel_placement_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_channel_placement_capabilities FORCE ROW LEVEL SECURITY;
ALTER TABLE app_placements ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_placements FORCE ROW LEVEL SECURITY;
ALTER TABLE app_placement_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_placement_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE app_placement_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_placement_events FORCE ROW LEVEL SECURITY;

CREATE POLICY app_channel_adapters_select ON app_channel_adapters
  FOR SELECT TO bomi_app
  USING (
    bomi.current_tenant_id() IS NOT NULL
    AND bomi.is_active_member(bomi.current_tenant_id())
  );

CREATE POLICY app_channels_select ON app_channels
  FOR SELECT TO bomi_app
  USING (
    (
      bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
        OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
        OR bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      )
    )
    OR bomi.app_channel_matches_storefront(id)
  );
CREATE POLICY app_channels_insert ON app_channels
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
  );
CREATE POLICY app_channels_update ON app_channels
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
  );

CREATE POLICY app_channel_placement_capabilities_select ON app_channel_placement_capabilities
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
    )
  );
CREATE POLICY app_channel_placement_capabilities_insert ON app_channel_placement_capabilities
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
  );
CREATE POLICY app_channel_placement_capabilities_update ON app_channel_placement_capabilities
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
  );

CREATE POLICY app_placements_select ON app_placements
  FOR SELECT TO bomi_app
  USING (
    (
      bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
        OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
        OR bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      )
    )
    OR bomi.app_placement_public_visible(id)
  );
CREATE POLICY app_placements_insert ON app_placements
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
    AND status IN ('draft', 'configured')
  );
CREATE POLICY app_placements_update ON app_placements
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
    )
  );

CREATE POLICY app_placement_versions_select ON app_placement_versions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
    )
  );
CREATE POLICY app_placement_versions_insert ON app_placement_versions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
  );

CREATE POLICY app_placement_events_select ON app_placement_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
    )
  );
CREATE POLICY app_placement_events_insert ON app_placement_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
    )
  );

-- Additive read policies required for operator placement management and the signed deployment API.
CREATE POLICY app_catalogue_storefront_select ON app_catalogue
  FOR SELECT TO bomi_app
  USING (bomi.storefront_app_read_session());

CREATE POLICY app_versions_storefront_select ON app_versions
  FOR SELECT TO bomi_app
  USING (bomi.storefront_app_read_session());

CREATE POLICY app_installations_placements_select ON app_installations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
    )
  );

CREATE POLICY app_installations_storefront_select ON app_installations
  FOR SELECT TO bomi_app
  USING (bomi.app_installation_public_visible(id));

CREATE POLICY commerce_storefronts_app_placements_select ON commerce_storefronts
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.placements.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.publish', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
    )
  );

CREATE POLICY commerce_storefront_domains_app_placements_select ON commerce_storefront_domains
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission(
        'apps.placements.manage',
        'business',
        bomi.storefront_business_id(storefront_id)
      )
      OR bomi.current_actor_holds_apps_permission(
        'apps.publish',
        'business',
        bomi.storefront_business_id(storefront_id)
      )
      OR bomi.current_actor_holds_apps_permission(
        'apps.manage',
        'business',
        bomi.storefront_business_id(storefront_id)
      )
    )
  );
