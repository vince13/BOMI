# BOMI Storefront Commerce — package breakdown and dependency map (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** — DISPOSABLE VERIFICATION PASSED; HOSTED STAGING DEPLOYMENT SEPARATELY AUTHORISED; OWNER-APPROVED GEOGRAPHY IMPORTED TO STAGING; PRODUCTION LAUNCH NOT PERFORMED
**Date:** 14 December 2026  
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

**Package labels of the form SC-FND, SC-REG, SC-CAT, etc. are planning labels only.** They are not `BOMI-IMPL-*` numbers, STEP numbers, migration numbers or workstream letters. Phase 1 was approved as design/contract only and then implemented locally; no hosted package is registered by a label alone.

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## 1. Package overview

| Package label                                                           | Capability                                                  | Depends on                                                                                                      | Can run in parallel with                         |
| ----------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **SC-FND — Commerce Foundation and Contracts**                          | Schema/contract/security foundation; Phase 1                | Phase 1 approval; owner scope decisions                                                                         | Nothing before contract lock                     |
| **SC-REG — Storefront Registry and Service Authentication**             | Runtime registry, credentials, request context              | SC-FND; Workstream A security baseline                                                                          | SC-CAT/SC-DEL/SC-CUS design after SC-FND         |
| **SC-CAT — Catalogue, Media, Pricing, Publication and Authority**       | Catalogue/admin/pricing/media/publication + permissions     | SC-FND, SC-REG; media decision; inventory/F&B read contracts                                                    | SC-DEL, SC-CUS where no schema conflict          |
| **SC-DEL — Geography, Delivery and Collection Configuration**           | Nigeria geography, service areas, zones, slots, capacity    | SC-FND, SC-REG; owner geography/delivery decisions                                                              | SC-CAT, SC-CUS                                   |
| **SC-CUS — Customer Identity, Consent and Accounts**                    | Guest customer, optional registered account, consent/policy | SC-FND, SC-REG; Auth/customer decision; later order for history                                                 | SC-CAT, SC-DEL                                   |
| **SC-ORD — Quote, Order, Idempotency, Tracking and BOMI Operations**    | Quote/order/status/guest token/ops projection               | SC-FND, SC-REG, SC-CAT, SC-DEL, SC-CUS guest model; F&B integration                                             | SC-NOT design; SC-PAY design after order records |
| **SC-PAY — Payment Provider Abstraction, Monnify and Reconciliation**   | Provider-neutral payment lifecycle                          | SC-ORD; provider contract/account; finance                                                                      | SC-NOT                                           |
| **SC-NOT — Notifications**                                              | Email/SMS, outbox, tracking links                           | SC-ORD; provider; Workstream B queue if used                                                                    | SC-PAY                                           |
| **SC-INT — Shared Storefront Template and Custom Frontend Integration** | Shared template, D Sams BFF, onboarding                     | SC-FND–SC-NOT; D Sams frontend; design system; synthetic multi-storefront fixtures (real second business later) | Final integration only                           |

## 1.1 SC-FND delivery reconciliation (14 December 2026)

SC-FND is implemented locally and disposable-verified. The following foundation is **already delivered** and must not be re-implemented by later packages:

| Area                  | Delivered by SC-FND                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registry/service auth | Storefront tables, domains, capabilities, credential issue/revoke/rotate, hashed + encrypted secrets, HMAC verifier, request runner, nonce replay, rate-limit hooks, audit                |
| Catalogue             | Categories/products/variants, media metadata/approval/linking, price lists/prices, availability, storefront publication, public catalogue projections, catalogue/price/media permissions  |
| Delivery              | Country/state/LGA/locality reference model, zones/areas, fees/minimums/free thresholds, lead time, slots/cut-offs/capacity, collection points, public delivery options, fee/minimum logic |
| Customer/consent      | Guest customer, customer-storefront link, policy versions, privacy requirement, separate marketing consent, consent evidence                                                              |
| Orders                | Quote/order/line/event schema, server re-pricing, delivery/collection charges, idempotency, quote conversion, guest token hashing/tracking, status lifecycle API, operator status update  |
| Public API/security   | `/api/v1/storefront` routes, strict DTOs, error taxonomy, storefront-bound RLS, rate limits, audit, public media access rules, threat tests                                               |

