# BOMI Storefront Commerce — owner decision summary (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; SC-INT-PRE-01 **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE (FINAL DEPLOYED COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`)**; owner-approved Nigerian geography imported to hosted staging; separate defect **`SC-DEF-001`** (missing storefront HTTP 200 → 404) **OPEN**; SC-NOT architecture/implementation proposal submitted for owner review only; complete hosted public order/payment customer journey **not verified**
**Date:** 14 December 2026; SC-ORD acceptance, geography import and SC-INT-PRE-01 local acceptance recorded 15 December 2026; SC-INT-PRE-01 staging acceptance reconciliation, defect tracking and SC-NOT proposal recorded 16 December 2026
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

- Hosted application/deployment beyond recorded scope (SC-INT-PRE-01 staging implementation/verification is accepted at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06`; complete hosted order/payment journey remains unverified; production launch and any further hosted mutation require separate owner authorisation).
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

**SC-FND Phase 1 — Storefront Commerce Contract and Core Foundation** is owner-accepted as a local, security-reviewed, disposable-verified foundation. **SC-REG**, **SC-CAT**, **SC-DEL** and **SC-ORD** are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; **SC-INT-PRE-01** is **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE (FINAL DEPLOYED COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`)** (accepted locally 15 December 2026, reconciled to final staging verification 16 December 2026; see `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md` and `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`). Hosted staging deployment of the accepted storefront packages was separately authorised on 14 December 2026; owner-approved Nigerian geography sources were imported to hosted staging on 15 December 2026 (`0034`/`030`); migration 0035 hosted staging migration/verification separately authorised and completed on 15 December 2026 (do not reapply); final SC-INT-PRE-01 staging deployment verified Render healthy/246 OpenAPI paths (deployment ID not independently retrieved), Vercel `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` READY, media 13/13, delivery 7/7, browser 17/17, security regression 7/7. **Acceptance is limited to that scope and subject to explicit retained limitations** (positive collection/delivery-disabled/timeout hosted tests not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cleanup inactive; broad hosted R2 remediation not performed; synthetic fixture 1 coverage area/7 active slots, 2 open synthetic quotes and 12 withdrawn synthetic media retained; no hosted order/payment/notification journey; production readiness/full commerce activation not implied). Separate open defect **`SC-DEF-001`** (missing storefront returns HTTP 200 instead of 404) must be resolved before any production-ready declaration and does not reopen SC-INT-PRE-01. Production launch, payments, notifications and real customer commerce remain gated; the complete hosted order/payment public customer journey is not verified. **SC-NOT** architecture/implementation proposal submitted for owner review only (no implementation, migration, provider activation, secrets or messages authorised).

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

Workstream G is registered. SC-FND Phase 1 was owner-accepted on 14 December 2026; SC-REG, SC-CAT, SC-DEL and SC-ORD are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; SC-INT-PRE-01 is **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE** at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06` (see `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-ORD-IMPLEMENTATION-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md` and `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`). Open defect **`SC-DEF-001`** (`BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`) requires local resolution and strict 404/200 tests before any production-ready declaration. **SC-NOT** proposal (`BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`) awaits owner decisions; no implementation/provider activation authorised.

Local engineering and SC-INT-PRE-01 hosted staging verification are complete for the accepted scope; hosted staging migration/operator checks, final SC-INT-PRE-01 verification and approved geography import are recorded in `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md`, `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md` and `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`. Retained limitations and synthetic staging records remain; completing the hosted order/payment journey and production launch remain separately gated and require owner decisions/authorisation.
