# BOMI Storefront Commerce — Phase 1 implementation record

**Status:** IMPLEMENTED LOCALLY — DISPOSABLE VERIFICATION PASSED; HOSTED APPLICATION/DEPLOYMENT NOT PERFORMED
**Date:** 14 December 2026
**Workstream:** G — Storefront Commerce
**Package:** SC-FND — Commerce Foundation and Contracts
**Implementation authority:** Granted 14 December 2026 for local engineering only. Hosted migrations, staging/production deployment, live customer commerce, payments and D Sams changes remain separately authorised.
**Owner acceptance:** **ACCEPTED 14 December 2026** as a local, security-reviewed and disposable-verified foundation (commit `3c0f41b544240d70eb8c48d076aee196721eb38c`). Hosted acceptance is not implied.

---

## 1. What was implemented

A local, tested Phase 1 foundation for reusable customer commerce:

- storefront registry with business/branch association, domains, capabilities and publication state;
- storefront service credentials with hashed verification material, encrypted HMAC signing secrets, expiry, revocation, rotation, nonce replay protection and rate limits;
- commerce catalogue for categories, products, variants, media, price lists, prices, availability and per-storefront publication;
- exact-scope `commerce.*` permissions integrated into the existing grant architecture;
- source-independent Nigerian geography and configurable delivery zones, coverage, fees, minimums, free thresholds, lead time, slots, capacity and collection points;
- separate guest customer identity, optional registered-account placeholder, versioned policy records and separate consent evidence;
- server-authoritative quotes, order snapshots, totals, idempotency, quote conversion and high-entropy guest-order tracking tokens;
- public storefront API separate from privileged operator APIs;
- public product-media metadata contract separate from the private evidence bucket;
- RLS/FORCE RLS, audit events, threat tests and disposable integration verification.

D Sams was not changed. The reusable implementation contains no D Sams-specific domain logic.

## 2. Architecture and boundaries

```text
Customer
   |
   v
D Sams frontend (independent Next.js application)
   |
   v
D Sams server-side BFF
   |
   v
BOMI Storefront Commerce API (/api/v1/storefront)
   |
   v
Commerce tables under RLS + shared BOMI business data
   |
   v
BOMI operator APIs (/api/v1/commerce) and existing BOMI modules
```

- Storefront service credentials are not operator JWTs and never use a Supabase service-role key.
- Public storefront database work runs as `bomi_app` with `bomi.storefront_id` set transaction-locally only after credential verification.
- Operator work continues to use the existing Supabase JWT, tenant selection and `AuthorisedRequestRunner`.
- Customer identity is separate from `user_accounts`, `tenant_memberships` and workforce identity.
- F&B kitchen/service orders are not converted into customer orders. `commerce_products.fb_product_id` is an optional explicit link only.
- Geography is reference data. Only the Nigeria country row is seeded. State/LGA/town data remains pending an authoritative dataset; no coverage is fabricated.

## 3. Database migrations and dependencies

| Object              | File                                                          | Status                                           |
| ------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| Commerce schema     | `database/migrations/0030_storefront_commerce_foundation.sql` | Created; disposable apply passed; **not hosted** |
| Helper functions    | `database/functions/004_storefront_commerce.sql`              | Created; disposable apply passed; **not hosted** |
| RLS policies        | `database/policies/027_storefront_commerce_rls.sql`           | Created; disposable apply passed; **not hosted** |
| Disposable order    | `scripts/database/storefront-commerce-schema.mjs`             | Full reviewed baseline through 0030/004/027      |
| Disposable verifier | `scripts/database/storefront-commerce-disposable-test.mjs`    | Docker Postgres, schema, RLS and app-flow checks |

Dependencies: `0001` tenant foundation, `0002` organisation hierarchy, `0003` audit/evidence, `0006` grant administration, `0009` F&B optional link, `0024`–`0029` current baseline. No Prisma model changes were added because the request path uses reviewed SQL and the current Prisma schema already lags 0024–0029. The schema remains valid under `prisma validate`.

### Main tables

