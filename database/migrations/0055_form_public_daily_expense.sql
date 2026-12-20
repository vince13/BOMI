-- Public daily-expense fill: token holders can read the tenant vendor list,
-- and public submit stores totals on the form row.

CREATE OR REPLACE FUNCTION bomi.form_public_vendors(p_token_hash text)
RETURNS TABLE (
  id uuid,
  name text,
  address text,
  phone text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT vendor.id, vendor.name, vendor.address, vendor.phone
    FROM public.form_instances AS instance
    JOIN public.expense_vendors AS vendor
      ON vendor.tenant_id = instance.tenant_id
     AND vendor.status = 'active'
   WHERE instance.public_token_hash = p_token_hash
     AND instance.token_expires_at > pg_catalog.now()
     AND instance.status IN ('draft', 'clarification_required')
     AND instance.template_code = 'daily_expense'
   ORDER BY vendor.name, vendor.id
$$;

CREATE OR REPLACE FUNCTION bomi.form_public_submit(
  p_token_hash text,
  p_data jsonb,
  p_name text,
  p_phone text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_id uuid;
  v_status text;
  v_subtotal numeric;
  v_total numeric;
  v_currency text;
BEGIN
  SELECT i.id, i.status INTO v_id, v_status
    FROM public.form_instances AS i
   WHERE i.public_token_hash = p_token_hash
     AND i.token_expires_at > pg_catalog.now()
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'form link is invalid or expired' USING ERRCODE = '42501';
  END IF;
  IF v_status NOT IN ('draft','clarification_required') THEN
    RAISE EXCEPTION 'form link is no longer open' USING ERRCODE = '42501';
  END IF;
  IF p_data IS NULL OR pg_catalog.jsonb_typeof(p_data) <> 'object' THEN
    RAISE EXCEPTION 'form data must be an object' USING ERRCODE = '23514';
  END IF;
  IF p_name IS NULL OR pg_catalog.length(pg_catalog.btrim(p_name)) = 0 THEN
    RAISE EXCEPTION 'submitter name is required' USING ERRCODE = '23514';
  END IF;

  BEGIN
    v_subtotal := NULLIF(pg_catalog.btrim(COALESCE(p_data ->> 'subtotal', '')), '')::numeric;
  EXCEPTION WHEN others THEN
    v_subtotal := NULL;
  END;
  BEGIN
    v_total := NULLIF(pg_catalog.btrim(COALESCE(p_data ->> 'total', '')), '')::numeric;
  EXCEPTION WHEN others THEN
    v_total := NULL;
  END;
  v_currency := NULLIF(pg_catalog.btrim(COALESCE(p_data ->> 'currency', '')), '');

  UPDATE public.form_instances
     SET data = p_data,
         submitter_name = pg_catalog.btrim(p_name),
         submitter_phone = NULLIF(pg_catalog.btrim(COALESCE(p_phone, '')), ''),
         channel = 'public_link',
         status = 'submitted',
         submitted_at = pg_catalog.now(),
         reviewed_by = NULL,
         reviewed_at = NULL,
         review_reason = NULL,
         public_token_hash = NULL,
         subtotal = COALESCE(v_subtotal, subtotal),
         total = COALESCE(v_total, total),
         currency = COALESCE(v_currency, currency)
   WHERE id = v_id;
  RETURN v_id;
END
$$;

REVOKE ALL ON FUNCTION bomi.form_public_vendors(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.form_public_vendors(text) TO bomi_app;
REVOKE ALL ON FUNCTION bomi.form_public_submit(text, jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.form_public_submit(text, jsonb, text, text) TO bomi_app;
