-- MW-T2 migration 0051: READ-ONLY duplicate detection for hosted Supabase.
-- Run as a role that can SELECT workforce structure tables (e.g. migration admin / postgres).
-- Do not modify data from this script. Owner reviews output before applying 0051.

-- Active departments: duplicate name within tenant + scope (matches partial unique index).
SELECT
  'departments' AS table_name,
  tenant_id,
  scope_type,
  scope_id,
  lower(btrim(name)) AS normalized_name,
  count(*) AS duplicate_count,
  array_agg(id ORDER BY created_at, id) AS record_ids,
  array_agg(btrim(name) ORDER BY created_at, id) AS display_names
FROM departments
WHERE status = 'active'
GROUP BY tenant_id, scope_type, scope_id, lower(btrim(name))
HAVING count(*) > 1
ORDER BY tenant_id, scope_type, scope_id, normalized_name;

-- Active teams: duplicate name within tenant + department (matches partial unique index).
SELECT
  'teams' AS table_name,
  t.tenant_id,
  t.department_id,
  d.name AS department_name,
  lower(btrim(t.name)) AS normalized_name,
  count(*) AS duplicate_count,
  array_agg(t.id ORDER BY t.created_at, t.id) AS record_ids,
  array_agg(btrim(t.name) ORDER BY t.created_at, t.id) AS display_names
FROM teams AS t
JOIN departments AS d ON d.id = t.department_id AND d.tenant_id = t.tenant_id
WHERE t.status = 'active'
GROUP BY t.tenant_id, t.department_id, d.name, lower(btrim(t.name))
HAVING count(*) > 1
ORDER BY t.tenant_id, t.department_id, normalized_name;

-- Active positions: duplicate name within tenant + scope (matches partial unique index).
SELECT
  'positions' AS table_name,
  tenant_id,
  scope_type,
  scope_id,
  lower(btrim(name)) AS normalized_name,
  count(*) AS duplicate_count,
  array_agg(id ORDER BY created_at, id) AS record_ids,
  array_agg(btrim(name) ORDER BY created_at, id) AS display_names
FROM positions
WHERE status = 'active'
GROUP BY tenant_id, scope_type, scope_id, lower(btrim(name))
HAVING count(*) > 1
ORDER BY tenant_id, scope_type, scope_id, normalized_name;

-- Summary counts (empty result = no conflicts for that index).
SELECT 'departments_conflicts' AS check_id, count(*)::bigint AS groups
FROM (
  SELECT 1
  FROM departments
  WHERE status = 'active'
  GROUP BY tenant_id, scope_type, scope_id, lower(btrim(name))
  HAVING count(*) > 1
) AS x
UNION ALL
SELECT 'teams_conflicts', count(*)::bigint
FROM (
  SELECT 1
  FROM teams
  WHERE status = 'active'
  GROUP BY tenant_id, department_id, lower(btrim(name))
  HAVING count(*) > 1
) AS y
UNION ALL
SELECT 'positions_conflicts', count(*)::bigint
FROM (
  SELECT 1
  FROM positions
  WHERE status = 'active'
  GROUP BY tenant_id, scope_type, scope_id, lower(btrim(name))
  HAVING count(*) > 1
) AS z;