# BOMI-IMPL-018 — Automated test results (Milestone 1)

**Recorded:** 10 December 2026  
**Environment:** macOS (darwin 22.6.0); local Docker Postgres for M0; Playwright against dev PWA on port **3110** with mock API on **4510**.

## One-command bundle (recommended)

```bash
pnpm test:impl-018
# Optional: include IMPL-017 onboarding PWA regression (16 tests)
node scripts/database/run-impl-018-milestone-verification.mjs --with-onboarding-pwa
```

**Last full run (`--with-onboarding-pwa`):** exit code **0** (~7m 50s wall time).

| Step | Command / artefact | Result | Duration (ms) |
|------|-------------------|--------|---------------|
| `jest_permission_grant_table` | `jest apps/server/test/permission-grant-table.spec.ts` | **PASS** (3 tests) | ~11,000 |
| `m0_disposable_bootstrap_and_http` | `mvp-m0-fresh-tenant-bootstrap.mjs --run-test` | **PASS** | 37,435 |
| `playwright_impl_018_pwa` | `apps/web` → `pnpm run test:e2e:impl-018` | **PASS** (10 tests) | 162,245 |
| `playwright_onboarding_pwa_regression` | `apps/web` → `pnpm run test:e2e:onboarding` | **PASS** (16 tests) | 253,536 |

JSON summary event: `impl_018_milestone_verification_ok` (printed to stdout by the bundle script).

## Individual suites

### Unit — grant table routing (`permission-grant-table.spec.ts`)

```bash
node_modules/.bin/jest --runInBand apps/server/test/permission-grant-table.spec.ts
```

| Test | Result |
|------|--------|
| routes catalogue codes to the correct grant tables | PASS |
| keeps audit.read at tenant scope inside business templates | PASS |
| anchors workforce codes on business when tenant template and anchor provided | PASS |

### M0 — disposable bootstrap + HTTP (`mvp-m0-fresh-tenant-bootstrap.mjs --run-test`)

Applies migrations through **0021** on a throwaway Postgres container, seeds identities, then runs:

`apps/server/test/m0-launch-spine-http-database.spec.ts`

| Test | Result |
|------|--------|
| runs new tenant → onboard → activate → staff + grants → core ops without SQL scripts | PASS |

```bash
pnpm test:m0
# or
node scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs --run-test
```

### Playwright — IMPL-018 launch spine PWA

Config: `apps/web/playwright.impl-018.config.ts`  
Spec: `apps/web/tests/impl-018-launch-spine-pwa.spec.ts`

```bash
cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm run test:e2e:impl-018
```

| Test | Tracker mapping | Result |
|------|-----------------|--------|
| 1.06 — access admin page renders grants catalogue and tables | 1.06 | PASS |
| 1.07 — organisation nodes and directory users visible | 1.07 | PASS |
| 1.08 — create access grant posts to proxy | 1.08 | PASS |
| 1.09 — module access grant form available at business scope | 1.09 | PASS |
| 1.10 — effective permissions preview loads grants | 1.10 | PASS |
| 1.11 — grant audit slice visible with audit.read | 1.11 | PASS |
| 1.12/1.13 — role template catalogue and apply | 1.12, 1.13 | PASS |
| 1.14–1.16 — people page: staff list, invite, staff onboarding | 1.14–1.16 | PASS |
| 1.04/1.05 — approved session shows activate control and lifecycle copy | 1.04, 1.05 | PASS |
| management hub links to access and people | hub navigation | PASS |

### Playwright — onboarding PWA regression (IMPL-017, Milestone 1 guard)

Spec: `apps/web/tests/onboarding-pwa.spec.ts` (16 tests). Included in `--with-onboarding-pwa` to prove activation/grants work did not break Stage 1 onboarding.

```bash
cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm run test:e2e:onboarding
```

**Result:** 16/16 PASS (same session as bundle above).

## Playwright notes

- On **macOS 13**, bundled Chromium download may fail; use **`PLAYWRIGHT_CHROME=chrome`** (system Chrome). The bundle script defaults this when unset.
- Operator sign-in uses **`/login?mode=operator`** for onboarding/access specs.
- Mock servers call `freePort()` on **4510** / **4498** before bind to avoid `EADDRINUSE` on repeated runs.

## Not covered by this automation

| Item | Reason |
|------|--------|
| Hosted apply of `0019` / `0020` / `0021` on production/staging pooler | Owner action; see handback scripts |
| Live Supabase email invite delivery | Requires hosted secrets |
| R9 / RES residuals | Out of IMPL-018 scope |

## Related docs

- Handback: [BOMI-IMPL-018-HANDBACK-001.md](./BOMI-IMPL-018-HANDBACK-001.md)
- Outcome report: [BOMI-IMPL-018-MILESTONE-1-VERIFICATION-REPORT.md](./BOMI-IMPL-018-MILESTONE-1-VERIFICATION-REPORT.md)
- Tracker: [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md)