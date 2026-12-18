# BOMI Pilot Closure Programme — Evidence register

**Programme integrator record**  
**Opened:** 18 December 2026  
**Baseline (mandate):** `1062fbc`  
**Integration baseline:** `f898a3b` (`origin/main`)

| WP | Agent role | Status | Primary evidence |
|----|------------|--------|------------------|
| WP01 | Test infrastructure | **PARTIAL** | This doc §WP01; `BOMI-INV-OPS-01-TRANCHE-1-1-VERIFICATION-RECORD-001.md` |
| WP02 | INV/PROC browser | **FAIL** (local) | `inv-ops-pwa.spec.ts` run log 18 Dec 2026; §WP02 |
| WP03 | Storefront UX | **PARTIAL** | Owner confirmation commerce nav; code routes §WP03 |
| WP04 | Payment inspection | **COMPLETE** (doc) | §WP04 matrix; SC-PAY deferral preserved |
| WP05 | Security assurance | **PARTIAL** | §WP05; hosted grant-routing probe `f898a3b` |
| WP06 | Pilot UAT design | **COMPLETE** (doc) | `BOMI-PILOT-CLOSURE-PROGRAMME-OWNER-REPORT-001.md` §UAT |
| WP07 | Roadmap closure | **COMPLETE** (doc) | `BOMI-IMPLEMENTATION-ROADMAP-AND-CLOSURE-001.md` + owner report §roadmap |
| WP08 | Integration | **COMPLETE** (this pass) | Owner report; gates table |

---

## WP01 — Test infrastructure

### Docker / disk

| Observation | Value |
|-------------|--------|
| Host data volume (`df`) | ~68% used (~70 GiB free on `/System/Volumes/Data`) |
| `docker system df` (18 Dec 2026) | **260** local volumes, **18.8 GB** (~99% reclaimable inactive) |
| Postgres probe | `initdb` **FATAL: could not write to file "pg_wal/xlogtemp.*": No space left on device** |
| Root cause class | **Docker Desktop VM / volume exhaustion**, not host filesystem full |

**Authorized remediation (not executed):** Owner may approve `docker volume prune` (unused volumes only) or Docker Desktop disk resize. **No prune was run** under mandate §D.2.

### Commands and exit codes (18 Dec 2026, integrator machine)

| Command | Exit | Result |
|---------|------|--------|
| `node scripts/database/run-core-api-isolation.mjs` | 1 | `PostgreSQL did not become ready` |
| `pnpm test:inv-ops-01-pilot-http` | 0 (script) | JSON `ok: false`, same Postgres error |
| `pnpm test` (Jest) | 0 | **102** suites, **444** tests passed |
| `pnpm typecheck` | 0 | Pass |
| `pnpm --filter @bomi/server... build` | 0 | Pass |
| `pnpm --filter @bomi/web build` | 0 | Pass |

### Playwright / Chrome (macOS 13)

| Observation | Detail |
|-------------|--------|
| `playwright install chromium` | **Error: Playwright does not support chromium on mac13** |
| Mitigation | `PLAYWRIGHT_CHROME=chrome` uses installed Google Chrome channel (documented in `playwright.m6-production.config.ts`) |
| CI | `.github/workflows/foundation.yml` installs Playwright chromium on **ubuntu-latest** — unaffected |

---

## WP02 — INV-OPS browser (local mock)

**Command:** `cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm test:e2e:inv-ops`  
**Exit:** 1 — **2 failed**, 0 passed (2 tests in file)

| Test | Failure |
|------|---------|
| Inventory workspace | `getByRole('heading', { name: 'Inventory' })` not visible (30s) |
| Procurement workspace | `getByRole('heading', { name: 'Procurement' })` not visible (30s) |

**Harness update:** `operatorLogin()` added (aligned with `fb-ops-pwa.spec.ts`). **Re-run (18 Dec 2026):** still **FAIL** — timeout on `waitForURL(/)` after operator sign-in; debug `/api/session` → `BOMI_API_URL` mock on `:4515`. **DEF-PILOT-INV-E2E-SESSION** remains open.

**Screenshots:** Not produced (tests failed before capture).

**Prior evidence:** Tranche 1 record documents **7/7** pilot HTTP when Docker was healthy (`5d48430` era).

---

## WP03 — Storefront routes (code + owner)

**Owner-verified (18 Dec 2026):** Commerce permission assignment → **Commerce → Storefront and Order** visible. **Do not reopen** original missing-nav defect.

| Route | Purpose |
|-------|---------|
| `/storefront` | Business storefront list / setup entry |
| `/storefront/[id]/*` | Per-storefront setup (catalogue, delivery, appearance, preview, payments, notifications) |
| `/storefront/[id]/preview` | Authenticated preview |
| `/storefront/[id]/payments` | Payment connections / readiness (no activation in programme) |
| `/orders` | Order workspace (`commerce.order.read` / `manage`) |

**Public customer URL:** Depends on `STOREFRONT_TEMPLATE_*` + slug on Vercel and Render — see owner guides under `docs/implementation/storefront-commerce/`.

---

## WP04 — Payment capability matrix (inspection only)

See owner report §10. **SC-PAY:** `CONTROLLED DEFERRAL — PROVIDER ACTIVATION AWAITING CREDENTIALS`.

---

## WP05 — Security probes

| Check | Result |
|-------|--------|
| Hosted `GET /health/grant-routing` @ `f898a3b` | `commerce_storefront_write_grantable: true` |
| Commerce grant UI | Owner confirmed post-`f898a3b` API deploy |
| Nav `MODULE_ACCESS` | Prefix rules in `apps/web/src/lib/nav-access.ts` — API/RLS remain authoritative |
| Payment secrets in browser | Payment connection APIs redact secrets (server); inspection doc only |

---

## Authorization boundary confirmation

| Action | Performed? |
|--------|------------|
| Hosted Supabase DDL/DML | **No** |
| Render/Vercel env/deploy (beyond owner’s separate deploy of `f898a3b`) | **No** (integrator did not trigger deploy) |
| Provider activation / webhooks / real payments | **No** |
| Docker volume prune / data destruction | **No** |
| `DSams Oven & Table/` / `zList/` modifications | **No** |