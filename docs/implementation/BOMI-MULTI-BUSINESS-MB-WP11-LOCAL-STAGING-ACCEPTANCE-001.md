# MB-WP11 — Local and staging acceptance results

**Date (UTC):** 2026-12-31  
**Scope:** Verification only (no push, merge, deploy, hosted DML/DDL)  
**Release candidate stack:** MB-WP10 doc + MB-WP11 implementation + verification test fixes

---

## 1. Exact commit SHAs (local `main`, not pushed)

| SHA | Description |
|-----|-------------|
| `581fbc99505e57b515339ec73585d83cc9f20ee8` | MB-WP09 staging release docs (remote `main` tip before local MB-WP10/11) |
| `8d8ed249b31754ef34dac5cc387ed3251a9905aa` | MB-WP10 investigation report |
| `c756aa9e750c6d8d74c203d0fbd297f0658d210e` | MB-WP11 isolation + eligibility implementation |
| `3cc0e88cc60ab72b0a1f71588c4df6dcd8dede43` | MB-WP11 disposable test fixes, acceptance matrix, hosted audit SQL |

**DSams / zList:** No paths under `DSams Oven & Table/` or `zList/` are included in commits `8d8ed24`, `c756aa9`, or the pending verification commit (verified via `git diff --name-only`).

---

## 2. Automated runs (this verification session)

| Command | Result | Notes |
|---------|--------|-------|
| `pnpm test:multi-business-tranche3` | **PASS** | 6 suites, **53** tests (Docker Postgres `:54334`) |
| `pnpm test module-eligibility` | **PASS** | 4 unit tests (incl. `BOMI_ENFORCE_MODULE_ELIGIBILITY`) |
| `pnpm typecheck` | **PASS** | All workspace packages with typecheck |
| `pnpm --filter @bomi/server build` | **PASS** | |
| `pnpm --filter web build` | **PASS** | `next build` completed |
| `PLAYWRIGHT_CHROME=chrome pnpm test:multi-business-pwa` | **PASS** | 2/2 (operating context switcher + inventory mock) |

**Not run (environment / scope):**

| Item | Reason |
|------|--------|
| Hosted staging browser (Acme ↔ D Sams live) | Mandate: no deploy; requires owner session on `bomi-murex.vercel.app` |
| Hosted read-only SQL audit | Script prepared; no staging DB credentials in agent env (§4) |
| Dedicated Playwright for `/storefront` / `/orders` | No MB-WP11-specific PWA spec yet; isolation covered by disposable HTTP+DB WP11 cases |
| Order **export** API | No `GET commerce/orders/export` (or equivalent) in `commerce.controller.ts` — **N/A** |

---

## 3. Test matrix (layer × scenario)

Legend: **P** pass, **F** fail, **N/A** not applicable, **H** owner/hosted manual pending

| # | Scenario | API (disposable HTTP+DB) | Database (RLS/fixtures) | PWA unit/lib | Browser (Playwright) |
|---|----------|--------------------------|---------------------------|--------------|----------------------|
| 1 | D Sams pattern: Business A sees own storefronts only | **P** WP11 storefront list | **P** seed + RLS | N/A | H |
| 2 | Acme pattern: Business B excludes A storefront | **P** WP11 list + GET cross-id **403** | **P** | N/A | H |
| 3 | Operating switch (tranche3 existing gates) | **P** forms, workforce, recruitment, tasks | **P** | N/A | **P** switcher mock |
| 4 | Order list scoped by operating business | **P** WP11 orders list | **P** | N/A | H |
| 5 | Order detail cross-business | **P** GET order A under op B **403** | **P** | N/A | H |
| 6 | Order status mutation cross-business | **P** POST status **403** | **P** | N/A | H |
| 7 | Order export | N/A | N/A | N/A | N/A |
| 8 | `POST permission-grants` ineligible code | **P** `400` hospitality @ construction B | **P** activations seed | N/A | H |
| 9 | `BOMI_ENFORCE_MODULE_ELIGIBILITY=0` | **P** no `permission_not_eligible` body | **P** unit flag | N/A | N/A |
| 10 | `POST role-templates/.../apply` ineligible | **P** `400` hospitality template @ B | **P** | N/A | H |
| 11 | Model A onboarding / starter grants (regression) | **P** in tranche3 suite | **P** model-a-starter-grant spec | N/A | N/A |
| 12 | Model B onboarding (regression) | **P** tranche2/32 in bundle | **P** | N/A | N/A |
| 13 | Onboarding explicit `industryModules` | **P** activation throws if empty (server) | N/A | **P** readiness helper | H Review UI |
| 14 | Tenant-wide grants visible under operating context | **P** WP09 case | **P** | N/A | N/A |
| 15 | Cross-tenant denied | **P** (existing isolation specs in bundle) | **P** | N/A | N/A |

---

## 4. Hosted read-only activity audit (separate evidence)

**Artifact:** `scripts/hosted/mb-wp11-readonly-activity-audit.sql`

**Purpose:** Read-only SELECT for:

- `industry_module_activations` for D Sams (`4f7342ef-…`) and Acme (`283da677-…`)
- Industry-namespace permission grants at business scope
- `commerce_storefronts` and recent `commerce_orders` per business

**Tenant ID:** `b98b020f-3696-4309-bf8d-30870d0890fa` (from cross-business investigation doc)

**Execution (owner):**

```bash
# Staging/admin read-only — do not run as migration
psql "$STAGING_READONLY_URL" -f scripts/hosted/mb-wp11-readonly-activity-audit.sql
```

**Agent run:** Not executed — no read-only hosted URL in verification environment. **Status: H (pending owner evidence).**

---

## 5. `BOMI_ENFORCE_MODULE_ELIGIBILITY` behaviour (verified)

| Value | `moduleEligibilityEnforced()` | Integration effect |
|-------|-------------------------------|--------------------|
| unset / any value except `0` | `true` | `POST permission-grants` rejects ineligible industry codes (`permission_not_eligible`) |
| `0` | `false` | Eligibility check skipped; other auth (manage grants, RLS, operating context) still applies |

Unit: `apps/server/test/module-eligibility.spec.ts`  
Integration: tranche3 WP11 cases above.

---

## 6. Staging manual checklist (owner — after deploy authorisation)

1. Acme operating → `/storefront` empty or Acme-only; no D Sams URLs/config.  
2. D Sams operating → existing D Sams storefront unchanged.  
3. `/orders` follows operating business.  
4. `/management/access` module + permission pickers match activations.  
5. Onboarding Review → save activities → Activate succeeds only with ≥1 module.  
6. Run hosted audit SQL; attach output to release record.

---

## 7. Release recommendation

**Local engineering gates:** Met for disposable regression and builds.  
**Blocking for production:** Hosted audit evidence + staging manual rows §6 + authorised push/merge/deploy.

Do **not** treat browser **H** cells as passed until owner completes staging checklist.