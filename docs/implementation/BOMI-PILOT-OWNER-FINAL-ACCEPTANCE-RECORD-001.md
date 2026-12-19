# BOMI Pilot Closure Programme — owner final acceptance record

**Recorded:** 19 December 2026  
**Authority:** Owner acceptance of consolidated pilot evidence  
**Documentation commits (local, not pushed):** `f5ca482`, **`9ed14da`**  
**Integration baseline on remote (preserved):** `f898a3b` … `1727e7f`

**Status:** **OWNER-ACCEPTED — VERIFIED PILOT SCOPE**

---

## Accepted capabilities (this programme only)

| Capability | Evidence |
|------------|----------|
| Hosted commerce grant routing @ API | `/health/grant-routing` — `commerce_storefront_write_grantable: true` (`f898a3b`) |
| Hosted read-only API UAT | **9/9** — `hosted-pilot-readonly-uat.mjs` |
| Hosted read-only browser UAT | **5/5** — screenshots `frontend-screenshots/hosted-pilot-uat/` |
| Local core API isolation | **11/11** — post Docker batch 1 |
| Local INV-OPS pilot HTTP | **7/7** |
| Local quality bar | Jest **444**, typecheck, server/web build PASS |
| Local INV-OPS PWA (mock) | **2/2** Playwright (`4b34bca`) |
| Docker batch 1 recovery | 40 Tier A volumes removed; Tier B protected |
| Cross-tenant API denial | Storefront list tenant B → **403** (operator and admin) |
| Operator `3333…` | **Tenant-A Commerce operator** (UA `11111111…`) — **EXPECTED CONFIGURATION**; not a limited-operator persona (`BOMI-PILOT-PERM-3333-RECONCILIATION-001.md`) |

---

## Exclusions (not accepted as part of this pilot close)

| Item | Status |
|------|--------|
| **SC-PAY** provider activation, credentials, webhooks, live payments | **Controlled deferral** — unchanged |
| Docker batch 2 / Tier B volume deletion | **Declined** |
| Hosted grant / role / SQL changes | **None** (preserved) |
| Full public order/payment customer journey go-live | **Not in pilot scope** |
| R9 closure, `authority_limits`, SC-ORD/COD expansions, D Sams production gate | **Unrelated residuals** — remain per existing registers |
| Push / deploy of pilot doc commits | **Awaiting separate authorization** |

---

## Operational limitations (accepted as-is)

| Limitation | Mitigation |
|------------|------------|
| Render **free-tier** idle spin-down → transient **502** | Warm-up: `GET https://bomi-gtxf.onrender.com/health` until **200** JSON before hosted UAT (`BOMI-PILOT-HOSTED-API-502-INVESTIGATION-001.md`) |

---

## Findings closed

| ID | Disposition |
|----|-------------|
| PILOT-PERM-3333 | **CLOSED — EXPECTED CONFIGURATION** |
| DEF-PILOT-INV-E2E-SESSION | **CLOSED** (`4b34bca`) |
| G1 (local Docker ENOSPC) | **Mitigated** (batch 1); local suites green |

---

## Pointer documents

- `BOMI-PILOT-ACCEPTANCE-DECISION-REPORT-001.md`
- `BOMI-PILOT-CLOSURE-EVIDENCE-REGISTER-001.md`
- `BOMI-PILOT-DOCKER-STORAGE-RECOVERY-REPORT-001.md`

**End of record.**