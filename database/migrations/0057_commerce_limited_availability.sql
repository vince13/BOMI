-- Workstream G: allow commerce_availability.availability_status = 'limited'.
-- Additive check constraint replace; existing rows unchanged.

ALTER TABLE commerce_availability
  DROP CONSTRAINT IF EXISTS commerce_availability_availability_status_check;

ALTER TABLE commerce_availability
  ADD CONSTRAINT commerce_availability_availability_status_check
  CHECK (availability_status IN ('in_stock', 'limited', 'out_of_stock', 'preorder', 'made_to_order'));