- Registry: `commerce_storefronts`, `commerce_storefront_domains`, `commerce_storefront_capabilities`, `commerce_storefront_credentials`, `commerce_storefront_request_nonces`, `commerce_rate_limit_counters`.
- Permissions: `commerce_permission_grants`.
- Catalogue: `commerce_categories`, `commerce_products`, `commerce_product_variants`, `commerce_media`, `commerce_product_media`, `commerce_price_lists`, `commerce_prices`, `commerce_availability`, `commerce_storefront_catalogue`.
- Geography/delivery: `geo_countries`, `geo_states`, `geo_lgas`, `geo_localities`, `commerce_geography_aliases`, `commerce_delivery_zones`, `commerce_delivery_zone_areas`, `commerce_delivery_slots`, `commerce_collection_points`.
- Customer/consent: `commerce_customers`, `commerce_customer_storefronts`, `commerce_policy_versions`, `commerce_consents`.
- Quote/order: `commerce_quotes`, `commerce_quote_lines`, `commerce_orders`, `commerce_order_lines`, `commerce_order_events`.

### Database invariants

- Every commerce row is tenant-scoped; storefront/catalogue/delivery/order rows are bound to the authenticated storefront or exact operator grant.
- `commerce_orders` has a unique `(storefront_id, public_reference)`, a partial unique idempotency index and a partial unique `quote_id` index.
- Quote/order totals must equal `subtotal + delivery - discount + tax`.
- Line totals must equal `unit price × quantity`.
- Guest tokens are stored only as SHA-256 hashes.
- Credentials store a SHA-256 secret hash and an AES-256-GCM encrypted signing secret; the plaintext secret is returned once.
- Credential rows cannot be widened or reactivated after revocation.
- Commerce grant rows cannot be widened or reactivated after revocation.
- Public media cannot reference the private evidence bucket or an `evidence/` prefix.

### Rollback and recovery considerations

The migration is additive: it creates new tables, functions, policies and permission rows and does not alter existing tenant, organisation, F&B, evidence or audit columns.

- **Hosted application:** not performed. A hosted apply requires a verified backup, a separately authorised maintenance window and the migration-register entry.
- **Preferred recovery:** forward-fix with a reviewed additive migration; do not drop shared tenant/organisation data.
- **Local/disposable rollback order:** drop policies `027`, drop functions `004`, drop the `commerce_*`/`geo_*` tables in dependency order, then remove the ten `commerce.*` permission rows and any `commerce_permission_grants` rows. Existing tables are not touched.
- **Data preservation:** export commerce orders, consents, credentials metadata and media metadata before any destructive rollback. Never roll back by deleting evidence or audit history.
- **Credential recovery:** a lost `STOREFRONT_CREDENTIAL_KEY` cannot decrypt existing signing secrets. Issue replacement credentials and revoke the old ones; do not reuse the lost key material.

## 4. API and contracts

### Operator API — `/api/v1/commerce`

Storefront registry, domains, capabilities, credentials/rotation/revocation, categories, products/variants, price lists/prices, availability, media/link/approval, publication/withdrawal, delivery zones/areas/slots, collection points, policy versions, order list/detail/status.

### Public API — `/api/v1/storefront`

- `GET /catalogue`
- `GET /catalogue/:slug`
- `GET /delivery/options`
- `GET /policies`
- `POST /quotes`
- `POST /orders` (requires `Idempotency-Key`)
- `GET /orders/:reference` (requires `x-guest-token`)

Public DTOs are strict. Browser-submitted prices, fees and totals are rejected by validation; prices are always loaded from the authoritative price list. Errors use the shared API error body.

### Storefront service authentication

Required headers:

- `x-storefront-key` — `sf_` plus 16 hex characters.
- `x-storefront-timestamp` — 10-digit Unix seconds, accepted within ±300 seconds.
- `x-storefront-nonce` — 16–128 safe characters, stored for replay rejection.
- `x-storefront-signature` — HMAC-SHA256 hex over:
  `METHOD + "\n" + path-with-query + "\n" + timestamp + "\n" + nonce + "\n" + sha256(canonical JSON body)`.

An empty or absent body signs as `null`. The plaintext signing secret is returned only when a credential is issued and is never sent to browser code.

