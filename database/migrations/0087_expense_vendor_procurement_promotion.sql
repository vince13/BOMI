-- One-way link: expense vendor (Forms) → procurement supplier (optional explicit promotion).
-- Does not merge registers; no reverse sync.

ALTER TABLE expense_vendors
  ADD COLUMN linked_procurement_supplier_id uuid NULL,
  ADD COLUMN promoted_procurement_scope_type text NULL,
  ADD COLUMN promoted_procurement_scope_id uuid NULL;

COMMENT ON COLUMN expense_vendors.linked_procurement_supplier_id IS
  'When set, this expense vendor was explicitly promoted to a procurement_supplier at promoted_procurement_scope_*. Independent IDs; edits do not auto-sync.';

ALTER TABLE expense_vendors
  ADD CONSTRAINT expense_vendors_linked_supplier_fkey
  FOREIGN KEY (tenant_id, linked_procurement_supplier_id)
  REFERENCES procurement_suppliers (tenant_id, id)
  ON DELETE RESTRICT;

ALTER TABLE expense_vendors
  ADD CONSTRAINT expense_vendors_promoted_scope_pair
  CHECK (
    (linked_procurement_supplier_id IS NULL AND promoted_procurement_scope_type IS NULL AND promoted_procurement_scope_id IS NULL)
    OR (
      linked_procurement_supplier_id IS NOT NULL
      AND promoted_procurement_scope_type IS NOT NULL
      AND promoted_procurement_scope_id IS NOT NULL
      AND promoted_procurement_scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')
    )
  );

CREATE UNIQUE INDEX expense_vendors_one_vendor_link_per_supplier
  ON expense_vendors (tenant_id, linked_procurement_supplier_id)
  WHERE linked_procurement_supplier_id IS NOT NULL;

-- Promotion link columns may only change when bomi.expense_vendor_promotion_link = open (promotion API).
CREATE OR REPLACE FUNCTION bomi.guard_expense_vendor_promotion_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.linked_procurement_supplier_id IS NOT NULL
       OR NEW.promoted_procurement_scope_type IS NOT NULL
       OR NEW.promoted_procurement_scope_id IS NOT NULL THEN
      IF pg_catalog.current_setting('bomi.expense_vendor_promotion_link', true) IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'expense vendor promotion link can only be set through promotion'
          USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.linked_procurement_supplier_id IS DISTINCT FROM OLD.linked_procurement_supplier_id
       OR NEW.promoted_procurement_scope_type IS DISTINCT FROM OLD.promoted_procurement_scope_type
       OR NEW.promoted_procurement_scope_id IS DISTINCT FROM OLD.promoted_procurement_scope_id THEN
      IF pg_catalog.current_setting('bomi.expense_vendor_promotion_link', true) IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'expense vendor promotion link can only be changed through promotion'
          USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER expense_vendors_guard_promotion_link
  BEFORE INSERT OR UPDATE ON expense_vendors
  FOR EACH ROW
  EXECUTE FUNCTION bomi.guard_expense_vendor_promotion_link();