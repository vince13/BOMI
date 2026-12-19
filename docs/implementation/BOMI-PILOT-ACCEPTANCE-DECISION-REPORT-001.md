# BOMI pilot — final acceptance decision report

**Date:** 19 December 2026  
**Programme status:** **OWNER-ACCEPTED — VERIFIED PILOT SCOPE**  
**Owner record:** `BOMI-PILOT-OWNER-FINAL-ACCEPTANCE-RECORD-001.md`

---

## 1. Executive decision

**Owner accepts final pilot acceptance** for the verified closure programme scope documented in this report and the evidence register. Deferred capabilities are **not** represented as accepted.

| Area | Verdict |
|------|---------|
| Local G1 + builds + Jest | **ACCEPTED** |
| Docker batch 1 | **ACCEPTED** (batch 2 **declined**) |
| Hosted API UAT | **ACCEPTED** (9/9) |
| Hosted browser UAT | **ACCEPTED** (5/5) |
| PILOT-PERM-3333 | **CLOSED — EXPECTED CONFIGURATION** |
| Operator `3333…` | **Tenant-A Commerce operator** (not limited-operator persona) |
| SC-PAY | **Controlled deferral** — no payment activation |
| Render cold start | **Operational limitation** — `/health` warm-up preserved |

---

## 2. Local verification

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
| Browser read-only UAT | **5/5** | `run-hosted-pilot-readonly-browser.mjs`; `frontend-screenshots/hosted-pilot-uat/` |
| Grant routing | `commerce_storefront_write_grantable: true` @ `1727e7f` | Health probe |
| Cross-tenant | Storefront list tenant B → **403** | API UAT + permission probe |

---

## 4. PILOT-PERM-3333

**CLOSED — EXPECTED CONFIGURATION.** No hosted grant changes. Operator `33333333-3333-4333-8333-333333333333` / UA `11111111-1111-4111-8111-111111111111` is the documented staging Commerce operator on tenant A.

**Analysis:** `BOMI-PILOT-PERM-3333-RECONCILIATION-001.md`

---

## 5. Deployment and git

| Item | Status |
|------|--------|
| Render API | Live `1727e7f`; free-tier cold start documented |
| Vercel PWA | murex |
| Remote baseline `f898a3b`–`1727e7f` | **Preserved** |
| Pilot closure docs | Local commits through **`9ed14da`** — **not pushed** without separate approval |

---

## 6. Exclusions (unchanged)

No Docker batch 2, Tier B deletion, SC-PAY activation, hosted mutation, deploy, or scope expansion in this acceptance.

**End of report.**