**Remaining work is listed below by owning package.** Later packages consume these contracts; they do not recreate the schema, credential path or public API.

### Parallel SC-CAT / SC-DEL ownership

- **SC-CAT** owns catalogue/price/media/publication administration, import and cache/revision concerns.
- **SC-DEL** owns geography authority/import, zone/coverage/slot/capacity configuration, collection and dispatch concerns.
- Both consume the SC-FND public catalogue/delivery contracts and existing commerce permissions; neither duplicates the other’s schema or fee/minimum logic.
- New migrations are additive and must not redefine SC-FND tables. Public DTO changes are coordinated through the shared contract to avoid incompatible clients.
- D Sams BFF integration remains SC-INT.

## 2. SC-FND — Commerce Foundation and Contracts (Phase 1)

**Planning label:** SC-FND  
**Approved phase:** Phase 1  
**Type:** Contract/schema/security foundation; no live commerce.

### Objective

Lock and implement the reusable commerce data model, API contracts, permission model, customer/consent model, geography/delivery model, quote/order/token model and security boundaries.

### Scope

- Storefront registry schema and business/branch association.
- Service credential model and request-context design.
- Commerce catalogue/category/product/variant/media/price/availability schema.
- Catalogue/pricing/publication permission codes and role-template proposal.
- Nigeria geography and delivery/collection schema.
- Guest customer, optional customer account, consent/policy-version schema.
- Quote/order/order-line/order-event/guest-token/idempotency schema.
- Public commerce API DTO/error/versioning contract.
- Rate-limit, abuse-protection and audit design.
- Public media architecture.
- Threat model and test matrix.
- Executable local migration/functions/policies `0030`/`004`/`027`; disposable fresh and existing-baseline verification; hosted application not performed.

### Dependencies

- Workstream G and Phase 1 design scope approved (14 Dec 2026); Phase 1 engineering was authorised on 14 December 2026 and completed locally.
- Existing tenancy, permissions and RLS are understood and accepted as dependencies.
- Owner decisions on business identity, currency, media, customer privacy and delivery are available at the level needed for schema design.
- No dependency on Monnify implementation.

### Deliverables

1. Reviewed commerce data model.
2. Reviewed public API contract with error taxonomy.
3. Storefront service-auth design.
4. Permission codes/role-template proposal.
5. Geography/delivery configuration model.
6. Customer/guest/consent model.
7. Quote/order/idempotency/guest-token model.
8. Public media decision.
9. Rate-limit/abuse design.
10. Threat model and test matrix.
11. Executable local migration set with rollback/recovery considerations; not hosted.
12. SC-REG–I dependency/acceptance map.

### API/database/security implications

- New commerce tables proposed in the same PostgreSQL database and tenant model.
- New exact-scope commerce permissions proposed in the existing permission/grant architecture.
- New public commerce routes, separate from operator/operational routes.
- New storefront service credential and request runner.
- New customer session/runner separate from operator membership.
- RLS/FORCE RLS required on all commerce tables.
- No service-role runtime path.

### Test and verification requirements

- Schema review against existing tenancy/RLS conventions.
- Contract fixtures and DTO mapping tests.
- Cross-tenant/cross-storefront threat cases.
- Price/quote/fee/slot tamper cases.
- Idempotency and guest-token design review.
- Permission/role matrix review.
- No hosted SQL in Phase 1; local fresh and existing-baseline apply tests are recorded.

### Acceptance criteria

- Data model and API contract reviewed and approved by the owner/technical reviewer.
- Storefront/customer/operator identity separation is explicit.
- Permissions use existing authority architecture.
- Geography/delivery and consent models are explicit.
- No unresolved blocker for SC-REG.
- Local code/migrations are implemented for SC-FND; no hosted change is claimed and no live commerce is authorised.

