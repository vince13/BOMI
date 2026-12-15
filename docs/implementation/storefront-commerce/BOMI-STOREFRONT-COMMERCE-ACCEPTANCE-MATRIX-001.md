# BOMI Storefront Commerce — acceptance and release matrix (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD/SC-INT-PRE-01 **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; owner-approved geography imported to hosted staging; complete hosted public customer journey **not verified**
**Date:** 14 December 2026; SC-ORD acceptance recorded 15 December 2026
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment and staging infrastructure completion separately authorised on 14–15 December 2026; production launch not performed
**Owner acceptance:** SC-FND accepted 14 December 2026 as a local foundation; SC-REG, SC-CAT and SC-DEL accepted as local implementations after bounded acceptance review; SC-ORD accepted 15 December 2026 as a local implementation. Hosted acceptance/operation is not implied by local acceptance; see `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-ORD-IMPLEMENTATION-001.md` and `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`.

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. SC-REG, SC-CAT and SC-DEL passed the bounded acceptance review and are owner-accepted as local implementations; see `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`. Hosted staging deployment was separately authorised after acceptance; live commerce, payments, notifications and D Sams changes remain gated.
>
> **SC-INT-PRE-01 acceptance addendum (15 December 2026):** Owner accepted SC-INT-PRE-01 local implementation, migration 0035 security design/implementation, disposable PostgreSQL migration verification, local regression testing, product-media quarantine/approval, delivery/collection availability enforcement, and public-media remediation/orphan-inventory tooling as local implementation only. See `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`. Hosted staging migration 0035/verification is separately authorised and does not expand local acceptance into hosted readiness.
>
> **SC-ORD and geography addendum (15 December 2026):** **SC-ORD** is **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; its operator workspace, lifecycle controls, assignment, customer-safe tracking, concurrency/idempotency hardening and migration `0033` are accepted locally and its hosted staging migration/operator endpoints are verified. Owner-approved Nigerian geography sources were imported to hosted staging (`0034`/`030`): 37 states, 774 LGAs and 7,449 Ebonyi communities, with provenance/licence metadata in `geo_sources`; 272 duplicate-name records and the still-missing owner Ebonyi area/neighbourhood dataset are reported exceptions. The complete hosted signed public customer journey is **not verified** and remains blocked on unavailable owner Render/Vercel/R2 configuration; no production commerce, payments, notifications or real orders.

## 1. Evidence levels

A package is **not complete** merely because code exists, a local test passes, or a build succeeds.

| Level                            | Meaning                         | Evidence                                                     |
| -------------------------------- | ------------------------------- | ------------------------------------------------------------ |
| **L0 — Design**                  | Contract/scope reviewed         | Approved design/contract record                              |
| **L1 — Local implementation**    | Code and local tests exist      | Typecheck, lint, unit/integration tests, disposable DB       |
| **L2 — Contract/integration**    | Real API/DB contracts exercised | API contract tests, disposable PostgreSQL, isolation matrix  |
| **L3 — Staging**                 | Synthetic-data environment      | Staging API/web/DB, E2E, security checks, no production data |
| **L4 — Production verification** | Approved production deployment  | Production smoke, monitoring, rollback evidence              |
| **L5 — Owner acceptance**        | Owner accepts scope/evidence    | Signed/recorded acceptance entry                             |

A package may be L1 but not L2/L3. A workstream is not complete until its required L3/L4/L5 gates are met. Foundational engineering uses **synthetic tenants and storefront fixtures**; a real second business is not required for foundational acceptance and is deferred to a production/commercial gate.

## 2. Workstream gates

