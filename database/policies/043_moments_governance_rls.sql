-- BOMI Moments WP05 governance RLS. Apply after 0103 and functions/014.
-- Operator access requires active membership, selected tenant and exact business moments grants.
-- Share/consent/removal/download tables have no DELETE grants and append-only/immutable audit history.

REVOKE ALL ON TABLE
  moments_share_grants,
  moments_consent_records,
  moments_removal_requests,
  moments_download_events
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON moments_share_grants TO bomi_app;
GRANT SELECT ON moments_consent_records TO bomi_app;
GRANT SELECT, UPDATE ON moments_removal_requests TO bomi_app;
GRANT SELECT ON moments_download_events TO bomi_app;

ALTER TABLE moments_share_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_share_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_consent_records FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_removal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_removal_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE moments_download_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE moments_download_events FORCE ROW LEVEL SECURITY;

CREATE POLICY moments_share_grants_select ON moments_share_grants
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
CREATE POLICY moments_share_grants_insert ON moments_share_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
  );
CREATE POLICY moments_share_grants_update ON moments_share_grants
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_moments_permission('moments.gallery.manage', 'business', business_id)
  );

CREATE POLICY moments_consent_records_select ON moments_consent_records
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

CREATE POLICY moments_removal_requests_select ON moments_removal_requests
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
CREATE POLICY moments_removal_requests_update ON moments_removal_requests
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

CREATE POLICY moments_download_events_select ON moments_download_events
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
