# BOMI Storefront Commerce — owner decision summary (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; SC-ORD **LOCALLY IMPLEMENTED — READY FOR OWNER ACCEPTANCE**
**Date:** 14 December 2026  
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## What is registered

**Workstream G — Storefront Commerce**, a separate reusable workstream that lets businesses managed in BOMI operate customer-facing storefronts, either through a shared BOMI template or their own custom frontend such as D Sams.

## Why separate from Milestone 6

Milestone 6 is D Sams internal operational/user-ready work. Storefront Commerce is a reusable multi-business capability with its own public API, customer identity, delivery configuration, orders, payments, consent and multi-tenant storefront model. Folding it into M6 would mix internal operations with a new public product surface.

## What is settled

- D Sams remains a demonstration until commerce is verified.
- Guest checkout is the default.
- Registered customer accounts are optional.
- Consent is recorded with policy version/time/evidence; marketing is optional.
- Nigeria/Ebonyi delivery is configurable, not hardcoded.
- Product/catalogue authority uses existing BOMI permissions/scopes.
- Both shared-template and custom storefronts are supported.
- The hybrid architecture is retained; D Sams stays separate.
- Monnify/Moniepoint is investigated behind a provider abstraction.
- Payments do not block catalogue/order architecture.

## What is not settled

- Hosted application/deployment authorisation (Phase 1 engineering is complete locally).
- Monnify vs another provider, contract entity, merchant account, fees and refund constraints.
- Customer self-registration/Auth enablement.
- Privacy/retention/legal policy.
- Nigerian geography source/licence and Ebonyi coverage.
- Delivery fees/minimums/slots/capacity.
- Commerce permission codes/role templates.
- Public media/CDN and image rights.
- Order SLA/status/cancellation/refund policy.
- Storefront credential ownership/rotation.
- Shared-template scope and permanent domain strategy.

## Approved first package

**SC-FND Phase 1 — Storefront Commerce Contract and Core Foundation** is owner-accepted as a local, security-reviewed, disposable-verified foundation. **SC-REG**, **SC-CAT** and **SC-DEL** are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** after the bounded acceptance review. Hosted staging deployment of the accepted storefront packages was separately authorised on 14 December 2026; production launch, payments, notifications and real customer commerce remain gated.

It defines the storefront registry/service auth, catalogue/pricing/permissions, geography/delivery, customer/consent, quote/order/idempotency/tracking, public API, rate limits and media architecture. It does not implement live commerce.

## What this package does not do

- The original design approval added no code, migrations, SQL, hosted changes or deployments. The subsequent local implementation added code/migrations and disposable verification only; hosted changes and deployments were not performed.
- No Monnify/Moniepoint account or commercial commitment.
- No D Sams live orders/payments.
- No P22/STEP/IMPL number; Workstream G is the registered workstream identifier. Local migration files 0030/004/027 exist but are not hosted.
- No reopening of accepted packages, R9, RES or deferred scope.

## Next owner gate

Workstream G is registered. SC-FND Phase 1 was owner-accepted on 14 December 2026; SC-REG, SC-CAT and SC-DEL are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** after the bounded acceptance review (see `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`).

Local engineering and verification are complete for SC-FND/SC-REG/SC-CAT/SC-DEL. Hosted staging deployment was separately authorised on 14 December 2026 and is recorded in the deployment report; production launch, live customer commerce, payments and D Sams integration remain separately gated.