| Gate label | Name                                         | Purpose                                             | Status / cannot pass without                                               |
| ---------- | -------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------- |
| **WG-0**   | Workstream registration and Phase 1 approval | Register Workstream G; approve Phase 1 design scope | **COMPLETE 14 Dec 2026** — governance/design; local implementation follows |
| **WG-1**   | Contract lock                                | Approve data/API/security contracts                 | Phase 1 design review                                                      |
| **WG-2**   | Staging readiness                            | Synthetic-data environment ready                    | Workstream A/B prerequisites                                               |
| **WG-3**   | D Sams integration                           | D Sams reads/orders on staging                      | Catalogue/delivery/customer/order packages                                 |
| **WG-4**   | Payment verification                         | Provider sandbox/webhook/reconciliation             | SC-PAY + provider decisions                                                |
| **WG-5**   | Production readiness                         | Real D Sams storefront go-live                      | L4 + owner acceptance + legal/content/payment readiness                    |

**WG-0–WG-5 are proposed planning labels**, not existing programme gate identifiers. Phase 1 implementation was authorised on 14 December 2026 and completed locally; hosted application remains separately authorised.

## 3. Cross-package acceptance criteria

### 3.1 Tenant and storefront isolation

| Criterion                                                               | Evidence                      | Level |
| ----------------------------------------------------------------------- | ----------------------------- | ----- |
| Storefront A cannot read storefront B catalogue/orders/customers        | Cross-storefront API/DB tests | L2/L3 |
| Tenant A cannot read Tenant B commerce data                             | RLS/isolation matrix          | L2/L3 |
| Client-supplied tenant/storefront id cannot override credential context | Request-runner tests          | L2    |
| Storefront service credential cannot act as operator                    | Privilege/route tests         | L2    |
| No service-role runtime use                                             | Code/config review + tests    | L2/L3 |

### 3.2 Service credential security

| Criterion                                  | Evidence         | Level |
| ------------------------------------------ | ---------------- | ----- |
| Credentials hashed at rest                 | Schema review    | L0/L2 |
| Rotation and revocation work               | Rotation test    | L2/L3 |
| Signature/timestamp/replay protection      | Security tests   | L2    |
| No secret in browser bundle/logs           | Bundle/log scan  | L2/L4 |
| Storefront credential ownership documented | Owner/ops record | L0/L5 |

### 3.3 Permission enforcement

| Criterion                                                 | Evidence            | Level |
| --------------------------------------------------------- | ------------------- | ----- |
| Catalogue/media/price/publish permissions enforced in API | API denial tests    | L2    |
| RLS enforces the same scope                               | DB policy tests     | L2    |
| No self-grant/self-escalation                             | Grant tests         | L2    |
| Existing roles/scopes reused                              | Review              | L0/L2 |
| No parallel auth system                                   | Architecture review | L0    |

### 3.4 Customer/operator identity separation

| Criterion                                                              | Evidence         | Level |
| ---------------------------------------------------------------------- | ---------------- | ----- |
| Customer account does not create tenant membership/operator permission | Integration test | L2    |
| Customer cannot access operator endpoints                              | Route tests      | L2    |
| Guest order access requires token                                      | Token test       | L2/L3 |
| Customer cannot access another customer’s profile/orders               | Ownership tests  | L2/L3 |
| Registered account optional                                            | E2E              | L3    |
| Consent version/time/evidence recorded                                 | DB/API test      | L2/L3 |
| Marketing consent optional                                             | E2E              | L3    |

### 3.5 Catalogue and price integrity

| Criterion                                        | Evidence          | Level |
| ------------------------------------------------ | ----------------- | ----- |
| Draft products not public                        | Public API test   | L2    |
| Publish/withdraw revision works                  | API/UI test       | L2/L3 |
| Price/option changes invalidate stale view/quote | Quote test        | L2    |
| Client-supplied price/total ignored              | Tamper tests      | L2/L3 |
| Availability/lead time respected                 | Quote/order tests | L2/L3 |
| Cross-scope admin denied                         | Permission tests  | L2    |
| No D Sams catalogue hardcode                     | Code review       | L0/L2 |

### 3.6 Quote accuracy

