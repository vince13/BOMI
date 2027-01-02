-- BOMI App Hub WP01 RLS. Apply after 0099 and functions/010.
-- Catalogue and version rows are read-only to the request role.
-- Installation, configuration and event rows require exact business-scoped app permissions.
-- No DELETE is granted: uninstall is a retained state, not destructive erasure.

REVOKE ALL ON TABLE
  apps_permission_grants,
  app_catalogue,
  app_versions,
  app_installations,
  app_installation_config_versions,
  app_installation_events
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON apps_permission_grants TO bomi_app;
GRANT SELECT ON app_catalogue, app_versions TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON app_installations TO bomi_app;
GRANT SELECT, INSERT ON app_installation_config_versions TO bomi_app;
GRANT SELECT, INSERT ON app_installation_events TO bomi_app;

ALTER TABLE apps_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE apps_permission_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE app_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_catalogue FORCE ROW LEVEL SECURITY;
ALTER TABLE app_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE app_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_installations FORCE ROW LEVEL SECURITY;
ALTER TABLE app_installation_config_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_installation_config_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE app_installation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_installation_events FORCE ROW LEVEL SECURITY;

CREATE POLICY apps_permission_grants_select ON apps_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY apps_permission_grants_insert ON apps_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY apps_permission_grants_update ON apps_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

CREATE POLICY app_catalogue_select ON app_catalogue
  FOR SELECT TO bomi_app
  USING (
    bomi.current_tenant_id() IS NOT NULL
    AND bomi.is_active_member(bomi.current_tenant_id())
  );
CREATE POLICY app_versions_select ON app_versions
  FOR SELECT TO bomi_app
  USING (
    bomi.current_tenant_id() IS NOT NULL
    AND bomi.is_active_member(bomi.current_tenant_id())
  );

CREATE POLICY app_installations_select ON app_installations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.configure', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.install', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.uninstall', 'business', business_id)
    )
  );
CREATE POLICY app_installations_insert ON app_installations
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.install', 'business', business_id)
    AND status IN ('installed', 'configured')
  );
CREATE POLICY app_installations_update ON app_installations
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.configure', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.uninstall', 'business', business_id)
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.configure', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.uninstall', 'business', business_id)
    )
  );

CREATE POLICY app_installation_config_versions_select ON app_installation_config_versions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.configure', 'business', business_id)
    )
  );
CREATE POLICY app_installation_config_versions_insert ON app_installation_config_versions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_apps_permission('apps.configure', 'business', business_id)
    AND EXISTS (
      SELECT 1
      FROM app_installations AS installation
      WHERE installation.tenant_id = app_installation_config_versions.tenant_id
        AND installation.business_id = app_installation_config_versions.business_id
        AND installation.id = app_installation_config_versions.installation_id
        AND installation.status <> 'uninstalled'
    )
  );

CREATE POLICY app_installation_events_select ON app_installation_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.configure', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.install', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.uninstall', 'business', business_id)
    )
  );
CREATE POLICY app_installation_events_insert ON app_installation_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.install', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.configure', 'business', business_id)
      OR bomi.current_actor_holds_apps_permission('apps.uninstall', 'business', business_id)
    )
    AND EXISTS (
      SELECT 1
      FROM app_installations AS installation
      WHERE installation.tenant_id = app_installation_events.tenant_id
        AND installation.business_id = app_installation_events.business_id
        AND installation.id = app_installation_events.installation_id
    )
  );
