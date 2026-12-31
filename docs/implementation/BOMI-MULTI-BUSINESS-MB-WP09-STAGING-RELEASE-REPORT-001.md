# MB-WP09 — People & Administration operating-business isolation

**Date (UTC):** 2026-12-31  
**Baseline:** MB-WP08 (`ffcfe58`)  
**Database migration:** **None**

---

## 1. Root cause → intended model

| Work package | Root cause | Enforcement | Intended visibility |
|--------------|------------|-------------|---------------------|
| **WP01 Tasks** | `GET /api/v1/workflow/tasks` unfiltered | `operatingBusinessListSql`; `assertScopeWithinOperatingBusiness` on `GET tasks/:id` | Submitted tasks/count for active business only (RLS: `workflow.read`) |
| **WP02 Invites** | Tenant-wide `listNodes()`; form defaulted to first node | Hierarchy APIs + GUC; PWA `defaultScope`; `staff-onboarding` assert | Business invite defaults to active business |
| **WP03 Directory** | Full tenant directory | `operatingBusinessDirectoryFilterSql` | Users with workforce or business-scoped grant in operating subtree |
| **WP04 Preview** | Proxy omitted operating header | Proxy forwards `x-operating-business-id`; API asserts scope on effective-permissions | Preview defaults to active business; forged sibling scope → 403 |
| **WP05 Audit** | Unfiltered tenant audit | `operatingBusinessGrantAuditFilterSql` (grant object types; tenant-wide grant events kept) | Sibling business grant events hidden in operating context |
| **WP06 Grants** | Unfiltered nodes in forms | Filtered hierarchy APIs + PWA scope helpers; `requireAccessManageGrants` operating assert | Business selectors show active business; tenant grants unchanged |

**Tenant-wide administration:** Tenant-scoped grant rows and tenant-scoped grant audit events remain visible when operating business is set.

---

## 2. Outbox worker regression (Tranche 3.1) — original failures

**Symptoms (45/47 before fix):**

```
worker.job_retry … reason: "Job operating business is not authorised for the worker actor context."
Expected: "ok"  Received: "retry"  (both OutboxJobWorker tests)
```

**Investigation:**

| Test | Failure |
|------|---------|
| `runs business-scoped handler via worker context runner` | `processOne()` → `retry` on first job |
| `isolates sequential jobs on one connection` | Same on first `processOne()` |

**Not flaky** — reproduced on every full-suite run with identical message.

**Not caused by MB-WP09 product code paths** — WP09 did not change `worker-operating-context.ts` or outbox tests. Failures were exposed by the full disposable suite order and **incomplete prerequisites** for Tranche 3.1:

1. Tranche 3.1 assumed Tranche 2/3 seed data but did not assert or repair **business ownership** / **`actor_may_operate_business`** before jobs ran. After earlier files, ownership/grants were not always sufficient for the worker actor on a **fresh admin connection**.
2. Worker GUC setup did not mirror `authorised-session.ts` (no session-level clear before transaction-local `user_account_id` / `tenant_id`).
3. After (1)+(2) fixed, second test failed on **inventory RLS**: fixture lacked `inventory.read` at **business B** for item-scoped rows (only business A + branch B had been inserted in the new fixture).

**Corrections (follow-up commit):**

- `worker-operating-context.ts` — clear/set GUC order aligned with API; parse JSON payload; legacy snake_case payload keys.
- `multi-business-outbox-worker-fixtures.ts` — idempotent seed + `assertWorkerActorMayOperateBusiness`.
- `multi-business-tranche31-outbox-worker.spec.ts` — call fixtures in `beforeAll`; full inventory grants for A and B.

**Evidence:** `docs/implementation/BOMI-MULTI-BUSINESS-MB-WP09-REGRESSION-RUN-001.log` (final section: **47/47 pass**).

---

## 3. Before / after (D Sams vs Acme, same tenant)

