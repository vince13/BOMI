# BOMI Storefront Commerce — scope and boundaries (registered)

**Status:** PHASE 1 IMPLEMENTED LOCALLY — DISPOSABLE VERIFICATION PASSED; HOSTED APPLICATION/DEPLOYMENT NOT PERFORMED
**Date:** 14 December 2026  
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## 1. In scope

### 1.1 Commerce foundation

- Storefront registry and business/branch association.
- Storefront domain/host mapping.
- Storefront service authentication, credential issuance, rotation, revocation and request context.
- Versioned public commerce API, DTOs and error taxonomy.
- Commerce audit and observability hooks.
- Rate-limiting and abuse-protection design.

### 1.2 Catalogue and publication

- Commerce categories.
- Products and slugs.
- Descriptions and customer-facing media.
- Variants/options and price rules.
- Base prices, option adjustments, taxes/fees where applicable.
- Availability and lead time.
- Publication and withdrawal.
- Menus and service periods.
- Storefront-specific catalogue visibility.

### 1.3 Catalogue authority

- Fine-grained commerce permissions inside BOMI’s existing permission catalogue and grant architecture.
- Role templates for catalogue editor, media editor, pricing manager, publisher, storefront administrator and related roles.
- Explicit grant/revoke through existing authorised access administration.
- No self-assignment.
- No parallel access-control system.

### 1.4 Geography and fulfilment

- Nigeria country/state/LGA/town/community/area hierarchy.
- Business-managed localities and aliases.
- Storefront service areas.
- Delivery zones, fees, minimums, free-delivery thresholds and fee bearer.
- Delivery days, slots, cut-offs and capacity.
- Collection points and branch-specific rules.
- Customer location selection and eligibility checks.

### 1.5 Customers and consent

- Guest customer record.
- Guest order-access token and secure tracking.
- Optional registered customer account.
- Customer profile, saved addresses and order history.
- Policy versions and acceptance evidence.
- Guest privacy notice version.
- Separate optional marketing consent.
- Retention/deletion/anonymisation model.

### 1.6 Quote, order and tracking

- Authoritative server-side quote/reprice.
- Availability and delivery/collection validation.
- Idempotent order submission.
- Canonical order, lines, totals, currency and status.
- Order events and customer-safe status history.
- Guest order lookup.
- Registered customer order history.
- BOMI operational order queue and status actions.
- F&B/kitchen or module-specific operational projection.
- Audit trail.

### 1.7 Payments and reconciliation

- Provider-neutral payment abstraction.
- Monnify/Moniepoint evaluation and adapter.
- Payment intent and hosted checkout.
- Server-side payment verification.
- Webhook signature/duplicate/replay handling.
- Payment status separate from order status.
- Finance/payment/journal linkage.
- Settlement and transaction reconciliation.
- Refunds, subject to provider activation and policy.
- Provider outage/retry behavior.

### 1.8 Notifications

- Email/SMS templates.
- Outbox/retry.
- Order status and delivery/collection updates.
- Customer tracking links.
- Consent/opt-out.

### 1.9 Storefront models

- Shared BOMI storefront template.
- Custom frontend integration contract.
- D Sams storefront integration as the first demonstration.
- Storefront provisioning/onboarding for additional businesses.
- Branding, configuration and domain mapping.
- Independent deployment/release model.

## 2. Out of scope

- Rebuilding the D Sams visual experience.
- Merging D Sams into `apps/web`.
- A second CRM, ERP, stock ledger, finance ledger, workflow engine, evidence store or permission system.
- Compulsory customer accounts.
- Card-data collection by BOMI or D Sams.
- Provider account creation or commercial commitment in this planning phase.
- Physical dispatch/driver integration, unless separately scoped.
- Offline order submission.
- AI-driven pricing or autonomous order decisions.
- POS/terminal integration, except as a future separate Moniepoint POS adapter.
- Reopening accepted IMPL packages, R9, RES-1–8 or `authority_limits`.
- Creating P22 or changing P00–P21/STEP numbering.

## 3. Boundary with existing BOMI capabilities

