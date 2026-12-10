# BOMI-IMPL-018 — Hosted execution evidence (0019 / 0020 / 0021)

**Date:** 10 December 2026  
**Environment:** Supabase Postgres (pooler admin `DATABASE_ADMIN_URL`); Nest API `https://bomi-gtxf.onrender.com`  
**Safeguard:** Pilot tenant `a0190180-0000-4000-8000-000000000001` only — **not** G-C4 assurance (`aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`) and **not** D Sams.

---

## 1. Migration reconciliation (pre-apply)

**Command:** `node scripts/database/hosted-impl-018-reconcile.mjs`

| Check | Result |
|-------|--------|
| Prerequisites 0016 workflow index | Present |
| `onboarding_submit_revision` | Present |
| `0019` outcomes table | **Absent** (expected) |
| `0020` / `0021` functions | **Absent** (expected) |
| `next_apply` | `apply-onboarding-activation-migration.mjs` |

Hosted head was **not** disposable M0; it was **onboarding through 0016** with IMPL-018 DDL pending.

---

## 2. Recoverability

| Action | Result |
|--------|--------|
| Pre-DDL backup | `pg_dump` → `.local/backups/bomi-staging-pre-impl-018-0019-0021.dump` |
| Post-DDL backup | `.local/backups/bomi-staging-post-impl-018-0019-0021.dump` |
| PITR | **Not available** (Supabase Free) — manual dumps only |

---

## 3. Apply (owner gate)

**Command:** `HOSTED_EXECUTION_APPROVED=1 node scripts/database/hosted-impl-018-apply-bundle.mjs`

| Step | Event |
|------|--------|
| 0019 + 019 RLS | `onboarding_activation_apply_ok` |
| 0020 | `tenant_member_provision_apply_ok` |
| 0021 | `onboarding_activation_grants_apply_ok` |

Apply scripts require `HOSTED_EXECUTION_APPROVED=1` and are idempotent (skip when objects exist).

---

## 4. Postflight (hosted)

**Command:** `node scripts/database/hosted-impl-018-postflight.mjs`

**Result:** `impl_018_postflight_ok` — table, RLS, policies, indexes, `bomi.*` functions, `bomi_app` EXECUTE privileges, permission catalogue slice.

**Post reconcile:** `impl_018_ddl_head=COMPLETE`, `next_apply=null`.

---

## 5. Activation smoke (hosted API)

**Provision:** `HOSTED_PILOT_PROVISION_APPROVED=1 node scripts/hosted/hosted-impl-018-pilot-provision.mjs`  
**Smoke:** `node scripts/hosted/hosted-impl-018-activation-smoke.mjs`

| Step | Result |
|------|--------|
| Guard vs assurance tenant | PASS |
| Onboard → submit → approve → activate | PASS |
| Business id | `25aec17c-314a-4fbc-af08-ac812461a21b` (≠ assurance `…aaab`) |
| Duplicate activate | PASS (same business id) |
| Bootstrap access grants | PASS (count 3) |
| Role template apply | PASS (6 inserted) |
| Effective permissions | PASS (includes `food_and_beverage.read`) |

Session id (pilot): `1bc7f7d2-b6ad-4af9-97e9-ad112ce0d33a`.

---

## 6. PWA vs hosted API

| Check | Result | Notes |
|-------|--------|-------|
| Playwright local PWA → Render API | **3/3 PASS** | `playwright.hosted-impl-018.config.ts` (operator assurance + pilot tenant JWT) |
| Production Vercel URL | **Not run** | `bomi-murex.vercel.app` DNS unresolved from execution host |
| API parity script | **5/5 PASS** (after path fix) | `hosted-impl-018-pwa-api-parity.mjs` |

---

## 7. Tenant isolation

**Command:** `HOSTED_PILOT_BUSINESS_ID=25aec17c-314a-4fbc-af08-ac812461a21b node scripts/hosted/hosted-impl-018-tenant-isolation.mjs`

| Check | Result |
|-------|--------|
| Assurance user + pilot `x-tenant-id` | 403 |
| Pilot tenant lists pilot business only | PASS |
| Assurance tenant excludes pilot business | PASS |

---

## 8. Register updates

- Tracker **1.02** → hosted apply **COMPLETE** (this evidence).  
- IMPL-018 remains **engineering handback complete**; owner acceptance = review this file + sign handback.  
- Deferred-scope: no new deferrals; R9 / RES / `authority_limits` unchanged.

---

## Commands reference

```bash
node scripts/database/hosted-impl-018-reconcile.mjs
HOSTED_EXECUTION_APPROVED=1 node scripts/database/hosted-impl-018-apply-bundle.mjs
HOSTED_PILOT_PROVISION_APPROVED=1 node scripts/hosted/hosted-impl-018-pilot-provision.mjs
node scripts/hosted/hosted-impl-018-activation-smoke.mjs
HOSTED_PILOT_BUSINESS_ID=<pilot-business-uuid> node scripts/hosted/hosted-impl-018-tenant-isolation.mjs
cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm exec playwright test --config=playwright.hosted-impl-018.config.ts
node scripts/hosted/hosted-impl-018-pwa-api-parity.mjs
```