### Exclusions

- Live catalogue/admin UI.
- Live orders, payments, notifications or template.
- Provider account or integration.
- Production migration.

## 3. SC-REG — Storefront Registry and Service Authentication

> **SC-FND delivered:** registry tables, credential issuance/revocation/rotation, hashed + encrypted secrets, HMAC verifier, request runner, nonce replay prevention, rate-limit hooks and audit. **SC-REG local delivery:** encryption-key versioning/re-encryption, credential lifecycle runbook, cleanup jobs, auth-event monitoring/posture, trusted-proxy resolution and staging procedure. **Remaining SC-REG scope:** hosted execution, proxy CIDR/alert routing, hosted key provisioning and staging evidence, plus finer node-scope resolution if approved. Do not rebuild the verifier, registry schema or SC-REG operational controls.

**Planning label:** B

### Objective

Implement the runtime storefront registry and secure service-to-service authentication used by every storefront call.

### Scope

- Storefront records, host/domain mapping and status.
- Storefront credential issuance, rotation, revocation and hashing.
- HMAC/signature verification and timestamp/replay protection.
- Storefront request runner setting tenant/storefront context under `bomi_app`.
- Public/private route boundary and error mapping.
- Rate-limit hooks.
- Audit for credential/storefront changes.

### Dependencies

- SC-FND contract.
- Workstream A security posture; no unresolved critical RLS bypass.
- Owner confirms credential ownership and rotation model.

### Deliverables

- Registry API/admin or controlled provisioning path.
- Service-auth verifier/runner.
- Credential rotation procedure.
- Cross-tenant/storefront isolation tests.
- Storefront context/audit evidence.

### API/database/security implications

- New storefront/credential tables and RLS.
- No browser credential.
- No operator JWT or Supabase service role in storefront calls.
- Signature verification before SQL.
- Tenant/storefront context transaction-local.

### Test and verification requirements

- Valid/invalid/expired/replayed signature.
- Cross-storefront/tenant refusal.
- Credential rotation/revocation.
- No SQL on unauthenticated request.
- Rate-limit hook behavior.

### Acceptance criteria

- Only a valid active storefront credential can access storefront data.
- A storefront cannot read another storefront/tenant.
- Credential rotation is documented and tested.
- No secret reaches the browser or logs.

### Exclusions

- Catalogue/admin UI, orders, payments.

## 4. SC-CAT — Catalogue, Media, Pricing, Publication and Authority

> **SC-FND delivered:** catalogue schema, variants, media metadata/approval/linking, price lists/prices, availability, storefront publication, public catalogue projections and `commerce.*` catalogue/price/media permissions. **SC-CAT local delivery:** catalogue setup/admin workspace, product/category/quick options, pricing, availability, media library with external/upload abstraction, publication/withdrawal, CSV bulk import, service periods, revision field and storefront appearance integration. **Remaining SC-CAT scope:** dedicated menus beyond categories/service periods, inventory/F&B availability sync contract, role-template UI, media unlink/replace polish and hosted CDN provisioning. Do not recreate the tables or public read contract.

**Planning label:** C

### Objective

Make BOMI the authoritative commerce catalogue and give authorised administrators fine-grained control over products, media, prices, availability, publication and menus.

### Scope

- Categories/products/slugs/descriptions.
- Media upload/replace and public media references.
- Variants/options and price rules.
- Base price, option adjustments, taxes/fees where applicable.
- Availability, lead time and stock rules.
- Publication/withdrawal and revision.
- Menus/service periods.
- Permission codes, role templates and grant/revoke integration.
- Admin CRUD/UI and public catalogue read projections.
- Cache/revalidation by revision.

### Dependencies

- A, B.
- Existing permission/grant architecture.
- Inventory/F&B read contracts for availability.
- Public media decision.
- Owner-approved catalogue/media/pricing authority.

### Deliverables

- Catalogue admin APIs/UI.
- Public catalogue read endpoints.
- Media handling.
- Permission codes/role templates.
- Publication revision and cache invalidation.
- Price/availability tests.
- Audit evidence.