Credential encryption uses `STOREFRONT_CREDENTIAL_KEY` (32-byte base64 or 64-character hex) and `STOREFRONT_CREDENTIAL_KEY_VERSION`. If missing or invalid, credential issue and public authentication fail closed.

## 5. Permissions and RLS

Registered permission codes:

`commerce.catalogue.read`, `commerce.catalogue.write`, `commerce.catalogue.publish`, `commerce.price.write`, `commerce.availability.write`, `commerce.media.write`, `commerce.delivery.write`, `commerce.storefront.write`, `commerce.order.read`, `commerce.order.manage`.

- Grants use the existing `access.manage_grants` administration model and `commerce_permission_grants`.
- A tenant-root grant or an exact business grant is required; a grant at one node does not cover another node.
- RLS/FORCE RLS is enabled on all new commerce and geography tables.
- Public storefront policies apply only when the server has set `bomi.storefront_id` after credential verification.
- Public sessions cannot read credential metadata, customer rows, consent evidence, nonces or rate-limit counters.
- `bomi_app` has no DELETE on commerce tables.
- Customer creation and quote conversion use narrowly scoped `SECURITY DEFINER` functions that require a public storefront context.
- Commerce audit inserts use `bomi.record_commerce_audit`, which permits an operator actor or a verified storefront and no other caller.

## 6. Quote/order behaviour

1. A quote loads published products, the storefront price list, availability, delivery coverage, fees, minimums and slot capacity.
2. The client never supplies prices, discounts, fees or totals.
3. The quote is stored with a fingerprint and expiry (default 30 minutes).
4. Order creation requires a unique idempotency key and re-prices the quote against the current catalogue.
5. A changed price, fee, total or expired/changed slot returns `quote_changed`, `quote_expired` or `slot_unavailable`.
6. Privacy consent must reference an active privacy policy version; marketing consent is a separate optional row.
7. A guest customer is created without an operator account; the order stores contact and delivery snapshots.
8. The quote is converted exactly once; a partial unique index prevents a second order for the same quote.
9. A 32-byte guest token is returned once; only its hash is stored. Tracking requires both the reference and token.
10. Idempotent replay returns the existing order without reissuing the token.

## 7. Threat model coverage

| Threat                      | Implemented control / test                                                           |
| --------------------------- | ------------------------------------------------------------------------------------ |
| Cross-tenant access         | Tenant-bound RLS; operator B sees zero tenant A storefronts/orders                   |
| Cross-storefront access     | Storefront-bound public RLS; sibling storefront sees zero catalogue/orders           |
| Credential theft/misuse     | Hashed verification, encrypted signing secret, HMAC, expiry, revocation, rotation    |
| Customer/operator confusion | Separate tables/functions; no `user_accounts` link; guest helper requires storefront |
| Price/fee tampering         | Strict DTOs reject price fields; server re-prices and compares against the quote     |
| Guest-token disclosure      | High-entropy token, hash-only storage, constant-time comparison, expiry              |
| Idempotency abuse           | Unique storefront key; request fingerprint conflict returns 409                      |
| Public API abuse            | Timestamp/nonce, per-IP/key/credential fixed-window limits, body/schema limits       |
| Media exposure              | Approved/public-only policies; evidence bucket/prefix rejected                       |
| Consent manipulation        | Policy-version FK, active/effective/type check, separate marketing consent           |
| Privilege escalation        | Exact-scope grants, immutable revoked rows, RLS at the table layer                   |

## 8. Security review findings and fixes

Reviewed: storefront authentication, HMAC canonicalisation, encrypted secret storage, nonce replay, rate limiting, RLS context, guest tokens, operator permissions and public media access.

