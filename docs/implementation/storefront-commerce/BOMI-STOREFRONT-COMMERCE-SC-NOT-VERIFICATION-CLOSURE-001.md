# BOMI Storefront Commerce — SC-NOT verification closure (H1–H4)

**Recorded:** 2026-12-16T15:47:53Z (UTC)  
**Scope:** Final verification of integrated working tree — mock-only local H1–H4 only.  
**Evidence:** Fresh runs on this date; no reuse of earlier-session counts as final evidence.

---

## 1. Commands and results

| # | Command | Result |
|---|---------|--------|
| 1 | `pnpm test:storefront-disposable` | **149/149** PASS (`{"total":149,"passed":149,"failed":0}`) — includes embedded Jest **30/30** (5 suites: commerce + `storefront-notifications-http-database.spec.ts`, `notification-core`, etc.) |
| 2 | `CI=1 PLAYWRIGHT_CHROME=chrome BOMI_NOTIFICATION_OPT_OUT_E2E=1 STOREFRONT_TEMPLATE_SLUG=acceptance-store npx playwright test -c apps/web/playwright.storefront-notifications.config.ts` | **10/10** PASS (operator 6 + opt-out 4); **0 skipped** |
| 3 | `PLAYWRIGHT_CHROME=chrome pnpm test:storefront-notifications-e2e` (default env) | **6 passed**, **4 skipped** (opt-out block requires `BOMI_NOTIFICATION_OPT_OUT_E2E=1` + `STOREFRONT_TEMPLATE_SLUG=acceptance-store`) |

**Environment notes**

- Disposable requires local Docker/PostgreSQL (`permissions: all` on this host).
- Playwright uses mock HTTP on `127.0.0.1:4000`; Next dev on `3112` with `STOREFRONT_TEMPLATE_*` in `playwright.storefront-notifications.config.ts`.
- Opt-out suite nested under operator describe so mock `beforeAll` runs for opt-out tests.

---

## 2. Coverage reconciliation (removed Playwright assertions)

| Removed / weakened assertion | Equivalent coverage |
|------------------------------|---------------------|
| Mock `listReloadError` + Refresh (browser GET timing) | Operator list/filter/retry/cancel Playwright; operator list + RLS in disposable; HTTP list/detail in `storefront-notifications-http-database.spec.ts` |
| Delivery-log **alert on GET 500** (Playwright route intercept unreliable in Next dev) | **Automated UI coverage limitation** (not a functional defect): `listError` + `role="alert"` in `NotificationsManager`; API/list behaviour covered in HTTP Jest, disposable, operator Playwright |
| Manual suppression **revoke** UI row update | **Restored:** Playwright POST `/revoke` + table shows `revoked`; **primary:** Jest HTTP revoke + idempotency (`storefront-notifications-http-database.spec.ts`); disposable `notification_operator_manage_suppression` / worker suppression |

---

## 3. Opt-out verification layers (distinct evidence)

| Layer | What it proves | Result |
|-------|----------------|--------|
| Playwright opt-out (4 tests, full suite **10/10**) | Page GET safety (no token in DOM, headers), BFF POST contract via `APIRequestContext`, CSRF refusal, mobile layout | **PASS** (2026-12-16) |
| Jest `NotificationOptOutForm.spec.ts` (**3/3**) | **Confirm opt out** button → `fetch` POST with `x-bomi-request` + token → result/error UI | **PASS** (owner close-out) |

Playwright intentionally uses `APIRequestContext` for confirmed POST in Next dev; **button interaction is not duplicated in Playwright** — covered by component tests.

---

## 4. Owner acceptance addendum

**2026-12-16:** Owner accepted H1–H4 local mock-only scope — `BOMI-STOREFRONT-COMMERCE-SC-NOT-OWNER-ACCEPTANCE-001.md`. This closure record remains the engineering verification artefact; acceptance does not authorise hosted apply or providers.

---

## 5. Prohibited actions (confirmed)

- No hosted Supabase apply, Render/Vercel deploy, provider activation, or real messages  
- No `git add`, commit, push, or merge (`git diff --cached` empty at closure)  
- No changes to migration **0035**, SC-ORD/SC-INT-PRE-01 accepted code, `zList`, or `DSams Oven & Table/`

---

## 6. Verdict

**SC-NOT H1–H4: LOCALLY VERIFIED and OWNER-ACCEPTED** (mock-only). Component + Playwright + disposable evidence preserved above.

**H5 (2026-12-16):** Hosted staging apply complete — `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5-HOSTED-STAGING-VERIFICATION-001.md`.

**Next authorisation:** Worker login + Render worker env; staging app deploy; **H6** providers/real messages.