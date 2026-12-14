# BOMI Storefront Commerce — Phase 1 scope (implemented locally; hosted not applied)

**Status:** PHASE 1 IMPLEMENTED LOCALLY — DISPOSABLE VERIFICATION PASSED; HOSTED APPLICATION/DEPLOYMENT NOT PERFORMED
**Date:** 14 December 2026  
**Approved phase:** Phase 1 — Storefront Commerce Contract and Core Foundation  
**Package label:** SC-FND (planning label only)  
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## 1. Objective

Establish the contracts, boundaries, data model and security model required for a reusable, multi-business storefront commerce capability before any customer-facing live order or payment is implemented.

Phase 1 is a **foundation and contract lock**, not a live storefront release.

## 2. Foundational capabilities to establish

### 2.1 Storefront registry contract

- Storefront identity, tenant/business/branch association.
- Host/domain mapping.
- Status/lifecycle.
- Published configuration revision.
- Branding/business-info references.
- No D Sams hardcode.

### 2.2 Storefront service authentication contract

- Storefront credential model.
- Credential hashing/rotation/revocation.
- HMAC or equivalent request signing.
- Timestamp/replay protection.
- Request context (`storefront_id`, tenant, scope).
- No operator token/service role in storefront path.

### 2.3 Catalogue and pricing data model

- Categories.
- Products/slugs.
- Descriptions.
- Media references.
- Variants/options.
- Prices/option adjustments.
- Availability/lead time.
- Publication/withdrawal.
- Menus/service periods.
- Revision model.

### 2.4 Catalogue permission architecture

- Proposed `commerce.*` permission codes.
- Role templates for catalogue/media/pricing/publisher/storefront administration.
- Exact-scope grant/revoke using existing permissions.
- No self-assignment.
- No parallel access-control system.

### 2.5 Geography and delivery configuration

- Nigeria country/state/LGA/town/community/area model.
- Canonical state/LGA reference + business-managed localities/aliases.
- Service areas.
- Delivery zones/fees/minimums/free thresholds.
- Delivery days/slots/cut-offs/capacity.
- Collection points/branch rules.
- No hardcoded Ebonyi data.

### 2.6 Customer and consent model

- Guest customer record.
- Optional registered customer account.
- Customer/operator identity separation.
- Policy versions.
- Consent/acceptance evidence.
- Guest privacy notice version.
- Separate marketing consent.
- Retention/deletion/anonymisation model.

### 2.7 Quote and order contracts

- Quote request/response.
- Server-authoritative repricing.
- Availability/fee/slot validation.
- Order/line/totals/currency.
- Order status and events.
- Idempotency key.
- Guest access token.
- Customer-safe status projection.
- BOMI operational projection contract.

### 2.8 Public commerce API

- Versioned route family.
- Safe DTOs.
- Error taxonomy.
- Idempotency headers.
- Storefront signature headers.
- Pagination/cache/revision semantics.
- No internal table exposure.

### 2.9 Rate limiting and abuse protection

- Storefront/IP/route limits.
- Order/enquiry velocity.
- Bot challenge option.
- Body-size/schema limits.
- Alerting/monitoring hooks.
- No Redis dependency assumed; evaluate edge/Postgres options.

### 2.10 Public media architecture

- Public product-media bucket/prefix/CDN or approved alternative.
- Private evidence R2 remains separate.
- Media metadata/rights.
- Storefront image URL/caching contract.

### 2.11 Audit and security model

- Audit events for catalogue/publish/order/status/payment/consent.
- RLS/FORCE RLS for commerce tables.
- Cross-tenant/cross-storefront threat model.
- Customer/operator isolation.
- Credential/service-auth threat model.

## 3. Explicitly deferred from Phase 1

These are **not** part of the first package:

- Live catalogue admin UI implementation.
- Live D Sams catalogue integration.
- Live delivery configuration UI.
- Customer registration UI.
- Guest checkout/order submission.
- BOMI order operations UI.
- Payment provider adapter/Monnify integration.
- Notifications.
- Shared storefront template.
- Production migrations or hosted deployment.
- External provider accounts.
- Compulsory customer accounts.
- Third-party dispatch.
- AI/offline commerce.

