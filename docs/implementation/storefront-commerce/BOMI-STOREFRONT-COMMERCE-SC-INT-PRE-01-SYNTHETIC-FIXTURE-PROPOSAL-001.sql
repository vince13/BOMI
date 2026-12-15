-- =====================================================================
-- BOMI Workstream G — SC-INT-PRE-01 proposed synthetic staging fixture
-- STATUS: PROPOSAL ONLY — NOT EXECUTED. Owner-controlled Supabase SQL only.
-- Target: synthetic staging storefront staging-smoke-mxnoso8g only.
-- Do not run against production or any real business/customer data.
-- =====================================================================
--
-- Target identifiers (read-only inspection on 15 December 2026):
--   tenant:     aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
--   business:   aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab
--   storefront: 82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3 (slug staging-smoke-mxnoso8g)
--   zone:       4d0eff71-b3c4-4422-9962-599db2555831 ("Smoke zone", active, fee 50000 minor, lead 30 min)
--   state:      f6b72f08-d6c9-438f-9377-0f1315463bd2 (Ebonyi, NGA.011)
--   LGA:        800dc9b4-18e7-4f75-b50b-dab3c1906d79 (Abakaliki, NGA.011.001)
--   locality:   77bb6596-f701-4d24-926f-5c6198d72d93 (Achara Nkaleke, community)
--
-- Intended test address:
--   Ebonyi State / Abakaliki LGA / Achara Nkaleke / "1 Synthetic Staging Road"
--   (no real customer name, phone, email or address)
--
-- Before applying, run the read-only validation queries in section C and confirm:
--   * storefront capability delivery = true, collection = false (unchanged)
--   * Smoke zone currently has 0 coverage areas, 0 slots, 0 collection points
--   * no existing hosted quotes/orders are unexpectedly bound to these fixture rows
--
-- Apply as the BOMI database owner/admin in a transaction (Supabase SQL editor /
-- owner-managed migration session), never through the browser request role.

BEGIN;

-- 1) Synthetic coverage area: locality-level coverage for the intended test locality.
INSERT INTO commerce_delivery_zone_areas
  (tenant_id, zone_id, country_code, coverage_level, state_id, lga_id, locality_id)
SELECT
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  '4d0eff71-b3c4-4422-9962-599db2555831'::uuid,
  'NG',
  'locality',
  'f6b72f08-d6c9-438f-9377-0f1315463bd2'::uuid,
  '800dc9b4-18e7-4f75-b50b-dab3c1906d79'::uuid,
  '77bb6596-f701-4d24-926f-5c6198d72d93'::uuid
WHERE EXISTS (
  SELECT 1
    FROM commerce_storefronts AS sf
   WHERE sf.id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
     AND sf.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
     AND sf.slug = 'staging-smoke-mxnoso8g'
     AND sf.status = 'active'
     AND sf.publication_state = 'published'
)
AND EXISTS (
  SELECT 1
    FROM commerce_delivery_zones AS zone
   WHERE zone.id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid
     AND zone.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
     AND zone.storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
     AND zone.name = 'Smoke zone'
     AND zone.status = 'active'
     AND zone.delivery_enabled = true
)
AND EXISTS (
  SELECT 1
    FROM geo_localities AS locality
    JOIN geo_lgas AS lga ON lga.id = locality.lga_id
    JOIN geo_states AS state ON state.id = lga.state_id
   WHERE locality.id = '77bb6596-f701-4d24-926f-5c6198d72d93'::uuid
     AND locality.name = 'Achara Nkaleke'
     AND lga.id = '800dc9b4-18e7-4f75-b50b-dab3c1906d79'::uuid
     AND lga.name = 'Abakaliki'
     AND state.id = 'f6b72f08-d6c9-438f-9377-0f1315463bd2'::uuid
     AND state.name = 'Ebonyi'
)
AND NOT EXISTS (
  SELECT 1
    FROM commerce_delivery_zone_areas AS area
   WHERE area.zone_id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid
     AND area.coverage_level = 'locality'
     AND area.locality_id = '77bb6596-f701-4d24-926f-5c6198d72d93'::uuid
);

-- 2) Active delivery slots: every day 09:00-17:00 Africa/Lagos, 15-minute cut-off,
--    capacity 5 orders per slot. (Zone fee 50000 minor = NGN 500; lead time 30 min.)
INSERT INTO commerce_delivery_slots
  (tenant_id, zone_id, day_of_week, start_time, end_time, cutoff_minutes, capacity)
SELECT
  zone.tenant_id,
  zone.id,
  days.day_of_week::integer,
  '09:00'::time,
  '17:00'::time,
  15,
  5
FROM commerce_delivery_zones AS zone
CROSS JOIN generate_series(0, 6) AS days(day_of_week)
WHERE zone.id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid
  AND zone.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
  AND zone.storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
  AND zone.name = 'Smoke zone'
  AND zone.status = 'active'
  AND zone.delivery_enabled = true
  AND NOT EXISTS (
    SELECT 1
      FROM commerce_delivery_slots AS existing
     WHERE existing.zone_id = zone.id
       AND existing.day_of_week = days.day_of_week
       AND existing.start_time = '09:00'::time
       AND existing.end_time = '17:00'::time
       AND existing.status = 'active'
  );

