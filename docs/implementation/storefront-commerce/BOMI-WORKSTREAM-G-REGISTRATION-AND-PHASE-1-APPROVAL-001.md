# BOMI Workstream G — Storefront Commerce registration and Phase 1 approval

**Status:** REGISTERED BY OWNER — SC-FND/SC-REG/SC-CAT/SC-DEL **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**
**Date:** 14 December 2026
**Workstream identifier:** **G**
**Workstream name:** **Storefront Commerce**
**Phase 1 status:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** (SC-FND foundation; SC-REG/SC-CAT/SC-DEL accepted after bounded review; hosted staging deployment separately authorised)
**Implementation authority:** **LOCAL ENGINEERING GRANTED 14 DEC 2026; HOSTED STAGING DEPLOYMENT SEPARATELY AUTHORISED 14 DEC 2026; PRODUCTION LAUNCH NOT PERFORMED**
**Owner acceptance:** **ACCEPTED 14 DEC 2026** — SC-FND local foundation (commit `3c0f41b544240d70eb8c48d076aee196721eb38c`); SC-REG/SC-CAT/SC-DEL local implementations (commits `c07cb3e28a6f5f4a8decc72c16c0b421b72ba777`, `00e3cf8b955952320365514e71201b037dd8c462`); evidence `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## 1. Owner decision recorded

The owner approved:

1. Establishing **BOMI Storefront Commerce** as a separate, reusable BOMI workstream.
2. Formal registration using the existing programme governance conventions.
3. Phase 1 — Storefront Commerce Contract and Core Foundation — as its first approved implementation package.
4. Reconciliation of the proposed governance documents with the authoritative BOMI programme records.

This is governance registration and documentation approval only. It does not authorise Phase 1 engineering implementation.

## 2. Programme placement

| Field                           | Record                                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Workstream identifier           | **G**                                                                                                      |
| Workstream name                 | **Storefront Commerce**                                                                                    |
| Workstream class                | Separate reusable customer-commerce capability                                                             |
| Roadmap STEP                    | **None assigned** — outside STEP-01–16                                                                     |
| P00–P21 baseline                | **Unchanged; no P22**                                                                                      |
| Relationship to Workstreams A–F | Separate; consumes A/B prerequisites and C/D/F outputs without changing their scope                        |
| Relationship to Milestone 6     | **Independent.** M6 remains D Sams internal operational readiness                                          |
| Relationship to D Sams          | D Sams remains a separate custom frontend and first demonstration integration, not the reusable module     |
| Production placement            | Customer-commerce production go-live follows Workstream F readiness and a separate storefront go-live gate |
| Implementation numbers          | **None assigned**                                                                                          |
| Migration numbers               | **Local 0030/004/027 prepared; none hosted**                                                               |

## 3. Phase 1 approval record

**Approved package:** Phase 1 — Storefront Commerce Contract and Core Foundation.

**Approved scope:**

1. Commerce architecture and domain boundaries.
2. Storefront registry and service-authentication contracts.
3. Catalogue, variants, media, pricing, availability and publication data contracts.
4. Catalogue authority and permission architecture.
5. Nigerian geography and delivery/collection configuration contracts.
6. Guest and registered customer identity model.
7. Consent and policy-version evidence model.
8. Quote and order contracts.
9. Idempotency and secure guest-order tracking.
10. Public commerce API contracts and error taxonomy.
11. Rate-limiting, audit and abuse-protection architecture.
12. Public product-media architecture.
13. Threat model and security acceptance requirements.
14. Proposed database migration design and implementation sequence.
15. Package dependency and verification strategy.

Phase 1 must produce implementable specifications and reviewed technical contracts. It must not implement the subsequent packages or expand into live commerce.

## 4. Design versus implementation

| Output                                       | Classification                    |
| -------------------------------------------- | --------------------------------- |
| Commerce domain model and boundaries         | **Design artefact**               |
| API/DTO/error contracts                      | **Design artefact**               |
| Storefront service-auth design               | **Design artefact**               |
| Catalogue/pricing/publication schema         | **Design artefact**               |
| Permission codes/role-template proposal      | **Design artefact**               |
| Geography/delivery schema                    | **Design artefact**               |
| Customer/consent schema                      | **Design artefact**               |
| Quote/order/idempotency/token contract       | **Design artefact**               |
| Threat model and acceptance matrix           | **Design artefact**               |
| Proposed migration DDL/sequence              | **Design artefact; not executed** |
| Storefront registry implementation           | Later package, not Phase 1        |
| Catalogue/admin/order/payment implementation | Later packages, not Phase 1       |
| Live D Sams catalogue/orders/payments        | Outside Phase 1                   |

Phase 1 does not authorise code, migrations, hosted changes or deployment. A separate owner instruction is required to begin Phase 1 engineering work.

## 5. Package labels (Correction A)

Existing Workstreams A–F keep their identities. Storefront Commerce uses distinct mnemonic package labels that cannot be mistaken for workstream letters or implementation numbers:

| Package label | Package                                                    |
| ------------- | ---------------------------------------------------------- |
| **SC-FND**    | Commerce Foundation and Contracts — Phase 1                |
| **SC-REG**    | Storefront Registry and Service Authentication             |
| **SC-CAT**    | Catalogue, Media, Pricing, Publication and Authority       |
| **SC-DEL**    | Geography, Delivery and Collection Configuration           |
| **SC-CUS**    | Customer Identity, Consent and Accounts                    |
| **SC-ORD**    | Quote, Order, Idempotency, Tracking and BOMI Operations    |
| **SC-PAY**    | Payment Provider Abstraction, Monnify and Reconciliation   |
| **SC-NOT**    | Notifications                                              |
| **SC-INT**    | Shared Storefront Template and Custom Frontend Integration |

These are provisional planning labels, not `BOMI-IMPL-*` numbers, STEP numbers or migration numbers.

## 6. Multi-business verification (Correction C)

Foundational engineering **does not require a second real business**.

Synthetic tenants and storefront fixtures must verify:

- tenant isolation;
- storefront isolation;
- service-credential boundaries;
- catalogue separation;
- pricing separation;
- permission enforcement;
- shared-template compatibility.

A second real business may be required later for a production rollout or commercial acceptance gate. It is not a prerequisite for SC-FND–SC-ORD foundational engineering.

## 7. Corrections recorded

### Correction A — Package identifiers

- Workstreams A–F unchanged.
- Storefront Commerce uses mnemonic package labels (SC-FND, SC-REG, SC-CAT, SC-DEL, SC-CUS, SC-ORD, SC-PAY, SC-NOT, SC-INT), not Workstream A–F letters or BOMI-IMPL numbers.
- No package label can be read as a Workstream A–F identifier.

### Correction B — Phase 1 versus implementation

- Phase 1 originally covered design/contract/threat model/migration design; engineering was subsequently authorised and completed locally.
- Later packages implement the approved specifications.
- No deliverable is claimed both as Phase 1 design and as executable capability.
- Phase 1 does not implement SC-REG–SC-INT.

### Correction C — Multi-business acceptance

- Synthetic tenants/storefronts are sufficient for foundational engineering.
- A second real business is deferred to production/commercial acceptance.

## 8. Mandatory boundaries preserved

- BOMI remains authoritative for business operations.
- Storefront Commerce is reusable across businesses.
- D Sams remains a separate frontend; no merge into `apps/web`.
- Customer identity remains separate from operator/workforce identity.
- Browser clients never receive storefront service secrets, operator tokens, Supabase service-role credentials or database credentials.
- Tenant isolation, RLS, audit, permissions and authority controls remain intact.
- F&B kitchen/service orders are not customer commerce orders without an explicit integration contract.
- Monnify remains an unapproved candidate.
- Live payments and real D Sams orders remain outside Phase 1.

### 8.1 D Sams application boundary

`DSams Oven & Table/` is an independent frontend application placed inside the BOMI repository root for workspace convenience. Its physical location does not make it a BOMI module, an `apps/web` subdirectory, an operator PWA component, a package to merge, or an implementation of Storefront Commerce.

```text
Customer
   |
   v