| Finding                                                                                                                        | Severity | Fix                                                                                                                                                            | Regression evidence                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Nonce was consumed inside the work transaction, so a failed request could be replayed                                          | Material | Nonce acceptance now commits in a separate transaction before work; a replay after a failed request is rejected                                                | HTTP test: first order lookup 404, replay 401; DB nonce-persistence test                                               |
| Any tenant member could read catalogue/delivery/storefront rows without the corresponding commerce read authority              | Material | Operator SELECT policies now require `commerce.catalogue.read`, `commerce.order.read`, `commerce.storefront.write` or `commerce.delivery.write` as appropriate | DB tests: catalogue read denied; delivery read denied without authority                                                |
| Auth rate-limit key bucket was global per key prefix and could be exhausted by one IP                                          | Material | Auth key bucket is now key-prefix + IP; credential/IP work limits remain separate                                                                              | Code review; existing rate-limit function tests                                                                        |
| Public order/quote/line/consent inserts did not bind customer, zone, slot, collection point, product or variant tightly enough | Material | RLS now checks customer/storefront business, zone/slot/collection-point visibility, published product/variant and policy type                                  | DB tests: cross-business customer, cross-storefront zone, cross-storefront product, consent type mismatch all rejected |
| Public storefront could insert an order event claiming to be an operator                                                       | Material | Public event policy requires `actor_type='customer'` and the order’s customer; operator events require `actor_type='operator'` and the current actor           | DB test: forged operator event rejected                                                                                |
| Storefront-level customer block was not enforced                                                                               | Material | Guest-customer helper returns `blocked` when the customer-storefront link is blocked                                                                           | DB test: blocked link returns blocked                                                                                  |
| Expired quote could be converted through the helper                                                                            | Material | Conversion requires `expires_at > now()` and an active/published storefront                                                                                    | DB test: expired quote conversion rejected                                                                             |
| Collection point, availability location and category parent could reference another business in the same tenant                | Material | Application checks business ownership for these references                                                                                                     | Typecheck + code review; no dedicated DB test                                                                          |
| Concurrent orders could oversubscribe a slot                                                                                   | Material | Capacity check takes a transaction-scoped advisory lock per slot/date                                                                                          | Application slot order test                                                                                            |
| Slot order persisted `requested_for` as a JavaScript `Date.toString()` value, which PostgreSQL rejected                        | Material | The value is now serialized as ISO-8601 before insert                                                                                                          | Application slot order test                                                                                            |
| Empty JSON body and absent body produced different canonical signatures                                                        | Low      | Canonicalisation normalises both to `null`                                                                                                                     | Unit test                                                                                                              |
| Credential secret ciphertext could be swapped between rows                                                                     | Low      | Runner recomputes and constant-time compares the stored secret hash                                                                                            | Unit tests + credential lookup test                                                                                    |

## 9. Verification evidence

Run locally on 14 December 2026:

| Check                                                           | Result                                                                                                                                                          |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                                                     | 60 suites passed, 10 skipped; 229 tests passed, 38 skipped                                                                                                      |
| `pnpm typecheck`                                                | All 9 workspace projects passed; Prisma schema valid                                                                                                            |
| `pnpm build`                                                    | Server and web builds completed                                                                                                                                 |
| ESLint on changed files                                         | Passed                                                                                                                                                          |
| Full `pnpm lint`                                                | Existing repository baseline issues remain outside this change (25 errors in pre-existing hosted scripts; the untracked D Sams tree also has its own lint debt) |
| `node scripts/database/storefront-commerce-disposable-test.mjs` | 63/63 PASS, including 10 application/HTTP integration tests (quote/order, slot, operator, stale quote, consent, audit, HMAC/replay)                             |

The disposable run applied 55 reviewed schema files to a fresh PostgreSQL 16 container, upgraded a separate 0029 baseline database with existing tenant/business rows, ran the application-level quote/order/slot plus operator storefront/product/credential/status and HTTP authentication suites, then verified RLS/FORCE RLS on 34 commerce/geography tables, ten permissions, no DELETE grant, function-only nonce tables, credential lookup/revocation, tenant/storefront isolation, catalogue/media/price isolation, delivery isolation, permission denial, guest customer/link/consent, quote/order snapshots, idempotency uniqueness, quote conversion, guest-order visibility, rate limiting, nonce replay and public audit.

## 10. Files added or changed

### Database

- `database/migrations/0030_storefront_commerce_foundation.sql`
- `database/functions/004_storefront_commerce.sql`
- `database/policies/027_storefront_commerce_rls.sql`

### Shared contracts and validation

