-- Workstream G — SC-DEL geography provenance RLS. Apply after 0034.
-- Shared reference metadata is read-only for the application role.
REVOKE ALL ON TABLE geo_sources FROM PUBLIC;
GRANT SELECT ON geo_sources TO bomi_app;

ALTER TABLE geo_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE geo_sources FORCE ROW LEVEL SECURITY;

CREATE POLICY geo_sources_select ON geo_sources
  FOR SELECT TO bomi_app
  USING (true);