-- OPTIONAL — only if the owner separately authorises hosted collection verification.
-- The primary delivery quote/order test does not need collection. Leave commented to
-- preserve the current storefront collection capability = false.
--
-- INSERT INTO commerce_collection_points
--   (tenant_id, storefront_id, name, address_line, instructions, created_by)
-- SELECT
--   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
--   '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid,
--   'Synthetic Staging Collection Point',
--   'Synthetic staging storefront',
--   'Synthetic verification only — not a real business location',
--   '11111111-1111-4111-8111-111111111111'::uuid
-- WHERE NOT EXISTS (
--   SELECT 1 FROM commerce_collection_points
--    WHERE storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
--      AND name = 'Synthetic Staging Collection Point'
-- );
--
-- INSERT INTO commerce_storefront_capabilities (tenant_id, storefront_id, capability, enabled, config)
-- VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
--         '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid,
--         'collection', true, '{}'::jsonb)
-- ON CONFLICT (storefront_id, capability)
-- DO UPDATE SET enabled = true, updated_at = now();

COMMIT;

-- =====================================================================
-- C. Read-only validation queries (run after applying; expected results in comments)
-- =====================================================================
--
-- SELECT area.coverage_level, state.name AS state_name, lga.name AS lga_name,
--        locality.name AS locality_name
--   FROM commerce_delivery_zone_areas AS area
--   JOIN geo_states AS state ON state.id = area.state_id
--   JOIN geo_lgas AS lga ON lga.id = area.lga_id
--   JOIN geo_localities AS locality ON locality.id = area.locality_id
--  WHERE area.zone_id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid;
-- Expected: 1 row — locality | Ebonyi | Abakaliki | Achara Nkaleke
--
-- SELECT day_of_week, start_time, end_time, cutoff_minutes, capacity, status
--   FROM commerce_delivery_slots
--  WHERE zone_id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid
--  ORDER BY day_of_week;
-- Expected: 7 rows (0..6), 09:00–17:00, cutoff 15, capacity 5, status active
--
-- SELECT capability, enabled
--   FROM commerce_storefront_capabilities
--  WHERE storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
--  ORDER BY capability;
-- Expected (primary fixture): delivery = true, collection = false,
--   online_payment = false, registered_accounts = false
--
-- SELECT count(*) AS active_collection_points
--   FROM commerce_collection_points
--  WHERE storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
--    AND status = 'active';
-- Expected (primary fixture): 0
--
-- SELECT (SELECT count(*) FROM commerce_quotes
--          WHERE storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid) AS quotes,
--        (SELECT count(*) FROM commerce_orders
--          WHERE storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid) AS orders;
-- Expected before transactional test: 0 and 0
--
-- =====================================================================
-- D. Reversal / cleanup instructions (owner-controlled, after review)
-- =====================================================================
--
-- Preferred safe reversal after hosted transactional tests (preserves audit and FKs):
--   BEGIN;
--   UPDATE commerce_delivery_slots
--      SET status = 'withdrawn', updated_at = now()
--    WHERE zone_id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid
--      AND day_of_week BETWEEN 0 AND 6
--      AND start_time = '09:00'::time
--      AND end_time = '17:00'::time
--      AND status = 'active';
--   DELETE FROM commerce_delivery_zone_areas
--    WHERE zone_id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid
--      AND coverage_level = 'locality'
--      AND locality_id = '77bb6596-f701-4d24-926f-5c6198d72d93'::uuid;
--   -- Optional collection point reversal if it was created:
--   -- UPDATE commerce_collection_points SET status = 'withdrawn', updated_at = now()
--   --  WHERE storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
--   --    AND name = 'Synthetic Staging Collection Point';
--   -- UPDATE commerce_storefront_capabilities SET enabled = false, updated_at = now()
--   --  WHERE storefront_id = '82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3'::uuid
--   --    AND capability = 'collection';
--   COMMIT;
--
-- Delete slots only if they are NOT referenced by any quote/order and you explicitly want
-- to remove the rows:
--   BEGIN;
--   DELETE FROM commerce_delivery_slots AS slot
--    WHERE slot.zone_id = '4d0eff71-b3c4-4422-9962-599db2555831'::uuid
--      AND slot.day_of_week BETWEEN 0 AND 6
--      AND slot.start_time = '09:00'::time
--      AND slot.end_time = '17:00'::time
--      AND NOT EXISTS (SELECT 1 FROM commerce_orders AS o WHERE o.delivery_slot_id = slot.id)
--      AND NOT EXISTS (SELECT 1 FROM commerce_quotes AS q WHERE q.delivery_slot_id = slot.id);
--   COMMIT;
--
-- Never delete historical audit_events, orders, quote records or consent rows to hide
-- test activity. Preserve synthetic records as documented staging evidence unless the
-- owner approves a separate retention/anonymisation action.
