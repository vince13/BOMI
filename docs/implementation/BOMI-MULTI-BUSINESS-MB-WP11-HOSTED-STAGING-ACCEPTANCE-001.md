# MB-WP11 — Hosted audit and staging acceptance results

**Date (UTC):** 2026-12-31  
**Release-review tip (local):** `5f7b2dc3e1573dfe630410b25d1e0327611b1786`  
**Staging API SHA (Render):** `581fbc99505e57b515339ec73585d83cc9f20ee8`  
**Evidence (machine-local, not committed):** `.local/mb-wp11-staging-audit-acceptance.json`, `.local/mb-wp11-hosted-activity-audit.log`, `.local/mb-wp11-staging-screenshots/`  
**Runner:** `scripts/hosted/mb-wp11-staging-audit-and-acceptance.mjs`  
**No push, merge, deploy, or hosted DML performed.**

---

## 1. Executive release recommendation

| Gate | Status | Notes |
|------|--------|-------|
| Local disposable + builds | **PASS** | Prior session (`pnpm test:multi-business-tranche3`, typecheck, builds) |
| WP01 hosted activity audit | **PASS (read-only)** | SELECT-only in `BEGIN READ ONLY`; see §2 |
| WP02 staging acceptance (WP11 behaviour) | **FAIL (expected pre-deploy)** | Staging API/PWA still on `581fbc9`; cross-business commerce leak **reproduced** |
| WP03 diff / compatibility review | **PASS** | `581fbc9..5f7b2dc` — no DSams/`zList/`; server-side isolation + eligibility in diff |
| **Production readiness** | **NOT READY** | Deploy WP11 tip to staging, re-run acceptance, then plan hosted data remediation (§2.4) |

---

## 2. WP01 — Hosted read-only activity audit

### 2.1 Connection and method

- **`STAGING_READONLY_URL`:** not set in owner `.env.local`.
- **Fallback used:** Supabase pooler URL via `DATABASE_ADMIN_URL`, wrapped in **`BEGIN READ ONLY`** / `ROLLBACK`.
- **`transaction_read_only`:** `on` during audit.
- **`current_user`:** `postgres`, **`rolsuper`:** `false` (pooler role, not a dedicated read-only role name).
- **Recommendation:** Owner should re-run with explicit `STAGING_READONLY_URL` when available and attach output for compliance record.

### 2.2 Registered activities (`industry_module_activations`)

| Business | Active modules | Missing vs product intent |
|----------|----------------|---------------------------|
| **D Sams** (`4f7342ef-…`) | `food_and_beverage` only | Aligns with F&B bakery/restaurant intent |
| **Acme Construction** (`283da677-…`) | **`food_and_beverage` only** | **`construction` not registered**; confirms MB-WP10 default/mis-provisioning risk |

No `hospitality` or `construction` activation rows for either business. No `withdrawn` rows in result set for these two scope IDs.

### 2.3 Grants, storefront, orders (ownership)

**Acme:** Active F&B-namespace grants at business scope (e.g. `food_and_beverage.read`, catalogue/production codes). **No** `construction.*` grants in industry grant sample. **No** `commerce_storefronts` row. **No** `commerce_orders` rows.

**D Sams:** F&B grants (duplicate rows in UNION sample — investigate scope/actor duplication in separate hygiene ticket). **One** storefront: `127c440f-…`, slug `dsams-oven-and-table`, **published**. **One** recent order: `ORD-146F58123803` (rejected), owned by D Sams business id.

### 2.4 Eligibility enforcement implications

- With **WP11 deployed**, Acme’s UI/API would treat **F&B** as the only registered activity (not construction). **Construction permissions would be ineligible** until `construction` is activated.
- **Separate authorised remediation** (not this mandate): owner confirm whether to **withdraw** accidental F&B on Acme and **activate** `construction`, and whether to **review** F&B grants on Acme before strict enforcement.
- D Sams F&B activation is **consistent** with operations; WP11 should **not** remove D Sams storefront (only isolates by operating context).

### 2.5 `BOMI_ENFORCE_MODULE_ELIGIBILITY` on staging

- **Remote value:** not exposed via health API → **unknown on hosted Render**.
- **Code default on WP11 tip:** enforcement **enabled** when unset (`!== "0"`).
- **Do not disable** on staging for acceptance.

---

## 3. WP02 — Staging browser and API acceptance

**Blocker:** Staging Render `buildCommit` is **`581fbc9`**, not WP11 (`5f7b2dc…`). WP11 isolation and eligibility code is **not live** on staging.

### 3.1 API (owner admin JWT, operating header)

| Check | D Sams operating | Acme operating | WP11 expectation |
|-------|------------------|----------------|------------------|
| `GET /commerce/storefronts` | 200, D Sams storefront | 200, **same D Sams storefront** | Acme should see **empty** or Acme-only |
| `GET /commerce/orders` | 200, D Sams order | 200, **same D Sams order** | Acme should see **none** |
| `GET .../storefronts/{dsamsId}` with Acme operating | — | **200** | **403** after WP11 |
| `POST permission-grants` hospitality @ Acme | — | 400 `grant_self_refused` (self-target) | Re-test with non-self subject after deploy |

**Verdict:** Cross-business commerce leakage **confirmed** on current staging — matches owner report; **fix present only on unreleased local tip**.

