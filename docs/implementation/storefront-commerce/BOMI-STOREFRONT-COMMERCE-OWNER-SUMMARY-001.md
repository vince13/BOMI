# BOMI Storefront Commerce — owner decision summary (registered)

**Status:** REGISTERED — PHASE 1 APPROVED (DESIGN/CONTRACT ONLY)  
**Date:** 14 December 2026  
**Implementation authority:** NOT GRANTED

---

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

- Phase 1 implementation authorisation (design is approved; engineering is not).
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

**Phase 1 — Storefront Commerce Contract and Core Foundation** is approved as design/contract only.

It defines the storefront registry/service auth, catalogue/pricing/permissions, geography/delivery, customer/consent, quote/order/idempotency/tracking, public API, rate limits and media architecture. It does not implement live commerce.

## What this package does not do

- No code, migrations, SQL, hosted changes or deployments.
- No Monnify/Moniepoint account or commercial commitment.
- No D Sams live orders/payments.
- No P22/STEP/IMPL/migration number; Workstream G is the registered workstream identifier.
- No reopening of accepted packages, R9, RES or deferred scope.

## Next owner gate

Workstream G is registered and Phase 1 is approved as design/contract only.

A separate owner authorisation is required before Phase 1 engineering implementation begins. Routine technical details are covered by the approved Phase 1 scope; they do not need individual owner decisions.
