# BOMI Storefront Commerce — SC-NOT notifications implementation (H1–H4)

**Status:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION (H1–H4 MOCK-ONLY)** — `BOMI-STOREFRONT-COMMERCE-SC-NOT-OWNER-ACCEPTANCE-001.md`; verification `BOMI-STOREFRONT-COMMERCE-SC-NOT-VERIFICATION-CLOSURE-001.md`  
**Package:** SC-NOT — Notifications (planning label **H**; initial mock-only scope per proposal 002)  
**Authority:** Owner direct-implementation mandate (December 2026). Hosted apply, deploy, git commit/push and real provider messages are **not** included in this delivery.

---

## 1. Executive verdict

| Area | Verdict |
|------|---------|
| **H1** data foundation, roles, RLS, permission seed | ✅ Implemented — `0036` / `006` / `031` |
| **H2** enqueue in order transaction, lifecycle, worker (mock adapters) | ✅ Implemented |
| **H3** operator HTTP APIs + OpenAPI/Zod parity | ✅ Implemented |
| **H4** operator PWA + public opt-out BFF | ✅ Implemented (mock-API Playwright operator block **6/6**; opt-out block **4 skipped** without `BOMI_NOTIFICATION_OPT_OUT_E2E=1`) |
| **Disposable verification** | ✅ **149/149** checks + embedded Jest **30/30** (5 suites) |
| **Hosted staging / H5** | ✅ **Applied** — `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5-HOSTED-STAGING-VERIFICATION-001.md` (16 Dec 2026) |

SC-ORD accepted code includes an **additive** notification intent hook in `orders.ts` (same transaction as order/event writes). SC-INT-PRE-01 migration **0035** was not modified.

---

## 2. Files created

| Path | Purpose |
|------|---------|
| `database/migrations/0036_storefront_notifications.sql` | Six tables, `commerce.notification.read/operate` seed, `bomi_notification_owner/worker` roles |
| `database/functions/006_storefront_notifications.sql` | SECURITY DEFINER functions: enqueue, operator ops, worker claim/result, opt-out, suppression |
| `database/policies/031_storefront_notifications_rls.sql` | FORCE RLS on notification tables |
| `apps/server/src/modules/commerce/application/notifications.ts` | Operator + public opt-out application layer |
| `apps/server/src/modules/commerce/application/notification-worker.ts` | Worker runtime, lease, backoff, crash recovery |
| `apps/server/src/modules/commerce/application/notification-adapters.ts` | Mock email/SMS adapters (no external send) |
| `apps/server/src/modules/commerce/application/notification-templates.ts` | Built-in template catalogue (16 entries) |
| `apps/server/src/modules/commerce/application/notification-crypto.ts` | Recipient/token hashing helpers |
| `apps/server/src/modules/commerce/application/notification-core.spec.ts` | Worker unit tests (15 cases) |
| `apps/server/src/bootstrap/notification-worker.bootstrap.ts` | Optional in-process worker when env configured |
| `apps/server/src/cli/notification-worker-cli.ts` | Standalone worker entry (`pnpm --filter @bomi/server worker:notifications`) |
| `apps/server/test/storefront-notifications-http-database.spec.ts` | HTTP + PG integration (5 cases) |
| `apps/web/src/app/(app)/storefront/[id]/notifications/page.tsx` | Operator notifications workspace |
| `apps/web/src/components/storefront/setup/NotificationsManager.tsx` | Settings, list, preferences, suppressions UI |
| `apps/web/src/app/store/[slug]/notifications/opt-out/page.tsx` | Customer opt-out page |
| `apps/web/src/app/api/store/[slug]/notifications/opt-out/route.ts` | Storefront BFF → public opt-out API |
| `apps/web/tests/storefront-notifications.spec.ts` | Mock-API Playwright coverage |
| `apps/web/playwright.storefront-notifications.config.ts` | E2E config (`BOMI_API_URL` → mock on :4000) |

---

## 3. Files modified (integration)

