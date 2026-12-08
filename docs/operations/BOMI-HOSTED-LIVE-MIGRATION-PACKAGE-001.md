# BOMI — Hosted live migration package 001

**Date:** 8 December 2026.  
**Executor:** Project owner (Supabase SQL editor or reviewed migration runner).  
**Agents do not execute** these statements against hosted Postgres.

---

## 1. Preconditions

1. **Backup:** Run `node scripts/database/hosted-free-backup.mjs` (or Supabase dashboard backup). Record snapshot time.
2. **Migration head:** `set -a && . ./.env.local && set +a && node scripts/database/hosted-migration-head-check.mjs` → must match expected head.
3. **Maintenance window:** No active operator sessions during grant changes (optional).

---

## 2. Execution order

| Step | Artifact | Purpose |
| ---- | -------- | ------- |
| 1 | Reviewed migrations `0001`–`0016` | Must already be applied (baseline) |
| 2 | `scripts/database/proposed/0015_bomi_job_outbox.sql` | Durable job outbox table |
| 3 | `scripts/database/proposed/0016_pgmq_extension.sql` | Optional pgmq (future); **skip** until ADR-008 activation |
| 4 | `scripts/database/proposed/0017_hosted_operational_visual_grants.sql` | Staging operational grants for assurance actor |
| 5 | `scripts/database/hosted-staging-seed.mjs` (owner-run) | Idempotent seed refresh if needed |

---

## 3. Verification queries (owner-run)

```sql
-- Outbox table present
SELECT to_regclass('public.bomi_job_outbox') IS NOT NULL AS outbox_exists;

-- Sample grant for assurance admin actor (adjust UUIDs to seed)
SELECT count(*)::int AS finance_grants
FROM finance_permission_grants
WHERE tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
  AND status = 'active';
```

---

## 4. Rollback

- **Outbox only:** `DROP TABLE IF EXISTS bomi_job_outbox;` (only if no production jobs; drains worker first).
- **Grants:** Revert via audited `access_permission_grants` / module grant tables; do not delete seed tenants without owner decision.
- **Full:** Restore from Supabase backup / PITR per `docs/operations/BOMI-BACKUP-RECOVERY-REHEARSAL-001.md`.

---

## 5. Post-apply application configuration

| Host | Variable | Value |
| ---- | -------- | ----- |
| Render API | `BOMI_WORKER_MODE` | `outbox` (after step 2) |
| Render API | `BOMI_DEPENDENCY_PROBE` | `1` (optional, for `/health/dependencies`) |
| Render API | `R2_*` | Cloudflare credentials |
| Vercel web | `BOMI_CUSTOMER_AUTH_ENABLED` | `true` after `SUPABASE_ANON_KEY` set |
| Vercel web | `BOMI_REGISTRATION_ENABLED` | `true` only with provisioning workflow |

---

See `0017_hosted_operational_visual_grants.sql` in the same `proposed/` directory for grant SQL text.