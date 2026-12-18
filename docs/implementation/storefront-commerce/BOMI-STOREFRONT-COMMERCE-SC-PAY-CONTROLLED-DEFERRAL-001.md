# SC-PAY — Controlled deferral (provider activation)

**Date:** 18 December 2026  
**Owner decision:** Intentional **controlled deferral** — provider test credentials not currently available.  
**Status label:** **`SC-PAY STATUS: CONTROLLED DEFERRAL — PROVIDER ACTIVATION AWAITING CREDENTIALS`**

This is **not** an implementation failure. Completed milestones remain **COMPLETE** / **PASS**; nothing below downgrades W2 or Gate D.

---

## 1. Milestone distinctions

| Layer | Status |
|-------|--------|
| Payment architecture & INT-01 **implementation** (code, migrations as files, disposable suites) | **Completed / accepted** at documented SHAs — see owner sign-off pack and INT-01 completion report |
| **Local** WP1–WP4 / INT-01 application acceptance | **Accepted** — does not imply hosted provider activity |
| **R3-H / R4-H** hosted DB security remediation | **COMPLETE** |
| **W1 / W2** dedicated webhook DB ingress | **COMPLETE** |
| **Gate D** formal staging verification | **PASS** (`2026-12-18T14:31:06Z`; evidence SHA-256 `d8966979…8c7b9d`) |
| **Provider activation** (Paystack / Moniepoint) | **DEFERRED** — awaiting credentials |
| **Paystack sandbox E2E** (W3) | **DEFERRED** — awaiting test credentials **and** separate execution authorization |
| **Moniepoint** authenticated webhooks | **DEFERRED** — awaiting credentials **and** authoritative signature documentation (OD-MONIE-01) |
| **Production payment processing** | **NOT AUTHORIZED** |
| **WP7** sandbox programme | **Paused** — not resumed by this deferral |

**Residual (unchanged):** INT01R COD/consent HTTP **3** cases — SC-ORD track; unrelated to provider deferral.

**Git evidence (governance):** W2 `7529f74`; post-W2 reconciliation `dbfdeab`; Gate D `acfc519` on `origin/main`.

---

## 2. Implementation freeze (until owner reopens SC-PAY)

| Allowed | Not allowed |
|---------|-------------|
| Documentation corrections; narrowly necessary security fixes with written necessity | Speculative payment features; cosmetic refactors of working payment infrastructure |
| Read-only verification; local/disposable tests already in repo | Payment migration or hosted DB DDL/DML; role/grant/password changes |
| | Render payment env changes; outbound enablement; mock webhook acceptance mode |
| | Provider webhook registration or API calls; sandbox/live transactions |
| | WP7 execution without separate authorization |

---

## 3. Resumption checklist (do not repeat completed gates)

| Step | Action | Already done (skip) |
|------|--------|---------------------|
| 1 | Obtain **Paystack test** API keys + `whsec_` signing secret | — |
| 2 | Install secrets on Render (**Gate G**); verify keys present (names only in reports) | W2 pattern for `DATABASE_URL_PAYMENT_WEBHOOK` only — **do not** reuse for app pool |
| 3 | Confirm Paystack sandbox authorization (proposal 001 / INT-02 Gate H) | R4-H DB; INT-01 connections schema |
| 4 | Register staging webhook URLs (`/api/v1/commerce/webhooks/payments/paystack`) | W1 login; W2 pool; mock route fail-closed HTTP |
| 5 | Owner authorizes **bounded sandbox** execution (no live money) | Gate D **PASS** |
| 6 | Run **W3** E2E: signed webhook → intent/state; hosted verification scripts | Disposable adversarial baseline at R4-H |
| 7 | **Moniepoint:** obtain credentials + official signature contract; implement OD-MONIE-01 | Fail-closed Moniepoint path in code |
| 8 | **Production readiness:** separate owner gates; outbound live keys; reconciliation spot-checks; no production declaration from staging alone | — |

**Reference:** [Gate D / W3 readiness package 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-GATE-D-W3-READINESS-PACKAGE-001.md).

---

## 4. Canonical cross-links

- [Hosted activation owner decision record 002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-HOSTED-ACTIVATION-OWNER-DECISION-RECORD-002.md)  
- [R3/R4 execution evidence](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md)  
- `docs/implementation/deferred-scope-register.md` — SC-PAY addendum  
- `docs/implementation/BOMI-MIGRATION-REGISTER-001.md`