-- Allow controlled UPDATE on procurement_suppliers (edit, archive) when
-- session GUC bomi.procurement_supplier_register = open (set by the API).

DO $patch$
DECLARE
  definition text;
  needle text := $needle$
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'a supply record cannot be changed' USING ERRCODE = '42501';
  END IF;
$needle$;
  insertion text := $ins$
      RETURN NEW;
    ELSIF TG_TABLE_NAME = 'procurement_suppliers' THEN
      IF pg_catalog.current_setting('bomi.procurement_supplier_register', true) IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'procurement supplier register is updated through the register API' USING ERRCODE = '42501';
      END IF;
      IF NOT bomi.current_actor_holds_supply_permission('procurement.manage_suppliers', NEW.scope_type, NEW.scope_id) THEN
        RAISE EXCEPTION 'supply access is not granted' USING ERRCODE = '42501';
      END IF;
      IF NEW.id IS DISTINCT FROM OLD.id
         OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
         OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
         OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
         OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
         OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'only supplier name, contact, and archive fields may change' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'a supply record cannot be changed' USING ERRCODE = '42501';
  END IF;
$ins$;
BEGIN
  definition := pg_catalog.pg_get_functiondef('bomi.enforce_supply_write()'::pg_catalog.regprocedure);
  IF definition LIKE '%bomi.procurement_supplier_register%' THEN
    RETURN;
  END IF;
  IF position(needle in definition) = 0 THEN
    RAISE EXCEPTION '0090: expected UPDATE guard tail not found in enforce_supply_write()';
  END IF;
  definition := replace(definition, needle, insertion);
  EXECUTE definition;
END
$patch$;