### API/database/security implications

- New commerce catalogue tables and RLS.
- New `commerce.*` permission codes and grant integration.
- Public reads use safe DTOs.
- Admin writes require exact-scope permissions.
- Media public path separate from private evidence R2.

### Test and verification requirements

- Create/edit/media/price/variant/publish.
- Permission denial at API and RLS.
- No self-grant.
- Cross-scope denial.
- Draft invisibility; publish/withdraw.
- Price integrity and revision invalidation.
- Media access and rights metadata.

### Acceptance criteria

- Only authorised administrators can manage/publish.
- Customers see only published approved data.
- Price/publication changes invalidate stale storefront views.
- No hardcoded D Sams catalogue in reusable code.

### Exclusions

- Orders/payments/notifications/shared template.
- POS/pricing engine beyond storefront needs.

## 5. SC-DEL — Geography, Delivery and Collection Configuration

> **SC-FND delivered:** geography reference model, zones/areas, fees/minimums/free thresholds, lead time, slots/cut-offs/capacity, collection points, public delivery options and server fee/minimum logic. **SC-DEL local delivery (owner-accepted):** geography read APIs, source-independent import script/assessment, delivery admin workspace, zones/fees/minimums/free thresholds, slots/capacity, collection points, customer checkout integration and illustrative coverage visual. **Owner-approved geography staging import:** `0034`/`030` provenance metadata + OCHA COD-AB states/LGAs + GRID3 Ebonyi communities (7,449 imported; 272 duplicate-name records withheld; owner Ebonyi area/neighbourhood dataset still required). **Remaining SC-DEL scope:** owner area/neighbourhood dataset/disambiguation, Ebonyi commercial/delivery configuration, hosted public checkout configuration, dispatch foundations, map-provider decision and branch/location authority if approved. Do not recreate the delivery schema or fee calculation.

**Planning label:** D

### Objective

Configure Nigerian service coverage and fulfilment rules dynamically, beginning with Ebonyi State.

### Scope

- Country/state/LGA/town/community/area hierarchy.
- Canonical state/LGA seed plus business-managed localities/aliases.
- Active/inactive service areas.
- Delivery zones/fees/minimums/free thresholds.
- Delivery days/slots/cut-offs/capacity.
- Collection points and branch-specific rules.
- Customer-facing geography/delivery options.
- Quote validation of destination/fee/slot.

### Dependencies

- A, B.
- Owner geography source/licence decision.
- Owner delivery/fee/slot/capacity policy.
- Branch/location configuration.

### Deliverables

- Geography reference/seed strategy.
- Admin configuration APIs/UI.
- Public geography/delivery option endpoints.
- Fee/slot/capacity calculation.
- Coverage and capacity tests.

### API/database/security implications

- New geography/service-area/zone/slot tables and RLS.
- Storefront/branch-scoped configuration.
- Server-authoritative fee/slot logic.
- No frontend hardcode.

### Test and verification requirements

- Ebonyi coverage configured without code.
- Inactive/out-of-zone refusal.
- Fee/minimum/free-threshold calculation.
- Slot cut-off/capacity and concurrent last-slot behavior.
- Branch isolation.

### Acceptance criteria

- Customer sees only valid options for destination.
- Fees and slots match configuration.
- Capacity cannot be bypassed by client tampering.
- Adding another state does not require code changes.

### Exclusions

- Third-party dispatch/driver integration.
- Live order/payment.

## 6. SC-CUS — Customer Identity, Consent and Accounts

> **SC-FND delivered:** guest customer, customer-storefront link, policy versions, privacy requirement, separate marketing consent and consent evidence. **Remaining SC-CUS scope:** registered customer accounts/Auth enablement, account UI, retention/anonymisation jobs, customer order history and account-level consent withdrawal. Do not recreate guest checkout or consent evidence.

**Planning label:** E

### Objective

Support guest checkout and optional registered customer accounts without mixing customer identity with BOMI operator membership.

### Scope

