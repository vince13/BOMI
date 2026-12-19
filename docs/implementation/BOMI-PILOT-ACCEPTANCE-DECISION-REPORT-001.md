# BOMI pilot — final acceptance decision report

**Date:** 19 December 2026  
**Programme status:** `CONDITIONAL PARTIAL FREEZE` — technical verification **complete**; **owner final acceptance** recommended

---

## 1. Executive recommendation

**Recommend owner grant final pilot acceptance** for the scoped programme (commerce hosted access, local G1, hosted read-only UAT, Docker batch 1), subject to unchanged **SC-PAY controlled deferral** and awareness of **Render free-tier cold start**.

| Area | Verdict |
|------|---------|
| Local G1 + builds + Jest | **ACCEPTED** |
| Docker batch 1 | **ACCEPTED** (batch 2 **declined**) |
| Hosted API UAT | **ACCEPTED** (9/9) |
| Hosted browser UAT | **ACCEPTED** (5/5) |
| PILOT-PERM-3333 | **CLOSED — expected configuration** (see reconciliation doc) |
| SC-PAY | **Deferred** (unchanged) |
| Render 502 / cold start | **Documented** — probe before UAT |

---

## 2. Local verification (preserved)

| Check | Result | Evidence |
|-------|--------|----------|
| Core API isolation | **11/11** | `BOMI-PILOT-DOCKER-STORAGE-RECOVERY-REPORT-001.md` |
| INV-OPS pilot HTTP | **7/7** | Same |
| Jest | **444** passed | Same |
| Typecheck / server + web build | PASS | Same |
| INV-OPS Playwright (local mock) | **2/2** | `4b34bca` |

---

## 3. Hosted verification

| Layer | Result | Evidence |
|-------|--------|----------|
| API read-only UAT | **9/9** | `hosted-pilot-readonly-uat.mjs` |
| Browser read-only UAT | **5/5** | `hosted-pilot-readonly-browser.mjs`; `frontend-screenshots/hosted-pilot-uat/` |
| Grant routing | `commerce_storefront_write_grantable: true` @ `1727e7f` | Health probe |

---

## 4. PILOT-PERM-3333 disposition

**Outcome:** **EXPECTED CONFIGURATION** — close finding.

Subject `33333333-3333-4333-8333-333333333333` maps to user account `11111111-1111-4111-8111-111111111111`, the **documented staging smoke / SC-NOT operator**, not a “limited operator.” Commerce nav and tenant-A commerce APIs match granted **tenant-root and business-scoped commerce** permissions. Cross-tenant storefront list **403** for both operator and admin.

**Full analysis:** `BOMI-PILOT-PERM-3333-RECONCILIATION-001.md`

---

## 5. Deployment and infrastructure

| Item | Status |
|------|--------|
| Render API | Live `1727e7f`; idle spin-down → transient **502** (`BOMI-PILOT-HOSTED-API-502-INVESTIGATION-001.md`) |
| Vercel PWA | murex |
| Git baseline `f898a3b`–`1727e7f` | Intact on remote |
| Recovery + UAT + reconciliation docs | Local commits (`f5ca482` + follow-up); **not pushed** without approval |

---

## 6. Exclusions (confirmed)

No Docker batch 2, Tier B deletion, SC-PAY activation, hosted grant mutation, deploy, or push in this programme close.

**End of report.**