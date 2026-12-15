-- SC-INT-PRE-01: maintenance helpers for abandoned private media quarantine uploads.
-- Revised authorization model (owner security review):
--   * Caller authorization is by dedicated database role only — no custom GUC or
--     caller-controlled context flag is trusted.
--   * Functions are owned by a tightly controlled NOLOGIN BYPASSRLS owner role with
--     only SELECT/UPDATE on commerce_media; no superuser/CREATEDB/CREATEROLE.
--   * Caller group role bomi_media_maintenance is NOLOGIN, has no table privileges,
--     and receives EXECUTE only on these two functions. A separate login role should
--     be created by the owner, granted bomi_media_maintenance, and used only via
--     DATABASE_URL_MAINTENANCE. Ordinary application roles (bomi_app/bomi_login) are
--     explicitly revoked.
--   * Functions delete/withdraw nothing themselves; application deletes the R2 private
--     object first, then calls storefront_media_quarantine_expire for that record.
--   * Only pending, non-external managed media are returned or updated. Approved,
--     private-approved, withdrawn, external and non-expired records are protected.

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_media_maintenance_owner') THEN
    CREATE ROLE bomi_media_maintenance_owner
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_media_maintenance') THEN
    CREATE ROLE bomi_media_maintenance
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$roles$;

-- Fail closed if pre-existing roles have unsafe/unexpected attributes rather than
-- requiring superuser-only ALTER ROLE attribute changes.
DO $validate_role_attributes$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_media_maintenance_owner'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = true
       )
  ) THEN
    RAISE EXCEPTION 'bomi_media_maintenance_owner must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
     WHERE rolname = 'bomi_media_maintenance'
       AND NOT (
         rolcanlogin = false AND rolsuper = false AND rolcreatedb = false
         AND rolcreaterole = false AND rolinherit = false AND rolbypassrls = false
       )
  ) THEN
    RAISE EXCEPTION 'bomi_media_maintenance must be NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
      USING ERRCODE = '42501';
  END IF;
END
$validate_role_attributes$;