- Guest customer record.
- Guest order-access token.
- Optional Supabase Auth customer registration/login.
- Customer profile and saved addresses.
- Policy versions and acceptance evidence.
- Guest privacy-notice version.
- Separate marketing consent.
- Order history (after SC-ORD).
- Account deletion/anonymisation.
- Guest-order claiming after verified identity, if approved.

### Dependencies

- A, B.
- Customer Auth enablement decision.
- Privacy/legal policy.
- SC-ORD for order history.
- Existing Supabase Auth/JWKS path, but a separate customer request runner.

### Deliverables

- Customer schema and RLS.
- Consent/policy schema and admin publishing.
- Guest/customer request runner.
- Registration/profile/address APIs and D Sams BFF.
- Consent evidence tests.
- Retention/deletion procedure.

### API/database/security implications

- New commerce customer/consent/address tables.
- No operator membership/permission grant.
- Customer session/ownership checks.
- PII minimisation and log redaction.
- Policy acceptance stored once per version.

### Test and verification requirements

- Guest order without account.
- Registration/consent evidence.
- No repeat policy acceptance on login.
- Marketing consent optional.
- Customer cannot access another customer/tenant.
- Deletion/anonymisation respects financial retention.

### Acceptance criteria

- Guest checkout works without account.
- Registered account is optional.
- Customer/operator identity separation is proven.
- Consent version/time/evidence recorded.
- No tenant membership/operator permission created for customers.

### Exclusions

- Compulsory accounts.
- Loyalty/subscriptions/saved payment methods.
- Operator/workforce identity changes.

## 7. SC-ORD — Quote, Order, Idempotency, Tracking and BOMI Operations

> **SC-FND delivered:** quote/order/line/event schema, server re-pricing, delivery/collection charges, idempotency, quote conversion, guest token hashing/tracking, status lifecycle API and operator status update. **SC-ORD local delivery (OWNER-ACCEPTED — LOCAL IMPLEMENTATION, 15 Dec 2026):** operator order workspace/filters/detail/timeline/actions, lifecycle enforcement, transaction/advisory concurrency hardening (idempotency, last-item, last-slot, operator races), safe customer tracking projection, operator assignment and migration `0033` (hosted staging applied; operator endpoints verified). **Remaining SC-ORD scope:** notifications, SLA/cancellation/refund policy with SC-PAY, F&B/kitchen projection contract, dispatch integration and fulfilment automation; complete hosted public journey remains blocked on owner Render/Vercel/R2 access. Do not recreate the order schema or guest-token mechanism.

**Planning label:** F

### Objective

Turn a validated storefront cart into a canonical BOMI order and give customers and operators a safe order lifecycle.

### Scope

- Server-authoritative quote/reprice.
- Availability/fee/slot validation.
- Idempotent order submission.
- Order/order-line/status/event model.
- Guest token and secure lookup.
- Customer-safe status timeline.
- Registered customer order history.
- BOMI order queue and accept/reject/prepare/ready/dispatch/complete actions.
- F&B/kitchen projection through explicit contract.
- Audit and reporting metrics.
- Cancellation/return policy hooks.

### Dependencies

- A, B, C, D, E guest model.
- F&B operational integration contract.
- Owner order/SLA/status/cancellation policy.
- Finance link only when payment/credit policy requires it.

### Deliverables

- Quote/order APIs.
- D Sams BFF order flow.
- Order operations UI/API.
- Guest tracking.
- F&B projection.
- Audit/status tests.

### API/database/security implications

- New commerce order/line/event/token tables and RLS.
- Storefront/customer scoping.
- Idempotency unique key.
- Server-side price/fee/slot calculation.
- Internal/customer-safe event separation.

### Test and verification requirements

- Price/fee/slot tamper.
- Idempotent duplicate/retry.
- Concurrent last item/slot.
- Guest token required.
- Customer/operator separation.
- Operations projection and audit.
- Status visibility.

### Acceptance criteria

- A guest can place a real order without an account.
- Duplicate submission returns one order.
- No client price is trusted.
- Customer tracking is secure.
- BOMI operators can see and progress the order.
- F&B projection is explicit and auditable.

