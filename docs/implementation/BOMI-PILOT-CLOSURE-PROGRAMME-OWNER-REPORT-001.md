# BOMI Pilot Closure Programme — Consolidated owner report

**Prepared:** 18 December 2026  
**Programme integrator:** single-agent execution (WP01–WP08)  
**Mandate baseline:** `1062fbc`  
**Final integration commit:** `f898a3b` (`origin/main`)

---

## 1. Executive verdict

**Pilot Release Freeze recommendation: PARTIAL — proceed to owner-hosted UAT; hold FULL freeze until G1/G2 local evidence is re-recorded.**

BOMI’s **pilot-critical commerce access path is resolved on hosted staging**: API commit `f898a3b` ships commerce grant routing; owner confirmed **Commerce → Storefront and Order** after Business-scope grants. **SC-PAY remains frozen** per owner decision. **Implementation** for INV-OPS tranche 1/1.1 and storefront commerce is largely **accepted in code**; **repeatable local verification** (core-api isolation 11/11, pilot HTTP 7/7, INV-OPS Playwright screenshots) is **blocked** on this environment by **Docker VM “no space left on device”** during Postgres `initdb`, plus an **INV-OPS Playwright session-cookie gap** in the mock harness.

**Do not** interpret “PARTIAL” as permission to expand feature scope. Next step is **controlled pilot UAT on murex/gtxf** using safe test data, while freeing Docker disk for engineering re-runs.

---

## 2. Work-package completion

| WP | Objective | Status | Notes |
|----|-----------|--------|-------|
| WP01 | Test infrastructure & regression closure | **PARTIAL** | Disk root cause identified; fixes in repo; reruns blocked |
| WP02 | INV/PROC browser acceptance | **FAIL** (local E2E) | 2/2 mock tests failed (login redirect); prior 7/7 HTTP when Docker OK |
| WP03 | Storefront owner/customer experience | **PARTIAL** | Nav **owner-verified**; hosted preview/public needs owner walkthrough + env |
| WP04 | Payment architecture inspection | **PASS** (documentation) | No activation; matrix below |
| WP05 | Security & isolation | **PARTIAL** | Hosted grant-routing probe PASS; full cross-tenant browser matrix deferred |
| WP06 | Pilot UAT design | **PASS** | Matrix §12 |
| WP07 | Portfolio roadmap | **PASS** | `BOMI-IMPLEMENTATION-ROADMAP-AND-CLOSURE-001.md` updated |
| WP08 | Integration & release evidence | **PASS** (this report) | Jest/build/typecheck green |

---

## 3. Baseline and commits

| Label | Commit | Role |
|-------|--------|------|
| Mandate baseline | `1062fbc` | Pre-commerce-deploy-fix reference |
| Commerce grant routing (code) | `993f470` | `commerce_permission_grants` mapping |
| Access UI hints | `1177502` | Business-level picker copy |
| Deploy / probe / CI | `f898a3b` | Docker gate, `/health/grant-routing`, Render buildFilter removal, lint/e2e smoke |

**Files changed in programme integration (docs only this pass):**  
`docs/implementation/BOMI-PILOT-CLOSURE-PROGRAMME-OWNER-REPORT-001.md`,  
`docs/implementation/BOMI-PILOT-CLOSURE-EVIDENCE-REGISTER-001.md`,  
`docs/implementation/BOMI-IMPLEMENTATION-ROADMAP-AND-CLOSURE-001.md` (pointer update).

**Excluded from git (unchanged):** `DSams Oven & Table/`, `zList/`.

---

## 4. Regression and test infrastructure (WP01)

| Suite | Target | 18 Dec 2026 result | Evidence |
|-------|--------|-------------------|----------|
| Jest unit/integration | repo | **PASS** 444/529 tests (85 skipped) | `pnpm test` |
| Core API isolation | 11/11 HTTP specs | **BLOCKED** | Docker Postgres WAL ENOSPC |
| INV-OPS pilot HTTP | 7/7 | **BLOCKED** | Same |
| Playwright default smoke | 2 tests | **PASS** in CI config (`home.spec.ts`); local needs browser install or `PLAYWRIGHT_CHROME=chrome` |
| INV-OPS Playwright | 2 tests | **FAIL** | Session cookie not seeded — `DEF-PILOT-INV-E2E-SESSION` |
| `pnpm typecheck` | all packages | **PASS** | |
| Server/web build | production | **PASS** | |