-- Explicitly remove any pre-existing membership grants that could let application
-- login roles or the maintenance caller group assume the maintenance roles.
DO $revoke_memberships$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY[
    'bomi_app', 'bomi_login', 'anon', 'authenticated', 'service_role', 'authenticator'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE pg_catalog.format('REVOKE bomi_media_maintenance FROM %I', role_name);
      EXECUTE pg_catalog.format('REVOKE bomi_media_maintenance_owner FROM %I', role_name);
    END IF;
  END LOOP;
END
$revoke_memberships$;
REVOKE bomi_media_maintenance_owner FROM bomi_media_maintenance;

REVOKE ALL ON SCHEMA bomi FROM bomi_media_maintenance_owner, bomi_media_maintenance;
REVOKE ALL ON SCHEMA public FROM bomi_media_maintenance_owner, bomi_media_maintenance;
REVOKE ALL ON TABLE public.commerce_media FROM bomi_media_maintenance_owner, bomi_media_maintenance;

GRANT USAGE, CREATE ON SCHEMA bomi TO bomi_media_maintenance_owner;
GRANT USAGE ON SCHEMA bomi TO bomi_media_maintenance;
GRANT USAGE ON SCHEMA public TO bomi_media_maintenance_owner;
GRANT SELECT, UPDATE ON TABLE public.commerce_media TO bomi_media_maintenance_owner;

CREATE OR REPLACE FUNCTION bomi.storefront_media_quarantine_candidates(retention_hours integer)
RETURNS TABLE (
  media_id uuid,
  tenant_id uuid,
  business_id uuid,
  bucket text,
  object_key text,
  public_path text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF retention_hours IS NULL OR retention_hours < 1 OR retention_hours > 720 THEN
    RAISE EXCEPTION 'retention hours must be between 1 and 720' USING ERRCODE = '23514';
  END IF;
  RETURN QUERY
  SELECT media.id,
         media.tenant_id,
         media.business_id,
         media.bucket,
         media.object_key,
         media.public_path
    FROM public.commerce_media AS media
   WHERE media.status = 'pending'
     AND media.bucket <> 'external'
     AND media.created_at < now() - pg_catalog.make_interval(hours => retention_hours)
   ORDER BY media.created_at ASC, media.id ASC
   LIMIT 500;
END
$$;

REVOKE ALL ON FUNCTION bomi.storefront_media_quarantine_candidates(integer) FROM PUBLIC;

DROP FUNCTION IF EXISTS bomi.storefront_media_quarantine_expire(uuid);
CREATE OR REPLACE FUNCTION bomi.storefront_media_quarantine_expire(
  target_media uuid,
  retention_hours integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  changed integer;
BEGIN
  IF retention_hours IS NULL OR retention_hours < 1 OR retention_hours > 720 THEN
    RAISE EXCEPTION 'retention hours must be between 1 and 720' USING ERRCODE = '23514';
  END IF;
  UPDATE public.commerce_media
     SET status = 'withdrawn', updated_at = now()
   WHERE id = target_media
     AND status = 'pending'
     AND bucket <> 'external'
     AND created_at < now() - pg_catalog.make_interval(hours => retention_hours);
  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN changed = 1;
END
$$;

REVOKE ALL ON FUNCTION bomi.storefront_media_quarantine_expire(uuid, integer) FROM PUBLIC;

-- Reconcile pre-existing ACL entries on both functions while the migration admin
-- still owns them (CREATE OR REPLACE preserves ACLs on an existing candidates function).
-- Revoke every grantee except the dedicated function owner-to-be and the maintenance
-- caller group; PUBLIC is handled separately. Then grant maintenance execute, then
-- transfer ownership; ownership transfer preserves the reconciled ACL.
DO $function_acl$
DECLARE
  target_function regprocedure;
  grantee_oid oid;
  grantee_name text;
BEGIN
  FOREACH target_function IN ARRAY ARRAY[
    'bomi.storefront_media_quarantine_candidates(integer)'::regprocedure,
    'bomi.storefront_media_quarantine_expire(uuid, integer)'::regprocedure
  ] LOOP
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', target_function);
    FOR grantee_oid, grantee_name IN
      SELECT DISTINCT acl.grantee, pg_catalog.pg_get_userbyid(acl.grantee)
        FROM pg_catalog.pg_proc AS proc
        CROSS JOIN LATERAL pg_catalog.aclexplode(
          COALESCE(proc.proacl, pg_catalog.acldefault('f', proc.proowner))
        ) AS acl
       WHERE proc.oid = target_function
         AND acl.grantee <> 0
         AND acl.grantee <> proc.proowner
         AND acl.grantee <> (
           SELECT oid FROM pg_catalog.pg_roles WHERE rolname = 'bomi_media_maintenance'
         )
    LOOP
      EXECUTE pg_catalog.format(
        'REVOKE ALL ON FUNCTION %s FROM %I',
        target_function,
        grantee_name
      );
    END LOOP;
  END LOOP;
END
$function_acl$;

REVOKE ALL ON FUNCTION bomi.storefront_media_quarantine_candidates(integer)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;
REVOKE ALL ON FUNCTION bomi.storefront_media_quarantine_expire(uuid, integer)
  FROM PUBLIC, bomi_app, bomi_media_maintenance;

GRANT EXECUTE ON FUNCTION bomi.storefront_media_quarantine_candidates(integer)
  TO bomi_media_maintenance;
GRANT EXECUTE ON FUNCTION bomi.storefront_media_quarantine_expire(uuid, integer)
  TO bomi_media_maintenance;

ALTER FUNCTION bomi.storefront_media_quarantine_candidates(integer)
  OWNER TO bomi_media_maintenance_owner;
ALTER FUNCTION bomi.storefront_media_quarantine_expire(uuid, integer)
  OWNER TO bomi_media_maintenance_owner;

REVOKE CREATE ON SCHEMA bomi
FROM bomi_media_maintenance_owner;

GRANT USAGE ON SCHEMA bomi
TO bomi_media_maintenance_owner;