### Exclusions

- Payment provider integration.
- Notifications.
- Third-party dispatch.
- Live D Sams production until verified.

## 8. SC-PAY — Payment Provider Abstraction, Monnify and Reconciliation

> **SC-FND delivered:** provider-neutral order/payment-status fields only. **No payment provider, webhook, reconciliation or refund capability is implemented.** SC-PAY owns the entire payment scope below.

**Planning label:** G

### Objective

Add a provider-neutral payment lifecycle and a Monnify/Moniepoint adapter without coupling the commerce core to one provider.

### Scope

- `PaymentProvider` abstraction.
- Payment intent/checkout.
- Server verification.
- Webhook signature/duplicate/replay handling.
- Payment status vs order status.
- Finance payment/journal linkage.
- Settlement and transaction reconciliation.
- Refunds and refund webhooks.
- Provider outage/retry behavior.
- Monnify merchant/sandbox validation (owner-authorised only).

### Dependencies

- SC-ORD.
- Owner/provider contract, merchant entity, settlement account, fees and refund policy.
- Finance owner approval.
- Workstream B monitoring/secrets/queue if used.
- No account creation in this planning phase.

### Deliverables

- Provider interface and adapter.
- Payment tables/APIs.
- Webhook endpoint.
- Reconciliation report/job.
- Refund flow.
- Sandbox verification pack.

### API/database/security implications

- New payment/refund/settlement/event tables.
- Provider secrets only on BOMI API.
- No card data in BOMI/D Sams.
- Webhook signature and replay protection.
- Payment state separate from order state.

### Test and verification requirements

- Sandbox init/verify.
- Webhook valid/invalid/duplicate/replay.
- Under/over/partial payment.
- Refund constraints.
- Settlement/reconciliation.
- Provider failure does not corrupt order.

### Acceptance criteria

- Payment is verified server-side.
- No fulfilment from redirect alone.
- Duplicate events are idempotent.
- Reconciliation identifies missing/mismatched records.
- Refund policy and provider constraints are documented.
- Provider can be replaced without changing order/catalogue contracts.

### Exclusions

- Provider account creation in planning.
- Card-data collection.
- Other providers beyond interface readiness.
- Live activation without owner approval.

## 9. SC-NOT — Notifications

> **SC-FND delivered:** no notification capability. SC-NOT owns the entire notification scope below.
>
> **Proposal status (16 December 2026):** Revision 002 is the final architecture proposal (`BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`; revision 001 preserved as historical) and is **implementation-ready for the initial mock-only local scope (H1–H4)**, awaiting only explicit owner implementation authorisation; engineering decisions are resolved in revision 002 §16. Initial scope is mock email + mock SMS interface, built-in templates only, local/disposable verification; real sends/provider activation/template editing/test sends/tracking Option B/payment events/hosted changes remain separate gates. No SC-NOT implementation, migration, permission seed, role/function, provider secrets, real messages or provider costs are authorised yet.

**Planning label:** H

### Objective

Notify customers about order/payment/fulfilment events through approved channels without exposing internal notes.

### Scope

- Email/SMS templates.
- Outbox/retry.
- Order received/accepted/preparing/ready/dispatched/completed/cancelled.
- Tracking link.
- Consent/opt-out.
- PII/redaction.
- Delivery provider failure handling.

### Dependencies

- SC-ORD; payment events if included.
- Approved email/SMS provider.
- Workstream B queue/outbox if used.
- Templates/privacy approval.

### Deliverables

- Template set.
- Outbox/handler.
- Opt-out/consent handling.
- Retry/failure evidence.
- Notification audit.

### Test and verification requirements

- Template rendering.
- Retry/terminal failure.
- No internal notes.
- Consent/opt-out.
- PII/log redaction.
- Provider outage.

### Acceptance criteria

- Customer receives only approved status information.
- Opt-out respected.
- Failed notifications are visible/retryable.
- No sensitive internal data in messages.

### Exclusions

