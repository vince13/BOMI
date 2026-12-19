# BOMI MW-T2 — Hosted migration and release readiness

**Baseline commit:** `1ad6ca6`  
**Date:** 19 December 2026  
**Status:** Hosted rollout executed 19 Dec 2026 (see § Execution record). Readiness assessment superseded by execution where noted.

---

## Gate verdicts

| Gate | Verdict | Notes |
|------|---------|-------|
| Local / disposable migration readiness (`0051`, `0052`) | **READY** | Re-verified 19 Dec 2026; scripts in repo |
| Hosted duplicate hygiene (`0051`) | **VERIFIED** | All summary counts **0** (19 Dec 2026) |
| Hosted role / function compatibility | **READY (assumption-based)** | Matches reviewed SQL + disposable bundle; not live-inspected on hosted |
| Hosted migration execution | **COMPLETE** | `0051`+`0052` transactional **COMMIT** 16:51:03 UTC |
| Application deployment — API (Render) | **COMPLETE** | Deploy `dep-dcjbc4bl550s73c9r550` **live** @ commit `1ad6ca6` |
| Application deployment — Web (Vercel) | **ASSUMED LIVE** | No `VERCEL_TOKEN`; Git-linked project; reachability 200/307 — **confirm deployment id in Dashboard** |
| Hosted smoke tests | **PASS** | `hosted-mw-t2-rollout-smoke.mjs` 9/9 (19 Dec 2026) |
| Browser acceptance (authenticated UI) | **IN_REVIEW** | Smoke reachability only; no screenshot evidence |

---

## WP01 — Migration evidence (committed files)

| Check | `0051` | `0052` |
|-------|--------|--------|
| Disposable apply | PASS (`management-tranche2-disposable-verify.mjs`) | Included in schema bundle + security script PASS |
| Idempotency | `ADD COLUMN IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS` | `CREATE OR REPLACE FUNCTION` |
| Order | After workforce tables (`0004+`); independent of `0052` | After `audit_events` + session helpers; safe after `0051` or in same txn after `0051` |
| Security | N/A (DDL only) | DEFINER, `search_path = pg_catalog`, REVOKE PUBLIC, GRANT EXECUTE `bomi_app` |
| Direct `audit_events` INSERT as `bomi_app` | N/A | Still **denied** (trigger); workforce via DEFINER only |
| Whitelist | N/A | Exactly **six** action/object pairs in `workforce_audit_event_allowed` |
| Grant / admin audit | N/A | **Unchanged** — `access_permission_grants_audit` → `record_organisation_change` |

---

## WP02 — Owner duplicate hygiene

**Script:** `scripts/database/mw-t2-0051-duplicate-hygiene-readonly.sql`

**Remediation if conflicts > 0 (owner decision, not automated):**

1. For each duplicate group, keep one canonical active record.
2. Archive or rename others (`status = 'archived'` or distinct `name`) until the read-only query returns **zero rows** in all three conflict sections and summary counts are `0`.
3. Re-run read-only SQL to confirm.
4. Then apply `0051`.

Same display name at **different** `scope_id` or `department_id` is valid and does not appear as a conflict.

---

## WP03 — Hosted compatibility (repository evidence)

| Topic | Verified from repo | Assumption / needs hosted confirm |
|-------|-------------------|-----------------------------------|
| `bomi_login` → `SET ROLE bomi_app` | `002_bomi_login.sql`, `authorised-session.ts` | Hosted pool uses `bomi_login` + same pattern |
| `record_workforce_audit` EXECUTE | Granted to `bomi_app` only | `has_function_privilege` on hosted after `0052` |
| Function owner `postgres` | Same as `record_commerce_audit` | Acceptable per MW-T2 acceptance |
| Pre-`0051` session timezone | `auth.controller.ts` try/catch → Nigeria defaults | Safe if `0052` deployed before `0051` |
| Post-`0052` without code deploy | Old server direct INSERT fails | **Deploy server with `1ad6ca6`** after `0052` |
| New env vars / secrets | None required for MW-T2 | — |
| Existing triggers | `0052` does not alter grant triggers | — |

**Operational note:** Applying `0051` alone does not fix PATCH audit; **`0052` + app deploy** required for workforce PATCH. Unique indexes may cause new **409** on duplicate creates (intended).

---

## WP04 — Execution runbook (owner)

### 1. Backup (Supabase Free)

- **No PITR.** Recovery = manual `pg_dump` only.
- `BACKUP_LABEL=pre-mw-t2-0051 pnpm db:hosted-free-backup` (requires `DATABASE_ADMIN_URL`, `pg_dump` on PATH).
- Store dump off-repo; document SHA-256.

### 2. Duplicate hygiene

