# MB-WP11 — Final staging acceptance and closure report

**Date (UTC):** 2026-12-31  
**Authorization:** Owner-approved MB-WP11 revocation implementation and final staging closure mandate  
**Evidence (machine-local, gitignored):** `.local/mb-wp11-staging-closure.json`, `.local/mb-wp11-staging-closure-screenshots/`  
**Harness:** `scripts/hosted/mb-wp11-staging-closure.mjs` (correct `operating-context` body: `{ tenantId, businessId }`)

---

## 1. Definitive staging decision

## **MB-WP11 staging closure: ACCEPTED**

Commerce operating isolation, cross-resource denial, module-eligibility enforcement, **industry module grant revocation**, **outstanding test grant inactive**, and **owner-confirmed browser acceptance** are closed on staging. **Production promotion remains out of scope and not authorized.**

---

## 2. Implementation and deployment state

| Item | SHA / URL |
|------|-----------|
| **MB-WP11 isolation anchor** | `5f7b2dc3e1573dfe630410b25d1e0327611b1786` |
| **Prior doc tip (bytecode-equivalent)** | `406d78827e836db9668d6bb0991c09165b2ec910` |
| **Revocation implementation** | `104d7c8a02cd3a435bdffb3920aa418b243e4c82` — `feat(mb-wp11): revoke industry module permission grants via API` |
| **Staging deploy tip (incl. closure harness fix)** | `1ae3ae9bf5e1a9ec08541da952f29d67dedcb12e` |
| **GitHub `origin/main`** | `1ae3ae9…` (pushed 2026-12-31) |
| **Render API** | `https://bomi-gtxf.onrender.com` — `GET /health/grant-routing` → `buildCommit` **`1ae3ae9…`**, status **ok** |
| **Vercel PWA** | `https://bomi-murex.vercel.app` — HTTP **200** on `/login`; deploy tracks `main` (same commit family as API) |

---

## 3. Industry module permission revocation (WP01–WP02)

### 3.1 API contract

| Method | Path | Body | Auth |
|--------|------|------|------|
| `GET` | `/api/v1/organisation/module-permission-grants` | — | Session + tenant context; list filtered to operating business grant scope |
| `PATCH` | `/api/v1/organisation/module-permission-grants/:id` | `{ "status": "revoked" }` | `requireAccessManageGrants` at the grant row’s scope (`tenant` \| `business` \| …) |

**Behaviour:**

- Resolves grant id across `fb_permission_grants`, `hospitality_permission_grants`, `construction_permission_grants`.
- **404** `grant_not_found` if id missing or belongs to another tenant (non-disclosing).
- **403** when caller lacks grant-admin authority (covered in automated tests).
- **200** with `{ id, status: "revoked", alreadyRevoked, grantTable }` — idempotent when already revoked (`alreadyRevoked: true`).
- **400** `grant_not_active` for non-active, non-revoked statuses.
- Updates `status` to `revoked` and `updated_at`; **no hard delete**. `fb_permission_grants_audit` (and sibling audit triggers) fire on `UPDATE` per existing conventions.
- **`access-permission-grants`** and **`module-access-grants`** revoke semantics unchanged.

**Code:** `revoke-module-permission-grant.ts`, `organisation.controller.ts`, `packages/validation` `modulePermissionGrantRevokeSchema`; PWA **Access** management section and `GrantRevokeButton` with deliberate two-step confirm for `module-permission` resources.

---

## 4. Acceptance gate matrix

| Gate | Result | Evidence |
|------|--------|----------|
| **GitHub / Render / Vercel** | **PASS** | `main` at `1ae3ae9…`; Render `buildCommit` matches; Vercel probe **200** |
| **Revocation on Render** | **PASS** | Deploy includes `104d7c8…` bytecode (`1ae3ae9…` tip) |
| **Eligibility (non-self)** | **PASS** | §5 |
| **API isolation** | **PASS** | Cross storefront **403**; Acme orders **0**, D Sams **1** |
| **Owner browser** | **PASS** | **Owner-confirmed** manual acceptance (§6) — not automated DOM/screenshot proof |
| **Test grant `430131a7-…`** | **PASS** | **Inactive** (`status = revoked`); §7 |
| **Regression** | **PASS** | §8 |
| **Module eligibility config** | **PASS** | `BOMI_ENFORCE_MODULE_ELIGIBILITY` absent on Render → default **on**; live `permission_not_eligible` |

Harness summary (2026-12-31): all gates **PASS** including `stagingTestGrantRevoked` and `PASS_OWNER_CONFIRMED` for browser.

---

## 5. WP02 — Module eligibility (post-revocation re-run)

