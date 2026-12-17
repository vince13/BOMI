# SC-PAY WP6 — Test report

**Date:** 17 December 2026  
**Commit:** WP6 follow-up (see `git log -1`).

| Suite | Expected | Result (17 Dec 2026) |
|-------|----------|----------------------|
| Jest `apps/server/src/modules/commerce/application` | all pass | **31 suites passed**, **154 tests passed**, 11 skipped |
| `test:sc-pay-wp1-disposable` | 37/37 | **37/37 PASS** (WP6.1, 17 Dec 2026) |
| `test:sc-pay-wp2-webhook-role-disposable` | 4/4 | **4/4 PASS** (WP6.1) |
| `test:sc-pay-wp2-http-disposable` | 10/10 | **10/10 PASS** (WP6.1 Jest) |
| `test:sc-pay-wp5-paystack-sandbox-harness` | precheck blocked | **Blocked** (expected; includes `EXPIRES_AT` check) |
| `pnpm typecheck` | pass | **PASS** |
| Expiry enforcement | pass | `paystack-sandbox-guard.spec.ts` (included in Jest) |

**WP6.1:** Disposable regressions re-verified with Colima Docker running. No leftover `bomi-sc-pay-*` containers after runs.

**Skips:** Document any intentional `describe.skip` in payment suites — must not be counted as pass.