- Run `scripts/database/mw-t2-0051-duplicate-hygiene-readonly.sql` on hosted (read-only).
- If any summary count > 0, execute remediation proposal above; do not apply `0051` until clean.

### 3. Apply migrations (single transaction recommended)

1. `0051_tenant_display_timezone_workforce_unique.sql`
2. `0052_workforce_audit_record_function.sql`

If `0051` fails on index create, **ROLLBACK**; fix data; do not partial-apply.

### 4. Post-migration SQL checks

```sql
-- 0051 columns
SELECT column_name, column_default
  FROM information_schema.columns
 WHERE table_name = 'tenants'
   AND column_name IN ('display_time_zone', 'display_time_zone_label');

-- 0052 functions
SELECT proname FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'bomi'
   AND proname IN ('record_workforce_audit', 'workforce_audit_event_allowed');

SELECT has_function_privilege('bomi_app', 'bomi.record_workforce_audit(text, text, uuid, jsonb)', 'EXECUTE');

-- Whitelist probe (as superuser read-only inspection of definition is enough; optional)
SELECT bomi.workforce_audit_event_allowed('workforce.department.updated', 'department');
SELECT bomi.workforce_audit_event_allowed('workforce.forged', 'department');
```

### 5. Deploy application

- Deploy **API** build from **`1ad6ca6`** (or later on main).
- Deploy **web** build from same commit (timezone session, Management UI).
- **Order:** migrations **`0051` + `0052`** before relying on workforce PATCH audit.

### 6. Smoke tests (hosted or staging)

- Sign in; `GET /api/v1/auth/session` → `displayTimeZone` / `displayTimeZoneLabel`.
- PATCH a department name (permitted actor); **200**; audit event `workforce.department.updated` visible with `audit.read`.
- Duplicate department name at same scope → **409**.
- Grant path unchanged: create access grant → audit `insert` / `access_permission_grants`.

### 7. Failure handling

- **Failed migration:** transaction rollback; restore from `pg_dump` if DB left inconsistent (not a one-click rollback).
- **Partial deploy (code before `0052`):** workforce PATCH may **403** after UPDATE — apply `0052` and redeploy if needed.

---

## WP05 — Browser acceptance

| Item | Status |
|------|--------|
| Credential file | `.local/browser-test-creds.json` **present** (not inspected by agent) |
| Local stack | `http://127.0.0.1:3100` **not running** during readiness pass |
| Screenshots | **Not captured** |

**Owner-run checklist (when web + API local or staging):**

- [ ] Desktop: `/management` — tables load, tenant time label on timestamps, edit affordance for granted scopes.
- [ ] Mobile: `/management` — table scroll, no horizontal trap on primary actions.
- [ ] `/management/people` — login-link guidance; invite scope guide expandable.
- [ ] `/evidence` — audit list, Scope column, place filter.
- [ ] Denied actor: management write controls absent or API 403 (not only hidden UI).
- [ ] Empty states and validation errors on duplicate name (409 message).

Save captures under `docs/implementation/frontend-screenshots/mw-t2/` when done; then mark pages **ACCEPTED** in page-review register.

---

## Known limitations (unchanged)

- Workforce **POST/create** does not emit `workforce.*` function-audit events.
- Whitelisted audit callable by any active tenant member at `bomi_app` (workforce grants enforced at API).
- Hosted duplicate data unknown until owner SQL returns.

---

## Owner approvals still required

1. Run duplicate read-only SQL and confirm **zero** conflicts (or approve remediation plan).
2. Authorize hosted transactional apply of **`0051`** then **`0052`** (+ backup attestation).
3. Authorize Render/Vercel deploy of **`≥1ad6ca6`** after migrations.
4. Complete browser checklist or authorize staging UAT equivalent.

## Execution record (19 December 2026)

| Step | Evidence |
|------|----------|
| Backup | `.local/backups/bomi-staging-pre-mw-t2-0051-0052-20261219.dump` — **3,189,556** bytes; SHA-256 `470a1e6956cee4e000a4b12b4bfca9fe5f80d6eac4e5e7da2558a7c63e288828`; `pg_restore -l` OK (3561 TOC) |
| Migrations | `apply-mw-t2-hosted-migrations.mjs` — project `wadhuazwjgyvdcfceunu`; transaction **committed**; in-transaction verify **ok** |
| DB post-check | Direct `audit_events` INSERT as `bomi_app` **blocked** (42501) |
| Render | Service `srv-dcbdslflk1mc73d6v2qg` (`bomi-gtxf.onrender.com`); deploy `dep-dcjbc4bl550s73c9r550` **live** |
| Smoke | API session timezone `Africa/Lagos/Nigeria`; PATCH audit `workforce.department.updated`; duplicate **409**; cross-tenant **403** |

**End of record.**