**Infrastructure remediation (authorized when owner approves):** prune **unused** Docker volumes (~18.8 GB reclaimable reported) or increase Docker Desktop disk; re-run `run-core-api-isolation.mjs` and `pnpm test:inv-ops-01-pilot-http`.

---

## 5. Inventory / procurement browser evidence (WP02)

**Expected behaviours (product intent):** item names, stock levels, reorder unsupported callout, PO status, **full receipt only** (partial receipts called out as unsupported in UI copy on `/procurement`).

**Evidence this programme:** None (screenshots failed). **Prior record:** `BOMI-INV-OPS-01-VERIFICATION-RECORD-001.md` / tranche 1.1 HTTP fixes documented.

**Defect to fix (test-only, security-neutral):** Seed operator session in `inv-ops-pwa.spec.ts` (same pattern as other `*-ops-pwa` specs) so mock API + middleware allow `/inventory` and `/procurement`.

---

## 6. Storefront — routes, roles, outcomes (WP03)

| Area | Implementation | Browser on hosted | Blocker |
|------|----------------|-------------------|---------|
| Commerce nav | `nav-access.ts` + grants | **Owner PASS** | — |
| `/storefront` setup | App routes under `apps/web/src/app/(app)/storefront/` | Owner walkthrough | Business + commerce grants |
| `/storefront/[id]/preview` | Preview route | PARTIAL | Storefront id + catalogue data |
| Public slug checkout | Template signing env | PARTIAL | `STOREFRONT_TEMPLATE_*` on Vercel |
| Cross-tenant URL guess | API + RLS | Not re-tested this pass | Use disposable/hosted negative tests when Docker OK |

**Do not redesign** storefront UI in this programme; log cosmetic preferences in post-pilot backlog.

---

## 7. Order workflow (WP03 / G4)

**Safe test data only.** Local disposable commerce tests exist (`storefront-mock-checkout`, SC-ORD records). **Hosted order creation** not executed by integrator (no notification side effects). Owner UAT: create order in staging with mock notification providers (`NOTIFICATION_*_PROVIDER=mock` on API).

---

## 8. Payment implementation transparency matrix (WP04)

| Capability | Status |
|------------|--------|
| `/storefront/[id]/payments` UI (connections, status, redaction) | Implemented; **API-verified** in SC-PAY WP1/W2 docs; browser on hosted with grants |
| Business-owned connections, encrypted credentials server-side | **Implemented**; activation **deferred** |
| Checkout payment-intent create, method selection | **Implemented** mock/Paystack/Moniepoint adapters in code; live providers **deferred** |
| Webhook verify, connection routing, Gate D | **Implemented**; hosted Gate D **PASS** documented; no new provider calls |
| COD / POS policy (OD-PAY-01) | **Partially implemented** / owner sign-off pack outstanding |
| Provider secrets to browser | **Not implemented** (by design) |
| BOMI custody of funds | **Not implemented** (by design — settlement to merchant) |
| Demonstrate without credentials | **Mock** checkout + disposable HTTP suites + payments screen read-only |

**Owner decision preserved:** `CONTROLLED DEFERRAL — PROVIDER ACTIVATION AWAITING CREDENTIALS`.

---

## 9. Security and access-control (WP05)

| Control | Finding |
|---------|---------|
| Commerce grants | Business-scope grants → catalogue `grantable: true` @ `f898a3b` |
| Nav vs API | UI hides modules; **API/RLS authoritative** — direct URL must still 403 without grants |
| Payment readiness UI | Must not show plaintext secrets (server redaction pattern) |
| INV/PROC role restrictions | Unchanged; no policy broadening in programme |
| Inventory ↔ commerce stock bridge | **Not merged** (mandate) |

**Severity-ranked open items:**

1. **LOW** — INV-OPS Playwright harness session (test only).  
2. **MEDIUM** — Re-run cross-tenant storefront/order HTTP isolation when Docker healthy.  
3. **NONE** — No new security regressions identified from commerce deploy fix.

---

## 10. Pilot UAT matrix (WP06) — owner sign-off checklist