**Tenant:** `b98b020f-3696-4309-bf8d-30870d0890fa`  
**Grant actor:** `652180de-295c-4157-9c27-dcd343494a07`  
**Grant subject:** `e48e002e-fa0d-4111-a27d-98fce7a89d6f`  
**Acme business:** `283da677-d491-4140-895e-de6eee730f46` (activities unchanged — **no** Acme hospitality registration)

| Test | Result |
|------|--------|
| `hospitality.read` @ Acme, non-self subject | **400** `permission_not_eligible` |
| `food_and_beverage.record_waste` @ Acme, non-self | **201** (new disposable row in harness cleanup path when prior test grant revoked) |
| Repeat hospitality | **400** — no hospitality persistence |

---

## 6. Owner browser acceptance

**Decision:** **PASS** — confirmed by owner for Acme + D Sams staging checklist (`BOMI-MULTI-BUSINESS-MB-WP11-LOCAL-STAGING-ACCEPTANCE-001.md` §3).

**Note:** Headless Playwright still yields empty `main` text (client hydration); proxy/session commerce paths remain **PASS** in harness. This closure records **owner manual confirmation** only — **no fabricated screenshots** or claim of automated visual verification.

---

## 7. WP04 — Outstanding staging test grant revocation

**Target grant:** `430131a7-7731-4dd7-a626-b46373afc39c`  
**Table:** `fb_permission_grants`  
**Permission:** `food_and_beverage.record_waste` @ Acme, subject `e48e002e-…`

| Step | Evidence |
|------|----------|
| Initial active grant (prior closure run) | Documented in §4.3 of pre-revocation report |
| **`PATCH …/module-permission-grants/430131a7-…`** with grant-admin session | **200** during first post-deploy closure run (`cleanup_revoke_test_grant` in evidence JSON) |
| Row state after revocation | `status = **revoked**` (read-only DB query in harness) |
| Idempotent re-revoke | **200** `{ alreadyRevoked: true, grantTable: "fb_permission_grants" }` |
| Effective permission | Revoked rows do not authorize; covered by `industry-permission-grant-revoke-http-database.spec.ts` (`effective-permissions` GET) locally; staging grant inactive |
| No trigger bypass | Revocation via authorized HTTP session only |

Harness eligibility cleanup may revoke a **new** short-lived F&B grant created for the eligible-grant probe (`05e04ae6-…` in latest evidence) — unrelated to `430131a7-…`.

---

## 8. WP03 — Regression and security tests

| Command | Result |
|---------|--------|
| `pnpm test module-eligibility` | **4 / 4 passed** |
| `pnpm test:multi-business-tranche3` | **58 / 58 passed** (includes `industry-permission-grant-revoke-http-database.spec.ts`) |
| `pnpm --filter @bomi/server build` | **Pass** |
| `pnpm --filter @bomi/web build` | **Pass** |

**Industry revoke scenarios (automated, disposable DB):** authorized revoke, idempotent re-revoke, **404** missing grant, cross-tenant denial, **403** unauthorized, effective-permissions denial after revoke, no regression on access/module-access revoke paths (see spec file).

---

## 9. Outstanding defects and programme notes

| Item | Status |
|------|--------|
| Headless PWA `main` empty | **Known harness limitation** — mitigated by owner manual **PASS** |
| Acme activity data (F&B vs construction semantics) | **Track A / out of scope** — unchanged |
| Production deploy / migrations | **Not authorized** |
| **CI-03** company-identity gated work | **Unblocked** for planning now that MB-WP11 staging is **ACCEPTED** |

---

## 10. Mandate checklist

| Requirement | Met? |
|-------------|------|
| Supported auditable industry-grant revocation | **Yes** |
| Revoke outstanding test grant via HTTP API | **Yes** |
| Confirm grant inactive and permission not effective | **Yes** |
| Re-run eligibility + isolation | **Yes** |
| Owner browser acceptance documented | **Yes** (owner-confirmed) |
| Regression suite | **Yes** |
| Production | **No** (by design) |

---

## 11. References

- Hosted acceptance: `BOMI-MULTI-BUSINESS-MB-WP11-HOSTED-STAGING-ACCEPTANCE-001.md`  
- Implementation: `BOMI-MULTI-BUSINESS-MB-WP11-ISOLATION-IMPLEMENTATION-REPORT-001.md`  
- Local checklist: `BOMI-MULTI-BUSINESS-MB-WP11-LOCAL-STAGING-ACCEPTANCE-001.md`  
- Prior §12 gap analysis (superseded): industry revoke **implemented** in `104d7c8…`

---

*Closure updated after staging deploy `1ae3ae9…`, supported API revocation of grant `430131a7-…`, and owner-confirmed browser acceptance.*