# Management workspace — tranche 2 implementation report

**Date:** 19 December 2026  
**Design:** `BOMI-MANAGEMENT-WORKSPACE-SCOPE-DESIGN-001.md`  
**Git baseline (verified):** commit `8a33581` on `origin/main` (19 Dec 2026).  
**Remediation stack (post-`8a33581`, on main):** `1ad6ca6` — `0051` + `0052` + verification tests/docs.  
**Hosted rollout readiness:** `BOMI-MW-T2-HOSTED-ROLLOUT-READINESS-001.md` (19 Dec 2026).

## Summary

Tranche 2 closes the scoped-management backlog from tranche 1: **database uniqueness**, **scoped PATCH APIs**, **editable hub tables**, **tenant timezone display**, **audit scope payload + filter**, **onboarding scope guide parity**, and **login-link guidance** on the staff table.

## Delivered

### Database (`0051_tenant_display_timezone_workforce_unique.sql`)

- `tenants.display_time_zone` (default `Africa/Lagos`) and `display_time_zone_label` (default `Nigeria`).
- Partial unique indexes: active department/position names per scope; active team names per department.

**Apply locally:** run migration `0051` before using session timezone or expecting duplicate-name enforcement.

### API (`apps/server`)

| Area | Change |
|------|--------|
| Workforce PATCH | `teams/:id`, `positions/:id`, `employments/:id`, `assignments/:id` (existing `departments`, `members` extended) |
| Duplicate names | `23505` → `409 workforce_duplicate_name` on structure creates/updates |
| Audit | `recordWorkforceAudit` embeds `scopeType` / `scopeId` in payload for structure + employment updates |
| Session | `GET /api/v1/auth/session` returns `displayTimeZone` + `displayTimeZoneLabel` |

### Web (`apps/web`)

| Area | Change |
|------|--------|
| Management hub | `WorkforceEditableTable` for departments, teams, positions, staff, employments, assignments |
| Staff | Archive via `status`; link-login hint → **People & team** |
| Forms | `ApiForm` surfaces API 409 duplicate messages |
| Time | `TimeZoneProvider` from tenant session; `DataTable` uses tenant label |
| Evidence | Audit **Scope** column + filter by organisational place |
| Invite | `ScopeLevelGuideDetails` on invite scope fieldset |
| Proxy | BFF PATCH allowlist extended for new workforce resources |

### Tests

- `apps/web/src/lib/api-form-validation.test.ts` (Node test runner).

### Documentation

- `BOMI-MANAGEMENT-WORKSPACE-SCOPE-DESIGN-001.md` (scope principles + plain-language decisions).

## Plain-language behaviour (recap)

| Topic | Behaviour |
|-------|-----------|
| Staff “delete” | Use **archived** status; history preserved. |
| Login link | Still on **People & team**; hub explains and links there. |
| Edits | Only at scopes your grants allow; RLS unchanged. |
| Audit | One log per tenant; events tagged with scope; filter on Evidence. |
| Time | Shown in tenant timezone (default Nigeria). |

## Not in tranche 2 (intentional)

| Item | Reason |
|------|--------|
| Hard delete workforce rows | Conflicts with audit/history design |
| Reassign department/team on assignment via PATCH | Use **Replace assignment** flow |
| Parent department / departmentId on position in hub edit UI | API supports some fields; UI kept minimal |
| Per-user timezone preference | Tenant setting only for MVP |
| Hosted migration apply | Local migration file only; hosted per existing programme gates |
| Admin UI to edit tenant timezone | Defaults in DB; future settings screen |
| Playwright E2E for management edits | Unit tests only this tranche |

## Verification (19 Dec 2026 — tranche 2 acceptance pass)

| WP | Result |
|----|--------|
| WP01 Repository | `8a33581` = `origin/main`; tranche scope matches 24 files in commit; working tree has **local remediation** (0052, tests, disposable scripts) + excluded untracked paths only |
| WP02 Migration 0051 | Disposable PostgreSQL: columns/defaults, three partial unique indexes, duplicate `23505`, cross-scope allowed, archive-then-recreate, idempotent re-apply — **PASS** (`scripts/database/management-tranche2-disposable-verify.mjs`) |
| WP03 Auth / scope | HTTP disposable: user A edits in grant scope; user B PATCH **403**; tenant header isolation unchanged (core-api suite) — **PASS** |
| WP04 Workforce | PATCH teams/positions/departments/members/employments/assignments; duplicate POST **409**; archive via status — **PASS** after 0052 |
| WP05 Audit | Events include `scopeType` / `scopeId` in JSON payload; tenant-wide `audit_events` SELECT — **PASS** (HTTP) |
| WP06 Timezone | Session returns `Africa/Lagos` / `Nigeria`; `formatDateTimeWithDisplay` fallback tests — **PASS** |
| WP07 Invite / forms | `ScopeLevelGuideDetails` on `InvitePersonForm` + `ApiForm`; 409 surfaced in `ApiForm` — code + unit tests **PASS** |
| WP08 Visual | Static review of `WorkforceEditableTable`, management hub, Evidence audit table; **no authenticated screenshot capture** (missing `.local/browser-test-creds.json`) — **PARTIAL** |
| WP09 Automated tests | Jest **448 passed**, 89 skipped, 104 suites (121 total); disposable HTTP **15** workforce-related; `pnpm typecheck` **PASS**; web + server **build PASS** |

### Defects

