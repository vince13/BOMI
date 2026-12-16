# BOMI Storefront Commerce — risks, conflicts and gaps (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD LOCAL IMPLEMENTATIONS ACCEPTED; SC-INT-PRE-01 **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE (FINAL DEPLOYED COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`)**; hosted staging migrations/verification 14–15 December 2026; separate defect **`SC-DEF-001`** **OPEN**; SC-NOT proposal submitted for owner review (not implemented); production launch/payments/notifications/real customer commerce not performed
**Date:** 14 December 2026; updated 16 December 2026 with SC-INT-PRE-01 staging acceptance reconciliation, defect tracking and SC-NOT proposal
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Historical note: hosted migrations, deployment, live commerce, payments and D Sams changes were not performed at that stage; subsequent hosted staging migrations/verification and SC-INT-PRE-01 deployment are recorded below and in the acceptance/evidence records.
>
> **Staging acceptance / defect / SC-NOT proposal addendum (16 December 2026):** SC-INT-PRE-01 owner acceptance is reconciled to the implemented and verified hosted staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06` (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`): migration 0035 applied/security-verified (do not reapply); Render healthy/246 OpenAPI paths (deployment ID not independently retrieved); Vercel `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` READY; hosted media 13/13, delivery 7/7, browser 17/17, security regression 7/7. Retained limitations remain explicit and open: positive collection with active point not hosted-tested; delivery-disabled negative not hosted-tested; hosted timeout/503 injection not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cleanup inactive; broad hosted R2 inventory/legacy remediation not performed; synthetic fixture 1 coverage area/7 active slots, 2 open synthetic quotes and 12 withdrawn synthetic media retained; no hosted order/payment/notification journey; no production readiness/full commerce activation. Separate defect `SC-DEF-001` (missing storefront returns HTTP 200 instead of 404) is open (`BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`); it does not reopen SC-INT-PRE-01 and must be resolved before any production-ready declaration. `SC-GAP-14` remains open: SC-NOT architecture and implementation proposal (`BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`) is submitted for owner review only; no SC-NOT implementation, migration, provider activation, secrets, real messages or provider costs authorised.

## 1. Architectural conflicts and gaps discovered