D Sams Frontend (independent Next.js application)
   |
   v
D Sams server-side integration layer / BFF
   |
   v
BOMI Storefront Commerce API (Workstream G)
   |
   v
BOMI authoritative business data
   |
   +--> Catalogue and pricing
   +--> Availability and delivery configuration
   +--> Customer and consent records
   +--> Quotes and customer orders
   +--> Payment records when implemented
   |
   v
BOMI internal operations (F&B, inventory, finance and other authorised modules)
```

- The browser talks to D Sams, not directly to privileged BOMI services.
- D Sams uses narrowly scoped storefront credentials server-side.
- No operator token, Supabase service-role key, database credential, unrestricted internal API credential or storefront secret reaches browser code.
- D Sams retains its own application identity, dependencies, authentication model, build/test/release/deployment lifecycle and domain.
- D Sams is not merged into `apps/web` and does not inherit BOMI operator authentication.
- The nested directory is a workspace arrangement, not an architectural decision; future extraction is a separate repository-management decision that must not change the API boundary.

## 9. Register reconciliation

| Record                                                      | Update                                                                                  |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `docs/architecture/BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md` | Workstream G added to workstream map; separate track; no STEP assigned                  |
| `docs/architecture/BOMI-COMPLETION-ROADMAP-001.md`          | Workstream index adds G with no STEP; STEP-01–16 unchanged                              |
| `docs/implementation/implementation-register.md`            | Workstream G registration/Phase 1 approval note                                         |
| `docs/implementation/approval-register.md`                  | Owner approval row for Workstream G and Phase 1                                         |
| `docs/implementation/deferred-scope-register.md`            | Note that G is registered, not a deferred capability; existing deferred items unchanged |
| `docs/implementation/BOMI-MIGRATION-REGISTER-001.md`        | 0030/004/027 prepared locally; no hosted migration applied                              |
| `docs/implementation/storefront-commerce/`                  | Status, identifier and SC-* package labels reconciled                                   |

## 10. Explicit non-authorisations

- No application code.
- No database migration or SQL execution.
- No hosted database, policy, permission or data change.
- No environment variable or credential change.
- No external or payment account creation.
- No payment activation.
- No deployment, push, merge or commit.
- No Phase 1 implementation.
- No P22, STEP or IMPL number. Local migration files 0030/004/027 exist; no hosted migration.
- No closure of R9, RES-1–8, `authority_limits`, P09/P10/P11 deferred scope or D Sams gates.

## 11. Validation record

- Workstream identifier G does not collide with existing A–F.
- STEP-01–16 unchanged.
- P00–P21 unchanged; no P22.
- Workstreams A–F meanings preserved.
- Milestone 6 remains separate.
- Phase 1 approval was recorded as design/contract only; engineering was subsequently authorised and completed locally.
- Implementation status is not conflated with approval.
- Deferred items remain open.
