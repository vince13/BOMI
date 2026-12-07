# BOMI-IMPL-017 — Hosted / Staging Onboarding Assurance Plan 001

**Date:** 7 December 2026. **Status:** PLAN ONLY — no hosted environment tested; no infrastructure provisioned.

Distinguishes evidence classes: **disposable local** (completed for WP04) vs **staging/hosted** (not claimed) vs **production** (out of scope).

---

## 1. Preconditions (owner / ops)

- Staging database with migrations **`0015`–`016` applied** under separate authorisation (`BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md`).
- NestJS API deployed to staging with auth (`IMPL-014` WP02) and onboarding routes (`IMPL-017` WP02).
- Next.js PWA deployed (`IMPL-016`/`WP03`) with proxy to staging API.
- Test tenants, users, workflow grants (`workflow.submit` / `workflow.approve` exact-node + tenant-scope).
- **No production credentials in this plan.**

---

## 2. Assurance matrix

| Area | Staging test intent | Evidence artefact | Current status |
| ---- | ------------------- | ----------------- | ---------------- |
| Auth & session | JWT/session → `openAuthorisedSession` GUCs via pooler | HTTP integration log + DB `current_tenant_id()` probe | **NOT EXECUTED** |
| Tenant / org isolation | Two tenants; no cross-read/write | Automated API + SQL probes | **NOT EXECUTED** |
| Reviewer permissions | Grants enforced; no `access.manage_grants` for reviewer | Matrix cases A-WP02-01–04 equivalent on staging | **NOT EXECUTED** |
| Submit / review workflow | End-to-end submit → review → status transitions | API + DB state capture | **NOT EXECUTED** |
| Concurrency | Parallel PATCH / stale revision 409 | Load script or dual-browser | **NOT EXECUTED** |
| Duplicate prevention | Duplicate reference rejection | API double-post | **NOT EXECUTED** |
| Audit / append-only | Audit rows; mutation rejected | DB + API audit read | **NOT EXECUTED** |
| Evidence / R2 | Source metadata with `evidence_object_id` | **Metadata only** — no live R2 byte proof unless `PLAT-R2-LIFECYCLE` | **NOT EXECUTED** (R2 deferred) |
| API validation / errors | Strict Zod 400; safe 409/403 | Contract tests against staging URL | **NOT EXECUTED** |
| PWA / browser | Playwright against **live** API (not mock :4498) | `playwright` config variant | **NOT EXECUTED** |
| Security regression | Spot check RLS bypass, PUBLIC grants | SQL audit queries | **NOT EXECUTED** |
| Monitoring / ops | Health, error rates, backup snapshot post-deploy | Ops checklist | **NOT EXECUTED** |

---

## 3. Execution sequence (after staging authorisation)

1. Post-migration DB checklist (execution plan §5).
2. API integration suite (extend disposable cases to `BOMI_API_URL=staging`).
3. PWA Playwright — new config profile `playwright.onboarding.staging.config.ts` (create only when authorised).
4. Manual reviewer UAT script (owner-designated reviewer accounts).
5. Capture evidence bundle for `BOMI-IMPL-017-PACKAGE-CLOSURE-REVIEW.md` §4.

---

## 4. Explicit non-claims

- Mock API Playwright (WP03/WP04) ≠ staging assurance.
- Disposable Docker ≠ Supabase pooler behaviour.
- Staging assurance ≠ production readiness (`D Sams`, production gates separate).

---

## 5. Owner decision requested

Authorise staging environment provisioning + credential handoff + execution of §3, or defer package closure until evidence exists.