| Ref       | Finding                                                                   | Evidence                                                                                                          | Impact                                                     | Required resolution                                                                                  |
| --------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| SC-GAP-01 | No public commerce API exists                                             | `apps/server/src/api` has authenticated operational/business-control routes and a public form-token route only    | Cannot serve storefront catalogue/order                    | Phase 1 contract + SC-REG                                                                            |
| SC-GAP-02 | No storefront registry or domain mapping                                  | No storefront table/API                                                                                           | Cannot resolve host to tenant/business                     | Phase 1 + SC-REG                                                                                     |
| SC-GAP-03 | No service-to-service storefront auth                                     | AuthGuard expects Supabase JWT; no storefront credential                                                          | Browser can only use operator auth/proxy; unsafe to expose | SC-REG                                                                                               |
| SC-GAP-04 | F&B product model is not a commerce catalogue                             | `fb_products` has name/inventory link/scope; no slug, description, media, price, category, variants, availability | Cannot render a real storefront                            | Phase 1 + SC-CAT                                                                                     |
| SC-GAP-05 | F&B menus have no price/service period                                    | `fb_menus`, `fb_menu_products`                                                                                    | Cannot drive menu pricing/availability                     | SC-CAT                                                                                               |
| SC-GAP-06 | F&B service order is not a customer order                                 | `fb_service_orders` has description/amount; lines lack prices; no customer/status/token                           | Cannot treat as storefront order                           | Explicit integration contract in SC-ORD                                                              |
| SC-GAP-07 | No customer model                                                         | No retail/restaurant customer table; `hospitality_guests` is display-name only                                    | Cannot retain/contact customers or track guest orders      | Phase 1 + SC-CUS                                                                                     |
| SC-GAP-08 | Customer Auth path is operator-oriented                                   | `openAuthorisedSession` requires active tenant membership; customer Auth path exists but no customer runner       | Customer account could be confused with operator           | SC-CUS                                                                                               |
| SC-GAP-09 | No consent/policy version model                                           | No policy/acceptance tables                                                                                       | Privacy/legal evidence missing                             | Phase 1 + SC-CUS                                                                                     |
| SC-GAP-10 | No Nigerian geography/delivery model                                      | Only physical `locations`; `fb_dispatches` is a note                                                              | Cannot configure Ebonyi coverage/fees/slots                | Phase 1 + SC-DEL                                                                                     |
| SC-GAP-11 | No rate limiting                                                          | No throttler/limiter in server dependencies/config                                                                | Public API abuse/overselling risk                          | Phase 1 design + package implementation                                                              |
| SC-GAP-12 | Private R2 evidence bucket only                                           | `evidence_objects`/R2 service is private evidence                                                                 | Cannot serve public product images                         | Phase 1 public media decision + SC-CAT                                                               |
| SC-GAP-13 | No payment provider abstraction                                           | `finance_payments` has no provider/ref/event/idempotency                                                          | Monnify would be hardcoded                                 | SC-PAY                                                                                               |
| SC-GAP-14 | No notifications workflow for orders                                      | Auth email only; no order outbox/templates; SC-NOT architecture/implementation proposal submitted 16 Dec 2026 for owner review only (not implemented) | Customers lack status updates                              | SC-NOT (owner decisions pending; no implementation/provider activation authorised)                     |
| SC-DEF-001 | Missing storefront returns HTTP 200 instead of 404 (separate tracked defect; not an SC-INT-PRE-01 acceptance failure) | Hosted browser evidence 15 Dec 2026: missing slug HTTP 200 with not-found UI; root `apps/web/src/app/loading.tsx` streaming boundary; `apps/web/tests/storefront-public-resilience.spec.ts` accepts `[200,404]` | HTTP/SEO/caching correctness; route UX renders correctly; production-readiness blocker | Separate local defect fix under separate authorization: strict 404 missing / 200 existing, not-found UX intact, loading/error/valid rendering not regressed, automated integration/E2E tests, documented correction; no unrelated routing changes; must be resolved before any production-ready declaration. `BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md` |
| SC-GAP-15 | No shared storefront template                                             | BOMI PWA is internal/auth-gated; D Sams is separate                                                               | Cannot onboard non-custom businesses                       | SC-INT                                                                                               |
| SC-GAP-16 | D Sams is a nested untracked Git repo                                     | BOMI `git status` shows `DSams Oven & Table/` with own `.git`                                                     | BOMI cannot version it normally                            | Separate repo/submodule decision                                                                     |
| SC-GAP-17 | D Sams `.env.local` has plaintext-looking credential comments             | Git-ignored local file                                                                                            | Credential exposure risk                                   | Remove/rotate; never copy                                                                            |
| SC-GAP-18 | `inventory_items` has no SKU but operational read search references `sku` | `0008` schema vs `operational-read.controller.ts` search columns                                                  | Latent query/search inconsistency                          | Resolve in owning workstream before catalogue search                                                 |
| SC-GAP-19 | `authority_limits` not enforced                                           | Accepted residual                                                                                                 | Approval limits may not protect commerce actions           | Do not rely on it; separate owner decision                                                           |
| SC-GAP-20 | R9/RES remain open                                                        | Registers/acceptance records                                                                                      | Storefront staging/security claims must not overstate      | Workstream A/B prerequisites                                                                         |
| SC-GAP-21 | No customer signup enabled                                                | Supabase `disable_signup=true` / BOMI posture                                                                     | Optional accounts cannot be enabled without decision       | SC-CUS owner decision                                                                                |
| SC-GAP-22 | No permanent bomi.com domain                                              | Current Vercel/Render hosts                                                                                       | Multi-tenant domain strategy unresolved                    | SC-INT/owner decision                                                                                |
| SC-GAP-23 | Existing workstreams A–F, new G and M6 are active                         | Programme records                                                                                                 | Risk of scope collision                                    | Workstream G registration and boundaries recorded; continue explicit dependency/ownership management |
| SC-GAP-24 | F&B/operations and D Sams are separate delivery contexts                  | D Sams separate repo/app; F&B internal PWA                                                                        | Need explicit integration contract                         | SC-ORD/I                                                                                             |