### 3.2 Browser (`--browser`, session API + operating context)

- Session **201** OK.
- `/storefront`, `/orders`, `/management/access`, `/onboarding` returned **empty `main` text** in automation (likely auth shell / client render not captured). Screenshots in `.local/mb-wp11-staging-screenshots/`.
- **Inconclusive for UI assertions**; **manual owner pass required after WP11 staging deploy**, or extend script with full operator login flow.

### 3.3 Onboarding / Model A/B on staging

- Not activated during run (no persistent business creation).
- WP11 onboarding changes **not on staging** until deploy.

---

## 4. WP03 — Security and compatibility (`581fbc9` → `5f7b2dc`)

| Check | Result |
|-------|--------|
| `DSams Oven & Table/` or `zList/` in diff | **None** |
| Tenant isolation / RLS weakened | **No** — app-layer operating filters + eligibility; no RLS relaxation in diff |
| Storefront/order ownership server-side | **Yes** — `commerce-operating-context.ts`, `storefronts.ts`, `orders.ts` |
| Module eligibility on grants + role templates | **Yes** — `module-eligibility.ts`, `custom-grants.ts`, `apply-role-template.ts` |
| Flag default | **Enforcement on** unless `BOMI_ENFORCE_MODULE_ELIGIBILITY=0` |

---

## 5. Test matrix (staging as-of audit)

| Scenario | API staging `581fbc9` | After WP11 deploy (required re-test) |
|----------|----------------------|--------------------------------------|
| Acme storefront isolated | **FAIL** (sees D Sams) | Expect **PASS** |
| Acme orders isolated | **FAIL** | Expect **PASS** |
| Cross storefront GET | **FAIL** (200) | Expect **403** |
| Module eligibility grant | Not testable (wrong code; self-grant) | Expect **400** `permission_not_eligible` for hospitality @ construction-only |
| D Sams unchanged | **PASS** (data present) | Expect **PASS** |
| Audit: Acme activity data | **FAIL** product (F&B not construction) | Remediation **separate** from deploy |

---

## 6. Owner release decision (2026-12-31)

**Production promotion: HOLD.** Local implementation **accepted**; staging acceptance and production promotion **not approved**.

Two issues must **not** be conflated:

| Track | Issue | Owner stance |
|-------|--------|--------------|
| **A — Data governance** | Acme has `food_and_beverage` active, **no** `construction`; F&B grants at business scope | **Material data-integrity finding.** Eligibility would enforce the **wrong** configuration until corrected. **No silent hosted fixes** — owner confirms intended activities and runs an **auditable, owner-controlled** correction process. |
| **B — Staging release** | WP11 not deployed (`581fbc9` on Render); WP02 fails for that reason alone | Authorize **staging-only** deploy of reviewed baseline `5f7b2dc3e1573dfe630410b25d1e0327611b1786` (or reviewed descendant **without unrelated changes**); staging deploy is **not** production authorization. |

| Area | Assessment |
|------|------------|
| Local implementation | **Accepted** |
| Local regression / builds | **Passed** (prior evidence) |
| Security / diff (WP03) | **Passed** |
| Hosted activity audit (WP01) | **Completed** — exposed Acme mis-registration |
| Staging behaviour | **Fails** — WP11 not deployed |
| Browser acceptance | **Inconclusive** |
| D Sams duplicate F&B grants | **Investigate separately** — do not expand MB-WP11 scope |
| Further implementation tranche | **Not commissioned** — deploy, verify, data governance only |

**Controls for follow-on mandates:**

- **`BOMI_ENFORCE_MODULE_ELIGIBILITY`:** Verify **actual** Render env via authorized inspection; do not infer from code default alone.
- **Onboarding browser tests:** No persistent staging businesses for test convenience; use disposable identities or an **explicitly approved** staging test procedure only.

### Recommended execution sequence (owner)

1. Resolve **Acme intended activity registration** (Construction) and authorized correction process.  
2. Authorize **staging-only** MB-WP11 deploy (`5f7b2dc…` or reviewed descendant).  
3. Verify deployed **Render** and **Vercel** commits match mandate.  
4. Repeat **WP02** against deployed build.  
5. Complete browser acceptance: Storefront, Orders, Access, Onboarding.  
6. Test eligibility with **non-self** grant subject (construction / hospitality at Acme).  
7. Reconcile remaining data-integrity findings.  
8. Submit **final production-promotion** recommendation.

---

## 7. Engineering runbook (post-authorization)

After staging deploy is authorized:

```bash
unset DATABASE_URL DATABASE_URL_APP
SUPABASE_POOLER_SSL_NO_VERIFY=1 node scripts/hosted/mb-wp11-staging-audit-and-acceptance.mjs --browser
```

- Owner manual checklist: §3 of `BOMI-MULTI-BUSINESS-MB-WP11-LOCAL-STAGING-ACCEPTANCE-001.md`  
- Optional audit compliance: `psql "$STAGING_READONLY_URL" -f scripts/hosted/mb-wp11-readonly-activity-audit.sql`

---

## 8. Commits in scope

Implementation baseline: `8d8ed24` → `c756aa9` → `bd068db` → `5f7b2dc` (+ acceptance runner/doc commits on `main`, not necessarily pushed).