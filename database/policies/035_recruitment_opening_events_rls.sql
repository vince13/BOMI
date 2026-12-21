-- Opening-event RLS. Apply after 0059.

REVOKE ALL ON TABLE recruitment_opening_events FROM PUBLIC;
GRANT SELECT, INSERT ON recruitment_opening_events TO bomi_app;

ALTER TABLE recruitment_opening_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_opening_events FORCE ROW LEVEL SECURITY;

CREATE POLICY recruitment_opening_events_select ON recruitment_opening_events
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1
        FROM recruitment_openings AS opening
       WHERE opening.tenant_id = recruitment_opening_events.tenant_id
         AND opening.id = recruitment_opening_events.opening_id
         AND bomi.current_actor_holds_recruitment_permission(
           'recruitment.read',
           opening.scope_type,
           opening.scope_id
         )
    )
  );

CREATE POLICY recruitment_opening_events_insert ON recruitment_opening_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND actor_user_account_id = bomi.current_user_account_id()
    AND EXISTS (
      SELECT 1
        FROM recruitment_openings AS opening
       WHERE opening.tenant_id = recruitment_opening_events.tenant_id
         AND opening.id = recruitment_opening_events.opening_id
         AND bomi.current_actor_holds_recruitment_permission(
           'recruitment.manage',
           opening.scope_type,
           opening.scope_id
         )
    )
  );