| ID | Sev | Finding | Remediation |
|----|-----|---------|-------------|
| MW-T2-D1 | **P1** | `recordWorkforceAudit` INSERT on `audit_events` as `bomi_app` fails (`REVOKE INSERT`); workforce PATCH returned **403** after successful UPDATE | **Fixed locally:** `0052_workforce_audit_record_function.sql` + call `bomi.record_workforce_audit` |
| MW-T2-D2 | **P3** | `api-form-validation.test.ts` does not run under `node --test` (no TS resolver) | **Fixed locally:** `api-form-validation.spec.ts` (Jest) |
| MW-T2-D3 | **P3** | `0051` not listed in `BOMI-MIGRATION-REGISTER-001.md` at push | Register updated in this pass |
| MW-T2-D4 | **P3** | Hosted apply of `0051` may **fail** if duplicate active department/position/team names already exist at same scope | Pre-migration data hygiene or dedupe required |

### Hosted prerequisites (not executed in this pass)

1. Apply `0051_tenant_display_timezone_workforce_unique.sql` after duplicate-name check.
2. Apply `0052_workforce_audit_record_function.sql` **before** relying on workforce PATCH audit (or PATCH appears broken in production).
3. Deploy server + web builds that include `record-workforce-audit.ts` calling the DEFINER function.

### MW-T2-D1 remediation security gate (19 Dec 2026)

| Check | Result |
|-------|--------|
| Remediation fixes DB privilege failure | **YES** — `bomi.record_workforce_audit` DEFINER insert; direct `INSERT` as `bomi_app` still blocked by trigger |
| SECURITY DEFINER review | `search_path = pg_catalog`; `REVOKE ALL FROM PUBLIC`; `GRANT EXECUTE` to `bomi_app` only; tenant + actor from `bomi.current_*()` session config, not caller parameters |
| Function owner | `postgres` (same pattern as `record_commerce_audit`; optional hardening: dedicated owner role) |
| Event whitelist | `bomi.workforce_audit_event_allowed` — only six verified `action`/`object_type` pairs (see § Audit event inventory) |
| Residual | Any **active tenant member** with `bomi_app` can still call the function for whitelisted pairs without a workforce PATCH; workforce permission checks remain on API routes only — same class as pre-hardening commerce audit |
| Transaction / audit consistency | Disposable: update + audit same txn; audit failure **rolls back** update; no audit on failed update path (HTTP suite) |
| Security disposable script | `management-tranche2-audit-security-disposable-test.mjs` — **PASS** |
| Regression | Disposable HTTP 15/15; Jest **448** passed (**89** skipped, **17** suites skipped); typecheck + builds **PASS** |
| Browser visual | **Blocked** — no `.local/browser-test-creds.json` |

### Status distinctions (owner review)

| Artefact | Status |
|----------|--------|
| Pushed `8a33581` | **Not production-accepted** (MW-T2-D1 on main) |
| Migration `0051` | Locally verified; **hosted pending** hygiene + authorization |
| Migration `0052` + `record-workforce-audit.ts` | **Remediation security ACCEPTED** for commit (local, not pushed) |
| Management / Evidence UI | **IN_REVIEW** until authenticated screenshots |

### Verdict (tranche 2 overall)

**CONDITIONALLY ACCEPTED** — production-ready once **0051 + 0052** are hosted-applied and remediation is deployed. Commit `8a33581` alone is **NOT ACCEPTED** for workforce PATCH in production.

### Verdict (MW-T2-D1 remediation only)

**ACCEPTED** — whitelist hardened; disposable + HTTP evidence includes persisted rows and access-grant trigger path.

## Audit event inventory (WP01)

### Workforce (`bomi.record_workforce_audit`) — application call sites only

| `action` | `object_type` | Source |
|----------|---------------|--------|
| `workforce.department.updated` | `department` | `workforce.controller.ts` PATCH departments |
| `workforce.team.updated` | `team` | PATCH teams |
| `workforce.position.updated` | `position` | PATCH positions |
| `workforce.employment.updated` | `employment` | PATCH employments |
| `workforce.assignment.updated` | `assignment` | PATCH assignments |
| `workforce.member.updated` | `workforce_member` | `update-workforce-member.ts` |

No other workforce actions use this function. CREATE/archive flows rely on UPDATE + audit or do not emit workforce-function events yet.

### Membership / access control / admin promotion — separate path (unchanged)

| Mechanism | Audit shape | Examples |
|-----------|-------------|----------|
| `bomi.record_organisation_change` trigger on grant and org tables | `action` = `insert` or `update`; `object_type` = **table name** | `access_permission_grants`, `workforce_permission_grants`, `tenant_memberships`, … |
| `bomi.append_audit_event` | Called only from triggers (not directly by `bomi_app`) | |

Granting **`access.manage_grants`** to a user (admin promotion) uses `POST /api/v1/organisation/access-grants` → row on `access_permission_grants` → trigger audit with `action: insert`, `object_type: access_permission_grants`. **Not** routed through `record_workforce_audit`.

Module permission batches use `POST /api/v1/organisation/permission-grants` → per-table grant inserts → respective `*_permission_grants_audit` triggers.

### Coverage gaps (documented)

- Workforce **creates** (POST) do not emit `workforce.*` function-audit events (only PATCH paths do).
- Role-template application audit granularity = grant-table trigger rows, not bespoke action names.
- Browser visual acceptance for Management/Evidence still **IN_REVIEW**.

## Frontend quality programme

Update `BOMI-FRONTEND-QUALITY-PROGRAMME-CHECKPOINT-001.md` when recording the next checkpoint — management tranche 2 is **backend + management UX**, not a full page inventory pass.