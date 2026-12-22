-- Allow controlled UPDATE on stock item and location registers (edit, archive)
-- when session GUC bomi.inventory_register = open (set by the API).

DO $patch$
DECLARE
  definition text;
  needle text := $needle$
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a supply record cannot be changed' USING ERRCODE = '42501';
  END IF;
$needle$;
  replacement text := $repl$
  IF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME IN ('inventory_items', 'inventory_locations') THEN
      IF pg_catalog.current_setting('bomi.inventory_register', true) IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'stock register is updated through the register API' USING ERRCODE = '42501';
      END IF;
      IF NOT bomi.current_actor_holds_supply_permission('inventory.manage', NEW.scope_type, NEW.scope_id) THEN
        RAISE EXCEPTION 'supply access is not granted' USING ERRCODE = '42501';
      END IF;
      IF TG_TABLE_NAME = 'inventory_items' THEN
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
           OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
           OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
           OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
           OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
          RAISE EXCEPTION 'only name, sku, and archive fields may change on a stock item' USING ERRCODE = '23514';
        END IF;
      ELSIF TG_TABLE_NAME = 'inventory_locations' THEN
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
           OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
           OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
           OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
           OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
          RAISE EXCEPTION 'only name and archive fields may change on a stock location' USING ERRCODE = '23514';
        END IF;
      END IF;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'a supply record cannot be changed' USING ERRCODE = '42501';
  END IF;
$repl$;
BEGIN
  definition := pg_catalog.pg_get_functiondef('bomi.enforce_supply_write()'::pg_catalog.regprocedure);
  IF definition LIKE '%bomi.inventory_register%' THEN
    RETURN;
  END IF;
  IF position(needle in definition) = 0 THEN
    RAISE EXCEPTION '0070: expected UPDATE guard not found in enforce_supply_write()';
  END IF;
  definition := replace(definition, needle, replacement);
  EXECUTE definition;
END
$patch$;