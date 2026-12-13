-- BOMI employment role-template metadata (0026).
-- Additive, nullable metadata only. Effective permissions remain the authority.
-- Existing employments keep NULL and render as "Not recorded".

ALTER TABLE employments
  ADD COLUMN IF NOT EXISTS role_template_id text NULL;

COMMENT ON COLUMN employments.role_template_id IS
  'Role template applied when the employment was created. Metadata only; it grants nothing and effective permission rows remain authoritative.';
