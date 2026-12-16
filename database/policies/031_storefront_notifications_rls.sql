-- SC-NOT H1: RLS policies for the six notification tables.
-- Apply after database/migrations/0036_storefront_notifications.sql and
-- database/functions/006_storefront_notifications.sql.
--
-- bomi_app receives SELECT only (redacted operator reads under RLS). All mutations go
-- through the SECURITY DEFINER functions owned by bomi_notification_owner. No public,
-- storefront, worker or anonymous policy exists. There is no DELETE policy or grant.

REVOKE ALL ON TABLE
  public.commerce_notification_settings,
  public.commerce_notifications,
  public.commerce_notification_attempts,
  public.commerce_notification_preferences,
  public.commerce_notification_suppressions,
  public.commerce_notification_opt_out_tokens
FROM PUBLIC;

DO $revoke_other_roles$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_login', 'bomi_notification_worker', 'anon', 'authenticated',
    'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format(
        'REVOKE ALL ON TABLE
           public.commerce_notification_settings,
           public.commerce_notifications,
           public.commerce_notification_attempts,
           public.commerce_notification_preferences,
           public.commerce_notification_suppressions,
           public.commerce_notification_opt_out_tokens
         FROM %I',
        role_name
      );
    END IF;
  END LOOP;
END
$revoke_other_roles$;

GRANT SELECT ON TABLE
  public.commerce_notification_settings,
  public.commerce_notifications,
  public.commerce_notification_attempts,
  public.commerce_notification_preferences,
  public.commerce_notification_suppressions,
  public.commerce_notification_opt_out_tokens
TO bomi_app;

ALTER TABLE public.commerce_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_opt_out_tokens ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.commerce_notification_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_attempts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_preferences FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_suppressions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_notification_opt_out_tokens FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS commerce_notification_settings_select ON public.commerce_notification_settings;
CREATE POLICY commerce_notification_settings_select ON public.commerce_notification_settings
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.notification.read')
  );

DROP POLICY IF EXISTS commerce_notifications_select ON public.commerce_notifications;
CREATE POLICY commerce_notifications_select ON public.commerce_notifications
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.notification.read')
  );

DROP POLICY IF EXISTS commerce_notification_attempts_select ON public.commerce_notification_attempts;
CREATE POLICY commerce_notification_attempts_select ON public.commerce_notification_attempts
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.notification.read')
  );

DROP POLICY IF EXISTS commerce_notification_preferences_select ON public.commerce_notification_preferences;
CREATE POLICY commerce_notification_preferences_select ON public.commerce_notification_preferences
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.notification.read')
  );

DROP POLICY IF EXISTS commerce_notification_suppressions_select ON public.commerce_notification_suppressions;
CREATE POLICY commerce_notification_suppressions_select ON public.commerce_notification_suppressions
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.notification.read')
  );

DROP POLICY IF EXISTS commerce_notification_opt_out_tokens_select ON public.commerce_notification_opt_out_tokens;
CREATE POLICY commerce_notification_opt_out_tokens_select ON public.commerce_notification_opt_out_tokens
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.notification.read')
  );