## 2. Risks

| Risk                                                           | Likelihood             | Impact   | Mitigation                                                   |
| -------------------------------------------------------------- | ---------------------- | -------- | ------------------------------------------------------------ |
| Storefront Commerce is folded into M6 and loses reusable scope | Medium                 | High     | Separate workstream proposal                                 |
| Public API accidentally exposes operational tables             | Medium                 | Critical | Dedicated module, safe DTOs, service auth, review            |
| Customer/operator identity confusion                           | Medium                 | Critical | Separate customer runner; no tenant membership               |
| Price/fee/slot tampering                                       | High if client-trusted | High     | Server quote; contract tests                                 |
| Duplicate orders                                               | Medium                 | High     | Idempotency unique key                                       |
| Order enumeration                                              | Medium                 | High     | Guest token; no reference-only lookup                        |
| Cross-tenant leakage                                           | Low if RLS correct     | Critical | RLS/FORCE + isolation tests                                  |
| Monnify constraints surprise (refunds/settlement/fees)         | Medium                 | High     | Provider sandbox/contract validation before commitment       |
| Webhook spoof/replay                                           | Medium                 | High     | HMAC signature + timestamp + event idempotency               |
| D Sams goes live before readiness                              | Medium                 | High     | Explicit demo mode/gate; owner go-live                       |
| Customer PII retention/consent gaps                            | Medium                 | High     | Policy/retention design; legal review                        |
| Public media rights/security                                   | Medium                 | Medium   | Rights metadata; public bucket/CDN                           |
| Delivery capacity overbooking                                  | Medium                 | High     | Server capacity check + transaction                          |
| Storefront credential leakage                                  | Low if server-only     | Critical | Secret only on server; rotation; bundle scans                |
| Existing R9/RES/R2 gaps undermine staging claims               | Medium                 | High     | Workstream A/B prerequisites; no overclaim                   |
| Workstream fragmentation                                       | Medium                 | Medium   | Consolidated acceptance/gates; no unnecessary package splits |

## 3. Assumptions requiring validation

- Monnify is the right online product for D Sams; Moniepoint POS is separate.
- D Sams legal entity can be onboarded and owns the merchant/settlement account.
- Published Monnify fees/refund constraints apply to D Sams.
- Monnify webhook IP/signature behavior works behind Render.
- D Sams owner approves prices, media rights, delivery rules and privacy policy.
- A suitable Nigerian geography source/licence exists for state/LGA seeding.
- Vercel/custom-domain plan supports the desired storefront domains.
- Supabase connection limits support storefront traffic.
- Public media can be hosted separately from private evidence R2.
- Existing BOMI API latency/SLA is acceptable for storefront reads.
- Workstream A/B can provide staging/security prerequisites without reopening accepted packages.

## 4. Items that must not be claimed as resolved

- R9, RES-1–8, `authority_limits`.
- P09 H2–H10, P11 advanced, P10 C4–C12.
- D Sams live commerce.
- Monnify provider approval or account.
- Customer account enablement.
- Public media rights.
- Shared template readiness.
- Multi-business onboarding.
- Production/staging readiness.
- Any accepted BOMI package.

## 5. Conflict-resolution recommendations

1. Do not alter P00–P21 or create P22.
2. Do not assign a workstream letter/STEP/IMPL/migration number in this proposal.
3. If approved, let the owner assign governance placement before package registration.
4. Let existing workstreams own their changes:
   - Workstream A owns security/auth/RLS posture.
   - Workstream B owns staging/R2/observability/queues/backups.
   - Workstream C owns internal PWA/design system.
   - Workstream D owns F&B/industry operations.
   - Workstream F owns D Sams internal pilot/production gates.
5. Storefront Commerce owns only the commerce layer and its public contracts.
6. Resolve `inventory_items.sku` mismatch in the owning workstream before storefront search depends on it.
7. Keep D Sams demo mode until a separate customer-commerce go-live gate passes.
