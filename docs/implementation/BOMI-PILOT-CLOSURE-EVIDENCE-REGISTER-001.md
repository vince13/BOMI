# BOMI Pilot Closure Programme — Evidence register

**Programme integrator record**  
**Opened:** 18 December 2026  
**Closed (owner acceptance):** 19 December 2026  
**Baseline (mandate):** `1062fbc`  
**Integration baseline:** `f898a3b` (`origin/main`)  
**Owner final acceptance:** `BOMI-PILOT-OWNER-FINAL-ACCEPTANCE-RECORD-001.md`  
**Local doc commits (not pushed):** `f5ca482`, `9ed14da`

| WP | Agent role | Status | Primary evidence |
|----|------------|--------|------------------|
| WP01 | Test infrastructure | **ACCEPTED** | §WP01; Docker batch 1; G1 **11/11** + **7/7** post-recovery |
| WP02 | INV/PROC browser | **ACCEPTED** | `4b34bca` — 2/2; `frontend-screenshots/inv-ops-01/` |
| WP03 | Storefront UX | **ACCEPTED** | Hosted browser UAT; owner commerce nav; §WP03 |
| WP04 | Payment inspection | **ACCEPTED** (inspection only) | UAT payments screenshots; **SC-PAY deferral** |
| WP05 | Security assurance | **ACCEPTED** | Grant-routing; cross-tenant **403**; §WP05 |
| WP06 | Pilot UAT | **ACCEPTED** | API **9/9**; browser **5/5** |
| WP07 | Roadmap closure | **COMPLETE** (doc) | `BOMI-IMPLEMENTATION-ROADMAP-AND-CLOSURE-001.md` |
| WP08 | Integration | **ACCEPTED** | `BOMI-PILOT-ACCEPTANCE-DECISION-REPORT-001.md` |

---

## WP01 — Test infrastructure

### Docker / disk

| Observation | Value |
|-------------|--------|
| Host data volume (`df`) | ~68% used (~70 GiB free on `/System/Volumes/Data`) |
| `docker system df` (18 Dec 2026) | **260** local volumes, **18.8 GB** (~99% reclaimable inactive) |
| Postgres probe | `initdb` **FATAL: could not write to file "pg_wal/xlogtemp.*": No space left on device** |
| Root cause class | **Docker Desktop VM / volume exhaustion**, not host filesystem full |

**Remediation executed:** Owner-approved **batch 1** — 40 Tier A volumes (`BOMI-PILOT-DOCKER-STORAGE-RECOVERY-REPORT-001.md`). Batch 2 **declined**. Tier B volumes **protected**.

### Commands and exit codes (18 Dec 2026, integrator machine)

| Command | Exit | Result |
|---------|------|--------|
| `node scripts/database/run-core-api-isolation.mjs` | **0** (post-recovery) | **11/11** Jest — see `BOMI-PILOT-DOCKER-STORAGE-RECOVERY-REPORT-001.md` |
| `pnpm test:inv-ops-01-pilot-http` | **0** (post-recovery) | **7/7** Jest |
| _(prior)_ isolation / pilot HTTP | 1 / fail | Docker ENOSPC — **mitigated** batch 1 (40 Tier A volumes removed) |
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
**Exit (post-`4b34bca`):** 0 — **2 passed** (32.8s)

**DEF-PILOT-INV-E2E-SESSION:** **CLOSED** — valid tenant UUIDs; JWT-shaped mock operator cookie; scoped locators.

**Screenshots:** `docs/implementation/frontend-screenshots/inv-ops-01/` (inventory desktop/mobile, procurement desktop).

**Hosted pilot HTTP 7/7:** **PASS** post-recovery (same machine as G1).

## WP02b — Hosted read-only UAT

| Layer | Status (18 Dec 2026) | Evidence |
|-------|----------------------|----------|
| API GET script | **PASS** 9/9 (19 Dec) | `hosted-pilot-readonly-uat.mjs`; 502 root cause `BOMI-PILOT-HOSTED-API-502-INVESTIGATION-001.md` |
| Browser (authenticated) | **PASS** 5/5 (19 Dec) | `BOMI-PILOT-HOSTED-READONLY-BROWSER-UAT-001.md`; screenshots `frontend-screenshots/hosted-pilot-uat/` |
| Docker shortlist (no delete) | **COMPLETE** (artifact) | `BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md` — **264** volumes ranked; generator `scripts/database/docker-volume-deletion-shortlist.mjs` |
| Next mandate | **ISSUED** | `BOMI-PILOT-NEXT-AGENT-MANDATE-001.md` |

**Render cold start:** `BOMI-PILOT-HOSTED-API-502-INVESTIGATION-001.md` — transient **502** when free tier spun down.

**PILOT-PERM-3333:** **CLOSED** — `BOMI-PILOT-PERM-3333-RECONCILIATION-001.md` (**expected configuration**; `3333…` = documented staging operator, not “limited operator”).

**Final acceptance:** `BOMI-PILOT-ACCEPTANCE-DECISION-REPORT-001.md`, `BOMI-PILOT-OWNER-FINAL-ACCEPTANCE-RECORD-001.md`

**Operator persona:** JWT sub `3333…` = tenant-A **Commerce operator** (UA `11111111…`); cross-tenant **403** preserved; **no grant changes**.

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