- `packages/contracts/src/storefront-commerce.ts`
- `packages/contracts/src/index.ts`
- `packages/validation/src/storefront-commerce.ts`
- `packages/validation/src/storefront-commerce.spec.ts`
- `packages/validation/src/index.ts`

### Server

- `apps/server/src/api/commerce.controller.ts`
- `apps/server/src/api/storefront-public.controller.ts`
- `apps/server/src/api/api-exception.ts`
- `apps/server/src/api/api-exception.filter.ts`
- `apps/server/src/bootstrap/app.module.ts`
- `apps/server/src/infrastructure/storefront/credential-crypto.ts`
- `apps/server/src/infrastructure/storefront/credential-crypto.spec.ts`
- `apps/server/src/infrastructure/storefront/storefront-request-runner.ts`
- `apps/server/src/modules/commerce/application/*.ts`
- `apps/server/src/modules/organisation/application/require-permission.ts`

### Scripts and configuration documentation

- `scripts/database/storefront-commerce-schema.mjs`
- `scripts/database/storefront-commerce-disposable-test.mjs`
- `package.json` (`test:storefront-disposable`)
- `.env.example` (placeholder storefront settings only)

## 11. Hosted and deferred work not performed

- No hosted Supabase migration or SQL execution.
- No hosted RLS/grant change.
- No staging/production environment-variable or credential change.
- No deployment to Vercel/Render.
- No Monnify or other payment account/activation.
- No customer self-registration or Supabase Auth setting change.
- No real D Sams order or payment.
- No D Sams application change.
- No move/merge/restructure of `DSams Oven & Table/`.

## 11.1 Required configuration (not committed)

No environment file is committed by this closeout. The server expects:

- `STOREFRONT_CREDENTIAL_KEY` — 32-byte base64 or 64-character hex; required for credential issue/decryption.
- `STOREFRONT_CREDENTIAL_KEY_VERSION` — optional; defaults to `1`.
- `STOREFRONT_QUOTE_TTL_MINUTES` — optional; defaults to `30`.
- `STOREFRONT_GUEST_TOKEN_DAYS` — optional; defaults to `30`.
- `COMMERCE_PUBLIC_MEDIA_BASE_URL` — optional until public media CDN/domain is approved.
- Existing `DATABASE_URL_APP` / `DATABASE_URL` and Supabase JWT settings remain unchanged.

Secrets are not written to the repository or logs. Hosted values require separate authorisation.

## 12. Outstanding owner decisions and dependencies

| Item                                                        | Status / blocker                                                              |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Storefront credential encryption key in hosted environments | Owner/infrastructure action; credential issue fails closed without it         |
| Public product-media base URL/CDN/domain                    | Owner/infrastructure decision; metadata works, URL is `null` until configured |
| Authoritative Nigeria state/LGA/town dataset and licence    | Pending; only Nigeria country row seeded                                      |
| Initial Ebonyi delivery configuration                       | Requires owner-approved geography and commercial rules                        |
| Privacy/retention/legal policy wording                      | Pending; only versioned references/evidence are implemented                   |
| Customer registration/Auth enablement                       | Disabled; `registered_accounts` capability is fixed off                       |
| Monnify contract/provider terms                             | Not approved; payments remain provider-neutral/not implemented                |
| Hosted migration approval and deployment                    | Not authorised                                                                |

## 13. Deferred to later SC packages

- SC-REG operational hardening and hosted credential rotation runbooks.
- SC-CAT catalogue admin UI and bulk import.
- SC-DEL delivery/collection configuration UI and driver dispatch.
- SC-CUS registered customer accounts and account UI.
- SC-ORD operator order operations UI, notifications and SLA policy.
- SC-PAY provider adapter, Monnify integration, reconciliation and refunds.
- SC-NOT notifications.
- SC-INT shared storefront template and D Sams BFF integration.
- Production deployment and live commerce acceptance.

## 14. Recommendation

SC-FND Phase 1 is complete as a **local, disposable-verified foundation**. It is suitable for owner review and for subsequent packages to build on. It is **not** claimed as hosted-verified, deployed or live-commerce ready. Hosted application, staging/production deployment and real customer orders require separate authorisation.