| Surface | D Sams active | Acme active |
|---------|---------------|-------------|
| Management submitted tasks | D Sams tasks | No D Sams tasks |
| People invite (Business) | D Sams default | Acme default; no D Sams in business selector |
| Access directory | D Sams-associated users | Acme-associated users |
| Effective permissions | Defaults D Sams | Defaults Acme; sibling `scopeId` denied |
| Grant audit (business) | D Sams scopes | Acme scopes (+ tenant-wide) |
| Grant / role business dropdown | D Sams | Acme |

---

## 4. Changed artefacts

**Feature (`77e57bc`):** workflow, organisation, audit, staff-onboarding, PWA people/access, bomi proxy, `operating-hierarchy-list-filter.ts`, `operating-business-scope.server.ts`, Tranche 3 WP09 API tests.

**Follow-up:** `worker-operating-context.ts`, outbox worker fixtures/tests, this report.

**Key endpoints:** `GET /api/v1/workflow/tasks`, `GET /api/v1/organisation/businesses|brands|branches|locations`, `GET /api/v1/organisation/directory/user-accounts`, `GET /api/v1/organisation/directory/effective-permissions`, `GET /api/v1/organisation/access-grants`, `GET /api/v1/organisation/module-access-grants`, `GET /api/v1/audit/events`, `POST /api/v1/workforce/staff-onboarding`.

---

## 5. Security review (implementation verified)

| Area | Server enforcement |
|------|-------------------|
| Tasks | `operatingBusinessListSql` + detail assert; scope from `workflow_tasks.scope_type/id` |
| Invites | Hierarchy list filters; `assertScopeWithinOperatingBusiness` on onboarding |
| Directory | SQL association filter (workforce + business-scoped grants) |
| Effective permissions | `assertScopeWithinOperatingBusiness` on query scope |
| Audit | Grant object types filtered by payload scope; tenant grant events retained |
| Grants | `requireAccessManageGrants` + operating assert; list filters for business-scoped rows |
| Proxy | `session.operatingBusinessId` forwarded; API validates actor (not header alone) |

**No historical task or audit rows modified.**

---

## 6. Regression results

| Check | Result |
|-------|--------|
| `pnpm test:multi-business-tranche3` | **47/47 pass** (incl. WP08 recruitment, WP09, Tranche 3.1 outbox) |
| `pnpm --filter @bomi/server build` | Pass |
| `pnpm --filter @bomi/web build` | Pass |
| `pnpm test:multi-business-pwa` | **Blocked** — Chromium not installed in CI/agent env (`pnpm exec playwright install` required); uses mock HTTP backend, not staging |

---

## 7. Git / deployment / browser

| Item | Status |
|------|--------|
| Feature commit | `77e57bca425f101cd1f2567b562415bf4a21744a` |
| Follow-up commit | `3c3a146` (outbox worker GUC + fixtures; 47/47 regression log) |
| CI follow-ups | `de15e07`, `c0d6057`, `6a9c898` (foundation + disposable governance green) |
| **`main` release SHA** | **`6a9c8984938bab771a7f0b9bc5c7e4c58600edd3`** (PR **#11** integrated via fast-forward push 2026-12-31) |
| **Render API** (`bomi-gtxf.onrender.com`) | `GET /health/grant-routing` → `buildCommit` **`6a9c8984938bab771a7f0b9bc5c7e4c58600edd3`** (verified after deploy) |
| **Vercel PWA** (`bomi-murex.vercel.app`) | Auto-deploy from `main` at `6a9c898`; confirm deployment SHA in Vercel dashboard if not wired to `RENDER_GIT_COMMIT` |
| Owner browser acceptance | Run `node scripts/hosted/mb-wp09-staging-acceptance.mjs --browser` with hosted `.env.local` (unset local `DATABASE_*` overrides); evidence → `.local/mb-wp09-staging-acceptance.json` |
| **Production** | **Not authorized** — staging acceptance first |

---

## 8. Limitations

- Directory in operating context excludes users with only tenant-wide grants (no business workforce/grant association); full tenant directory remains without operating selection.
- Browser acceptance and deployment SHA verification are owner/post-push steps.