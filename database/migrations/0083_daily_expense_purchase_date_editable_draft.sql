-- Allow purchase date (and matching serial) changes on editable daily expense forms.

CREATE OR REPLACE FUNCTION bomi.enforce_daily_expense_lock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  old_row jsonb;
  new_row jsonb;
  editable boolean;
BEGIN
  IF NEW.template_code <> 'daily_expense' OR TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;

  editable := NEW.status IN ('draft', 'clarification_required');

  IF OLD.data ->> 'serial' IS DISTINCT FROM NEW.data ->> 'serial' THEN
    IF NOT editable
       OR OLD.data ->> 'purchaseDate' IS NOT DISTINCT FROM NEW.data ->> 'purchaseDate' THEN
      RAISE EXCEPTION 'daily expense serial number cannot change' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF OLD.data ->> 'purchaseDate' IS DISTINCT FROM NEW.data ->> 'purchaseDate' THEN
    IF NOT editable THEN
      RAISE EXCEPTION 'daily expense purchase date cannot change' USING ERRCODE = '42501';
    END IF;
    IF OLD.data ->> 'serial' IS NOT DISTINCT FROM NEW.data ->> 'serial' THEN
      RAISE EXCEPTION 'daily expense serial must be regenerated when the purchase date changes'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  FOR old_row IN
    SELECT value FROM pg_catalog.jsonb_array_elements(
      COALESCE(OLD.data -> 'items', '[]'::jsonb)
    )
  LOOP
    IF COALESCE((old_row ->> 'paid')::boolean, false) THEN
      SELECT value INTO new_row
      FROM pg_catalog.jsonb_array_elements(COALESCE(NEW.data -> 'items', '[]'::jsonb))
      WHERE value ->> 'id' IS NOT DISTINCT FROM old_row ->> 'id'
      LIMIT 1;
      IF new_row IS NULL OR new_row IS DISTINCT FROM old_row THEN
        RAISE EXCEPTION 'a paid daily expense row is locked and cannot be changed or removed'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END LOOP;

  RETURN NEW;
END
$$;