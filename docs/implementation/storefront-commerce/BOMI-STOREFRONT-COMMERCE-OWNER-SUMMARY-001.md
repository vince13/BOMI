# BOMI Storefront Commerce — owner decision summary (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD/SC-INT-PRE-01 **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; owner-approved Nigerian geography imported to hosted staging; complete hosted public customer journey **not verified**
**Date:** 14 December 2026; SC-ORD acceptance and geography import recorded 15 December 2026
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

- Hosted application/deployment authorisation (Phase 1 engineering is complete locally; staging deployment authorised and partially verified; Render/Vercel/R2 account access still unavailable to the agent).
- Monnify vs another provider, contract entity, merchant account, fees and refund constraints.
- Customer self-registration/Auth enablement.
- Privacy/retention/legal policy.
- Nigerian geography source/licence and Ebonyi coverage (sources approved; staging import done; owner Ebonyi area/neighbourhood dataset and duplicate-name disambiguation still required).
- Delivery fees/minimums/slots/capacity.
- Commerce permission codes/role templates.
- Public media/CDN and image rights.
- Order SLA/status/cancellation/refund policy.
- Storefront credential ownership/rotation.
- Shared-template scope and permanent domain strategy.

## Approved first package

**SC-FND Phase 1 — Storefront Commerce Contract and Core Foundation** is owner-accepted as a local, security-reviewed, disposable-verified foundation. **SC-REG**, **SC-CAT**, **SC-DEL**, **SC-ORD** and **SC-INT-PRE-01** are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** (SC-ORD and SC-INT-PRE-01 accepted 15 December 2026; SC-INT-PRE-01 local-only acceptance recorded in `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`). Hosted staging deployment of the accepted storefront packages was separately authorised on 14 December 2026; owner-approved Nigerian geography sources were imported to hosted staging on 15 December 2026 (`0034`/`030`); migration 0035 hosted staging migration/staging verification separately authorised 15 December 2026. Production launch, payments, notifications and real customer commerce remain gated; the complete hosted public customer journey is not verified due to unavailable owner Render/Vercel/R2 configuration.

It defines the storefront registry/service auth, catalogue/pricing/permissions, geography/delivery, customer/consent, quote/order/idempotency/tracking, public API, rate limits and media architecture. It does not implement live commerce.

## What this package does not do

- The original design approval added no code, migrations, SQL, hosted changes or deployments. The subsequent local implementation added code/migrations and disposable verification only; hosted changes and deployments were not performed.
- No Monnify/Moniepoint account or commercial commitment.
- No D Sams live orders/payments.
- No P22/STEP/IMPL number; Workstream G is the registered workstream identifier.
- No reopening of accepted packages, R9, RES or deferred scope.

## Setup and operating guides (added 15 December 2026)

- Owner `Render` / `Cloudflare R2` / `Vercel` setup runbook and ordered checklist: `BOMI-STOREFRONT-COMMERCE-STAGING-INFRASTRUCTURE-SETUP-001.md`.
- Administrator guide (permissions, storefront/catalogue/delivery/policy/order/credential operations and boundaries): `BOMI-STOREFRONT-ADMIN-OPERATIONS-GUIDE-001.md`.
- Plain-English business owner/representative guide (steps 1–13 with actual application screenshots): `BOMI-BUSINESS-STOREFRONT-USER-GUIDE-001.md`.
- These are documentation only; they do **not** configure Render/R2/Vercel or complete the hosted public journey.

## Next owner gate

Workstream G is registered. SC-FND Phase 1 was owner-accepted on 14 December 2026; SC-REG, SC-CAT, SC-DEL, SC-ORD and SC-INT-PRE-01 are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** (SC-ORD and SC-INT-PRE-01 accepted 15 December 2026; see `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-ORD-IMPLEMENTATION-001.md` and `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`).

Local engineering and verification are complete for the accepted packages; hosted staging migration/operator checks and approved geography import are recorded in `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md` and `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`. Completing the hosted public customer journey requires owner Render/Vercel/R2 account access or configuration; production launch, live customer commerce, payments and D Sams integration remain separately gated.
