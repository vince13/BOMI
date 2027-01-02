-- BOMI Moments WP03 RLS. Apply after 0101 and functions/012.
-- Operator access requires active membership, selected tenant and exact business moments grants.
-- Public guest flows use SECURITY DEFINER token/slug functions; no direct guest table grants.
-- No DELETE is granted on event/media tables; moderation removal and archival are retained states.

REVOKE ALL ON TABLE
  moments_permission_grants,
  moments_event_categories,
  moments_events,
  moments_upload_grants,
  moments_upload_sessions,
  moments_media,
  moments_media_derivatives,
  moments_rate_limit_counters
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON moments_permission_grants TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON moments_event_categories TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON moments_events TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON moments_upload_grants TO bomi_app;
GRANT SELECT ON moments_upload_sessions TO bomi_app;
GRANT SELECT, UPDATE ON moments_media TO bomi_app;
GRANT SELECT ON moments_media_derivatives TO bomi_app;

ALTER TABLE moments_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_permission_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_event_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_event_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_events FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_upload_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_upload_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_upload_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_upload_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_media FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_media_derivatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_media_derivatives FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_rate_limit_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_rate_limit_counters FORCE ROW LEVEL SECURITY;

CREATE POLICY moments_permission_grants_select ON moments_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY moments_permission_grants_insert ON moments_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY moments_permission_grants_update ON moments_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

CREATE POLICY moments_event_categories_select ON moments_event_categories
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_apps_permission('apps.manage', 'business', business_id)
      OR EXISTS (
        SELECT 1 FROM public.moments_permission_grants AS grant_row
        JOIN public.permissions AS permission ON permission.id = grant_row.permission_id
        WHERE grant_row.tenant_id = bomi.current_tenant_id()
          AND grant_row.actor_user_account_id = bomi.current_user_account_id()
          AND grant_row.status = 'active'
          AND grant_row.scope_type = 'business'
          AND grant_row.scope_id = moments_event_categories.business_id
          AND permission.code IN ('moments.events.manage', 'moments.media.moderate', 'moments.gallery.manage', 'moments.media.download')
      )
    )
  );
CREATE POLICY moments_event_categories_insert ON moments_event_categories
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  );
CREATE POLICY moments_event_categories_update ON moments_event_categories
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  );

CREATE POLICY moments_events_select ON moments_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.download', 'business', business_id)
    )
  );
CREATE POLICY moments_events_insert ON moments_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  );
CREATE POLICY moments_events_update ON moments_events
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
    )
  );

CREATE POLICY moments_upload_grants_select ON moments_upload_grants
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
    )
  );
CREATE POLICY moments_upload_grants_insert ON moments_upload_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  );
CREATE POLICY moments_upload_grants_update ON moments_upload_grants
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  );

CREATE POLICY moments_upload_sessions_select ON moments_upload_sessions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
    )
  );

CREATE POLICY moments_media_select ON moments_media
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.download', 'business', business_id)
    )
  );
CREATE POLICY moments_media_update ON moments_media
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
  );

CREATE POLICY moments_media_derivatives_select ON moments_media_derivatives
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.download', 'business', business_id)
    )
  );

-- Additive operator read policies so Moments-only operators can resolve their
-- installation and validated upload configuration without App Hub permissions.
CREATE POLICY app_installations_moments_select ON app_installations
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND (
      bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.moderate', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
      OR bomi.current_actor_holds_moments_permission('moments.media.download', 'business', business_id)
    )
  );

CREATE POLICY app_installation_config_versions_moments_select ON app_installation_config_versions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.events.manage', 'business', business_id)
  );