Phase 1 may define contracts for these, but must not implement them.

## 4. Deliverables

1. Commerce data model and entity relationship description.
2. Public commerce API contract and error taxonomy.
3. Storefront service-auth design.
4. Commerce permission/role-template proposal.
5. Geography/delivery model.
6. Customer/guest/consent model.
7. Quote/order/idempotency/guest-token model.
8. Public media decision record.
9. Rate-limit/abuse design.
10. Threat model and isolation test matrix.
11. Proposed migration set and rollback plan (not created/applied).
12. SC-REG–SC-INT dependency and acceptance map.
13. Owner decision register for Phase 1.
14. Architecture decision records where required (e.g., service auth, customer identity, media).

## 5. API/database/security implications

- New commerce tables in the same PostgreSQL database and tenant model.
- New exact-scope commerce permissions in the existing permission catalogue and grant architecture.
- New storefront service-auth path, distinct from operator JWT and Supabase service role.
- New customer session/request path, distinct from operator membership.
- New public commerce controller/module, not an exposure of `operational-read` or `business-control`.
- RLS/FORCE RLS on all new tables.
- Public media separate from private evidence.
- No live hosted SQL in Phase 1.

## 6. Design validation requirements

The original Phase 1 review was design-only. Phase 1 engineering was subsequently authorised and verified on disposable infrastructure. The tables below record the original review requirements; executable evidence is in `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`.

| Area         | Required evidence                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Contract     | DTO fixtures/error taxonomy/API versioning review                                                                            |
| Schema       | Logical/ER model and proposed migration design review; no disposable proof unless separately authorised                      |
| Tenancy      | Cross-tenant/cross-storefront scenario matrix and RLS design review                                                          |
| Service auth | Valid/invalid/expired/replayed credential design review                                                                      |
| Permissions  | API + RLS allow/deny matrix; no self-grant design                                                                            |
| Price        | Client price/fee/slot tamper scenario review                                                                                 |
| Customer     | Guest/operator identity separation and consent design review                                                                 |
| Geography    | Nigeria/Ebonyi configurability and no-hardcode review                                                                        |
| Delivery     | Coverage/fee/minimum/capacity calculation design review                                                                      |
| Order        | Quote revision, idempotency and guest-token design review                                                                    |
| Audit        | Required events/retention design                                                                                             |
| Media        | Public/private separation and rights metadata design                                                                         |
| Regression   | Original design phase made no code changes; the local implementation records regression results in the implementation record |

## 7. Acceptance criteria

Phase 1 is complete only when:

1. The owner has approved the workstream and Phase 1 scope.
2. The data model and public API contract are reviewed.
3. Storefront/operator/customer identity separation is explicit and testable.
4. Commerce permissions use existing authority architecture.
5. Geography/delivery and consent models are explicit.
6. Quote/order/idempotency/guest-token contracts are explicit.
7. Public media and rate-limit decisions are recorded.
8. The threat model and isolation matrix are accepted.
9. No SC-* package has an unresolved contract blocker.
10. Local code/migrations are implemented and disposable-verified; no hosted change or live commerce is claimed.

## 8. Exclusions

- No live customer orders.
- No payments or provider account.
- No notifications.
- No shared template rollout.
- No production D Sams change.
- No P22/STEP/IMPL number is assigned by this document; Workstream G is the registered workstream identifier. Local migration files 0030/004/027 were prepared during implementation.

## 9. Phase 1 approval and next gate

Phase 1 and Workstream G registration were approved by the owner on 14 December 2026. The approval covers design/contract work only.

Before Phase 1 **implementation** begins, the owner must separately authorise:

- engineering work and repository changes;
- the proposed migration design and any disposable schema proof;
- access to the required owner decisions (business identity, currency, media, privacy, geography/delivery policy at implementation level).

No technical detail is requested as a separate approval; routine Phase 1 decisions are covered by the approved scope. Implementation remains a separate authorisation.
