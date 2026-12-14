# BOMI Storefront Commerce — workstream charter (registered)

**Status:** PHASE 1 IMPLEMENTED LOCALLY — DISPOSABLE VERIFICATION PASSED; HOSTED APPLICATION/DEPLOYMENT NOT PERFORMED
**Date:** 14 December 2026  
**Workstream:** G — Storefront Commerce  
**Programme identifier:** Workstream G  
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## 1. Purpose

Build reusable, multi-business commerce infrastructure that allows businesses managed through BOMI to operate customer-facing storefronts while BOMI remains the authoritative business-management and operational platform.

The capability must support:

- a shared, configurable BOMI storefront template;
- independent custom storefronts, beginning with the existing D Sams Oven & Table frontend;
- the same tenant, catalogue, customer, order, delivery, payment and audit contracts behind both models.

## 2. Distinction between commerce and internal operations

| Area         | Storefront Commerce                                           | BOMI internal operations                                            |
| ------------ | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| Primary user | Customer                                                      | Owner, manager, staff                                               |
| Surface      | Public or customer-authenticated storefront                   | Authenticated BOMI management workspace                             |
| Data         | Published catalogue, customer order, payment, delivery choice | Products, stock, production, finance, workforce, workflow, evidence |
| Authority    | Customer-facing contract and quote/order lifecycle            | Canonical business records and operational execution                |
| Identity     | Guest customer or optional customer account                   | BOMI operator membership/workforce identity                         |
| Security     | Public/service-to-service boundary, customer tokens           | Operator JWT, tenant membership, RLS and exact-scope permissions    |

Commerce is not a second management system. It is a customer-facing layer over BOMI’s authoritative records.

## 3. Workstream outcomes

1. A business can be associated with a storefront and domain without hardcoding its name in reusable code.
2. A storefront can read approved catalogue, price, media and availability data from BOMI.
3. A customer can browse, quote and order as a guest, with optional account creation.
4. Delivery and collection options are configured for Nigerian locations, beginning with Ebonyi State, without frontend hardcoding.
5. Product, price, media, publication and delivery authority is granted through BOMI’s existing permission/role/scope architecture.
6. Orders are canonical BOMI records with idempotency, secure guest tracking and an operational status lifecycle.
7. Payment providers are abstracted; Monnify/Moniepoint can be evaluated without coupling the commerce core to one provider.
8. D Sams remains a separate frontend and first demonstration integration, not the reusable module.
9. A shared storefront template can be offered later using the same contracts.
10. Existing BOMI tenant isolation, RLS, audit, permissions and authority controls remain intact.

## 4. Principles

1. **BOMI is authoritative.** Catalogue, prices, availability, customers, orders, payments and status are not owned by the storefront.
2. **One commerce core, multiple frontends.** Shared template and custom frontends use the same versioned contracts.
3. **Customer identity is separate from operator identity.** No customer receives tenant membership or staff permissions.
4. **No secret in the browser.** Storefront credentials stay server-side; no Supabase service role, database credential or operator token reaches a customer.
5. **Server-authoritative price and fulfilment.** Browser-supplied totals are never trusted.
6. **Idempotent and auditable.** Order submission and payment events are replay-safe and auditable.
7. **Configuration over hardcoding.** No D Sams names, Ebonyi locations, fees, schedules or capacity in reusable code.
8. **Reuse the core.** Do not duplicate tenancy, permissions, audit, finance, inventory, workflow or F&B operations.
9. **Demonstration honesty.** D Sams stays a demo until live commerce is implemented, verified and separately approved.
10. **Progressive delivery.** Foundation contracts precede catalogue, delivery, customers, orders, payments and the shared template.

## 5. Relationship to existing BOMI workstreams

| Existing workstream/milestone                              | Relationship                                                                                                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Workstream A — Platform integrity and security**         | Storefront Commerce depends on verified tenant isolation, RLS, auth and residual posture. It does not close R9 or RES items.                                                                     |
| **Workstream B — Infrastructure and operational services** | Storefront Commerce depends on staging, public media, observability, queue/notification infrastructure and backup/recovery where relevant. It must not duplicate B.                              |
| **Workstream C — Core management operations**              | Storefront Commerce reuses the BOMI design system, permission UI patterns and operational shells. It does not replace the internal PWA.                                                          |
| **Workstream D — Industry operations**                     | Storefront Commerce consumes F&B products/kitchen/service and other module records. It does not absorb F&B operational depth or turn F&B service orders into customer orders without a contract. |
| **Workstream E — Intelligence/offline/integration**        | Storefront Commerce may consume integration patterns later; it is not an AI or offline workstream.                                                                                               |
| **Workstream F — Pilot and production readiness**          | D Sams storefront go-live is a separate customer-commerce gate, not the existing internal `GATE-DSAMS` pilot gate. Both must be satisfied before real D Sams orders.                             |
| **Milestone 6 — MVP user-ready release**                   | Storefront Commerce is not an M6 extension. M6 remains internal D Sams operational readiness.                                                                                                    |
| **P00–P21 baseline**                                       | Storefront Commerce must align with P04 Universal Core, P11 F&B, P18 API/integration, P20 delivery order and P21 quality framework. No P22.                                                      |
| **STEP-01–16 roadmap**                                     | Storefront Commerce is registered outside STEP-01–16 and is not assigned a STEP. It does not alter the roadmap.                                                                                  |

## 6. Governance posture

- Workstream name: **Storefront Commerce**.
- Workstream identifier: **G**.
- Programme/STEP/IMPL identifiers: **no STEP/IMPL number**; Workstream G only. Local migration files 0030/004/027 are prepared; none hosted.
- Status: **registered 14 December 2026**.
- Owner direction: **separate workstream registered as Workstream G**; Phase 1 design approved.
- First package: **Phase 1 — Storefront Commerce Contract and Core Foundation** (implemented locally; disposable-verified; hosted not applied).
- Phase 1 implementation was authorised on 14 December 2026 and completed locally; hosted application/deployment requires separate authorisation.
- Existing P00–P21 and Workstreams A–F remain unchanged; Workstream G is added separately.

## 7. What success looks like

A business other than D Sams can be configured with a storefront, published catalogue, delivery rules and payment configuration without writing a new backend or duplicating BOMI’s core. D Sams remains a separate, preserved customer experience consuming the same contracts.

## 8. What this charter does not authorise

- The original charter did not authorise implementation, migrations, SQL, hosted changes, external accounts or deployment. The subsequent local implementation is recorded separately; hosted changes and deployment were not performed.
- No formal workstream registration.
- No acceptance of Monnify or any payment provider.
- No change to D Sams from demonstration to live commerce.
- No change to existing workstreams, milestones, implementation numbers or P00–P21.