| Criterion                                         | Evidence          | Level |
| ------------------------------------------------- | ----------------- | ----- |
| Server calculates lines/subtotal/fees/total       | Quote tests       | L2    |
| Minimum order/free threshold/delivery fee correct | Calculation tests | L2/L3 |
| Quote revision/expiry enforced                    | Quote tests       | L2    |
| Price/fee/slot change shown to customer           | D Sams E2E        | L3    |
| Quote cannot be reused after invalidation         | Order tests       | L2    |

### 3.7 Delivery eligibility and fees

| Criterion                                    | Evidence            | Level |
| -------------------------------------------- | ------------------- | ----- |
| Inactive/out-of-zone area refused            | API test            | L2/L3 |
| Ebonyi coverage configured without code      | Staging config test | L3    |
| Fees/minimums/free thresholds correct        | Calculation tests   | L2/L3 |
| Slot cut-off enforced                        | Time-bound tests    | L2/L3 |
| Capacity not exceeded under concurrency      | Concurrency test    | L2/L3 |
| Branch rules respected                       | API test            | L2    |
| Another state can be added via configuration | Staging test        | L3    |

### 3.8 Idempotent order submission

| Criterion                                       | Evidence         | Level |
| ----------------------------------------------- | ---------------- | ----- |
| Same idempotency key returns same order         | API test         | L2/L3 |
| Duplicate retry after timeout creates one order | E2E/API test     | L3    |
| Quote revision mismatch rejected                | API test         | L2    |
| Concurrent last item/slot does not oversell     | Concurrency test | L2/L3 |
| Order/line/totals stored canonically            | DB/API test      | L2    |

### 3.9 Secure guest order access

| Criterion                                               | Evidence             | Level |
| ------------------------------------------------------- | -------------------- | ----- |
| Reference alone does not return order                   | API test             | L2    |
| Token required and high entropy                         | Security review/test | L2    |
| Token expiry/revocation                                 | API test             | L2    |
| Token not in analytics/logs/shareable URL unnecessarily | Review/test          | L2/L3 |
| Customer-safe response excludes internal notes          | API test             | L2    |

### 3.10 Audit and consent evidence

| Criterion                                             | Evidence      | Level |
| ----------------------------------------------------- | ------------- | ----- |
| Catalogue/publish/order/status/payment events audited | Audit tests   | L2/L3 |
| Consent policy version/time/evidence stored           | DB test       | L2    |
| Guest privacy notice version stored                   | Order test    | L2    |
| Marketing consent separate                            | E2E           | L3    |
| Audit immutable/tenant-scoped                         | RLS/isolation | L2    |

### 3.11 API contract consistency

| Criterion                            | Evidence             | Level |
| ------------------------------------ | -------------------- | ----- |
| OpenAPI/Zod/DTO parity               | Contract tests       | L2    |
| Error codes stable                   | Contract tests       | L2    |
| Versioned route family               | Review               | L0    |
| No internal table exposure           | DTO review           | L0/L2 |
| Custom frontend can consume contract | D Sams adapter tests | L3    |

### 3.12 BOMI operational integration

| Criterion                                                   | Evidence         | Level    |
| ----------------------------------------------------------- | ---------------- | -------- |
| Accepted storefront order appears in BOMI queue             | Integration test | L2/L3    |
| F&B/kitchen projection explicit and linked                  | DB/API test      | L2/L3    |
| F&B service order is not silently treated as customer order | Review/test      | L0/L2    |
| Status actions update customer-safe timeline                | E2E              | L3       |
| Existing BOMI operational regressions pass                  | Regression suite | L2/L3/L4 |

### 3.13 Payment webhook and reconciliation (SC-PAY)

