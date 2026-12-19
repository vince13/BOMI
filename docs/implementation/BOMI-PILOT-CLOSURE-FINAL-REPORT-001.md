# BOMI Pilot Closure — Final consolidated report (conditional partial freeze)

**Status (superseded for closure):** ~~CONDITIONAL PARTIAL FREEZE~~ → **OWNER-ACCEPTED — VERIFIED PILOT SCOPE** (19 Dec 2026 — `BOMI-PILOT-OWNER-FINAL-ACCEPTANCE-RECORD-001.md`)  
**Prepared:** 18 December 2026  
**Integration commits:** `91d04dd` (programme docs), `4b34bca` (INV-OPS Playwright harness + screenshots)

---

## 1. Executive verdict

**Do not declare final pilot acceptance.** Commerce hosted access was **resolved** at `f898a3b` (owner + API probes). **G1** remains **FAIL** (Docker ENOSPC). **G2** is **PASS** locally after harness fix (2/2 INV-OPS Playwright + screenshots). **Hosted read-only API script** was **9/9 PASS** earlier 18 Dec 2026; **re-validation and authenticated browser UAT** were **BLOCKED** same evening when Render API returned **502** (`DEF-PILOT-HOSTED-API-UNAVAILABLE`). **Full ranked Docker shortlist** (264 volumes) is in `BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md` — **no deletion**. Continue **conditional partial freeze** per `BOMI-PILOT-NEXT-AGENT-MANDATE-001.md`.

---

## 2. Commit hashes

| Commit | Content |
|--------|---------|
| `f898a3b` | Commerce API deploy gate, `/health/grant-routing`, Render buildFilter removal |
| `91d04dd` | Pilot programme owner report + evidence register (conditional gates) |
| `4b34bca` | INV-OPS Playwright harness + screenshots (G2 local PASS) |

---

## 3. Gate table (updated)

| Gate | Status | Evidence |
|------|--------|----------|
| G1 Isolation + pilot HTTP | **PASS** (local, post-recovery) | Batch 1 Docker cleanup — **11/11** + **7/7** (`BOMI-PILOT-DOCKER-STORAGE-RECOVERY-REPORT-001.md`) |
| G2 INV/PROC browser | **PASS** (local) | `PLAYWRIGHT_CHROME=chrome pnpm test:e2e:inv-ops` → **2 passed**; screenshots under `docs/implementation/frontend-screenshots/inv-ops-01/` |
| G3 Storefront preview/public | **PARTIAL** | Owner commerce nav **PASS**; authenticated preview/public not automated this pass |
| G4 Orders | **PARTIAL** | Read-only `GET /api/v1/commerce/orders` **200**; no hosted order creation (authorized) |
| G5 Payment inspection | **PASS** | Prior SC-PAY docs; deferral unchanged |
| G6 Permissions / isolation | **PARTIAL** | Grant-routing **PASS**; cross-tenant storefront list **403**; full role matrix UAT open |
| G7 Pilot UAT matrix | **PARTIAL** | §6 |
| G8 Typecheck/build/Jest | **PASS** | `pnpm test` 444 passed; typecheck OK; server/web build OK |
| G9 Docs | **PASS** | Programme + this report + Docker proposal |
| G10 Owner freeze | **PARTIAL** | Conditional freeze continues |

---

## 4. DEF-PILOT-INV-E2E-SESSION — resolution

**Root cause:** (1) Invalid tenant UUID length in form `pattern`. (2) `disposable-test-token` is not JWT-shaped → middleware `accessTokenExpiresSoon` treats as expired → redirect loop. (3) Strict Playwright locators.

**Fix (auth unchanged):** Mock operator JWT with future `exp` for cookie middleware only; API mock still validates session via `/api/v1/tenants` + `/api/v1/auth/session`. Session `POST` still required (201).

**Verification:** `pnpm --filter @bomi/web test:e2e:inv-ops` — **2/2 PASS** (32.8s).

---

## 5. Docker cleanup proposal

**File:** `BOMI-PILOT-DOCKER-VOLUME-CLEANUP-PROPOSAL-001.md`  
**263 volumes** inventoried; **no deletion performed.** Owner approval required for `docker volume prune` or selective LOW-risk orphans.

---

## 6. Hosted read-only UAT (18 Dec 2026)

**Script:** `scripts/hosted/hosted-pilot-readonly-uat.mjs` (GET-only)

| Check | Result |
|-------|--------|
| `GET /health/grant-routing` | **PASS** (`commerce_storefront_write_grantable: true`, build `91d04dd`) |
| `GET /api/v1/commerce/storefronts` (tenant A admin) | **PASS** 200 |
| `GET /api/v1/commerce/orders?limit=5` | **PASS** 200 |
| `GET /api/v1/organisation/permissions` | **PASS** 200 |
| `GET /api/v1/operational/inventory/operational-summary` | **PASS** 200 |
| Cross-tenant B JWT → tenant B storefronts | **PASS** 403 |
| `GET` murex `/login` | **PASS** 200 |
| Unauth `/storefront` | **PASS** 307 → `/login?next=%2Fstorefront` |
| Unauth `/orders` | **PASS** 307 → `/login?next=%2Forders` |

**Not run (requires authenticated browser session, read-only):** `/storefront/[id]/preview`, `/storefront/[id]/payments`, payment connection secret audit in UI. **Not run:** public `/store/[slug]` (needs template env + slug).

---

## 7. Test evidence summary

| Command | Exit | Notes |
|---------|------|-------|
| `pnpm test` | 0 | 102 suites, 444 tests |
| `pnpm typecheck` | 0 | |
| `pnpm --filter @bomi/server... build` | 0 | |
| `pnpm --filter @bomi/web build` | 0 | |
| `PLAYWRIGHT_CHROME=chrome pnpm test:e2e:inv-ops` | 0 | 2/2 |
| `node scripts/database/run-core-api-isolation.mjs` | 1 | Docker ENOSPC |
| `pnpm test:inv-ops-01-pilot-http` | — | Blocked (same Docker) |

---

## 8. Outstanding owner decisions

1. **Approve Docker volume cleanup** per proposal (unblocks G1).  
2. **Authenticated hosted walkthrough** — preview, payments readiness UI, public slug (read-only).  
3. **Pilot acceptance / full freeze** — only after G1 green + §6 browser UAT reviewed.  
4. **SC-PAY** — remains controlled deferral; no action.

---

## 9. Authorization boundaries

No hosted mutations, notifications, provider calls, deploy/env changes, volume deletion, or excluded directory edits. SC-PAY not activated.

---

## 10. Related artefacts

- `BOMI-PILOT-CLOSURE-PROGRAMME-OWNER-REPORT-001.md`  
- `BOMI-PILOT-CLOSURE-EVIDENCE-REGISTER-001.md`  
- `BOMI-PILOT-DOCKER-VOLUME-CLEANUP-PROPOSAL-001.md`