| Capability                                         | Existing owner                 | Storefront Commerce use                                           | Must not duplicate                    |
| -------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------- | ------------------------------------- |
| Tenant/legal entity/business/brand/branch/location | Universal Core                 | Bind storefront to tenant/business/branch                         | Tenant model or membership            |
| Permissions/roles/grants                           | Universal Core                 | Add commerce permission codes and templates using existing grants | Parallel auth/authority               |
| RLS/audit                                          | Universal Core                 | Storefront-scoped policies, audit events                          | Second audit store                    |
| F&B products/recipes/menus/service/production      | Workstream D / P11             | Operational projection from accepted orders                       | Second F&B module or stock ledger     |
| Inventory/availability                             | Universal Core / Workstream D  | Availability checks and optional reservation                      | Second inventory book                 |
| Finance ledger/payments/journals                   | Universal Core                 | Payment settlement/reconciliation posting                         | Second ledger                         |
| Workflow                                           | Universal Core                 | Order acceptance/escalation if approved                           | Second approval engine                |
| Evidence/R2                                        | Workstream B / P08             | Private evidence/audit; public media separately                   | Public use of private evidence bucket |
| Design system                                      | Workstream C / P16             | Shared template styling; custom frontend remains independent      | New design system                     |
| D Sams frontend                                    | Separate repository/deployment | First custom storefront/BFF integration                           | Merge into `apps/web`                 |
| Forms/public tokens                                | Core forms capability          | Precedent only for hashed expiring access                         | Treat forms as order store            |

## 4. Boundary with F&B operational orders

Existing `fb_service_orders` are kitchen/service tickets. They:

- have a manually entered amount;
- have lines with product and quantity but no line price;
- do not include a public customer, delivery address, public reference, guest token or customer-safe status;
- are not automatically customer commerce orders.

Storefront Commerce may create a linked F&B/kitchen projection only through an explicit integration contract. It must not silently treat an F&B service order as a complete customer order or vice versa.

## 5. Boundary with customer identity

- A customer is not a BOMI operator, workforce member or tenant member.
- A customer account uses Supabase Auth only when the customer chooses to register.
- Guest checkout uses a customer/order record and a high-entropy access token, not an operator session.
- Customer access must never grant staff permissions or tenant-wide data.
- Customer records must be tenant-scoped unless an owner-approved cross-business identity model is introduced.

## 6. Boundary with D Sams

### 6.1 Physical location does not determine ownership

`DSams Oven & Table/` is an **independent frontend application** located inside the BOMI repository root for workspace convenience only.

Its physical location does **not** make it:

- a BOMI module;
- a subdirectory or component of `apps/web`;
- part of the BOMI operator PWA;
- a package that should be merged into BOMI's application architecture;
- an implementation of Storefront Commerce itself.

Its independent application identity, build assumptions, dependencies, authentication model and deployment lifecycle are unchanged by its location.

### 6.2 Integration path

```text
Customer
   |
   v
D Sams Frontend
(Independent Next.js application)
   |
   v
D Sams Server-Side Integration Layer / BFF
   |
   v
BOMI Storefront Commerce API
(Workstream G)
   |
   v
BOMI Authoritative Business Data
   |
   +--> Catalogue and pricing
   +--> Availability and delivery configuration
   +--> Customer and consent records
   +--> Quotes and customer orders
   +--> Payment records when implemented
   |
   v
BOMI Internal Operations
(F&B, inventory, finance and other authorised modules)
```

The browser communicates with the D Sams application, **not directly with privileged BOMI services**. The D Sams server-side integration layer calls the BOMI Storefront Commerce API with narrowly scoped storefront credentials.

### 6.3 Credential boundary

The D Sams browser must never receive:

- BOMI operator access tokens;
- Supabase service-role keys;
- database credentials;
- unrestricted internal API credentials;
- storefront service secrets.

### 6.4 BOMI, Storefront Commerce and D Sams remain distinct

- BOMI remains the authoritative internal business-management platform.
- Storefront Commerce is the separate reusable customer-commerce capability within the BOMI programme.
- D Sams is the first demonstration frontend, not the reusable commerce implementation.
- Storefront Commerce must support D Sams, future independent custom frontends, a reusable shared template and multiple independent businesses/storefronts.
- D Sams must consume reusable commerce contracts; the commerce implementation must not be hardcoded around D Sams.

### 6.5 Repository and deployment treatment

- D Sams retains its own application identity and frontend architecture.
- D Sams is not merged into `apps/web`.
- D Sams must not inherit BOMI operator authentication assumptions.
- D Sams and BOMI may have independent build, test, release and deployment lifecycles.
- The current nested directory arrangement is a workspace/repository arrangement, not an architectural integration decision.
- Any future extraction into a separate repository is a separate repository-management decision and must not alter the API-based integration boundary.
- Do not move, delete, rename, merge or restructure the D Sams directory as part of Storefront Commerce governance.

## 7. Boundary with shared template

The shared template:

- is configuration-driven, not D Sams-specific;
- uses the same commerce contracts;
- supports branding/logo/business info/catalogue/pricing/delivery/contact/policies;
- must not require copying the D Sams design;
- must not hardcode any business name, location, fee or schedule.

## 8. Explicit exclusions for the first foundation package

Phase 1 is a contract/schema foundation, not a live storefront:

- no live customer orders;
- no live payments;
- no production dashboard;
- no notification sending;
- no shared template rollout;
- no migration applied to hosted;
- no external provider account.