| Path | Change |
|------|--------|
| `apps/server/src/modules/commerce/application/orders.ts` | `enqueueNotificationIntent()` inside order transaction path |
| `apps/server/src/api/commerce.controller.ts` | Operator notification routes |
| `apps/server/src/api/storefront-public.controller.ts` | `POST …/notifications/opt-out` |
| `apps/server/src/main.ts` | Start notification worker when configured |
| `packages/contracts/src/storefront-commerce.ts` | Notification DTOs and error codes |
| `packages/validation/src/storefront-commerce.ts` | Zod schemas for notification APIs |
| `apps/web/src/components/storefront/setup/StorefrontSubNav.tsx` | Notifications nav link |
| `scripts/database/storefront-commerce-schema.mjs` | Includes `0036`/`006`/`031` |
| `scripts/database/storefront-commerce-disposable-test.mjs` | Notification adversarial + upgrade path + Jest bundle |
| `apps/server/src/api/zod-validation.pipe.ts` | Maps `notification_setting_invalid` from Zod refine |

---

## 4. Architecture integration

- **Order path:** `createOrder` / status transitions call `bomi.commerce_enqueue_notification_intent` in the **same** DB transaction; rollback removes intents.
- **Worker path:** Dedicated DB role group `bomi_notification_worker`; app uses `DATABASE_URL_NOTIFICATION_WORKER` (never falls back to `DATABASE_URL_APP` in worker config).
- **Operator path:** Existing commerce permission grants + new `commerce.notification.read` / `commerce.notification.operate`.
- **Public path:** Storefront credential context → `bomi.storefront_notification_opt_out` (token hash only).
- **PWA:** Proxies via `/api/bomi` with session cookies; notifications UI at `/storefront/:id/notifications`.

---

## 5. Verification commands and results (16 Dec 2026)

| Command | Result |
|---------|--------|
| `pnpm test:storefront-disposable` | ✅ **149/149** disposable checks; embedded Jest **30 passed** (5 suites, 0 failed) |
| `pnpm test --testPathPatterns=notification-core` | ✅ **15/15** |
| `pnpm --filter @bomi/server typecheck` | ✅ pass |
| `pnpm --filter @bomi/web typecheck` | ✅ pass |
| `pnpm --filter @bomi/server build` | ✅ pass |
| `pnpm test:storefront-notifications-e2e` | ✅ **6 passed** operator mock-API serial tests (16 Dec 2026); **4 skipped** public opt-out unless `BOMI_NOTIFICATION_OPT_OUT_E2E=1` + `STOREFRONT_TEMPLATE_SLUG` |

Disposable suite includes: fresh apply **0030–0036**, **0035→0036 upgrade**, idempotent rerun, ACL/RLS adversarial, worker lease/crash, opt-out, suppression, order atomicity.

---

## 6. Prohibited actions (confirmed not performed)

- No `git add` / commit / push / merge  
- No Render or Vercel deploy  
- No hosted Supabase migration apply  
- No real email/SMS/provider credentials or sends  
- No changes to `zList`, `DSams Oven & Table/`, or migration **0035** SQL  
- No modification of accepted SC-INT-PRE-01 **code** (SC-ORD: additive hook only)

---

## 7. Open items / next authorisation

| Item | Owner action |
|------|----------------|
| **H5 hosted staging** | Backup + `HOSTED_EXECUTION_APPROVED=1` apply `0036`/`006`/`031` on staging only; postflight; no provider activation |
| **Worker on Render** | `DATABASE_URL_NOTIFICATION_WORKER`, `NOTIFICATION_RECIPIENT_HASH_SECRET`, optional `BOMI_NOTIFICATION_WORKER=1` |
| **Playwright opt-out** | Optional `BOMI_NOTIFICATION_OPT_OUT_E2E=1` for public opt-out block |
| **Owner acceptance** | Record acceptance distinct from SC-ORD/SC-INT |

---

## 8. Reference

- Architecture: [BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md](./BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md)  
- Migration register: [BOMI-MIGRATION-REGISTER-001.md](../BOMI-MIGRATION-REGISTER-001.md)