# BOMI Storefront Commerce — SC-NOT owner acceptance record 001

**Recorded:** 2026-12-16 (UTC) — H1–H4 local mock-only; **H5b hosted staging mock-only owner acceptance (same date)**  
**Package:** SC-NOT — Notifications  
**Status:** **OWNER-ACCEPTED — H1–H4 LOCAL + H5b HOSTED STAGING (MOCK-ONLY)**

---

## 1. Owner decision

The owner accepts **SC-NOT H1–H4** as a **locally implemented, disposable-verified, mock-only** notifications capability (migrations `0036` / `006` / `031`, worker/adapters, operator APIs/PWA, public opt-out BFF). Acceptance is **not** hosted staging apply, **not** provider activation, **not** real customer messages, and **not** production commerce activation.

**Evidence chain**

| Layer | Record |
|-------|--------|
| Implementation | `BOMI-STOREFRONT-COMMERCE-SC-NOT-IMPLEMENTATION-001.md` |
| Engineering verification (2026-12-16T15:47:53Z) | `BOMI-STOREFRONT-COMMERCE-SC-NOT-VERIFICATION-CLOSURE-001.md` |
| This acceptance | Owner mandate close-out 2026-12-16 |

---

## 2. Verification summary accepted

| Gate | Result (fresh 2026-12-16) |
|------|---------------------------|
| `pnpm test:storefront-disposable` | **149/149** (+ embedded Jest **30/30**) |
| Playwright operator (mock API) | **6/6** |
| Playwright opt-out BFF (`BOMI_NOTIFICATION_OPT_OUT_E2E=1`, `STOREFRONT_TEMPLATE_SLUG=acceptance-store`) | **4/4** — **10/10** with operator block |
| `pnpm test --testPathPatterns=NotificationOptOutForm` | **3/3** — customer confirm **button** → POST → UI result/error |

**Distinction:** Playwright opt-out tests exercise **page + BFF contract** via `APIRequestContext` (confirmed POST, headers, mock upstream). **Component Jest** proves the **Confirm opt out** control invokes the same POST and updates UI from the response. Together they satisfy customer-facing confirmation without staging-only E2E click workarounds in Next dev.

---

## 3. Recorded limitations (not functional defects)

| Item | Classification |
|------|----------------|
| Delivery-log **GET failure alert** (`listError`) not asserted in Playwright | **Automated UI coverage limitation** — operator list API/filter behaviour covered in HTTP Jest, disposable, and operator Playwright; alert markup exists in `NotificationsManager` |
| Playwright opt-out does not use browser `click()` on confirm for POST | **E2E technique choice** — BFF POST via `APIRequestContext`; button behaviour covered by component tests §2 |
| Hosted `0036`/`006`/`031`, worker credentials on Render, real providers | **Out of scope** — separate H5/H6 authorisation |

**Explicitly not accepted here:** SC-DEF-001 resolution, SC-INT/SC-ORD boundary changes, D Sams/zList changes, production launch.

---

## 4. Sign-off

| Field | Value |
|-------|--------|
| Decision | **OWNER-ACCEPTED — LOCAL IMPLEMENTATION (H1–H4 MOCK-ONLY)** |
| Date | 16 December 2026 |
| Scope accepted | H1 data/RLS, H2 enqueue/worker (mock), H3 operator APIs, H4 operator PWA + public opt-out BFF |
| Hosted / provider | **Not authorised by this acceptance** |

---

## 5. H5 schema on staging

**H5 (16 December 2026):** Completed — `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5-HOSTED-STAGING-VERIFICATION-001.md`.

## 6. H5b owner acceptance (hosted staging, mock-only)

| Field | Value |
|-------|--------|
| Decision | **OWNER-ACCEPTED — H5b HOSTED STAGING (MOCK-ONLY)** |
| Date | 16 December 2026 |
| Evidence | `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5B-FINAL-ACCEPTANCE-001.md` — orchestrator **12/12**; commits through `b4e6202` on `main` |
| Accepted environment | Existing BOMI staging (Render API + Vercel web); mock-only delivery preserved |
| Not authorised | **H6**, real provider credentials, external messages, production changes, payment notifications |

Owner instruction: preserve current staging configuration and accepted implementation; keep **`SC-DEF-001`** open; exclude **`DSams Oven & Table/`** and **`zList`** from staging/commits/pushes unless separately authorized.

## 7. Next authorisation (separate gates)

**H6 only** — provider selection, credentials, domain/auth, real message policy, payment-tied notifications, and production rollout. No H6 work without explicit owner approval.