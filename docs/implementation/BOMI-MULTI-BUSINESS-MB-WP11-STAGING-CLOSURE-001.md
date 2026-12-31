# MB-WP11 — Final staging acceptance and closure report

**Date (UTC):** 2026-12-31  
**Authorization:** Owner-approved final staging acceptance mandate  
**Evidence (machine-local, gitignored):** `.local/mb-wp11-staging-closure.json`, `.local/mb-wp11-staging-closure-screenshots/`  
**Harness:** `scripts/hosted/mb-wp11-staging-closure.mjs` (corrected `operating-context` body: `{ tenantId, businessId }`)

---

## 1. Definitive staging decision

## **MB-WP11 staging closure: NOT ACCEPTED**

WP11 **commerce operating isolation**, **cross-resource denial**, and **module-eligibility enforcement** are **verified PASS** on the deployed staging API/PWA proxy path. **Owner browser UI matrix** (rendered page content) and **test-grant cleanup** are **not complete**. Production promotion remains **out of scope** and **not approved**.

---

## 2. Verified deployment state (pre-test)

| Surface | Verified SHA / state | WP11 implementation? |
|---------|----------------------|----------------------|
| **GitHub `origin/main`** | `406d78827e836db9668d6bb0991c09165b2ec910` | Doc tip; `git diff 5f7b2dc..406d788 -- apps/ packages/ database/` is **empty** → **bytecode-equivalent** to `5f7b2dc3e1573dfe630410b25d1e0327611b1786` |
| **Render API** (`https://bomi-gtxf.onrender.com`) | `GET /health/grant-routing` → `buildCommit` **`406d788…`**, status **ok** | **Yes** (same app tree as `5f7b2dc`) |
| **Vercel PWA** (`https://bomi-murex.vercel.app`) | HTTP **200** on `/login`; `server: Vercel`; GitHub commit status **Vercel / success** for `406d788` ([deployment](https://vercel.com/vincents-projects-634c172c/bomi/FvDvMkm3Bc5rGpGRtJLfgjLnNTvZ)) | **Inferred yes** — same `main` commit as API; no separate PWA `buildCommit` endpoint exposed |
| **Local HEAD** (engineering) | `2d12502…` (company-identity investigation doc only; **not** required on staging) | N/A |

**Baselines (unchanged):**

- MB-WP11 implementation anchor: `5f7b2dc3e1573dfe630410b25d1e0327611b1786`
- Documentation follow-up: `406d78827e836db9668d6bb0991c09165b2ec910`

No new deployment was triggered for this mandate.

---

## 3. Acceptance gate matrix

| Gate | Result | Evidence summary |
|------|--------|------------------|
| **Vercel** | **PASS** (probe + GitHub status) | PWA reachable; operating-context API returns **2** businesses; GitHub Vercel check **success** on `406d788` |
| **Render** | **PASS** | `buildCommit` `406d788…`; grant-routing probe ok |
| **Eligibility (non-self)** | **PASS** | See §4 |
| **API isolation** | **PASS** | Cross storefront **403**; Acme orders **0** vs D Sams **1** |
| **Browser (owner session)** | **FAIL** | Session **201**; operating-context POST **200**; **PWA proxy** commerce paths pass (§5); **DOM/`main` text** empty on all routes — **not** valid visual acceptance |
| **Regression (local)** | **PASS** | `module-eligibility` **4/4**; `test:multi-business-tranche3` **53/53** |
| **Security / env** | **PASS** (with notes) | `BOMI_ENFORCE_MODULE_ELIGIBILITY` **not** in Render env keys → code default **enforcement on**; no `=0` observed; no RLS/repo changes in this mandate |
| **Test cleanup** | **FAIL** | Test F&B grant row remains **active** (§4.3) |

---

## 4. WP02 — Module eligibility (non-self)

**Tenant:** `b98b020f-3696-4309-bf8d-30870d0890fa`  
**Grant actor (authenticated):** `user_account` `652180de-…` (admin operator; staging owner-class account)  
**Grant subject (distinct):** `e48e002e-fa0d-4111-a27d-98fce7a89d6f` (active tenant member; first non-admin candidate from read-only query)

**Acme business:** `283da677-d491-4140-895e-de6eee730f46`  
**Registered activities (unchanged):** `food_and_beverage` only — **hospitality not active** (no Acme activity correction performed).

| Test | Request | Result |
|------|---------|--------|
| Ineligible hospitality | `POST /api/v1/organisation/permission-grants` — `hospitality.read` @ Acme business, subject `e48e002e-…` | **400** `permission_not_eligible` — message lists `hospitality.read` |
| Eligible F&B | Same endpoint — `food_and_beverage.record_waste` @ Acme | **201** `{ inserted: 1, skipped: 0 }` |
| Repeat ineligible | Hospitality again | **400** `permission_not_eligible` (no persistence of hospitality grant) |

### 4.3 Cleanup

- Attempted `PATCH /api/v1/organisation/access-grants/{id}` → **400** (`grant_not_found` — ID is in `fb_permission_grants`, not `access_permission_grants`).
- Direct SQL withdraw via pooler → blocked by `bomi.enforce_grant_administration()`.
- **Residual:** grant `430131a7-7731-4dd7-a626-b46373afc39c` remains **`active`** for subject `e48e002e-…` at Acme until an **authorized grant-admin API** or owner remediation path exists.

**Risk:** Low-scope F&B duty on Acme; documented for owner cleanup — **not** a WP11 logic failure.

---

## 5. WP03 — Browser / owner session

### 5.1 Harness correction

Earlier acceptance used `{ operatingBusinessId }` on `POST /api/session/operating-context`. The PWA expects **`{ tenantId, businessId }`** (`apps/web/src/app/api/session/operating-context/route.ts`). Closure harness uses the correct shape; operating-context POST returns **200** for both businesses.

### 5.2 Owner-authorized session

- `POST /api/session` with minted JWT for admin `652180de-…` → **201** (same pattern as prior hosted acceptance; authorized staging operator).

### 5.3 PWA proxy results (session + operating cookie)

| Context | Storefronts (count / businessIds) | Orders (count / businessIds) | Expectation |
|---------|-----------------------------------|------------------------------|-------------|
| **Acme** | 0 / `[]` | 0 / `[]` | **PASS** — no D Sams leakage |
| **D Sams** | 1 / `[4f7342ef-…]` | 1 / `[4f7342ef-…]` | **PASS** |

Additional proxy reads: `workflow/tasks`, `directory/user-accounts` return **200** (counts recorded in evidence JSON).

### 5.4 DOM / UI matrix

| Route | Acme `main` snippet | D Sams `main` snippet | Result |
|-------|---------------------|------------------------|--------|
| `/management`, `/people`, `/access`, `/storefront`, `/orders`, `/onboarding` | `snippetLen: 0` | `snippetLen: 0` | **FAIL** — client shell not populated in headless Playwright (not logged out; `onLogin: false`) |

Screenshots: `.local/mb-wp11-staging-closure-screenshots/`.

**Interpretation:** Commerce isolation is validated through **owner session + PWA BFF + API**. **Full owner browser checklist** (switcher labels, Access UI filters, onboarding list) requires **manual owner pass** or a harness that waits on specific authenticated selectors — **not** reported as PASS here.

### 5.5 Direct API isolation (WP03.10)

| Check | Result |
|-------|--------|
| `GET /commerce/storefronts/{dsamsId}` under Acme operating header | **403** |
| Acme order list | **0** rows |
| D Sams order list | **1** row (D Sams only) |

---

## 6. WP04 — Regression and security

| Command | Result |
|---------|--------|
| `pnpm test module-eligibility` | **4 passed** |
| `pnpm test:multi-business-tranche3` | **53 passed** (6 suites) |

**Module eligibility on staging:** Render env inspection (authorized MCP) shows **`BOMI_ENFORCE_MODULE_ELIGIBILITY` absent** → application default **enforced** (confirmed by live `permission_not_eligible` behaviour).

**Scope:** No changes to `DSams Oven & Table/` or `zList/`; no application commits in this mandate.

---

## 7. Outstanding defects and risks

| Item | Class | Notes |
|------|-------|-------|
| Headless PWA `main` empty | **Test harness / UX** | Blocks automated DOM acceptance; proxy path sufficient for WP11 API surfaces only |
| Test grant cleanup | **Product gap** | No revoke path for `fb_permission_grants` via `access-grants/:id` |
| Acme activity data (F&B not construction) | **Data governance (Track A)** | Out of MB-WP11 scope; affects product semantics, not isolation/eligibility mechanics |
| Recruitment / tasks cross-business lists | **Pre-existing / other programme** | Not MB-WP11 closure criteria; see cross-business investigation |

---

## 8. Closure checklist vs mandate

| Mandate requirement | Met? |
|---------------------|------|
| Verify GitHub / Render / Vercel before test | **Yes** |
| Non-self eligibility with correct rejection | **Yes** |
| Eligible grant succeeds | **Yes** |
| Owner-session browser across businesses | **Partial** — API/proxy **yes**; DOM matrix **no** |
| No Acme activity alteration | **Yes** |
| Local regression | **Yes** |
| Definitive ACCEPTED | **No** |

---

## 9. Recommended next steps (not authorized here)

1. **Owner manual browser pass** using live login (or extend harness with authenticated selectors / longer hydration).  
2. **Withdraw** test grant `430131a7-…` via authorized grant-admin procedure or one-off owner-approved SQL under grant-admin GUC.  
3. **Production promotion** decision only after **ACCEPTED** staging closure and separate owner mandate.  
4. **Track A** Acme activity correction remains a **separate** data-governance action.

---

## 10. References

- Prior acceptance: `BOMI-MULTI-BUSINESS-MB-WP11-HOSTED-STAGING-ACCEPTANCE-001.md`  
- Implementation: `BOMI-MULTI-BUSINESS-MB-WP11-ISOLATION-IMPLEMENTATION-REPORT-001.md`  
- Owner HOLD: §6 of hosted staging acceptance doc (`406d788` decision record)

---

---

## 11. Owner assessment (2026-12-31) — gates unchanged

**MB-WP11 staging: NOT ACCEPTED** (owner concurs with §1).

| Gate | Owner assessment |
|------|------------------|
| GitHub / Render / Vercel | **PASS** — `406d788` is documentation-only vs `5f7b2dc` implementation |
| Non-self eligibility, API isolation, regression, enforcement config | **PASS** |
| Owner browser acceptance | **FAIL** — proxy/session evidence does **not** substitute for manual UI review |
| Test grant cleanup | **FAIL** — grant `430131a7-…` remains **active** |

**Agreed closure sequence (no production promotion; no Acme activity change):**

1. Manual owner browser acceptance (Acme + D Sams) against `BOMI-MULTI-BUSINESS-MB-WP11-LOCAL-STAGING-ACCEPTANCE-001.md` §3 checklist — record observations and screenshots.  
2. Establish **supported, auditable** revocation for industry-table grants (`fb_permission_grants`, etc.).  
3. Revoke test grant and verify `status` ≠ `active`.  
4. Re-run eligibility + isolation checks.  
5. Update this report with evidence and **ACCEPTED** or remain **NOT ACCEPTED**.

**Programme note:** CI-01 / CI-02 may proceed in parallel; **CI-03** remains gated on MB-WP11 staging **ACCEPTED**.

---

## 12. Revocation mechanism investigation (read-only)

**Question:** How should grant `430131a7-7731-4dd7-a626-b46373afc39c` (`fb_permission_grants`) be withdrawn?

| Mechanism | Applies to test grant? | Authorization |
|-----------|-------------------------|---------------|
| `PATCH /api/v1/organisation/access-grants/:id` | **No** — updates **`access_permission_grants` only** (`organisation.controller.ts` `revokeAccessGrant`) | `requireAccessManageGrants` at grant scope |
| `PATCH /api/v1/organisation/module-access-grants/:id` | **No** — `module_access_grants` only | Same |
| PWA `GrantRevokeButton` | **No** — proxies only to the two routes above (`GrantRevokeButton.tsx`) | Tenant grant admin session |
| `POST /api/v1/organisation/permission-grants` | **Creates** rows in industry grant tables via `grantCustomPermissions` — **no** paired revoke route | `requireAccessManageGrants` |
| Raw SQL `UPDATE fb_permission_grants` | Blocked by `bomi.enforce_grant_administration()` without an authorized app session context | — |

**Conclusion:** There is **no supported HTTP API** today to revoke grants created in **`fb_permission_grants`** (or hospitality/construction industry grant tables). This is a **product/API gap**, not a staging harness defect. Resolution requires a **separately approved** change (e.g. extend revoke to industry grant tables by id, or unified `permission-grants/:id` withdraw with audit) — **not** trigger bypass or disabled protection.

**Next mandate scope (owner-indicated):** manual browser acceptance + investigation-led revocation only — not production promotion or CI-03 implementation.

---

*Report prepared without push, merge, or deploy. Commit this document locally only when separately authorized.*