| Step | Role | Route / action | Precondition | Expected | Evidence | Acceptance |
|------|------|----------------|--------------|----------|----------|------------|
| 1 Grant commerce | Tenant admin | `/management/access` Business scope | API `f898a3b` | Commerce codes assignable | Owner done | **PASS** |
| 2 Open storefront | Storefront operator | `/storefront` | `commerce.storefront.write` or read bundle | List/setup | Owner nav | **PASS** |
| 3 Preview | Same | `/storefront/[id]/preview` | Catalogue seeded | Branded preview | Owner | **PENDING** |
| 4 Public shop | Customer | `/store/[slug]` | Template env | Catalogue/cart | Staging env | **PENDING** |
| 5 Test order | Operator | Order workspace | Mock notifications | Status visible | Staging | **PENDING** |
| 6 Inventory | Operator | `/inventory` | INV grants | Names, stock | HTTP/E2E | **PARTIAL** |
| 7 Receiving | Operator | `/procurement` | PO exists | Full receipt; partial not offered | UI copy + API | **PARTIAL** |
| 8 Payments inspect | Owner | `/storefront/[id]/payments` | `commerce.payment.read` | Readiness, no secrets | Owner | **PENDING** |
| 9 Reporting | Finance | `/reporting` | `reporting.read` | KPI cards | Existing specs | **PARTIAL** |

---

## 11. Finite implementation roadmap (WP07)

See **`BOMI-IMPLEMENTATION-ROADMAP-AND-CLOSURE-001.md`**. Classification summary:

| Class | Examples |
|-------|----------|
| **Completed & accepted** | Core API, SC foundation→orders/notifications, INV-OPS t1 code, commerce grant routing deploy |
| **Implemented, awaiting verification** | Core-api 11/11, pilot 7/7, INV-OPS E2E screenshots |
| **Required for first pilot** | Hosted UAT rows above, Docker disk recovery for engineering |
| **Deferred by owner** | SC-PAY activation, SC-ORD COD ×3 |
| **Blocked external** | Provider credentials, full public template without env |
| **Excluded** | Hosted DDL without approval, D Sams dir edits |

**No P22.** Stop condition for programme: this report + owner Pilot Freeze decision.

---

## 12. Open blockers and owner decisions

| ID | Blocker | Owner action |
|----|---------|--------------|
| BLK-DOCKER | Docker VM ENOSPC for disposable Postgres | Approve unused volume prune or disk resize |
| BLK-UAT | Pilot UAT rows 3–5, 8 pending walkthrough | Execute on murex with test data |
| BLK-SC-PAY | Credentials | Remains deferred — no action in programme |
| DEC-E2E | Fix `inv-ops-pwa` session seed? | Authorize small test-harness fix |

---

## 13. Final acceptance gates

| Gate | Status | Reason |
|------|--------|--------|
| G1 Core isolation + pilot HTTP | **FAIL** (env) | Docker ENOSPC; fixes in repo |
| G2 INV/PROC browser + screenshots | **FAIL** | E2E session gap + no screenshots |
| G3 Storefront preview/public | **PARTIAL** | Owner nav PASS; preview/public UAT open |
| G4 Orders (safe data) | **PARTIAL** | Not run on hosted this pass |
| G5 Payment inspection | **PASS** | Matrix §8; deferral preserved |
| G6 Permissions / isolation | **PARTIAL** | Commerce hosted PASS; full matrix open |
| G7 Pilot UAT matrix | **PARTIAL** | §10 |
| G8 Typecheck/build/regression | **PASS** | Jest + builds |
| G9 Roadmap/docs | **PASS** | This report + register |
| G10 Owner freeze decision | **PARTIAL** | Enough for **staged UAT**; not full freeze until G1/G2 green |

---

## 14. Recommended Pilot Release Freeze decision

**Recommend: CONDITIONAL PARTIAL FREEZE.**

- **Freeze** accepted scope: no new features without §E reopen rules.  
- **Allow** security fixes, test-harness fixes, and pilot UAT findings only.  
- **Do not** activate SC-PAY or hosted DDL without separate authorization.  
- **Complete** Docker remediation + re-run G1/G2 before declaring **FULL** pilot freeze.

---

## 15. Distinction of evidence types

| Layer | Commerce grants | INV-OPS | SC-PAY |
|-------|-----------------|---------|--------|
| Code | PASS | PASS | PASS (frozen) |
| API disposable | BLOCKED (Docker) | BLOCKED (Docker) | PASS (historical) |
| Browser local mock | N/A | FAIL (harness) | Mock specs exist |
| Hosted | **PASS** (owner + `/health/grant-routing`) | Owner UAT pending | Inspection only |

**Evidence register:** `BOMI-PILOT-CLOSURE-EVIDENCE-REGISTER-001.md`