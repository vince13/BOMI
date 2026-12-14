-- Workstream G — SC-REG authentication-event RLS. Apply after 0031 and 005.
-- Function-only table: no direct bomi_app grants, no DELETE through the request role.

REVOKE ALL ON TABLE commerce_storefront_auth_events FROM PUBLIC;

ALTER TABLE commerce_storefront_auth_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_auth_events FORCE ROW LEVEL SECURITY;

-- No policies and no grants. SECURITY DEFINER functions perform writes and tenant-scoped reads.