| Criterion                                  | Evidence         | Level    |
| ------------------------------------------ | ---------------- | -------- |
| Server-side verification before fulfilment | Sandbox test     | L2/L3    |
| Webhook signature valid/invalid            | Security test    | L2/L3    |
| Duplicate/replay handled                   | Webhook test     | L2/L3    |
| Partial/over/under payment handled         | Provider sandbox | L3       |
| Settlement/reconciliation matches          | Recon test       | L3       |
| Refund constraints documented/tested       | Provider sandbox | L3       |
| No payment secret in storefront            | Bundle scan      | L2/L3/L4 |

### 3.14 End-to-end storefront verification

| Criterion                                | Evidence            | Level |
| ---------------------------------------- | ------------------- | ----- |
| D Sams existing UI preserved             | Visual/E2E          | L3    |
| Browse → cart → location → quote → order | Playwright          | L3    |
| Guest tracking                           | Playwright          | L3    |
| Optional account/history                 | Playwright          | L3    |
| Mobile 375/768/1440                      | Playwright          | L3    |
| Poor-network retry/no duplicate          | Playwright          | L3    |
| Payment sandbox (when in scope)          | Playwright/provider | L3    |
| No real customer data in staging         | Data review         | L3    |

### 3.15 Regression of existing BOMI modules

| Criterion                                 | Evidence                 | Level |
| ----------------------------------------- | ------------------------ | ----- |
| Existing Jest/typecheck/build pass        | CI/local                 | L1    |
| Tenant isolation                          | Disposable/hosted matrix | L2/L3 |
| F&B/finance/inventory/workflow unaffected | Regression suite         | L2/L3 |
| No accepted package reopened              | Register review          | L0/L5 |
| R9/RES/authority_limits unchanged         | Register review          | L0/L5 |

## 4. Package completion rules

| Package                     | Minimum before owner acceptance                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC-FND Foundation (Phase 1) | **L1 local/disposable**; implemented locally and verified on a disposable PostgreSQL container. L2+ hosted/staging/production requires separate authorisation |
| SC-REG Registry/auth        | L2 local/disposable + security review; L3 staging before production                                                                                           |
| SC-CAT Catalogue            | L2 + L3 D Sams read integration                                                                                                                               |
| SC-DEL Delivery             | L2 + L3 Ebonyi config/quote                                                                                                                                   |
| SC-CUS Customer             | L2 + L3 guest/optional account/consent                                                                                                                        |
| SC-ORD Orders/ops           | **L1/L2 + L5 local owner acceptance** (operator order workspace, lifecycle/assignment, concurrency/tracking tests, migration `0033`; hosted operator endpoints verified). **L3 complete hosted guest order/public journey not yet verified** (owner Render/Vercel/R2 configuration unavailable). D Sams integration remains separately gated. |
| SC-PAY Payments             | L2 + provider sandbox + L3 reconciliation; L4 only after owner go-live                                                                                        |
| SC-NOT Notifications        | L2 + L3 provider/template/retry                                                                                                                               |
| SC-INT Storefront models    | L3 D Sams + synthetic multi-storefront + L4 release evidence; real second business later                                                                      |

## 5. Release gates

### Local gate

- Typecheck, lint, unit/integration tests.
- Disposable PostgreSQL for schema/RLS.
- No hosted/production mutation.

### Staging gate

- Synthetic data only.
- Staging API/web/DB.
- D Sams staging or preview storefront.
- E2E, isolation, security, rollback.
- No real customer PII.

### Production gate

- Owner approval.
- Content/legal/payment/delivery readiness.
- Monitoring/backup/rollback.
- Production smoke.
- No unresolved critical security issue.

### Owner acceptance

- Owner accepts scope and evidence.
- Registers are reconciled.
- Residuals/deferred items remain visible.
- No package is marked accepted because code/tests exist.

## 6. What cannot be claimed

- “Live storefront” because a staging order worked.
- “Payment complete” before provider sandbox, webhook, refund and reconciliation evidence.
- “Multi-business ready” before synthetic multi-storefront tests; a real second business is a later production/commercial gate.
- “Secure” before cross-tenant/customer/service-credential tests.
- “Complete” before owner acceptance and register reconciliation.
