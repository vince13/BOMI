# BOMI Storefront Commerce — staging deployment and verification report 001

**Date:** 15 December 2026
**Status:** **HOSTED STAGING DEPLOYED — SC-INT-PRE-01 FINAL STAGING DEPLOYMENT/VERIFICATION RECORDED AT COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`; OWNER-APPROVED GEOGRAPHY IMPORTED TO STAGING (37 STATES / 774 LGAs / 7,449 EBONYI COMMUNITIES); SC-INT-PRE-01 OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE; SEPARATE DEFECT `SC-DEF-001` OPEN; COMPLETE HOSTED ORDER/PAYMENT JOURNEY NOT VERIFIED** (updated 16 December 2026 with final SC-INT-PRE-01 staging deployment/acceptance reconciliation, defect tracking and SC-NOT proposal status; earlier partial-live/historical status preserved in §§1–8)
**Packages:** SC-REG, SC-CAT, SC-DEL, SC-ORD (owner-accepted local implementations); SC-INT-PRE-01 (final staging deployment/verification at `5fee48c` recorded in §9); complete hosted order/payment public journey not verified
**Boundary:** Staging only. Production launch, real payments, real notifications, customer accounts and real customer orders were not enabled or verified. D Sams Oven & Table was not modified.

---

## 1. Git reconciliation and deployed commits

| Item | Value |
| ---- | ----- |
| Accepted base on `origin/main` before reconciliation | `2853dbecc369059bddc42743c09b1daadaea3b80` |
| SC-FND accepted engineering commit | `3c0f41b544240d70eb8c48d076aee196721eb38c` |
| SC-REG accepted engineering commit | `c07cb3e28a6f5f4a8decc72c16c0b421b72ba777` |
| SC-CAT / SC-DEL accepted engineering commit | `00e3cf8b955952320365514e71201b037dd8c462` |
| Bounded acceptance review / register commit | `4d020733d5d807f1f0a6b96bd1a71a2294e86f0d` |
| Deployed `main` head at first storefront staging deployment | `5b772632f165268abb1c0950c855b61d0f383dea` |
| SC-ORD runtime-code commit | `af7349c6b3d402add7b84ceae10497dc03d4292c` (migration `0033` + operator endpoints verified) |
| Geography/SC-ORD acceptance evidence commit | `4fe3ac633b32f6a9cce3d3b28fbd168467e6837c` (migration `0034`/`030`, import, scripts/tests/docs; runtime API/web code unchanged) |
| Branch reconciliation | `main` fast-forwarded to the accepted package chain; pushed `origin/main` (`2853dbe..5b77263`). Package branches preserved. |
| D Sams check | `DSams Oven & Table/` remains independent at `ef0f3a5` and untracked/unmodified. |

`5b77263` contains the template not-configured state fix, environment contract / Render blueprint declarations and updated evidence counts; API runtime code is unchanged from `4d02073`. The API public `/docs-json` and behaviour match the accepted API commit; Render does not expose a commit SHA from its public health route.

## 2. Hosted migrations

- **Target:** existing hosted Supabase staging project (`wadhuazwjgyvdcfceunu`), the same project as the BOMI staging API/web arrangement.
- **Pre-apply backup:** `.local/backups/bomi-staging-pre-storefront-commerce-20261214.dump` (gitignored; Supabase Free has no PITR).
- **Reviewed apply command:** `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-storefront-commerce`.
- **Applied in order (transactional):**
  - `0030_storefront_commerce_foundation.sql`
  - `database/functions/004_storefront_commerce.sql`
  - `database/policies/027_storefront_commerce_rls.sql`
  - `0031_storefront_registry_operational_hardening.sql`
  - `database/functions/005_storefront_registry_operations.sql` (including the acceptance review null-credential auth-event fix)
  - `database/policies/028_storefront_registry_operations_rls.sql`
  - `0032_storefront_service_periods.sql`
  - `database/policies/029_storefront_service_periods_rls.sql`
- **Postflight (`pnpm db:verify-storefront-commerce`):** `ok:true` — 36 commerce/geography tables with RLS + FORCE RLS, 10 `commerce.*` permissions, required credential/auth-event/security functions present, key policies present, no policies on auth-event table, `bomi_app` has SELECT/INSERT/UPDATE where intended, no DELETE on orders, no direct SELECT on nonce/auth-event tables, only Nigeria country reference geography (0 states/LGAs/localities; no fabricated data).
- **SC-ORD migration 0033 (14 Dec 2026):** backup `.local/backups/bomi-staging-pre-sc-ord-20261214.dump`; `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-sc-ord` applied `0033_storefront_order_operations.sql`; `pnpm db:verify-sc-ord` postflight `ok:true` (assignment column, 4 indexes, assignment guard trigger, `bomi.commerce_order_operators(uuid)` and `bomi.commerce_variant_committed_quantity(uuid)` with `bomi_app` EXECUTE).
- **Geography provenance migration 0034 + policy 030 (15 Dec 2026):** backup `.local/backups/bomi-staging-pre-geography-0034-20261215.dump`; `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-geography-provenance` applied `0034_storefront_geography_provenance.sql` and `030_storefront_geography_provenance_rls.sql`; `pnpm db:verify-geography-provenance` postflight `ok:true` (`geo_sources` table RLS/FORCE + SELECT-only `bomi_app`, provenance columns on states/LGAs/localities, five indexes).
- **Owner-approved geography staging import (15 Dec 2026):** OCHA HDX COD-AB Nigeria (CC BY-IGO) and GRID3 NGA Settlement Names (CC BY 4.0) imported by `scripts/database/import-approved-nigeria-geography.mjs`; staging now has `2` source records, `1` country, `37` states, `774` LGAs, `13` Ebonyi LGAs and `7,449` Ebonyi communities (0 areas/neighbourhoods; 272 duplicate-name records across 125 groups withheld; owner Ebonyi area/neighbourhood dataset still required). Full evidence: `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md` and `geography/BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.json`.
- **Current staging counts after smoke/import:** 1 synthetic smoke storefront, 0 storefront credentials, 1 service period, 0 orders, 0 order events; geography 2 sources / 1 country / 37 states / 774 LGAs / 7,449 communities. D Sams tenant data was not modified.

## 3. Deployment and live checks

| Surface | Result |
| ------- | ------ |
| Render API `GET /health` | `200` `{"status":"ok","service":"bomi-server","packageId":"BOMI-IMPL-001"}` |
| Render API `GET /health/ready` | `200` `database_url: ok`, `r2_credentials: ok` (private evidence R2); `otel_exporter: not_configured` |
| Render API OpenAPI | `200`; 240 paths, 35 `/api/v1/commerce/*` paths, all storefront public paths present including `/api/v1/storefront/catalogue`, `/quotes`, `/orders`, `/orders/{reference}`, `/delivery/options`, `/geography`, `/policies`, `/api/v1/commerce/products/import`, `/media/upload-intent`, `/service-periods` |
| Render API unauth guard | `POST /api/v1/storefront/quotes` with valid body and no credential returns `401 storefront_unauthorized`; `GET /api/v1/commerce/storefronts` returns `401 unauthenticated` |
| Vercel web `/store/demo` | `200`; sample storefront renders and is labelled `Sample storefront` |
| Vercel web `/storefront-studio` | `200` |
| Vercel web `/store/[slug]` without template env | `200`; now shows `This storefront is not connected yet.` (template not-configured state fixed in `5b77263`) |
| Vercel BFF `/api/store/demo/quote` and `/order` | `409 demo_mode`; no live quote/order created |
| Public bundle/server-marker scan | 3 pages + 15 JS assets checked; no `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL_APP`, `DATABASE_ADMIN_URL`, `R2_SECRET_ACCESS_KEY`, `STOREFRONT_TEMPLATE_SIGNING_SECRET`, `STOREFRONT_CREDENTIAL_KEY`, `service_role` or `SUPABASE_JWT_SECRET` markers in delivered HTML/JS |

### 3.1 Hosted operator API verification (real deployed API)

Using a synthetic assurance tenant (`aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, **not** D Sams) and a minted operator JWT for the existing synthetic assurance account, the deployed API was exercised through authorised operator endpoints after inserting the ten `commerce.*` tenant-scope grants for that synthetic actor. Verified on hosted staging:

- `POST /api/v1/commerce/storefronts` → `201` (synthetic storefront `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3`, slug `staging-smoke-mxnoso8g`);
- `POST /api/v1/commerce/categories` → `201` (`c81db1f7-e74e-4ffe-9d4a-6e0f92eae003`);
- `POST /api/v1/commerce/products` → `201` (`97d17989-8f09-4836-95c1-b2f2c08a9735`);
- `POST /api/v1/commerce/price-lists` → `201`; `POST .../prices` → `200` amount `500000`; `POST /api/v1/commerce/availability` → `200 in_stock`;
- `POST /api/v1/commerce/media` (external public URL, pending) → `201` (`1b67d507-9040-4e98-be27-a2f1a63a77b0`); approve → `200 approved`; link → `201`; public media upload-intent correctly failed closed `503 public_media_not_configured`;
- `POST /api/v1/commerce/delivery-zones` → `201` (`4d0eff71-b3c4-4422-9962-599db2555831`); `GET /api/v1/commerce/delivery-zones` → `200`;
- `POST /api/v1/commerce/service-periods` → `201` (`027951e7-dede-4e25-94d1-0976056a9474`); `GET` → `200`;
- `POST /api/v1/commerce/policy-versions` → `201` (`6ce949df-076d-4545-868b-f8fa57a71c44`);
- `POST /api/v1/commerce/products/:id/publish` → `200 published`; `GET /storefronts/:id/catalogue` → `200` with published product;
- `PATCH /api/v1/commerce/storefronts/:id` publish → `200 published`;
- `GET /api/v1/commerce/geography` before import → `200` with `countries: 1`, `states: 0`, `lgas: 0` (pending at time of smoke). After the 15 December staging import, geography contains 37 states, 774 LGAs and 7,449 Ebonyi communities with source provenance; hosted public journey still requires Render/Vercel/R2 configuration.

### 3.2 Blocked live customer-facing step

`POST /api/v1/commerce/storefronts/:id/credentials` returned `503 storefront_auth_not_configured` on hosted Render because `STOREFRONT_CREDENTIAL_KEYS` / `STOREFRONT_CREDENTIAL_KEY_VERSION` are not configured on the Render service. Without an encryption key the API correctly fails closed; no signing secret is invented. The Vercel template also lacks `STOREFRONT_TEMPLATE_SLUG`, `STOREFRONT_TEMPLATE_KEY_PREFIX` and `STOREFRONT_TEMPLATE_SIGNING_SECRET`, so `/store/[slug]` correctly reports not configured.

Accordingly, the synthetic hosted storefront is created/published through operator APIs but has **no storefront credential and no public read/quote/order verification** yet. No real order/payment was created. The live public customer journey remains **BLOCKED on owner-controlled Render/Vercel environment variables**; it must not be described as hosted-complete until those are set and the signed smoke runs.

## 4. Outstanding owner actions (exact)

### Render API service (`bomi-api-staging` / `bomi-gtxf.onrender.com`)

Configure on the Render service (never in Git; never on Vercel):

1. `STOREFRONT_CREDENTIAL_KEYS` — JSON map of key version to a 32-byte base64 or 64-character hex key. Generate e.g. `openssl rand -base64 32`, then set:
   `{"1":"<the-32-byte-base64-key>"}`
2. `STOREFRONT_CREDENTIAL_KEY_VERSION=1` (or the active version you choose).
3. `COMMERCE_PUBLIC_MEDIA_BUCKET` and `COMMERCE_PUBLIC_MEDIA_BASE_URL` only after creating a **separate public product-media R2 bucket** distinct from `R2_BUCKET` (private evidence). Without these, external HTTPS image URLs still work and upload-intent fails closed as designed. Do not reuse the private evidence bucket.
4. Optionally `STOREFRONT_TRUSTED_PROXY_CIDRS` / `STOREFRONT_TRUST_PROXY_HOPS` for Render proxy client-IP handling (see SC-REG runbook; default ignores forwarded headers). Retention/cleanup defaults are already documented and declared in `render.yaml`.
5. Verify `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` availability for the separate public bucket operation or have the owner create the public bucket and public/CDN base URL; never point `COMMERCE_PUBLIC_MEDIA_*` at `R2_BUCKET`.

After setting Render env, trigger a Render redeploy (env changes require restart) and verify `POST /api/v1/commerce/storefronts/<synthetic-id>/credentials` returns `201` for an authorised operator, then revoke/replace the credential after smoke as appropriate.

### Vercel web project (`bomi`, `bomi-murex.vercel.app`)

Configure server-side only (not `NEXT_PUBLIC_*`):

1. `STOREFRONT_TEMPLATE_SLUG=staging-smoke-mxnoso8g` (or another staging storefront slug you choose);
2. `STOREFRONT_TEMPLATE_KEY_PREFIX=<keyPrefix returned once when issuing the storefront credential>`;
3. `STOREFRONT_TEMPLATE_SIGNING_SECRET=<secret returned once when issuing the storefront credential>`;
4. Optional `BOMI_STOREFRONT_API_URL=https://bomi-gtxf.onrender.com` (defaults to `BOMI_API_URL`); optional `BOMI_STOREFRONT_DEMO_MODE=1` only if sample exposure at `/store/<sample-slug>` is desired.

Redeploy Vercel after setting them. Running `pnpm`/`git` from owner machine has no Vercel/Render API tokens configured in this environment, so the agent did not alter dashboard environment variables or credentials. No paid infrastructure, CDN, domain, R2 billing change or provider agreement was initiated.

### Geography and media data

- Owner-approved Nigerian geography sources (OCHA COD-AB Nigeria CC BY-IGO; GRID3 NGA Settlement Names CC BY 4.0) were imported to hosted staging on 15 December 2026: 37 states, 774 LGAs and 7,449 Ebonyi communities, with source/licence/attribution metadata in `geo_sources`. 272 duplicate-name records across 125 groups were withheld pending disambiguation and no owner Ebonyi area/neighbourhood rows were invented because that dataset was not supplied. See `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`.
- Public media bucket/CDN is not provisioned; `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` are empty locally and no Cloudflare/R2 dashboard access is available to the agent. External HTTPS image URLs work; upload intent remains fail-closed `503 public_media_not_configured`. No paid service or public exposure of the evidence bucket was created.
- **Owner account access required:** Render dashboard/API access to set server-side storefront credential encryption env; Vercel dashboard/API access to set server-side template signing env; Cloudflare/R2 account access to create/configure a separate public product-media bucket (no paid plan/CDN authorised). No Render/Vercel/Cloudflare token, CLI session or dashboard login is available in this environment.

## 5. Verification evidence summary

- Local acceptance: `66/66` disposable checks (24 application/acceptance tests including 6 acceptance HTTP tests and 5 SC-ORD HTTP tests plus geography provenance schema check); full Jest `66` passed suites / `251` passed tests (`52` skipped tests in `12` skipped suites / `303` total); Playwright `7/7`; typecheck, build, ESLint changed files, Prettier and `git diff --check` passed on the final candidate.
- Hosted staging DB: migrations `0030`/`004`/`027`, `0031`/`005`/`028`, `0032`/`029`, `0033` and `0034`/`030` applied after backups; postflight `ok:true`; owner-approved geography staging import complete with provenance and exceptions recorded.
- Hosted staging API: health/readiness, OpenAPI surfaces, auth denial boundaries and authorised synthetic operator catalogue/media/delivery/service-period/policy/storefront writes verified; SC-ORD order endpoints deployed via the staging branch/main push path after migration 0033.
- Hosted staging web: sample template/studio routes and demo BFF preview refusal verified; `/store/[slug]` not-configured state verified after `5b77263`; public bundle marker scan clean.
- Hosted public customer journey and credential issuance: **blocked** on owner Render/Vercel env configuration above; not claimed complete.

## 6. Rollback

- API: redeploy previous Render commit from dashboard (`5b772632f165268abb1c0950c855b61d0f383dea` / prior accepted `2853dbe` if needed).
- Web: promote previous Vercel deployment.
- Database: restore `.local/backups/bomi-staging-pre-storefront-commerce-20261214.dump` (or `.local/backups/bomi-staging-pre-sc-ord-20261214.dump` for the SC-ORD step, or `.local/backups/bomi-staging-pre-geography-0034-20261215.dump` for the geography provenance/import step) through owner-controlled Supabase workflow after backing up current staging state; no hosted rollback was executed or rehearsed. Migrations/import are additive and no production launch occurred.

### 6.1 Staging completion status (14 December 2026 follow-up)

- **Storefront credential infrastructure:** still blocked on owner Render dashboard/API access. No Render API token/session is configured locally; the deployed endpoint still returns `503 storefront_auth_not_configured`. No key was written into Git or exposed.
- **Public product media:** blocked on owner R2 account access. Local `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` are empty (only `R2_BUCKET` evidence-bucket name is present), so bucket inspection/creation and public access/CDN configuration could not be performed. `POST /api/v1/commerce/media/upload-intent` remains fail-closed `503 public_media_not_configured`. No bucket was made public and no paid service was created.
- **Vercel storefront configuration:** still blocked on owner Vercel dashboard/API access; template env remains unset and `/store/[slug]` correctly reports not configured.
- **Geography:** owner approved OCHA HDX COD-AB Nigeria (CC BY-IGO) + GRID3 NGA Settlement Names (CC BY 4.0) + owner-approved Ebonyi area/neighbourhood dataset. Staging import completed 15 December 2026 under `0034`/`030`: 37 states, 774 LGAs, 7,449 Ebonyi communities; source/licence/attribution stored in `geo_sources`; 272 duplicate-name records withheld across 125 groups; owner Ebonyi area/neighbourhood dataset not supplied (0 rows invented). See `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`.
- **Hosted synthetic customer journey:** operator-side setup/writes remain verified and approved geography is now present in staging, but signed credential issuance and therefore public catalogue/quote/order/tracking remain blocked by unavailable Render/Vercel/R2 configuration/access. Journey is **NOT complete** and is not labelled complete.
- **SC-ORD staging:** migration `0033` applied hosted staging after backup `bomi-staging-pre-sc-ord-20261214.dump`; `pnpm db:verify-sc-ord` postflight `ok:true`. SC-ORD code commit `af7349c6b3d402add7b84ceae10497dc03d4292c` was pushed to `origin/main` and deployed; see §6.2.

### 6.2 SC-ORD staging deployment verification (14 December 2026)

- **Commit pushed/deployed:** `af7349c6b3d402add7b84ceae10497dc03d4292c` (`Implement SC-ORD order workspace, lifecycle and tracking hardening`), on top of accepted storefront commits.
- **Hosted API:** `/health` `200`; `/health/ready` `200` (`database_url: ok`, `r2_credentials: ok`); OpenAPI `242` paths including `/api/v1/commerce/order-operators` and `/api/v1/commerce/orders/{id}/assign`.
- **Authenticated synthetic staging operator:** `GET /api/v1/commerce/orders?status=pending` → `200` `[]`; `GET /api/v1/commerce/order-operators?businessId=<assurance business>` → `200` with 1 eligible operator; `POST /api/v1/commerce/orders/<missing-id>/assign` → `404 order_not_found` (route/migration/RLS active, no mutation).
- **Unauthenticated guards:** orders list, operator list and assign all `401`.
- **Hosted web:** `/store/demo` `200`; `/orders` redirects `307` to `/login?next=%2Forders` (operator auth guard) consistent with BOMI workspace security.
- **Hosted DB postflight:** `pnpm db:verify-sc-ord` `ok:true`; `0` orders/events in staging (no real or synthetic customer orders placed).
- **Not complete (historical at 14 December 2026):** hosted signed public storefront journey was blocked on unavailable owner Render/Vercel/R2 environment configuration/access at that stage (approved geography is now present in staging); SC-ORD operator workspace is locally verified and hosted endpoints are healthy/guarded. Subsequent SC-INT-PRE-01 deployment/verification at final commit `5fee48c` is recorded in §9; the complete hosted order/payment public journey remains unverified.

### 6.2a Documentation and setup runbooks (15 December 2026 — documentation only)

Owner-requested guides added and linked from the storefront-commerce README and handover records:

- `BOMI-STOREFRONT-COMMERCE-STAGING-INFRASTRUCTURE-SETUP-001.md` — Render encryption/env, separate public R2 product-media provisioning/CORS/verification, Vercel server-side template env/redeploy and ordered owner checklist. **Documentation only; no infrastructure was configured or claimed configured by writing these guides.**
- `BOMI-STOREFRONT-ADMIN-OPERATIONS-GUIDE-001.md` — platform vs business administration boundaries, ten commerce permissions and scope rules, storefront/branch/domain/capability/publication setup, catalogue/prices/availability/media, delivery/collection/geography, policies, orders, credentials API-only gaps and troubleshooting.
- `BOMI-BUSINESS-STOREFRONT-USER-GUIDE-001.md` — plain-English 13-step business representative workflow with actual application screenshots and permission distinctions.

UI inspection evidence: actual workspace pages captured through `apps/web/tests/storefront-workspace-docs.spec.ts` (2/2 passing) with synthetic acceptance data; screenshots under `docs/implementation/storefront-commerce/screenshots/workspace-storefront-*.png`. Existing orders screenshots, sample studio/template screenshots and live hosted route/API checks were also inspected. Documentation remains consistent with the current UI (including missing edit/credential/domain screens reported as gaps). Historical infrastructure status at 15 December 2026: credential/public-media/template configuration was still blocked on unavailable owner Render/Vercel/R2 access and the hosted public journey was not verified; subsequent SC-INT-PRE-01 staging deployment/verification at final commit `5fee48c` is recorded in §9, while the complete hosted order/payment journey remains **not verified**.

### 6.3 Geography import and SC-ORD acceptance staging verification (15 December 2026)

- **Repository commit pushed:** `4fe3ac633b32f6a9cce3d3b28fbd168467e6837c` (`Import approved Nigerian geography and record SC-ORD acceptance`) on `origin/main`; runtime API/web application code was unchanged in this increment (last runtime code change `af7349c6b3d402add7b84ceae10497dc03d4292c`; hosting platforms do not expose a public deployed SHA).
- **Hosted API checks after push:** `/health` `200`; `/health/ready` `200` (`database_url: ok`, `r2_credentials: ok`, `otel_exporter: not_configured`); OpenAPI `242` paths including `/api/v1/commerce/order-operators` and `/api/v1/commerce/orders/{id}/assign`; authenticated synthetic-tenant `GET /api/v1/commerce/geography` → `200` with `countries: 1`, `states: 37`, `lgas: 774`, `localities: 7,449`, Ebonyi state code `NGA.011`, Abakaliki LGA code `NGA.011.001`, `Okposi` present; unauthenticated public `/api/v1/storefront/geography` → `401`.
- **Hosted web checks after push:** `/store/demo` `200`; `/storefront-studio` `200`; `/store/staging-smoke-mxnoso8g` `200` (not-configured state; template env not set); `/orders` `307` to `/login?next=%2Forders`.
- **Hosted DB postflight:** `pnpm db:verify-geography-provenance` `ok:true` (2 sources / 1 country / 37 states / 774 LGAs / 7,449 localities); `pnpm db:verify-storefront-commerce` `ok:true` (37 commerce/geography tables, RLS forced, geography rows sourced); `pnpm db:verify-sc-ord` `ok:true`; geography import `--verify-only` `ok:true`; second idempotent import rerun produced identical counts with no duplicates; 0 orders/events.
- **Infrastructure status unchanged:** no Render/Vercel/Cloudflare API token, CLI session, dashboard login or R2 account/access keys available; no env variables or buckets were changed by the agent; credential issuance/public media/template signed flow remain blocked; no paid service, CDN, domain or provider agreement created.

## 7. SC-ORD readiness and recommended next scope

SC-ORD is **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** (owner decision recorded 15 December 2026); operator order workspace, lifecycle controls, assignment, customer-safe tracking, concurrency/idempotency hardening, tests and migration 0033 are accepted locally, and hosted staging migration/operator endpoints were verified. See `BOMI-STOREFRONT-COMMERCE-SC-ORD-IMPLEMENTATION-001.md`. Remaining next dependencies: owner Render/Vercel/R2 account access to complete staging env and the two-storefront hosted public journey; owner Ebonyi area/neighbourhood dataset and duplicate-name disambiguation; delivery commercial rules; SC-PAY (provider-neutral payment lifecycle; separately gated), SC-NOT (notifications), SC-INT/D Sams integration on its own server-side BFF, dispatch foundations, customer accounts/history and production launch. No real payments, notifications, customer orders or production launch occurred.

## 8. SC-INT-PRE-01 hosted staging migration 0035 addendum (15 December 2026)

After owner local acceptance, owner-authorised hosted staging migration 0035 was applied transactionally after backup `.local/backups/bomi-staging-2026-12-15T20-44-30-385Z.dump` and preflight. Hosted postflight PASS verified maintenance roles/attributes, function ownership, schema USAGE/no CREATE, table and function ACLs, denied app/PUBLIC access, retention bounds, and protected existing media; no maintenance login or `DATABASE_URL_MAINTENANCE` was created. Hosted PostgreSQL has no BOMI migration ledger table; application is recorded in `BOMI-MIGRATION-REGISTER-001.md` and `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`.

SC-INT-PRE-01 application code was not deployed under that initial migration mandate; hosted staging tests therefore confirmed prior-deployment behavior at that stage: public storefront healthy `200`/product/media visible, backend rejects unavailable delivery/collection quotes `409` without creating quotes/orders, but hosted old code still offered public-bucket upload intent (not quarantine/pending), lacked preview/reject/withdraw/cleanup routes, showed Collection available with collection disabled/0 points, and had 390px mobile overflow (`462px` vs `390px`). Those historical deployment-boundary findings are preserved in `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md` §5.1 and were resolved by the separately authorised commits `86e91b7`→`5fee48c` and final staging verification.

## 9. SC-INT-PRE-01 final deployment and verification addendum (16 December 2026)

- **Final deployed commit:** `5fee48c24429a33deccfd25f586da6aba70c3b06` on `origin/main` (package commits `86e91b7`, `3a08ed5`; application fixes `c4c1e24` bigint `byte_size` normalisation and `5fee48c` tenant-prefixed public media URLs). Earlier §8 pre-deployment findings are superseded for application behaviour by this addendum while historical evidence remains preserved.
- **Render API:** `https://bomi-gtxf.onrender.com` live/healthy; 246 OpenAPI paths including new media lifecycle routes; deployed commit `5fee48c` behaviourally verified. Render deployment ID not independently retrieved (no Render API token; `rndr-id` is per-request ID).
- **Vercel web:** deployment `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` (`https://bomi-7w2txc13g-vincents-projects-634c172c.vercel.app`, alias `https://bomi-murex.vercel.app`) **READY** for `5fee48c`; public bundle marker scan clean.
- **Hosted verification results:** media lifecycle **13/13**, delivery **7/7**, responsive browser/reliability **17/17** (390/768/1280 px; no overflow; collection hidden/disabled; demo preview; missing-slug UI), security regression **7/7**. Final local regression: Jest **77 passed suites/344 passed tests (397 total)**; disposable **110/110** + embedded Jest **4 suites/25 tests**; Playwright resilience 9/9, demo 4/4, workspace docs 2/2.
- **Hosted data:** synthetic fixture applied (1 locality coverage area + 7 active slots; collection capability false/0 points); 2 open synthetic quotes, 2 quote lines, orders 0, order events 0; media 1→13 (1 approved external + 12 withdrawn synthetic), audit events 485→515, product-media links 1, credentials 1, tenants 4 unchanged. Synthetic fixture/quotes/withdrawn media remain in staging; do not remove or alter without separate authorisation.
- **Acceptance:** SC-INT-PRE-01 owner acceptance reconciled to this implemented and verified staging scope (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`); migration 0035 applied/verified 15 December 2026 (do not reapply). Retained limitations remain explicit: positive collection with active point not hosted-tested; delivery-disabled negative not hosted-tested; hosted timeout/503 injection not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cross-tenant cleanup inactive; broad hosted R2 inventory/legacy-media remediation not performed; Render deployment ID not independently retrieved; synthetic records retained; no hosted order/payment/notification journey; not production readiness/full commerce activation.
- **Separate open defect:** `SC-DEF-001` (missing storefront returns HTTP 200 instead of 404; root `apps/web/src/app/loading.tsx` streaming boundary) is tracked in `BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`; does not reopen SC-INT-PRE-01; must be resolved before any production-ready declaration. **SC-NOT** architecture/implementation proposal submitted for owner review only; no implementation, migration, provider activation, secrets or messages authorised.