- Marketing campaigns.
- WhatsApp/chat integration.
- Third-party dispatch messaging.

## 10. SC-INT — Shared Storefront Template and Custom Frontend Integration

> **SC-FND delivered:** the public commerce API and contracts only. **No shared template, D Sams BFF or frontend integration is implemented.** SC-INT owns the entire integration scope below.

**Planning label:** I

### Objective

Support both a configurable shared BOMI storefront and custom business frontends on the same commerce contracts, beginning with D Sams.

### Scope

- Shared template configuration: branding, logo/images, business info, catalogue, pricing, delivery/collection, contact, policies.
- Host/domain resolution.
- Storefront provisioning/onboarding.
- Custom frontend contract/SDK guidance.
- D Sams BFF adapters using the same API.
- Independent release/version management.
- Monitoring and support.
- Second-business acceptance.

### Dependencies

- SC-FND–SC-NOT.
- D Sams frontend preserved.
- Workstream C design system for shared template.
- Owner decisions on shared-template scope, branding, domains and onboarding.
- Synthetic multi-storefront fixtures for engineering acceptance. A real second business is a later production/commercial acceptance gate, not a prerequisite for foundational engineering.

### Deliverables

- Shared template.
- Provisioning/onboarding flow.
- Custom frontend integration guide.
- D Sams live-read/live-order integration behind a feature flag.
- Domain/rollback runbook.
- Synthetic multi-storefront acceptance evidence; real second-business evidence only for later production/commercial acceptance.

### Test and verification requirements

- D Sams UI preserved.
- No secret in browser bundle.
- Host resolution.
- Template config without code.
- Synthetic second-storefront onboarding; real second business later.
- Independent release/rollback.
- Regression of BOMI management app.

### Acceptance criteria

- Both storefront models use one commerce core.
- D Sams remains visually independent.
- A synthetic second storefront can be configured without code changes.
- A real second business is a later production/commercial acceptance gate, not a foundational engineering prerequisite.
- No D Sams hardcoding in reusable modules.

### Exclusions

- Forcing all businesses into the shared template.
- Merging D Sams into `apps/web`.
- Custom design rebuild.

## 11. Dependency and sequencing map

```mermaid
flowchart TD
  A[SC-FND Foundation & contracts]
  B[SC-REG Registry/service auth]
  C[SC-CAT Catalogue/media/pricing/authority]
  D[SC-DEL Geography/delivery]
  E[SC-CUS Customer identity/consent]
  F[SC-ORD Quote/order/ops]
  G[SC-PAY Payments/Monnify]
  H[SC-NOT Notifications]
  I[SC-INT Shared/custom storefront]

  A --> B
  B --> C
  B --> D
  B --> E
  C --> F
  D --> F
  E --> F
  F --> G
  F --> H
  A --> I
  C --> I
  D --> I
  E --> I
  F --> I
  G --> I
  H --> I
```

### Must be sequential

- A before B–I.
- B before any public storefront data.
- F after C/D/E guest model.
- SC-PAY after SC-ORD order/payment records exist.
- SC-INT after the core and at least one operational storefront (D Sams staging or synthetic).

### May be concurrent after contract lock

- SC-CAT and SC-DEL design/implementation, if migrations are additive and reviewed.
- SC-CUS design and implementation of guest/customer schema, with order history deferred to SC-ORD.
- SC-NOT design while SC-PAY is being built.
- D Sams read adapter after SC-CAT/SC-DEL, without waiting for payments.

## 12. Suggested owner-visible sequence

1. Workstream G registered; Phase 1 implemented locally with disposable verification; hosted application not performed.
2. Phase 1 contract lock.
3. SC-REG registry/service auth.
4. SC-CAT catalogue/authority and SC-DEL delivery in parallel.
5. SC-CUS guest/customer/consent.
6. SC-ORD order/operations.
7. SC-PAY payments and SC-NOT notifications in parallel.
8. SC-INT shared template and D Sams go-live integration.

Phase 1 implementation and each later package require separate owner authorisation. This is a planning sequence only.
