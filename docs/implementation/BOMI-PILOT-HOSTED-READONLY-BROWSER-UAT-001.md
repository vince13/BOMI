# Hosted read-only browser UAT — execution record

**Programme:** Pilot closure (conditional partial freeze)  
**PWA:** `https://bomi-murex.vercel.app`  
**API:** `https://bomi-gtxf.onrender.com`  
**Authorization:** Read-only navigation and GET-backed pages only; no orders, notifications, provider activation, or settings mutation.

---

## 1. Harness

| Item | Location |
|------|----------|
| Runner | `node scripts/hosted/run-hosted-pilot-readonly-browser.mjs` |
| Playwright config | `apps/web/playwright.hosted-pilot-readonly.config.ts` |
| Spec | `apps/web/tests/hosted-pilot-readonly-uat.spec.ts` |
| Screenshot dir | `docs/implementation/frontend-screenshots/hosted-pilot-uat/` |

**Sign-in method:** `POST /api/session` with minted operator JWT (production hides operator login form). Pattern aligned with `hosted-sc-not-acceptance.spec.ts`.

**Complement:** `node scripts/hosted/hosted-pilot-readonly-uat.mjs` (API GET-only, no browser).

---

## 2. Run log — 19 December 2026 (warm API)

| # | Test | Result |
|---|------|--------|
| 1 | Admin storefront list | **PASS** — `01-storefront-list.png` |
| 2 | Preview + payments inspection | **PASS** — `02-preview-*.png`, `03-payments-*.png` |
| 3 | Public `/store/staging-smoke-mxnoso8g` | **PASS** — `04-public-store-*.png` |
| 4 | Operator 3333 storefront observe | **PASS** — `05-limited-storefront.png` |
| 5 | Admin orders | **PASS** — `06-orders.png` |

**Command:** `node scripts/hosted/run-hosted-pilot-readonly-browser.mjs` → **5/5** (35s).

**Note:** Subject `3333…` has Commerce nav in tenant A; cross-tenant denial is API-tested separately.

---

## 2b. Run log — 18 December 2026 (evening, UTC+1)

### Preconditions

| Check | Result |
|-------|--------|
| `SUPABASE_JWT_SECRET` present (local `.env.local`) | Yes |
| `GET /health` on Render API | **502** (HTML error page) |
| `GET /health/grant-routing` | **502** |
| Poll `/health` (6 × 15s) | Remained **502** |

### Playwright (`PLAYWRIGHT_CHROME=chrome`, workers=1)

| # | Test | Role / scope | Result | Notes |
|---|------|----------------|--------|-------|
| 1 | Storefront list | Admin `6666…` / tenant `aaaa…` | **FAIL** | `POST /api/session` → **503** (PWA cannot verify tenant/session against API) |
| 2 | Preview + payments | Admin | **FAIL** | `GET /api/v1/commerce/storefronts` not OK (API HTML/502) |
| 3 | Public `/store/[slug]` | Unauthenticated | **FAIL** | Storefront list JSON parse error (`<!DOCTYPE…`) |
| 4 | Limited operator storefront | Subject `3333…` | **FAIL** | Session **503** |
| 5 | Orders workspace | Admin | **FAIL** | Session **503** |

**Screenshots:** None captured (failures before stable page load).

**Earlier same-day attempt:** Operator UI path (`/login?mode=operator`) — **FAIL** (operator assurance tab not rendered in production). **Remediation applied:** session POST path (see spec).

### API script (same window)

`node scripts/hosted/hosted-pilot-readonly-uat.mjs` — **FAIL** (`SyntaxError` parsing HTML from API health probe). Consistent with API **502**.

---

## 3. Defect

| ID | Summary | Severity | Owner action |
|----|---------|----------|--------------|
| DEF-PILOT-HOSTED-API-UNAVAILABLE | Hosted API returns **502**; blocks session establishment and all commerce GET probes | **P0 for UAT** | Restore Render web service health (owner/ops); no agent deploy without approval |

---

## 4. Re-run checklist (when API healthy)

1. Confirm `curl -sf https://bomi-gtxf.onrender.com/health` → JSON **200**.  
2. `node scripts/hosted/hosted-pilot-readonly-uat.mjs` → **9/9 PASS**.  
3. `node scripts/hosted/run-hosted-pilot-readonly-browser.mjs` → **5/5 PASS** and screenshots in `hosted-pilot-uat/`.  
4. Owner reviews screenshot pack + this table for acceptance sequence step 1.

---

## 5. Route matrix (to complete on green run)

| Route | Account | Expected | Actual | Screenshot |
|-------|---------|----------|--------|------------|
| `/storefront` | Admin | Main workspace visible | _pending_ | `01-storefront-list.png` |
| `/storefront/{id}/preview` | Admin | Preview loads | _pending_ | `02-preview-*.png` |
| `/storefront/{id}/payments` | Admin | Inspection UI; no secret leak | _pending_ | `03-payments-*.png` |
| `/store/[slug]` | Public | Storefront renders | _pending_ | `04-public-store-*.png` |
| `/storefront` | Limited | Denied / empty | _pending_ | `05-limited-storefront.png` |
| `/orders` | Admin | Read-only load | _pending_ | `06-orders.png` |

**End of record.**