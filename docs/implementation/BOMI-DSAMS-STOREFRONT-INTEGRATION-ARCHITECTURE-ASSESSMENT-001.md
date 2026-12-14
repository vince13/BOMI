# BOMI × D Sams Oven & Table — Customer Storefront Integration Architecture Assessment 001

**Date:** 14 December 2026  
**Revision:** 3 — Workstream G registered; Phase 1 design approved  
**Phase:** Architecture discovery and integration planning  
**Execution boundary:** REPORT ONLY. No application code, migration, RLS policy, dependency, environment variable, deployment, hosted database or Git history was changed by this assessment. This report and the Workstream G governance package are documentation-only; no code, migration, hosted change or deployment was made.

**Source basis:** BOMI repository at local commit `cf1f5b0` plus the new untracked `DSams Oven & Table/` folder at its own commit `ef0f3a5`; read-only live checks were made against the current D Sams, BOMI web and BOMI API hosts. Monnify/Moniepoint capability statements were checked against current public developer documentation on 14 December 2026; pricing, eligibility and contract terms remain subject to provider confirmation. Production deployments may lag these source snapshots. D Sams test suites were not rerun during this assessment; reported test counts are from its checked-in documentation.

**Owner direction incorporated:** D Sams remains a demonstration until BOMI commerce is implemented and verified; guest checkout is the default with optional registered customer accounts; delivery must be dynamically configurable for Nigeria starting with Ebonyi State; product/pricing authority must use BOMI's existing permission architecture; both shared-template and custom storefronts must be supported; Moniepoint/Monnify must be investigated behind a provider abstraction. Workstream G — Storefront Commerce is now registered; Phase 1 is approved as design/contract only and implementation requires separate authorisation.

---

## Status vocabulary

| Marker                            | Meaning                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| **EXISTING / VERIFIED IN SOURCE** | Present in the repository and traceable through database, API/RLS and/or frontend code.          |
| **ACCEPTED**                      | Recorded as accepted in BOMI implementation registers. Source still matters more than the label. |
| **PARTIAL**                       | Some real capability exists, but a required part is absent or manually operated.                 |
| **DEMO-ONLY**                     | Works in the browser but has no live backend or durable business record.                         |
| **PROPOSED**                      | Recommended new capability. Not implemented.                                                     |
| **MISSING**                       | No implementation located.                                                                       |
| **ASSUMPTION**                    | Requires owner or provider validation.                                                           |

---

## 1. Executive summary

### 1.1 Is the existing D Sams frontend suitable for integration without rebuilding?

**Yes, with adapter work rather than a rebuild.**

The newly added `DSams Oven & Table/` directory is a complete, polished Next.js 16 customer storefront. It has:

- 21 page routes covering home, restaurant, bakery, bread, cakes, products, product detail, cart, checkout, confirmation, enquiries, about, contact, careers, legal drafts and menu;
- a strong visual identity, local fonts and 18 MB of local imagery;
- typed domain models with integer-kobo pricing;
- typed service contracts and a clear demo adapter layer;
- a working browser-only cart, guest checkout, validation, local order confirmation and enquiry/application flows;
- documented test history and a live production deployment at `https://dsamsovenandtable.com`.

The frontend is **not** a live commerce system. Every product, price, availability, order, enquiry and application is local/demo data. There are no API routes, Server Actions, authentication, payment provider, database or BOMI connection. The service boundary is good enough to replace the adapters without rebuilding the pages, but several contracts need to be extended for authoritative quotes, idempotent order submission, secure order lookup and real status tracking.

### 1.2 Recommended architecture

**Option C — Hybrid storefront platform.**

- **Keep D Sams as its own frontend deployment** at its own domain. Preserve the existing customer experience and release cadence.
- **Add a BOMI Storefront Commerce boundary** as a new public-commerce module in the existing NestJS API, backed by the same Supabase database and a new commerce core.
- **Use the D Sams Next.js server as a BFF.** The browser talks only to the D Sams origin. The D Sams server holds a storefront-scoped service credential and calls BOMI. The browser never receives a BOMI admin token, Supabase service role, database credential or storefront secret.
- **Operate a shared storefront application later** for businesses that do not need a custom frontend. Both custom and shared storefronts consume the same public commerce API.
- **Do not merge D Sams into `apps/web`.** The two applications have different Next/React versions, different CSP and middleware/auth assumptions, different release cadence, different branding and a nested Git repository.

### 1.3 What BOMI already has

BOMI already provides the hard platform foundations:

- tenant, legal entity, business, brand, branch and location hierarchy;
- exact-node permission grants and RLS;
- Supabase Auth-backed operator/customer session path;
- workforce, workflow, evidence/audit, forms, finance, procurement, inventory, assets, F&B, hospitality and construction records;
- F&B products, recipes, menus, service orders, lines, production, waste, dispatch, returns and settlement;
- finance invoices, payments and journals;
- private R2 evidence storage;
- operational read APIs and a server-side Next.js proxy;
- a public token pattern for forms.

### 1.4 What is missing for a real storefront

BOMI does **not** currently have:

- a storefront/business-branding registry;
- a commerce product catalogue with slug, description, media, price, tax, variants, categories, availability and publication state;
- menu pricing or service periods;
- customer records, guest order access and optional customer accounts (retail/restaurant customers are not modelled; hospitality guests have only a display name);
- customer consent/policy versions and acceptance evidence;
- a configurable Nigerian geographic hierarchy and delivery service areas;
- public storefront reads;
- authoritative quote/reprice;
- public order submission, idempotency, order references or guest access tokens;
- an order status model and customer-safe status history;
- delivery zones/slots/capacity;
- payment intents, provider webhooks, provider reconciliation or refunds;
- notifications;
- service-to-service storefront authentication;
- rate limiting/abuse protection;
- public product media delivery;
- storefront administration screens.

### 1.5 Most important risks

1. **No public commerce API or service authentication exists.** Adding one carelessly could expose internal operational tables.
2. **No price/quote authority exists for storefront products.** The D Sams browser currently reprices against local data; that is a UI safeguard, not server authority.
3. **Order lookup by reference alone would be insecure.** A guest token or authenticated ownership is required.
4. **Customer PII has no canonical BOMI home.** A new customer model, consent and retention design is required.
5. **F&B service orders are not customer orders.** They are kitchen/service tickets with a manually entered amount, no customer, no public status and no line prices.
6. **The existing R2 bucket is private evidence storage.** It is not a public product-media CDN.
7. **The D Sams local `.env.local` contains comment lines that appear to record service credentials.** It is git-ignored, but should be cleaned/rotated and never copied into the integrated app.
8. **The D Sams folder is a nested Git repository inside the BOMI working tree.** It must become a proper separate repository/submodule or deployment, not an untracked vendored directory.

### 1.6 Recommended first phase

Start with **Phase 1 — Storefront Commerce Contract and Core Schema**, not with checkout. The first package should define:

- the storefront registry and service-credential model;
- the commerce catalogue, variant, media and availability model;
- the public commerce API contract;
- quote/order/idempotency and guest-token semantics;
- the BOMI module projection into F&B operations.

Do not connect the D Sams checkout to live orders until that contract is reviewed.

### 1.7 Owner decisions now settled

| Decision                 | Settled direction                                                                                                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D Sams launch status     | D Sams remains a demonstration until BOMI commerce is implemented and verified. No real orders or live-commerce claims.                                                                       |
| Guest checkout           | Guest checkout is the default and must minimise friction.                                                                                                                                     |
| Registered customers     | Optional customer accounts are supported; ordering never requires an account.                                                                                                                 |
| Customer privacy/consent | Registration requires policy acceptance with version/timestamp/evidence; guest checkout shows an accessible privacy notice; marketing consent is separate and optional.                       |
| Delivery                 | Dynamically configurable for Nigeria, beginning with Ebonyi State; no hardcoded locations, fees or schedules in the frontend.                                                                 |
| Product authority        | Catalogue, pricing and availability remain authoritative in BOMI and are managed through BOMI’s existing roles, permissions and scopes.                                                       |
| Storefront models        | BOMI must support both a shared configurable storefront template and custom business frontends such as D Sams.                                                                                |
| Hybrid architecture      | Continue with BOMI-owned commerce infrastructure, canonical records, versioned APIs and separate customer experiences. Preserve D Sams; do not merge it into `apps/web` without new evidence. |
| Payment provider         | Investigate Moniepoint/Monnify behind a provider abstraction. Payment must not block the initial catalogue and order architecture.                                                            |
| Workstream placement     | Not decided. The report recommends but does not approve a separate Storefront Commerce workstream.                                                                                            |

### 1.8 Revised first sequence

The owner decisions add customer identity, consent, Nigerian geography and delivery configuration to the first architecture package. The revised sequence is:

1. Commerce core contract and schema: storefront registry, catalogue, geography/delivery, customer/consent, quote/order/status, service auth, permissions.
2. D Sams catalogue/configuration reads.
3. Delivery configuration and authoritative quote.
4. Guest checkout, order submission, secure tracking and BOMI order operations.
5. Registered customer accounts and customer profile/history.
6. Moniepoint/Monnify payment adapter, webhooks and reconciliation.
7. Notifications/tracking.
8. Shared storefront template and multi-business onboarding.

Payments remain a later phase and must not block phases 1–4.

---

## 2. Original architectural intention and decisions

### 2.1 What was intended

The D Sams frontend was deliberately built independently while BOMI’s management infrastructure matured. The purpose was to:

- deliver a polished bakery/restaurant/customer experience without waiting for BOMI;
- support product discovery, cart, checkout, delivery/collection and enquiries;
- preserve the investment in the customer-facing design;
- avoid rebuilding the frontend when BOMI became ready;
- eventually let BOMI own the authoritative business data and operations.

The longer-term product direction is broader than D Sams: **BOMI should provide reusable infrastructure through which many businesses operate their own branded customer storefronts**, while BOMI remains the management system behind them.

### 2.2 What the repository confirms

| Decision                                         | Evidence                                                                                             | Consequence                                                                    |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| D Sams is a separate Next.js app                 | `DSams Oven & Table/package.json`, own `next.config.ts`, own `node_modules`, own `.next`, own `.git` | It can be deployed independently and preserved.                                |
| D Sams is not in the BOMI pnpm workspace         | `pnpm-workspace.yaml` includes only `apps/*`, `packages/*`, `database`                               | BOMI builds do not currently include it.                                       |
| D Sams uses newer framework versions             | Next `16.4.6`, React `19.2.4`; BOMI web uses Next `^15.5.6`                                          | Merging would force version reconciliation.                                    |
| D Sams has its own domain                        | `https://dsamsovenandtable.com` is the built-in default                                              | It is already a live, branded deployment.                                      |
| D Sams has its own Git history                   | `origin https://github.com/vince13/DSams-Oven-and-Table.git`, commit `ef0f3a5`                       | It should remain a separate repo or become an explicit submodule.              |
| BOMI treats D Sams as a deployment, not a module | `docs/domains/industry-modules.md`, `docs/implementation/implementation-register.md`, DEC-006        | D Sams-specific code must not enter the reusable F&B module.                   |
| BOMI’s core is Universal                         | `docs/architecture/system-context.md`, DEC-024                                                       | A storefront capability belongs in the core/integration layer, not inside F&B. |

### 2.3 What this means

The original separation is still the correct starting point. The integration should not collapse D Sams into BOMI. It should make BOMI the authoritative data and operations layer behind the existing frontend.

### 2.4 Owner direction added on 14 December 2026

The owner has now clarified that:

- the demo must remain honest and non-transactional until the commerce integration is verified;
- guest checkout is the primary journey, with optional accounts rather than mandatory registration;
- delivery is a configurable Nigerian capability, not a D Sams frontend hardcode;
- product/catalogue authority must use existing BOMI permissions and scopes;
- both shared-template and custom storefronts are required;
- the hybrid architecture remains the direction;
- Moniepoint/Monnify is a candidate payment provider, subject to real capability verification;
- the workstream has since been registered as **Workstream G — Storefront Commerce**; Phase 1 is approved as design/contract only; Phase 1 implementation requires separate authorisation.

These decisions strengthen, rather than reverse, the original separation decision.

---

## 3. Complete D Sams frontend assessment

### 3.1 Application structure

| Concern        | Finding                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------- |
| Framework      | Next.js App Router 16.4.6, React 19.2.4, TypeScript 5.9                                            |
| Styling        | Tailwind CSS 4.3 with a custom warm design token set in `src/app/globals.css`                      |
| Icons          | Lucide React                                                                                       |
| Fonts          | Local Fraunces and Manrope WOFF2 files (no external font request)                                  |
| Build          | Webpack (`next dev --webpack`, `next build --webpack`)                                             |
| Deployment     | Vercel; live at `https://dsamsovenandtable.com` with `www` → apex redirect                         |
| Route count    | 21 `page.tsx` routes; additional loading/error boundaries                                          |
| Assets         | 18 MB local imagery in `public/images`, plus logo files and PWA icons                              |
| Tests          | Node tests, Playwright checkout/ordering/careers/pages/SEO/usability suites, visual contact sheets |
| Git            | Separate nested repository, clean working tree at `ef0f3a5`                                        |
| API routes     | **None**                                                                                           |
| Server Actions | **None**                                                                                           |
| Authentication | None                                                                                               |
| Payment        | None                                                                                               |
| Database       | None                                                                                               |

### 3.2 Routes and services

Routes include:

```text
/
/about
/allergens
/bakery
/bread
/cakes
/careers
/careers/[slug]
/cart
/checkout
/contact
/enquiries
/menu
/order-confirmation
/order-confirmation/[reference]
/privacy
/products
/products/[slug]
/refunds
/restaurant
/terms
```

The application is deliberately server-first for catalogue pages and client-side for interactive cart/checkout/forms. `src/services/server.ts` supplies catalogue, menu, business info and careers reads. `src/services/client.ts` supplies cart, order, enquiry and career submission. The contracts are in `src/services/contracts.ts`.

### 3.3 Feature status

| Area                | Current state                                                                                                        | Status            | What is missing for live commerce                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------- |
| Branding and design | Warm cream/cocoa/ember palette, local fonts, logo, responsive layouts, accessible focus and reduced-motion support   | Complete for demo | Owner approval of final brand/assets; real photography rights             |
| Homepage            | Editorial hero, collections, featured products, story, visit information                                             | Complete for demo | Approved content and real business facts                                  |
| Restaurant menu     | 35 illustrative products, categories, search, meal-period filter, sorting                                            | Complete for demo | Live products, prices, options, availability and service periods          |
| Bakery/bread/cakes  | Separate collections and unified catalogue                                                                           | Complete for demo | Live catalogue and category membership                                    |
| Product detail      | Gallery, options, required/optional variations, selected-price calculation, related products, enquiry-only products  | Complete for demo | Canonical product/variant IDs, live prices, stock, media and availability |
| Cart                | Add/merge lines by variant identity, quantities 1–99, remove, clear, subtotal, local persistence, in-memory fallback | Complete for demo | Server-side cart optional; authoritative quote required                   |
| Checkout            | Guest details, collection/delivery, address, preferred timing, notes, validation, explicit review, acknowledgement   | Complete for demo | Real quote, customer consent, fulfilment rules, idempotent submission     |
| Order creation      | Reprices against local catalogue, creates `DS-DEMO-` reference, stores up to 20 orders in `localStorage`             | **Demo-only**     | Canonical BOMI order, idempotency, server reference, guest token          |
| Confirmation        | Local lookup, summary, deletion of demo records                                                                      | **Demo-only**     | Secure server lookup, real status and receipt                             |
| Order tracking      | None                                                                                                                 | **Missing**       | Customer-safe status timeline                                             |
| Enquiries           | Six enquiry types, validation, product/option prefill, local save                                                    | **Demo-only**     | Server submission, routing, spam protection, retention                    |
| Careers             | Eight roles, filtering, role detail, local application                                                               | **Demo-only**     | Recruitment backend, CV upload, privacy, retention                        |
| Business info       | Contact, hours, delivery options, fees                                                                               | Partial           | Owner-approved facts, delivery zones and slots                            |
| Legal pages         | Privacy/terms/refunds/allergens drafts                                                                               | Draft only        | Legal/owner approval                                                      |
| SEO                 | Canonicals, robots, sitemap, JSON-LD, noindex on transactional routes                                                | Implemented       | Dynamic revalidation when catalogue becomes BOMI-driven                   |
| Security headers    | CSP, HSTS, frame/content/referrer/permissions policies                                                               | Implemented       | CSP must be revised if direct BOMI browser calls are ever allowed         |
| Analytics/consent   | None                                                                                                                 | Missing           | Owner decision and consent if introduced                                  |
| Customer accounts   | None                                                                                                                 | Missing           | Guest-only first; accounts are a separate product decision                |
| Payments            | None                                                                                                                 | Missing           | Provider, hosted collection, webhook, reconciliation, refunds             |
| Notifications       | None                                                                                                                 | Missing           | Email/SMS provider and templates                                          |

### 3.4 Separation between presentation and data/service layers

**Strengths:**

- `src/types/index.ts` defines domain types independently of demo records.
- `src/services/contracts.ts` defines catalogue, menu, cart, order, enquiry, business-info and careers interfaces.
- `src/services/server.ts` and `src/services/client.ts` split server reads from browser interactions.
- Pages/components generally consume services or props rather than importing `src/data/*` directly (ESLint enforces this).
- Demo adapters clone data and revalidate cart/order lines from catalogue IDs rather than trusting prices.
- Money is integer kobo; currency is explicit.
- The demo adapters already reject tampered prices/options by rebuilding from product IDs.

**Limitations:**

- There are no Next.js route handlers or Server Actions. A live BOMI adapter has no server transport yet.
- `src/services/client.ts` still binds directly to demo adapters, which import local data into client bundles. A live implementation must not import BOMI server code or secrets into the browser.
- Error handling is mostly prose `Error`; there is a `ServiceError` taxonomy in contracts but it is not consistently used by demo adapters.
- The order type only permits `status: "demonstration"`; production statuses require deliberate type extension.
- `Product.variations` uses local option IDs and price deltas, not canonical BOMI variant IDs.
- `DeliveryOption` is a single flat charge; no zones, slots, capacity or minimum order.
- `OpeningHours` is display-only.
- `OrderService.getOrder(reference)` is local-browser lookup; it is not a secure production access model.

### 3.5 What changes are required to connect to BOMI — without rebuilding the UI

1. Keep the existing pages and components.
2. Add server-side BOMI adapters behind the existing contracts.
3. Add Next.js route handlers or Server Actions as the browser-facing BFF:
   - catalogue/config reads can be server components with caching;
   - quote/submit/status calls go through route handlers.
4. Replace local catalogue data with BOMI DTOs mapped into `Product`, `ProductCategory`, `BusinessInfo`.
5. Extend the domain model for:
   - canonical product/variant IDs;
   - quote IDs/revisions;
   - order statuses and customer-safe events;
   - guest access token;
   - real fulfilment slots/zones.
6. Replace `OrderService` demo persistence with BOMI submission and status lookup.
7. Remove the demonstration acknowledgement and demo labels only when live transmission and policies are approved.
8. Keep local cart persistence as a non-authoritative display cache.

### 3.6 Existing tests and documentation

The D Sams repository contains its own detailed assessment and QA documents. They report:

- 49 unit/adapter tests and 7 pure checkout tests at one point;
- 166 Playwright tests across 375/768/1440 px in a later run;
- successful production builds;
- live deployment verification with zero console errors, zero failed subresources and no horizontal overflow;
- a CSP and security-header pass;
- known gaps: no real backend, no payment, no accounts, no real enquiry/application transmission, owner content still pending.

I did **not** rerun the D Sams test suites during this assessment. The figures above are documented evidence in the repository, not fresh execution results.

### 3.7 Live deployment observations

A read-only HTTP check of `https://dsamsovenandtable.com` on 13 December 2026 returned:

- HTTP 200 with `server: Vercel`;
- HSTS, CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`;
- `www.dsamsovenandtable.com` → `308` to the apex domain;
- indexable public pages and `robots.txt` disallowing cart/checkout/confirmation.

The live site therefore already demonstrates the customer experience and deployment shape that the integration should preserve.

### 3.8 Repository and secret hygiene findings

- `DSams Oven & Table/` is a nested Git repository and is currently untracked by the BOMI repo. BOMI cannot version its files normally in this state.
- It has its own `package-lock.json`, `node_modules`, `.next`, Playwright reports and test results. It is not a BOMI workspace package.
- `.env.local` is git-ignored, which is correct. However, its comment block appears to record service-account credentials in plaintext. Those values are not repeated here. They should be removed from the workstation, rotated where applicable, and never copied into the integrated app.
- The D Sams `.gitignore` also ignores `.env.example`, which prevents the sample environment contract from being tracked. That should be corrected in that repository, separately.

### 3.9 Owner decision on D Sams launch status

D Sams remains a **demonstration storefront**. The current acknowledgement, sample-data labels and “no real order” messaging must stay until BOMI commerce is implemented and verified. No live customer order, payment or real enquiry/application transmission should be enabled as part of architecture work.

This means the integration should proceed in a reversible way:

- preserve the current public demo;
- add live adapters behind a feature flag or environment-specific mode;
- test against BOMI sandbox/disposable data first;
- switch a controlled staging storefront on before the public D Sams production storefront;
- keep the ability to return to the demo if verification fails.

### 3.10 Application boundary and repository treatment

`DSams Oven & Table/` is an **independent frontend application** located inside the BOMI repository root for workspace convenience only.

Its location does not make it:

- a BOMI module;
- a subdirectory or component of `apps/web`;
- part of the BOMI operator PWA;
- a package that should be merged into BOMI's application architecture;
- an implementation of Storefront Commerce.

Its independent application identity, build assumptions, dependencies, authentication model and deployment lifecycle are unchanged by its location.

The integration path is:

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

The browser communicates with D Sams, not directly with privileged BOMI services. D Sams uses narrowly scoped storefront credentials server-side. It must never expose BOMI operator tokens, Supabase service-role keys, database credentials, unrestricted internal API credentials or storefront service secrets to browser code.

D Sams is not merged into `apps/web`, does not inherit BOMI operator authentication, and may retain independent build, test, release and deployment lifecycles. The current nested directory arrangement is a workspace/repository arrangement, not an architectural integration decision. Any future extraction into a separate repository is a separate repository-management decision and must not alter the API-based integration boundary.

---

## 4. Current BOMI architecture assessment

### 4.1 Runtime architecture

```mermaid
flowchart LR
  Operator[Operator or customer] --> Web[Next.js PWA on Vercel]
  Web -->|same-origin /api/bomi proxy| Api[NestJS API on Render]
  Web -->|Supabase Auth session| Auth[Supabase Auth]
  Api -->|verify JWT| Auth
  Api -->|bomi_app transaction + RLS| Db[(Supabase PostgreSQL)]
  Api -->|presigned upload/download| R2[Private Cloudflare R2 evidence]
```

- The browser talks to the BOMI web app on Vercel.
- The web app proxies authenticated calls to NestJS through `/api/bomi/*`.
- NestJS verifies a Supabase access token, maps the subject to a BOMI `user_accounts` row, selects one active tenant membership, sets transaction-local GUCs, assumes `bomi_app`, and relies on RLS plus explicit permission checks.
- The browser never receives the database password, service role or R2 secret.
- Public form links use a separate `PublicRequestRunner`: no actor/tenant GUC, `SECURITY DEFINER` form functions, hashed expiring token.

### 4.2 Authentication and tenancy

| Concern                    | Current BOMI behaviour                                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Identity                   | Supabase Auth access token (HS256 operator bridge; ES256/RS256 via JWKS for customer Auth)                     |
| Tenant selection           | Explicit `x-tenant-id`; must match an active membership                                                        |
| Request role               | `bomi_app`, `NOSUPERUSER`, `NOBYPASSRLS`                                                                       |
| Tenant isolation           | RLS + active membership checks on every tenant table                                                           |
| Scope                      | Exact node (`tenant`, `legal_entity`, `business`, `brand`, `branch`, `location`); parent grants do not inherit |
| Public unauthorised access | Only health and public form token endpoints                                                                    |
| Service-to-service auth    | **Missing**                                                                                                    |
| Customer identity          | Supabase Auth customer login exists, but retail/restaurant customers are not modelled as customer records      |
| Registration               | Disabled                                                                                                       |
| CORS                       | No permissive CORS is configured; browser traffic uses the same-origin proxy                                   |
| Rate limiting              | **Missing** in source (`@nestjs/throttler` or equivalent absent)                                               |
| API versioning             | `/api/v1/...` route prefix; no formal public contract/versioning process yet                                   |
| OpenAPI                    | Swagger `/docs` exists; contract discipline is not yet a public-commerce contract                              |

### 4.3 Capability assessment

The table below distinguishes **implemented/existing** from **partial** and **missing**. “Existing” means source code and schema are present; it does not mean the capability is commercially complete.

| Capability                       | Existing BOMI implementation                                                                    | Status                               | Storefront relevance                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------- |
| Tenant/business/branch hierarchy | `tenants`, `legal_entities`, `businesses`, `brands`, `branches`, `locations`; organisation APIs | **Existing**                         | Storefront must bind to a tenant + business/branch, not just a tenant                     |
| Permissions and exact scopes     | Permission catalogue, grant tables, RLS, `requirePermission`                                    | **Existing**                         | Internal storefront administration can reuse this                                         |
| Membership/workforce             | tenant memberships, workforce members, departments, teams, positions, employments, assignments  | **Existing**                         | Storefront staff operations can reuse                                                     |
| F&B products                     | `fb_products` with name, optional inventory item, scope                                         | **Partial**                          | No price, slug, description, image, category, variants, availability or publication state |
| F&B recipes                      | `fb_recipe_lines` linking products to inventory items                                           | **Existing**                         | Production/stock, not customer catalogue                                                  |
| F&B menus                        | `fb_menus`, `fb_menu_products`                                                                  | **Partial**                          | Named sets only; no price, service period, availability or publication                    |
| Inventory                        | items, locations, movements, counts                                                             | **Existing**                         | Availability/stock source can be adapted                                                  |
| F&B service orders               | `fb_service_orders` (description, amount, currency, scope), lines (product, quantity)           | **Partial**                          | No customer, fulfilment, status, public reference or line price                           |
| F&B operations                   | production batches, consumptions, waste, dispatch, returns, settlement                          | **Existing**                         | Kitchen/ops projection candidate                                                          |
| Finance                          | ledger accounts, journals, invoices, payments, budgets, commitments                             | **Existing**                         | Payment/reconciliation target; no provider integration                                    |
| Procurement                      | suppliers, requisitions, orders, receipts, invoice matches                                      | **Existing**                         | Not a customer storefront order                                                           |
| Reporting                        | management reports, exceptions, sources, assurance                                              | **Existing**                         | Storefront sales reporting needs new metrics                                              |
| Workflow                         | tasks, decisions, escalations, delegations                                                      | **Existing**                         | Order acceptance/approval could use workflow tasks                                        |
| Evidence/audit                   | evidence objects, annotations, audit events, R2 presign                                         | **Existing**                         | Audit trail for orders/payments; private evidence is not public media                     |
| Forms                            | versioned templates/instances, public token links, approvals, daily expense                     | **Existing**                         | Useful public-token precedent; not a commerce order store                                 |
| Customers                        | No retail/restaurant customer table; hospitality `hospitality_guests` has display name only     | **Missing**                          | New customer model required                                                               |
| Storefront registry              | None                                                                                            | **Missing**                          | New                                                                                       |
| Commerce catalogue               | None outside minimal F&B records                                                                | **Missing**                          | New                                                                                       |
| Public quote/order API           | None                                                                                            | **Missing**                          | New                                                                                       |
| Order status/tracking            | No customer-safe status; F&B has separate settlement/dispatch/return facts                      | **Missing**                          | New                                                                                       |
| Delivery zones/slots             | No delivery model; only dispatch description                                                    | **Missing**                          | New                                                                                       |
| Payments                         | Internal payment records only                                                                   | **Partial / missing provider**       | New provider/webhook/reconciliation layer                                                 |
| Notifications                    | No live email/SMS path for orders; temporary Auth email only                                    | **Missing**                          | New                                                                                       |
| Public media                     | Private R2 evidence bucket                                                                      | **Missing for public product media** | New public media path                                                                     |
| Service auth/rate limits         | None                                                                                            | **Missing**                          | New                                                                                       |

### 4.4 Important source-level observations

- `fb_service_orders.amount` is manually entered; `fb_service_lines` store product and quantity but **no unit price or line total**. They cannot be used as a priced customer order without extension.
- `fb_products` has no price, slug, description, category, image, availability, tax or variant data.
- `fb_menus` has no price or service period.
- `inventory_items` has no SKU column, despite an operational read route listing `sku` as a searchable column; that is a latent inconsistency to resolve before building catalogue search.
- `finance_payments` has no provider, provider reference, webhook event or idempotency fields.
- `hospitality_guests` deliberately does not store contact details or identity documents.
- `operational-read` routes expose raw table rows to authenticated, permissioned operators. They are not a public API and must not be exposed to a storefront.
- The only unauthenticated business endpoint is the public form token route. It is a useful pattern for expiring, hashed public links, but it is not a commerce API.

### 4.5 Customer identity and account gap

BOMI has a Supabase Auth customer path, but it is designed to resolve an **authorised tenant member** through `user_accounts` + active `tenant_memberships`. That is not the same as a retail/restaurant customer.

A storefront customer should not need:

- a tenant membership;
- an internal operator role;
- a workforce record;
- any tenant permission.

The commerce core therefore needs a separate customer-account concept, linked to Supabase Auth only when the customer chooses to register. Guest customers need a customer record and order-access token without any Auth account.

### 4.6 Delivery and geography gap

BOMI has physical `locations`, but no customer-facing geographic hierarchy, delivery service areas, zones, fees, slots, cut-off times or capacity. `fb_dispatches` records a dispatch description; it does not model destination coverage or delivery scheduling.

The storefront delivery model must therefore be new, core-level configuration, not an F&B-only table and not a D Sams hardcode.

---

## 5. Existing integration capabilities available in BOMI

### 5.1 Reusable foundations

| Foundation                  | Why it matters                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------- |
| Tenant/business/scope model | A storefront can be bound to a business/branch and use the same authority model        |
| RLS and `bomi_app`          | Public commerce can run under the same non-superuser request role, not a bypass role   |
| Exact-node permissions      | Storefront administration can be granted at the right business/branch                  |
| Audit events                | Order placement, status changes and payment events can be audited                      |
| Workflow tasks              | Order acceptance/review can reuse the existing task/decision engine                    |
| Finance ledger              | Paid orders can settle through the shared ledger                                       |
| Inventory                   | Availability can be derived from stock movements, with explicit reservations if needed |
| F&B operations              | A paid storefront order can create a kitchen/service projection                        |
| R2                          | Private evidence remains private; public media requires a separate path                |
| Forms public token          | Precedent for hashed, expiring public access tokens                                    |
| Next.js proxy               | Precedent for keeping API credentials server-side                                      |

### 5.2 Existing APIs that are useful but not sufficient

| Existing API                                    | Limitation for storefront                                                                             |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `GET /api/v1/operational/fb/products`           | Authenticated staff permission; raw rows; no price/media/variants                                     |
| `POST /api/v1/food-and-beverage/service-orders` | Staff session + `food_and_beverage.record_service`; no public caller, customer, idempotency or status |
| `GET /api/v1/operational/fb/service-orders`     | Staff read; not a customer-safe projection                                                            |
| `GET /api/v1/organisation/businesses`           | Staff/tenant context; not public branding/config                                                      |
| `GET /api/v1/forms/public/:token`               | Token-bound form fill only; not catalogue/order                                                       |
| `GET /api/v1/evidence/capabilities`             | Auth required; evidence, not public media                                                             |

### 5.3 What should not be reused directly

- Do not expose `operational-read` or `business-control` endpoints to anonymous customers.
- Do not use the Supabase service role at runtime for storefront requests.
- Do not use a tenant `access.manage_grants` token as a storefront credential.
- Do not treat the public form token as an order access token without a separate design.
- Do not store product images in the private evidence bucket without a deliberate public-media decision.

---

## 6. Missing capabilities and dependencies

### 6.1 Missing platform capabilities

1. **Storefront registry** — one row per storefront: tenant, business/branch, slug, custom domain, status, branding, fulfilment config, published revision.
2. **Storefront client credentials** — hashed secret, rotation, allowed origins, status, rate limits.
3. **Commerce catalogue** — categories, products, variants/options, media, descriptions, prices, tax, availability, publication and revision.
4. **Menu/service-period model** — menu price overrides, availability windows, meal periods.
5. **Customer model** — guest customer record, normalized phone/email, optional registered account, profile, addresses, consent/policy versions, retention, order history.
6. **Nigerian geography/delivery model** — country/state/LGA/town/area, service areas, zones, fees, minimums, free thresholds, slots, cut-offs, capacity, branch rules.
7. **Quote engine** — server reprice, availability check, delivery/collection validation, quote expiry/revision.
8. **Order model** — public reference, storefront/tenant/scope, customer, lines, totals, status, fulfilment, idempotency, guest token.
9. **Order event history** — customer-safe status timeline, internal operational notes separated.
10. **Fulfilment model** — delivery zones, fees, minimums, collection slots, capacity/lead time.
11. **Payment model** — provider, intent, webhook event, settlement, refund, reconciliation, idempotency.
12. **Notification model** — email/SMS templates, outbox, retries, delivery receipts.
13. **Public media** — public bucket/CDN or signed media URLs, image rights metadata.
14. **Rate limiting/abuse protection** — IP/storefront/route limits, bot challenge, order velocity.
15. **Storefront admin UI** — branding, catalogue, prices, availability, fulfilment, orders, status.
16. **Public API contract/versioning** — stable DTOs, error taxonomy, OpenAPI.

### 6.2 Dependency order

```mermaid
flowchart TD
  A[Storefront registry + service auth] --> B[Commerce catalogue + media]
  B --> C[Public config/catalogue reads]
  C --> D[Authoritative quote]
  D --> E[Order submission + idempotency]
  E --> F[Order status + customer tracking]
  E --> G[F&B/kitchen projection]
  E --> H[Finance/payment link]
  H --> I[Payment provider + webhooks]
  F --> J[Notifications]
  B --> K[Storefront admin UI]
  E --> L[Storefront order admin UI]
  A --> M[Multi-storefront template]
```

Phase 1 can proceed without payments. Phases 2–3 can proceed without order submission. Order submission must not be connected to live payments until the order/audit/status model is stable.

### 6.3 Owner-decided capabilities added to the plan

| New capability                                               | Why it is required now                                                           | Dependency                                      |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------- |
| Storefront registry + service credentials                    | Bind D Sams and future storefronts to the correct tenant/business/domain         | Core tenancy                                    |
| Commerce catalogue + variants + media + prices + publication | Authoritative product data for any storefront model                              | Core catalogue, public media                    |
| Customer record + guest token                                | Guest checkout without creating tenant memberships                               | Commerce core                                   |
| Optional customer account + consent                          | Registered customer profile/history without compulsory registration              | Supabase Auth customer path, new customer model |
| Consent versions/evidence                                    | Registration policy proof; guest privacy notice version on order                 | Legal/owner policy                              |
| Nigeria geography + service areas                            | Configurable delivery coverage; no hardcoded Ebonyi data                         | New geography/reference data                    |
| Delivery zones/slots/capacity/cut-offs                       | Customer sees only genuinely available options                                   | Geography + branch config                       |
| Product/catalogue permission model                           | Explicit create/edit/media/category/price/variant/availability/publish authority | Existing permission/grant architecture          |
| Shared template + custom frontend contract                   | Support both business models on one commerce core                                | Commerce API + design system                    |
| Provider abstraction                                         | Add Monnify now, other providers later without redesign                          | Commerce payment core                           |

### 6.4 Revised dependency order

```mermaid
flowchart TD
  A[Storefront registry + service auth] --> B[Commerce catalogue + media + permissions]
  A --> C[Customer model + guest token]
  A --> D[Nigeria geography + delivery config]
  B --> E[Public catalogue/config reads]
  C --> F[Guest checkout + consent]
  D --> F
  E --> G[Authoritative quote]
  F --> G
  G --> H[Order submission + idempotency]
  H --> I[Order operations + customer status]
  H --> J[F&B/kitchen projection]
  C --> K[Optional customer accounts]
  K --> L[Profile/history/saved addresses]
  H --> M[Finance/payment link]
  M --> N[Monnify/provider adapter]
  I --> O[Notifications]
  B --> P[Storefront admin UI]
  A --> Q[Shared storefront template]
```

Phases 1 and 2 can proceed independently of payments. Guest checkout can proceed before registered accounts. Registered accounts can proceed before payments. The Monnify adapter should not block catalogue, delivery, guest checkout or order operations.

---

## 7. Hosting architecture comparison

### 7.1 Options

| Criterion                  | A — Independent deployment per business | B — Shared multi-tenant storefront            | C — Hybrid                               |
| -------------------------- | --------------------------------------- | --------------------------------------------- | ---------------------------------------- |
| Preserve D Sams frontend   | **High**                                | Low/medium — likely rebuild or heavy refactor | **High**                                 |
| Multi-tenant scalability   | Low/medium — duplicate apps             | **High**                                      | **High**                                 |
| Business-specific branding | Full custom per app                     | Template-driven; custom theming limited       | Custom apps + template                   |
| Custom domains             | Per project/domain                      | Wildcard/registry-based                       | Both                                     |
| Deployment complexity      | High per business                       | Low per new business                          | Medium                                   |
| Operating cost             | Higher per business                     | Lower per business                            | Medium                                   |
| Performance                | Good                                    | Good if well cached                           | Good                                     |
| Security                   | Depends on each app                     | One hardened app                              | Shared API + independent frontends       |
| Maintainability            | Fragmented                              | Centralised                                   | Shared contract, independent UI          |
| Version management         | Independent                             | One version                                   | Independent UI + versioned API           |
| Industry breadth           | Any custom app                          | Template must handle all industries           | Custom where needed; template for common |
| Onboarding new business    | Rebuild/deploy each                     | Fast                                          | Fast for template; custom when needed    |

### 7.2 Recommendation

**Option C — Hybrid.**

Why:

- It preserves the existing D Sams investment.
- It creates one authoritative commerce API and one security model.
- It allows D Sams to keep its own domain and release cadence.
- It allows future businesses to use a shared storefront template without forcing D Sams into it.
- It avoids duplicating backend logic per business.
- It fits BOMI’s Universal Core + industry modules architecture: storefront commerce is a core capability; D Sams is a deployment, not the module.

Option A alone would duplicate infrastructure and security work per business. Option B alone would discard or heavily rewrite the D Sams frontend. Option C uses the right level of independence.

### 7.3 Two storefront product models under Option C

| Model                                  | Description                                                                                                                                  | Frontend                                             | Shared BOMI services                                                       |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------- |
| **Model A — Shared BOMI template**     | BOMI provides a configurable storefront application with branding, logo, business info, catalogue, pricing, fulfilment, contact and policies | One shared app, multiple tenants/storefronts by host | Registry, catalogue, orders, customers, payments, operations, admin        |
| **Model B — Custom business frontend** | Business retains or commissions a custom frontend, such as D Sams                                                                            | Separate app/deployment/domain                       | Same public commerce API, tenancy, catalogue, orders, payments, operations |

Both models must share:

- tenant/storefront resolution;
- catalogue/pricing/availability authority;
- customer and consent model;
- quote/order/idempotency/order-token model;
- delivery configuration;
- payment abstraction and reconciliation;
- audit and operations integration.

The shared template should be configuration-driven, not a hardcoded D Sams clone. A custom frontend should consume the same versioned contract, not internal tables.

---

## 8. Recommended hosting and deployment model

### 8.1 Components

| Component                | Recommendation                                                     | Notes                                                                   |
| ------------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| BOMI management app      | Keep `apps/web` on Vercel                                          | Authenticated operators, no storefront customers                        |
| BOMI API                 | Keep NestJS on Render; add a `storefront`/`commerce-public` module | Same DB, same RLS role; no second backend initially                     |
| D Sams storefront        | Keep separate Vercel project and repo                              | Custom frontend, own domain, own release cadence                        |
| Future shared storefront | New Vercel project using a reusable template                       | Consumes same commerce API                                              |
| Database                 | Supabase PostgreSQL                                                | Commerce core tables in same tenant model                               |
| Storefront credentials   | HMAC secret in D Sams server environment                           | Never `NEXT_PUBLIC_*`, never browser                                    |
| Customer auth            | Supabase Auth + separate `commerce_customers`/customer runner      | Do not grant tenant membership or operator permissions                  |
| Geography/delivery       | BOMI commerce configuration                                        | Canonical state/LGA + business localities/areas, zones, slots, capacity |
| Catalogue admin          | BOMI PWA/API using existing permissions                            | Fine-grained create/edit/media/price/variant/availability/publish       |
| Product media            | Separate public R2 bucket/prefix or Vercel image CDN               | Do not use private evidence bucket as public media                      |
| Payments                 | Provider-hosted checkout; BOMI-owned webhook endpoint              | No provider secret in storefront; Monnify adapter behind abstraction    |
| Notifications            | Resend or approved provider; BOMI outbox                           | Storefront displays status, not authoritative sender                    |

### 8.2 Request path

```mermaid
sequenceDiagram
  participant C as Customer browser
  participant S as D Sams Next.js (Vercel)
  participant B as BOMI Commerce API (Render)
  participant D as Supabase PostgreSQL (RLS)
  participant P as Payment provider

  C->>S: HTTPS page / route handler (same origin)
  S->>B: Signed server-to-server request
  B->>D: bomi_app + tenant/storefront context + RLS
  D-->>B: publishable catalogue / quote / order
  B-->>S: safe DTO
  S-->>C: HTML / JSON (no BOMI secret)
  P-->>B: Signed webhook
  B->>D: payment event + reconciliation
```

### 8.3 Why the D Sams server must be the BFF

- D Sams CSP is `connect-src 'self'`. Direct browser calls to BOMI would violate it unless CSP is widened.
- BOMI has no browser CORS configuration; adding one would increase attack surface.
- The storefront secret must never reach the browser.
- D Sams can cache/revalidate catalogue reads and shape safe DTOs.
- D Sams can preserve its existing origin, cookies and route structure.

### 8.4 Owner-confirmed hosting direction

The owner has confirmed that BOMI should own shared commerce infrastructure while each business may keep its own customer experience. The recommended deployment therefore remains:

- BOMI management PWA: internal operations.
- BOMI commerce API: shared public-commerce boundary.
- D Sams storefront: separate customer experience.
- Future shared storefront template: optional for businesses that do not need a custom frontend.

This is not a decision to merge D Sams into BOMI. It is a decision to keep one authoritative commerce core behind multiple customer surfaces.

---

## 9. Proposed end-to-end system architecture

```mermaid
flowchart TB
  subgraph Customer
    Browser[Customer browser]
  end
  subgraph DSams[DSams Vercel project]
    Next[Next.js storefront]
    BFF[Route handlers / server actions]
  end
  subgraph BOMI[BOMI platform]
    Admin[Next.js management PWA]
    API[NestJS API]
    Commerce[Commerce public module]
    Ops[F&B / finance / inventory / workflow]
    Storefronts[Storefront registry]
  end
  subgraph Data[Data and services]
    DB[(Supabase PostgreSQL + RLS)]
    Auth[Supabase Auth]
    R2[Private evidence R2]
    Media[Public product media]
    Geo[Nigeria geography + delivery config]
    Pay[Monnify/provider]
    Mail[Email/SMS provider]
  end
  Browser -->|same origin| Next
  Next --> BFF
  BFF -->|signed storefront request| Commerce
  Browser -->|optional customer login| Auth
  Admin -->|operator auth| API
  API --> DB
  Commerce --> DB
  Commerce --> Storefronts
  Commerce --> Ops
  Commerce --> Geo
  Commerce --> Pay
  Pay -->|verified webhook| Commerce
  Commerce --> Mail
  API --> R2
  Commerce --> Media
  Storefronts --> DB
```

### 9.1 Boundary rules

1. The storefront browser never calls BOMI directly.
2. The storefront server never receives a BOMI admin token or Supabase service role.
3. The storefront service credential is scoped to one storefront + tenant + business.
4. BOMI public commerce DTOs are safe projections; internal tables are not exposed.
5. Storefront presentation assets and UI state are owned by D Sams.
6. Business data, prices, availability, orders, customer records, payments and status are owned by BOMI.

---

## 10. Customer journey and data flow

| Step                   | Customer experience                                        | D Sams responsibility                    | BOMI responsibility                               | Source of truth                              |
| ---------------------- | ---------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------- | -------------------------------------------- |
| 1. Open storefront     | Branded home/menu                                          | Presentation, routing, SEO, local assets | Storefront config, branding, published revision   | BOMI config; D Sams renders                  |
| 2. Browse catalogue    | Categories/products/search                                 | Cache, filter/sort UI                    | Published categories/products/prices/media        | BOMI                                         |
| 3. Product detail      | Options, price, availability                               | Display and selection                    | Variant/price/availability/quote rules            | BOMI                                         |
| 4. Add to cart         | Local basket                                               | Cart state and display snapshot          | No order yet                                      | D Sams cart                                  |
| 5. Choose location     | State/LGA/town/area                                        | Form UX and location selector            | Geography/service-area validation                 | BOMI                                         |
| 6. Checkout details    | Guest details, delivery/collection, timing, consent notice | Form UX/validation                       | Customer/consent/fulfilment validation            | BOMI after submission; D Sams pre-validation |
| 7. Delivery/collection | Available fees/slots/cut-offs                              | Display options                          | Zone/slot/capacity/fee calculation                | BOMI                                         |
| 8. Quote               | Review totals and changes                                  | Request quote via BFF                    | Reprice, availability, fees, quote revision       | BOMI                                         |
| 9. Submit order        | Confirmation                                               | Send quote revision + idempotency key    | Create canonical order, reference, token          | BOMI                                         |
| 10. Optional account   | Register/login after or before checkout                    | Auth UI/BFF                              | Customer profile/consent/order history            | BOMI                                         |
| 11. Operate order      | None initially                                             | Show safe status only                    | Acceptance, preparation, ready/dispatch, complete | BOMI                                         |
| 12. Payment (later)    | Hosted checkout                                            | Redirect only                            | Intent, webhook, reconciliation, receipt          | BOMI/provider                                |
| 13. Track              | Status page/link                                           | Display safe events                      | Status event projection                           | BOMI                                         |
| 14. Notify             | Email/SMS                                                  | None                                     | Outbox + provider                                 | BOMI                                         |

### 10.1 Order submission flow

1. D Sams server sends the cart as identifiers and intent, never prices.
2. BOMI resolves the storefront, branch and active geographic service area.
3. BOMI validates storefront status, product publication, prices, options, availability, minimums, delivery/collection rules, slot capacity and customer/guest consent.
4. BOMI returns a quote with `quoteId`, `revision`, `expiresAt`, line totals, fees, warnings and available slots.
5. Customer reviews the quote. If prices/availability/fees changed, D Sams shows the change before submission.
6. D Sams server submits `quoteId`, `quoteRevision`, customer details, fulfilment, notes, privacy-notice version and `Idempotency-Key`. If a registered customer is signed in, the customer session is used; otherwise the order remains a guest order.
7. BOMI revalidates the quote revision and slot capacity inside one transaction, creates `commerce_orders` and lines, records an order event, and returns `orderId`, `reference`, `status`, totals and a guest access token.
8. D Sams stores the guest token in an HttpOnly cookie or uses it in a link; it must not expose the token in analytics/logs.
9. BOMI creates an F&B kitchen projection if the storefront is F&B (or a module-specific projection).
10. BOMI writes an audit event.
11. D Sams shows a real confirmation, not a demo success message.
12. If the customer later registers, BOMI may offer to link eligible guest orders after identity verification.

### 10.2 Retry and duplicate prevention

- D Sams generates one idempotency key per checkout attempt and reuses it on timeout/retry.
- BOMI enforces a unique `(storefront_id, idempotency_key)` constraint.
- A repeated request returns the original order, not a second one.
- A new quote revision invalidates the old submission.
- Browser refresh must not create a second order.

---

## 11. Proposed API inventory

### 11.1 Existing APIs

| Endpoint                                   | Method         | Auth                               | Purpose                 | Storefront suitability                     |
| ------------------------------------------ | -------------- | ---------------------------------- | ----------------------- | ------------------------------------------ |
| `/api/v1/auth/session`                     | GET            | Supabase JWT                       | Verified actor + tenant | Internal only                              |
| `/api/v1/tenants`                          | GET            | Supabase JWT                       | Active memberships      | Internal only                              |
| `/api/v1/organisation/*`                   | GET/POST/PATCH | Supabase JWT + permission          | Organisation/grants     | Internal only                              |
| `/api/v1/operational/fb/products`          | GET            | Supabase JWT + F&B read            | Raw F&B product rows    | Not public; incomplete catalogue           |
| `/api/v1/operational/fb/menus`             | GET            | Supabase JWT + F&B read            | Raw menus               | Not public; no price/period                |
| `/api/v1/food-and-beverage/service-orders` | POST           | Supabase JWT + `record_service`    | Staff service order     | Not public; no customer/idempotency/status |
| `/api/v1/operational/fb/service-orders`    | GET            | Supabase JWT + F&B read            | Staff order list        | Not customer-safe                          |
| `/api/v1/forms/public/:token`              | GET/POST       | Hashed expiring token              | Public form fill        | Precedent only                             |
| `/api/v1/evidence/*`                       | GET/POST       | Supabase JWT + evidence permission | Private evidence        | Not public media                           |

### 11.2 Proposed public commerce API

All storefront-to-BOMI calls are signed server-to-server unless explicitly marked public-read. The D Sams browser calls only the D Sams BFF.

#### Storefront configuration

| Endpoint                          | Method | Auth                 | Purpose                                                                              | Validation                            |
| --------------------------------- | ------ | -------------------- | ------------------------------------------------------------------------------------ | ------------------------------------- |
| `/api/v1/storefront/:slug/config` | GET    | Storefront signature | Branding, contact, hours, currency, fulfilment options, policies, published revision | Slug active; storefront status active |
| `/api/v1/storefront/:slug/config` | GET    | Storefront signature | Same as above with `If-None-Match`/ETag                                              | Cache-safe                            |

#### Catalogue

| Endpoint                                         | Method | Auth                 | Purpose                                               | Validation                            |
| ------------------------------------------------ | ------ | -------------------- | ----------------------------------------------------- | ------------------------------------- |
| `/api/v1/storefront/:slug/categories`            | GET    | Storefront signature | Published categories/order                            | Storefront active; revision           |
| `/api/v1/storefront/:slug/products`              | GET    | Storefront signature | Paginated published catalogue; filters                | Cursor/limit; publication; scope      |
| `/api/v1/storefront/:slug/products/:productSlug` | GET    | Storefront signature | Product detail, options/variants, media, availability | Published; storefront product mapping |
| `/api/v1/storefront/:slug/availability`          | GET    | Storefront signature | Availability for product/variant IDs                  | IDs belong to storefront              |
| `/api/v1/storefront/:slug/menus`                 | GET    | Storefront signature | Menu/service-period view                              | Published menu; service period        |

#### Quote and order

| Endpoint                                            | Method | Auth                                   | Purpose                                            | Validation                                                            |
| --------------------------------------------------- | ------ | -------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------- |
| `/api/v1/storefront/:slug/quote`                    | POST   | Storefront signature                   | Reprice/validate cart and fulfilment; return quote | Product/variant IDs, qty, fulfilment, address, slot; no client prices |
| `/api/v1/storefront/:slug/orders`                   | POST   | Storefront signature + idempotency key | Create canonical order from quote                  | Quote/revision, customer, consent, fulfilment, idempotency            |
| `/api/v1/storefront/:slug/orders/:reference`        | GET    | Guest token or signed storefront       | Safe order summary/status                          | Token ownership; no staff notes                                       |
| `/api/v1/storefront/:slug/orders/:reference/events` | GET    | Guest token or signed storefront       | Customer-safe status timeline                      | Same                                                                  |
| `/api/v1/storefront/:slug/orders/:reference/cancel` | POST   | Guest token, policy permitting         | Customer cancellation request                      | Policy/status/time window                                             |

#### Customer accounts and consent

| Endpoint                                          | Method         | Auth                                     | Purpose                                        | Validation                                     |
| ------------------------------------------------- | -------------- | ---------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| `/api/v1/storefront/:slug/policies/current`       | GET            | Storefront signature                     | Current privacy/terms/consent versions         | Published, effective date                      |
| `/api/v1/storefront/:slug/customers/register`     | POST           | Storefront signature + Supabase Auth     | Create/link customer, record policy acceptance | Verified Auth subject, policy version, consent |
| `/api/v1/storefront/:slug/customers/me`           | GET            | Customer session/token                   | Customer profile                               | Customer owns profile                          |
| `/api/v1/storefront/:slug/customers/me`           | PATCH          | Customer session/token                   | Update profile/addresses/consent               | Allowed fields; policy version                 |
| `/api/v1/storefront/:slug/customers/me/addresses` | GET/POST/PATCH | Customer session/token                   | Saved addresses                                | Ownership                                      |
| `/api/v1/storefront/:slug/customers/me/orders`    | GET            | Customer session/token                   | Order history                                  | Customer owns orders                           |
| `/api/v1/storefront/:slug/customers/me/delete`    | POST           | Customer session/token + re-auth         | Request account deletion/anonymisation         | Policy/retention rules                         |
| `/api/v1/storefront/:slug/consents`               | POST           | Storefront signature or customer session | Record guest/account/marketing consent         | Policy version, timestamp, evidence            |

#### Geography and delivery

| Endpoint                                        | Method | Auth                 | Purpose                                             | Validation                                  |
| ----------------------------------------------- | ------ | -------------------- | --------------------------------------------------- | ------------------------------------------- |
| `/api/v1/storefront/:slug/geography/states`     | GET    | Storefront signature | Available Nigerian states                           | Storefront active coverage                  |
| `/api/v1/storefront/:slug/geography/lgas`       | GET    | Storefront signature | LGAs for state                                      | State belongs to storefront coverage        |
| `/api/v1/storefront/:slug/geography/localities` | GET    | Storefront signature | Towns/communities/areas                             | Parent and coverage                         |
| `/api/v1/storefront/:slug/delivery/options`     | POST   | Storefront signature | Available zones/fees/slots for destination and date | Destination, cart minimum, branch, capacity |
| `/api/v1/storefront/:slug/collection/options`   | GET    | Storefront signature | Available collection points/times                   | Branch/status/capacity                      |
| `/api/v1/storefront/:slug/delivery/time-slots`  | GET    | Storefront signature | Available slots and cut-offs                        | Date, zone, capacity                        |

#### Administrative commerce APIs

These are authenticated operator APIs, not public storefront endpoints.

| Endpoint                                     | Method         | Permission                     | Purpose                           |
| -------------------------------------------- | -------------- | ------------------------------ | --------------------------------- |
| `/api/v1/commerce/storefronts`               | GET/POST/PATCH | `commerce.storefront.manage`   | Storefront branding/config/domain |
| `/api/v1/commerce/categories`                | GET/POST/PATCH | `commerce.category.manage`     | Categories                        |
| `/api/v1/commerce/products`                  | GET/POST/PATCH | `commerce.product.create/edit` | Products                          |
| `/api/v1/commerce/products/:id/media`        | POST/PATCH     | `commerce.media.manage`        | Product media                     |
| `/api/v1/commerce/products/:id/variants`     | GET/POST/PATCH | `commerce.variation.manage`    | Options/variants                  |
| `/api/v1/commerce/products/:id/price`        | PATCH          | `commerce.price.manage`        | Prices                            |
| `/api/v1/commerce/products/:id/availability` | PATCH          | `commerce.availability.manage` | Availability/lead time            |
| `/api/v1/commerce/products/:id/publish`      | POST           | `commerce.publish`             | Publish/withdraw                  |
| `/api/v1/commerce/menus`                     | GET/POST/PATCH | `commerce.menu.manage`         | Menus/service periods             |
| `/api/v1/commerce/delivery/zones`            | GET/POST/PATCH | `commerce.delivery.manage`     | Zones/fees/minimums               |
| `/api/v1/commerce/delivery/slots`            | GET/POST/PATCH | `commerce.delivery.manage`     | Slots/cut-offs/capacity           |
| `/api/v1/commerce/orders`                    | GET/PATCH      | `commerce.orders.read/manage`  | Order operations                  |
| `/api/v1/commerce/customers`                 | GET            | `commerce.customers.read`      | Customer support                  |
| `/api/v1/commerce/payments/reconciliation`   | GET/POST       | `commerce.payments.reconcile`  | Reconciliation/refunds            |

#### Payments (later)

| Endpoint                                                    | Method | Auth                               | Purpose                   | Validation                                                          |
| ----------------------------------------------------------- | ------ | ---------------------------------- | ------------------------- | ------------------------------------------------------------------- |
| `/api/v1/storefront/:slug/orders/:reference/payment-intent` | POST   | Guest token + storefront signature | Create provider intent    | Order status `pending_payment`; provider config                     |
| `/api/v1/storefront/payments/webhooks/:provider`            | POST   | Provider signature                 | Confirm/refund/fail event | Provider signature, timestamp, replay protection; no storefront key |
| `GET /api/v1/storefront/:slug/orders/:reference/receipt`    | GET    | Guest token                        | Receipt/payment summary   | Only after confirmed payment                                        |

#### Enquiries and careers (optional)

| Endpoint                                | Method | Auth                              | Purpose                                       |
| --------------------------------------- | ------ | --------------------------------- | --------------------------------------------- |
| `/api/v1/storefront/:slug/enquiries`    | POST   | Storefront signature + rate limit | Custom cake/catering/general enquiry          |
| `/api/v1/storefront/:slug/applications` | POST   | Storefront signature + rate limit | Careers application (separate privacy design) |

### 11.3 D Sams BFF endpoints (Next.js)

| Route                                 | Method    | Purpose                                                              |
| ------------------------------------- | --------- | -------------------------------------------------------------------- |
| `/api/storefront/quote`               | POST      | Server-side quote, including delivery/collection and slot validation |
| `/api/storefront/orders`              | POST      | Server-side order submission with idempotency key                    |
| `/api/storefront/orders/[reference]`  | GET       | Server-side safe status, using HttpOnly guest cookie/token           |
| `/api/storefront/geography`           | GET       | Server-side geography/coverage proxy                                 |
| `/api/storefront/delivery/options`    | POST      | Server-side delivery options                                         |
| `/api/storefront/customers/register`  | POST      | Customer account creation + consent                                  |
| `/api/storefront/customers/me`        | GET/PATCH | Customer profile/addresses/consent                                   |
| `/api/storefront/customers/me/orders` | GET       | Registered customer order history                                    |
| `/api/storefront/enquiries`           | POST      | Server-side enquiry submission                                       |
| `/api/storefront/revalidate`          | POST      | Optional BOMI publish webhook/cache invalidation                     |

### 11.4 Error contract

Use a stable error shape:

```json
{
  "code": "PRICE_CHANGED",
  "message": "Some prices changed. Review the updated total.",
  "fieldErrors": {},
  "retryable": true,
  "requestId": "…"
}
```

Expected codes include `VALIDATION_ERROR`, `PRODUCT_UNAVAILABLE`, `PRICE_CHANGED`, `DELIVERY_UNSUPPORTED`, `SLOT_UNAVAILABLE`, `QUOTE_EXPIRED`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`, `STORE_FRONT_SUSPENDED`, `ORDER_NOT_FOUND`, `PAYMENT_FAILED`, `SERVICE_UNAVAILABLE`.

### 11.5 Direct NestJS public API or dedicated BFF?

**Recommendation:** A dedicated public-commerce module inside NestJS, reached through the D Sams BFF. Do not expose the existing administrative controllers directly. The module should use its own DTOs, its own storefront authentication, its own rate limits and its own bounded queries/functions. A separate service is not justified at current scale; keep one NestJS process but isolate the module and its tests.

---

## 12. Data ownership and source-of-truth model

| Data category                      | Owner                   | Notes                                                             |
| ---------------------------------- | ----------------------- | ----------------------------------------------------------------- |
| Storefront branding/config/copy    | BOMI                    | Business-approved; D Sams renders                                 |
| Categories/products/descriptions   | BOMI                    | Storefront may cache but not own                                  |
| Prices/taxes/fees                  | BOMI                    | Authoritative; client never trusted                               |
| Availability/stock                 | BOMI                    | Derived from inventory/kitchen rules                              |
| Product media metadata             | BOMI                    | Media bytes in approved public storage                            |
| Cart contents                      | D Sams                  | Temporary, non-authoritative                                      |
| Customer details/consent           | BOMI                    | D Sams collects but does not own durable records                  |
| Customer account/profile/addresses | BOMI                    | Optional registered customer; guest record may exist without Auth |
| Consent versions/evidence          | BOMI                    | Policy/version/timestamp/evidence; not repeated each login        |
| Geography/service areas            | BOMI                    | Canonical states/LGAs plus business-managed localities/coverage   |
| Delivery zones/fees/slots/capacity | BOMI                    | Branch/storefront configuration; no frontend hardcode             |
| Orders/lines/totals                | BOMI                    | Canonical sales record                                            |
| Order status/events                | BOMI                    | Internal + customer-safe projections                              |
| Payments/refunds/reconciliation    | BOMI + provider         | Provider owns money movement; BOMI records                        |
| Kitchen/production projection      | BOMI F&B                | Derived from accepted order                                       |
| Enquiries/applications             | BOMI (new)              | D Sams submits; BOMI owns and routes                              |
| Presentation assets                | D Sams                  | Local images/fonts until migrated                                 |
| Analytics/cookies                  | D Sams / owner decision | Consent required if added                                         |

### 12.1 Synchronisation

- BOMI publishes a catalogue revision on change.
- D Sams caches catalogue/config with ETag/revalidate tags or short TTL.
- BOMI can call a signed D Sams revalidation webhook, or D Sams can use time-based revalidation initially.
- A price/availability change after a quote must be shown to the customer before submission.
- D Sams must not maintain a second authoritative catalogue or order database.

### 12.2 Allowed exceptions

- Anonymous cart state.
- In-memory/UI state.
- Short-lived catalogue cache.
- Optimistic availability display with a “confirming” state.
- Local draft form input.
- No local “order placed” record as authority.

---

## 13. Multi-tenant and security architecture

### 13.1 Tenant resolution

A storefront is not a tenant. It is a **surface** of a tenant/business.

Proposed identity chain:

```text
hostname/slug -> storefront row -> tenant_id + business_id (+ branch/location)
```

- The storefront registry maps `dsamsovenandtable.com` to the D Sams storefront row.
- The storefront row carries the tenant/business scope and published config.
- BOMI resolves the storefront from the signed credential, not from a client-supplied tenant id.
- A public request must never be able to select another tenant by changing a header.

### 13.2 Service authentication

Recommended initial model:

- Each storefront has a `storefront_id` and a 256-bit secret.
- D Sams server sends:
  - `X-BOMI-Storefront: <id>`
  - `X-BOMI-Timestamp: <unix seconds>`
  - `X-BOMI-Signature: HMAC-SHA256(secret, method + path + timestamp + sha256(body))`
- BOMI verifies:
  - storefront exists and is active;
  - timestamp within ±5 minutes;
  - signature with constant-time comparison;
  - body hash matches;
  - request is allowed for that storefront/scope.
- Secrets are hashed at rest; rotation supported with an overlap window.
- The secret exists only in the D Sams server environment. It is never a `NEXT_PUBLIC_*` value.

Alternative: a short-lived signed JWT issued to the storefront. HMAC is simpler and avoids building an OAuth/token service. The owner/security decision should confirm the model.

### 13.3 Database execution

- Verify the storefront signature before any SQL.
- `BEGIN`; `SET LOCAL ROLE bomi_app`; set `bomi.tenant_id`, `bomi.storefront_id`; no `bomi.user_account_id`.
- Resolve/validate the storefront and its scope inside SQL.
- Use `SECURITY DEFINER` functions for quote/order creation and status reads, with fixed `search_path`.
- Enforce RLS and explicit functions; never use a superuser or service role.
- Clear GUCs and `RESET ROLE` before returning the connection.
- Reuse the existing public-request safety pattern, but add storefront context and rate limiting.

### 13.4 Security threats and controls

| Threat                | Control                                                                            |
| --------------------- | ---------------------------------------------------------------------------------- |
| Cross-tenant read     | Storefront credential resolves tenant/scope; RLS; no client tenant header          |
| Price manipulation    | Server quote from IDs; reject client prices; quote revision                        |
| Stock overselling     | Availability check + reservation/locking policy; no guaranteed stock from cache    |
| Duplicate orders      | Idempotency key + unique constraint; retry returns same order                      |
| Order enumeration     | Guest token (hashed, high entropy) + short expiry; reference alone is insufficient |
| Customer PII leakage  | Storefront only sees own customer; BOMI admin permissions; retention               |
| Secret leakage        | Server-only secret; no NEXT_PUBLIC; rotation; log redaction                        |
| Webhook spoofing      | Provider signature + timestamp + replay protection                                 |
| Abuse/spam            | Rate limits, bot challenge, body size, order velocity, storefront suspension       |
| Admin API exposure    | Public commerce module only; no operational controllers on anonymous routes        |
| Log leakage           | Do not log bodies/customer data/tokens/presigned URLs                              |
| Cross-storefront data | Storefront-scoped queries/policies; audit storefront_id                            |

### 13.5 Public read security

- Prefer signed server-to-server reads from D Sams.
- If direct browser reads are later required, expose only a narrow read-only catalogue with:
  - CORS allowlist per storefront;
  - rate limiting;
  - no customer/order data;
  - no internal IDs not needed by the UI;
  - cache headers.
- Do not add wildcard CORS to the whole API.

### 13.6 Rate limiting and abuse

Current BOMI source has no rate limiter. Recommended layers:

1. Vercel/Cloudflare edge rate limiting per IP/origin for the storefront.
2. BOMI API per-storefront + per-IP limits on quote/order/enquiry/payment.
3. Per-customer/phone/email velocity checks.
4. Idempotency and duplicate detection.
5. Optional Turnstile/hCaptcha on public order/enquiry forms.
6. Request body size limits and strict schemas.
7. Alerting on spikes, repeated failures and suspicious order patterns.

A Redis dependency is not required initially; a Postgres-backed rate limiter or edge limiter can start. Revisit if measurements justify Redis.

---

---

## 13A. Guest and registered customer architecture

### 13A.1 Customer identity is not tenant membership

A storefront customer is a **commerce customer**, not an operator.

- A customer must not need a `user_accounts` operator row, tenant membership, workforce record or permission grant.
- A customer account is optional.
- Guest checkout creates a customer/order record without an Auth account.
- A registered account links to a Supabase Auth subject and a customer profile.

Recommended data model:

| Entity                                       | Purpose                                                                                            |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `commerce_customers`                         | Tenant-scoped customer profile: name, phone, email, status, created/updated, optional Auth subject |
| `commerce_customer_addresses`                | Saved delivery addresses for registered customers                                                  |
| `commerce_customer_consents`                 | Policy type, version, accepted/rejected, timestamp, evidence                                       |
| `commerce_policy_versions`                   | Publishable privacy/terms/consent versions with effective dates                                    |
| `commerce_order_access_tokens`               | Hashed high-entropy token for guest order tracking, expiry/revocation                              |
| `commerce_order_customers` or order snapshot | Name/phone/email at time of order, so later profile edits do not rewrite history                   |

A customer may exist independently of an account. When the same email is later verified during registration, the system may offer to link eligible guest orders; automatic linkage must never rely on unverified email alone.

### 13A.2 Guest checkout

Guest checkout is the default path:

1. Customer browses and builds a cart.
2. Customer enters name, phone, email, delivery/collection choice and address where required.
3. Customer sees the guest privacy notice and any required order acknowledgement.
4. BOMI creates/uses a guest customer record only as needed to fulfil the order.
5. BOMI returns an order reference plus a high-entropy guest access token.
6. D Sams stores the token in an HttpOnly, Secure, SameSite cookie (or a signed link with a short lifetime).
7. Order lookup requires the token, not merely a predictable reference.
8. The customer can request a fresh tracking link only through an approved verification flow.

A reference such as `DS-2026-000123` is not an access credential. Enumeration must not reveal customer or order data.

### 13A.3 Registered customer accounts

Registered accounts are optional and add:

- order history;
- saved delivery addresses;
- profile management;
- easier repeat ordering;
- optional marketing preferences.

Recommended flow:

1. Customer chooses “Create an account” (never required at checkout).
2. Supabase Auth creates the identity (owner decision required; current BOMI signup is disabled).
3. BOMI creates/links `commerce_customers` to the Auth subject for the relevant tenant.
4. The registration screen presents the privacy/customer-data policy and requires acceptance.
5. BOMI records policy version, timestamp, account/customer id and a non-sensitive evidence reference.
6. Acceptance is not requested again on every login; it is requested again only when the policy version changes or the customer updates consent.
7. Marketing consent is a separate optional checkbox and is not a condition of registration or ordering.

Do not reuse the operator `openAuthorisedSession` path for storefront customers. Use a separate customer-session/customer-request runner that resolves the customer, tenant/storefront and order access without granting operator permissions.

### 13A.4 Consent and privacy model

| Consent                              | Required for order/account?                       | Record                                     |
| ------------------------------------ | ------------------------------------------------- | ------------------------------------------ |
| Order fulfilment privacy notice      | Yes, acknowledged for guest order                 | Notice version, timestamp, order id        |
| Account privacy/customer-data policy | Yes, at registration                              | Policy version, timestamp, customer id     |
| Terms of sale                        | Owner/legal decision; likely required at checkout | Version, timestamp, order id               |
| Marketing email/SMS                  | No                                                | Separate opt-in/opt-out, timestamp, source |
| Analytics/cookies                    | Depending on implementation                       | Consent platform record                    |

Recommended retention principles:

- Collect only what is needed to fulfil the order and support the customer.
- Keep financial/order records for the statutory/accounting period; minimise or redact customer PII where full retention is not required.
- Keep guest tracking tokens short-lived; allow regeneration after verification.
- Provide account deletion/anonymisation, with a documented exception for legally required financial records.
- Do not put customer PII in URLs, logs, analytics events or error payloads.
- Document retention periods with the owner/legal adviser before go-live.
- Use NDPR-aligned notices and processor terms; confirm Monnify/other provider roles.

### 13A.5 Customer account open questions

- Whether customer self-registration is enabled or invitation/magic-link only.
- Whether one customer identity can order across multiple BOMI businesses or remains per-tenant.
- How guest orders are linked after registration (verified email/phone; support-assisted).
- Exact retention periods and deletion/anonymisation rules.
- Whether saved payment methods are ever offered (not recommended initially).

---

## 13B. Nigerian delivery configuration

### 13B.1 Required hierarchy

The owner requires a configurable hierarchy:

```text
Country -> State -> Local Government Area -> Town/Community -> Area/Neighbourhood
```

For the initial rollout, Nigeria is the country and Ebonyi State is the first operating state. Fees, schedules, slots and capacity must be configuration, not frontend code.

### 13B.2 Maintained dataset vs administrator-controlled structure

| Approach                               | Advantages                                                          | Disadvantages                                                                                                                                        | Recommendation                                                     |
| -------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Maintained Nigerian geographic dataset | Broad state/LGA coverage; fewer typos; reusable across businesses   | Licensing/update ownership; LGA/town naming inconsistencies; community/neighbourhood granularity varies; dataset may not match local operating names | Use for canonical country/state/LGA seed only                      |
| Administrator-controlled hierarchy     | Matches actual service areas and local names; simple to start       | Data-entry burden; inconsistent naming; duplicate/invalid entries; harder to reuse across businesses                                                 | Use for business-specific towns/areas/aliases and service coverage |
| Hybrid                                 | Canonical state/LGA baseline + business-managed local areas/aliases | Requires validation and a small governance process                                                                                                   | **Recommended**                                                    |

Recommended model:

- Seed/version canonical `geo_countries`, `geo_states` and `geo_lgas` from a reviewed Nigerian reference source.
- Allow each business to define `geo_localities`/`geo_neighbourhoods` and aliases within its operating areas.
- Validate customer-selected locations against the storefront’s active service areas.
- Do not allow free-text-only delivery addresses to determine eligibility.
- Do not hardcode Ebonyi LGAs, towns, fees or schedules in the D Sams frontend.

### 13B.3 Delivery configuration entities

| Entity                                    | Purpose                                                                                        |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `geo_countries`, `geo_states`, `geo_lgas` | Canonical geography                                                                            |
| `geo_localities`, `geo_neighbourhoods`    | Local town/community/area names and aliases                                                    |
| `storefront_service_areas`                | Storefront/business active coverage by geography                                               |
| `delivery_zones`                          | Zone name, service area mapping, fee, free-delivery threshold, minimum order, currency, status |
| `delivery_slots`                          | Day/date, start/end, order cut-off, capacity, branch/location                                  |
| `collection_points`                       | Branch/location collection configuration                                                       |
| `fulfilment_profiles`                     | Branch-specific delivery/collection rules                                                      |
| `delivery_capacity_reservations`          | Slot capacity consumed by accepted orders                                                      |

### 13B.4 Required rules

- Active/inactive service areas.
- Delivery fee.
- Free-delivery threshold, where applicable.
- Minimum order value, where applicable.
- Available delivery days.
- Delivery time slots.
- Order cut-off times.
- Maximum orders/delivery capacity per slot.
- Collection options.
- Branch-specific rules.
- Only show options genuinely available for the selected destination and time.

### 13B.5 Customer flow

1. Customer selects state, LGA, town/community, area.
2. BOMI returns only active service areas/zones for that storefront/branch.
3. Customer selects delivery or collection.
4. BOMI returns available dates/slots and fees.
5. Quote validates the selection and reserves/checks capacity.
6. Order submission revalidates capacity inside the transaction.
7. If a slot fills, the customer receives a clear alternative list.

### 13B.6 Delivery open questions

- Which Nigerian geographic reference source and licence will be used.
- Whether the owner wants LGA/town coverage or street-level zones.
- Delivery fees, minimums, free thresholds and fee bearer.
- Cut-off times, lead times, capacity and blackout dates.
- Whether third-party dispatch is integrated later.
- Whether multiple branches share zones or each branch has independent rules.

---

## 13C. Catalogue and pricing authority

### 13C.1 Principle

Catalogue, pricing and availability remain authoritative in BOMI. The storefront only retrieves and displays approved data. Product management must use BOMI’s existing roles, permissions and exact-scope grants.

No automatic self-assignment. No parallel access-control system. No storefront-side price authority.

### 13C.2 Proposed permission set

Add catalogue/commerce permissions to the existing permission catalogue and grant architecture, not a separate auth system. Exact codes are proposals subject to BOMI naming review.

| Permission                     | Capability                                         |
| ------------------------------ | -------------------------------------------------- |
| `commerce.catalogue.read`      | Read draft/published catalogue in administration   |
| `commerce.product.create`      | Create products                                    |
| `commerce.product.edit`        | Edit product basics/descriptions                   |
| `commerce.media.manage`        | Upload/replace product images                      |
| `commerce.category.manage`     | Manage categories                                  |
| `commerce.price.manage`        | Set base prices and option deltas/absolute prices  |
| `commerce.variation.manage`    | Manage option groups/options                       |
| `commerce.availability.manage` | Set availability, lead time, stock rules           |
| `commerce.publish`             | Publish/withdraw products/menus                    |
| `commerce.menu.manage`         | Manage menus/service periods                       |
| `commerce.delivery.manage`     | Manage service areas, zones, fees, slots, capacity |
| `commerce.orders.read`         | Read customer orders                               |
| `commerce.orders.manage`       | Accept/reject/prepare/ready/complete               |
| `commerce.customers.read`      | Read customer records (privacy-controlled)         |
| `commerce.payments.reconcile`  | Reconcile provider payments                        |
| `commerce.storefront.manage`   | Branding/config/domain settings                    |

Existing F&B permissions such as `food_and_beverage.manage_catalogue` can remain the operational F&B catalogue grant. The commerce core needs finer publication/pricing/media/availability authority so a product editor is not automatically a publisher or price manager.

### 13C.3 Grant and role model

- New permission codes live in the existing `permissions` catalogue.
- Grants use the existing exact-scope grant administration and roles.
- Add role templates such as:
  - Catalogue editor;
  - Pricing manager;
  - Media editor;
  - Publisher;
  - Storefront administrator;
  - Order operations;
  - Delivery manager;
  - Finance reconciler.
- Templates are data, not hardcoded UI.
- The existing grant triggers must continue to reject self-grants and grant widening.
- Product creation/editing must not automatically grant publication or pricing.
- Only an authorised administrator can grant/revoke these permissions.

### 13C.4 Publication and revision

- Draft products/categories/menus are not visible to customers.
- Publishing creates a storefront-visible revision.
- Price/availability changes invalidate or expire open quotes.
- Withdrawn products disappear from new carts; existing orders retain snapshots.
- The storefront caches by revision and revalidates on publication.

---

## 13D. Workstream governance alternatives

### 13D.1 Option 1 — extend Milestone 6

| Dimension             | Implication                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| Scope management      | M6 is already the D Sams operational/user-ready release; commerce adds a new public product surface and schema |
| Reusable architecture | Risk of D Sams-specific decisions leaking into a reusable capability                                           |
| Delivery ownership    | Existing M6 ownership may not match commerce/payment/product design                                            |
| Acceptance criteria   | M6 criteria are internal operational; storefront needs public security, payments, customer privacy, delivery   |
| Dependencies          | M6 already depends on accepted core/F&B; commerce would extend the critical path                               |
| Testing               | Adds public API, customer, payment, delivery and multi-tenant tests to an already open programme               |
| Future onboarding     | Weak: M6 is not structured for multiple storefronts                                                            |

### 13D.2 Option 2 — separate Storefront Commerce workstream

| Dimension             | Implication                                                              |
| --------------------- | ------------------------------------------------------------------------ |
| Scope management      | Clean separation between internal operations and customer commerce       |
| Reusable architecture | Forces core-level design for multiple businesses                         |
| Delivery ownership    | Dedicated product/architecture/security/payment ownership                |
| Acceptance criteria   | Can define public API, customer, delivery, payment and storefront gates  |
| Dependencies          | Explicit dependency on Universal Core, F&B, finance, inventory, evidence |
| Testing               | Dedicated contract, cross-tenant, payment and storefront acceptance      |
| Future onboarding     | Natural home for shared template and multi-business onboarding           |

### 13D.3 Recommendation

**A separate Storefront Commerce workstream is the better long-term structure.** It should consume the Universal Core and F&B capabilities, not duplicate them.

The owner has since agreed in principle that Storefront Commerce should be separate from D Sams operational readiness. Formal registration, identifier/placement and Phase 1 implementation remain pending. No `BOMI-IMPL-019` or equivalent should be created without explicit owner direction.

### 13D.4 Dependency relationship

| Existing capability  | How Storefront Commerce uses it            | What it must not duplicate |
| -------------------- | ------------------------------------------ | -------------------------- |
| Tenancy/organisation | Storefront bound to tenant/business/branch | No second tenant model     |
| Permissions/RLS      | Catalogue/order/delivery permissions       | No parallel auth           |
| F&B                  | Product/kitchen/service projection         | No second F&B module       |
| Inventory            | Availability/stock                         | No second stock ledger     |
| Finance              | Payment/settlement posting                 | No second ledger           |
| Workflow             | Order acceptance/escalation if used        | No second approval engine  |
| Evidence/audit       | Audit and private evidence                 | No second audit store      |
| Forms                | Public token precedent only                | Not the order store        |

---

## 14. Payment integration assessment — Moniepoint / Monnify

### 14.1 Current state

- BOMI has internal finance invoices, payments, journals and settlements.
- BOMI has no provider adapter, payment intent, webhook endpoint, provider reference, refunds or reconciliation.
- D Sams has no payment form or provider.
- The current checkout explicitly says no payment is taken.

### 14.2 Product clarification: Moniepoint POS vs Monnify online payments

Moniepoint publishes a **POS API** for terminal/push-payment integration and presents **Monnify** as its online payment gateway. They are different products with different integration purposes.

- **Monnify** is the relevant candidate for online storefront collection (hosted checkout/API, cards, bank transfer, USSD).
- **Moniepoint POS API** is relevant only if BOMI later integrates physical terminal payments.
- The corporate/product relationship, contract entity, settlement entity and support ownership must be confirmed before onboarding.
- No Moniepoint or Monnify account was created for this assessment.

### 14.3 Confirmed capabilities from current public documentation

The following statements are supported by current Monnify developer/support/pricing pages checked on 14 December 2026. They are capability statements, not D Sams eligibility or commercial approval.

| Capability                | Confirmed finding                                                                                                                                                                                  | Status                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Merchant onboarding       | Monnify merchant account, KYC/business documents, settlement account matching the registered business, compliance review before live activation                                                    | **Confirmed process exists; exact D Sams eligibility not confirmed**                  |
| Online payment acceptance | Hosted Checkout SDK/API; card, bank transfer, USSD and phone-number payment methods                                                                                                                | **Confirmed**                                                                         |
| Payment initiation        | Server authenticates with API key/secret, initialises a transaction, receives a `checkoutUrl`; `paymentReference` must be unique per transaction                                                   | **Confirmed**                                                                         |
| Transaction confirmation  | Server-side transaction query by payment reference/transaction reference; `paymentStatus`, `amountPaid`, `settlementAmount`, method                                                                | **Confirmed**                                                                         |
| Webhooks                  | Transaction, refund, settlement and other event notifications; `monnify-signature` HMAC-SHA512; IP whitelist guidance; duplicate handling; 200 acknowledgement                                     | **Confirmed; sandbox signature behaviour differs (signature not present in sandbox)** |
| Settlement                | Same-day settlement around 10 PM to wallet or bank account; settlement webhook/report; Express Settlement dashboard only                                                                           | **Confirmed**                                                                         |
| Refunds                   | Refund API; partial/full refunds; activation required; merchant wallet funding; documented ₦10 transfer-refund fee and ₦100 minimum; account-transfer refund restriction/virtual-account exception | **Confirmed with material constraints**                                               |
| Transaction charges       | Published 1.5% capped at ₦2,000 for bank transfer/local cards/USSD; 4% international/card/cash; payout fees; VAT exclusive. Direct-debit pricing is shown separately.                              | **Published pricing; contract-specific final rates required**                         |
| Reconciliation            | Transaction search, settlement amount, daily reconciliation guidance, audit log                                                                                                                    | **Confirmed**                                                                         |
| Security/compliance       | CBN-licensed entity, NDPR compliance statement, PCI-DSS Level 1 statement; hosted checkout reduces card-data scope                                                                                 | **Published; contract/security review still required**                                |

### 14.4 Important constraints and unresolved payment questions

| Question                                                         | Current position                                                                                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Is Monnify the correct online product for D Sams?                | Likely candidate; confirm product/contract entity and merchant eligibility                                                                       |
| Can D Sams be onboarded as a merchant, and who owns the account? | **Unconfirmed** — owner/legal entity decision; onboarding requirements can differ between starter and registered business accounts               |
| Webhook IP allowlist                                             | Monnify publishes a webhook IP; confirm the source IP observed behind Render/proxy before relying on app-level allowlisting                      | **Unconfirmed in BOMI/Render deployment** |
| Are refunds enabled and what methods are refundable?             | Refunds require activation; documentation indicates account-transfer refund restrictions and virtual-account exceptions. **Confirm for D Sams.** |
| Who bears the transaction fee?                                   | Customer-pays vs business-pays is a contract/config decision. **Unconfirmed.**                                                                   |
| Exact fee schedule and VAT                                       | Published rates are indicative; contract and VAT treatment must be confirmed                                                                     |
| Settlement destination and timing                                | Wallet or bank account; same-day ~10 PM published; confirm D Sams settlement account                                                             |
| Webhook IP whitelisting from Render                              | Monnify publishes a webhook IP; confirm actual source IP visibility behind Render/proxy and whether app-level allowlisting is reliable           |
| Chargebacks/disputes                                             | Not established by this review; confirm provider policy and BOMI handling                                                                        |
| Recurring/card tokenisation                                      | Available in Monnify docs, but not required for initial storefront; separate decision                                                            |
| International payments                                           | Published 4%; D Sams may not need international cards initially                                                                                  |
| Payout/refund wallet funding                                     | Refunds require sufficient merchant wallet balance; operational process required                                                                 |
| Provider SLA/status/support                                      | Confirm status page, support channels, incident escalation, webhook retry policy                                                                 |
| Sandbox-to-live parity                                           | Sandbox does not include the production signature header; test live-like verification carefully                                                  |

### 14.5 Recommended provider abstraction

BOMI should own a provider-neutral payment core:

```text
PaymentProvider
  createIntent(order, amount, currency, customer, metadata)
  verifyPayment(reference)
  parseWebhook(headers, rawBody)
  refund(payment, amount, reason)
  getSettlement(...)
  mapProviderStatus(...)
```

Recommended tables:

- `commerce_payment_intents` — order, provider, amount, currency, reference, status, expiry.
- `commerce_payment_transactions` — provider transaction reference, method, amount paid, fee, settlement amount.
- `commerce_payment_events` — provider event id, type, payload hash, processed timestamp, idempotency.
- `commerce_refunds` — payment, provider refund reference, amount, status, reason.
- `commerce_settlements` — provider settlement reference, period, gross, fees, net, destination.
- `commerce_reconciliation_runs` / `commerce_reconciliation_findings`.

Rules:

- Provider secrets only on BOMI API, never D Sams or the browser.
- Prefer provider-hosted checkout; no card data in BOMI or D Sams.
- Verify server-side and via webhook; never mark paid from the redirect alone.
- Store event IDs uniquely and acknowledge quickly; process asynchronously.
- Keep payment status separate from order status.
- Reconcile daily and store an audit log.
- A future provider (Paystack, Flutterwave, etc.) must be addable without changing order/catalogue contracts.

### 14.6 Payment status vs order status

| Payment status   | Order status impact                                                 |
| ---------------- | ------------------------------------------------------------------- |
| `pending`        | Order may be `pending_payment` or `awaiting_confirmation`           |
| `paid`           | Order can move to `accepted`/`preparing` according to operations    |
| `partially_paid` | Do not fulfil; request balance or refund                            |
| `overpaid`       | Fulfil; refund excess or credit                                     |
| `failed`         | Payment retry/alternative; order remains unpaid/cancelled by policy |
| `reversed`       | Hold/refund/stop fulfilment                                         |
| `expired`        | New payment session required                                        |
| `refunded`       | Order/payment records reflect refund; stock/ops policy              |

### 14.7 Implementation phase

**Monnify/payment is Phase 6, not Phase 1.**

It must not block:

- storefront registry;
- catalogue/pricing;
- delivery configuration;
- guest checkout and order records;
- order operations/tracking.

The order architecture should be payment-ready from Phase 1, but the provider adapter can be built after the catalogue/order path is stable.

No payment implementation, account creation or provider secret is authorised by this report.

---

## 15. Domain and deployment strategy

### 15.1 Current domains

| Surface               | Current host                                 |
| --------------------- | -------------------------------------------- |
| D Sams storefront     | `https://dsamsovenandtable.com`              |
| BOMI management PWA   | `https://bomi-murex.vercel.app`              |
| BOMI API              | `https://bomi-gtxf.onrender.com`             |
| BOMI permanent domain | Not acquired (`bomi.com` is a future intent) |

### 15.2 Recommended domain model

- Keep D Sams on its existing custom domain.
- Keep BOMI management on the current Vercel host until a permanent domain is acquired.
- Add a storefront registry with `host`/`slug` fields; do not hardcode D Sams in BOMI modules.
- Future `bomi.com` migration:
  - add the domain to the BOMI storefront registry;
  - point DNS/CNAME;
  - update canonical env/config;
  - no storefront rebuild.
- Future multi-tenant storefronts:
  - shared template can use `{slug}.storefront.bomi.com` or custom domains;
  - wildcard TLS requires the chosen Vercel/domain plan;
  - custom domains map to the same storefront row.

### 15.3 Deployment

| Aspect                   | Recommendation                                                             |
| ------------------------ | -------------------------------------------------------------------------- |
| D Sams release           | Independent Vercel project; own preview/production                         |
| BOMI management release  | Independent Vercel project                                                 |
| BOMI API release         | Render deploy; add commerce module                                         |
| Future shared storefront | Separate Vercel project                                                    |
| TLS                      | Managed by Vercel per domain                                               |
| CDN                      | Vercel edge for storefront; cache catalogue with revalidation              |
| Images                   | Vercel image optimization for current local assets; public media CDN later |
| Rollback                 | Per-project Vercel rollback; API versioning for commerce contract          |
| Preview                  | Keep preview `noindex`; D Sams already guards `VERCEL_ENV=preview`         |
| Custom domains           | Add per project/storefront row; no code change                             |

### 15.4 Cost implications

Option C adds:

- one storefront deployment (already exists for D Sams);
- one new commerce module in the existing API (no new host initially);
- public media storage/CDN;
- rate limiting/WAF;
- payment provider fees;
- email/SMS provider;
- monitoring.

Option B would add a new shared storefront project and likely a more complex theming/admin layer. Option A would add a project per business.

---

## 16. Implementation phases and dependencies

### Phase 0 — Assessment (this report)

**Status:** complete. No code or hosted changes.

### Phase 1 — Storefront Commerce contract and core schema

Deliver:

- storefront registry + domain mapping;
- storefront service credentials/rotation;
- commerce categories/products/variants/media/prices/availability;
- fine-grained catalogue/pricing/publication permissions in the existing grant architecture;
- Nigerian geography hierarchy and delivery-zone/slot/capacity schema;
- customer/guest/consent model;
- quote/order/event/token schema;
- public commerce DTOs and error contract;
- rate-limit and audit design;
- public media decision.

Dependencies: owner decisions on business identity, currency, catalogue/media ownership, delivery policy and customer privacy.

**Can start independently:** yes. This is the recommended first package.

### Phase 2 — D Sams live catalogue/configuration reads

Deliver:

- BOMI adapters behind `ProductCatalogService`, `MenuService`, `BusinessInfoService`;
- D Sams server-side BFF reads;
- caching/revalidation;
- media mapping;
- feature-flagged live mode while demo mode remains available.

Dependencies: Phase 1; approved D Sams content/prices/media; mapping legacy slugs/IDs.

**Can start after Phase 1 without orders/payments.**

### Phase 3 — Delivery configuration and authoritative quote

Deliver:

- BOMI-admin service areas, zones, fees, minimums, free thresholds;
- delivery days, slots, cut-offs, capacity;
- collection/branch rules;
- geography endpoint and D Sams location selector;
- quote endpoint that validates destination, fee, slot and cart;
- customer-visible availability and fee changes.

Dependencies: Phase 1; owner-approved delivery policy and Ebonyi coverage.

**Can run in parallel with Phase 2** once the Phase 1 schema/contract is stable. Initial implementation can be collection-only if delivery configuration is not ready.

### Phase 4 — Guest checkout, order submission, tracking and BOMI operations

Deliver:

- guest customer record + privacy notice;
- idempotent order submission from quote;
- guest order access token and secure tracking;
- real confirmation;
- BOMI order queue and accept/reject/prepare/ready/dispatch/complete statuses;
- customer-safe status timeline;
- F&B/kitchen projection;
- audit;
- order reporting metrics.

Dependencies: Phases 1–3; order policy; customer consent/retention; F&B projection design.

**This is the first phase that can produce a real order.** It must not be connected to public D Sams production until verified.

### Phase 5 — Registered customer accounts

Deliver:

- optional Supabase Auth customer registration;
- customer profile and saved addresses;
- policy acceptance/version/evidence;
- order history and repeat ordering;
- account deletion/anonymisation;
- guest-order claiming after verified identity, where approved.

Dependencies: Phase 4; customer Auth enablement decision; privacy/legal policy.

**Can run in parallel with Phase 4 operations work after the customer schema/contract exists.** It is not required for guest checkout.

### Phase 6 — Monnify/payments, refunds and reconciliation

Deliver:

- provider abstraction and Monnify adapter;
- merchant/sandbox onboarding (owner-authorised);
- payment intent + hosted checkout;
- server verification + webhook signature/duplicate handling;
- payment status vs order status;
- finance payment/journal linkage;
- refunds and provider reconciliation;
- settlement report/reconciliation job;
- provider outage/retry behavior.

Dependencies: Phase 4; provider contract/account; finance owner decisions; owner approval.

**Must not block Phases 1–4.** It can be developed in parallel once order/payment records exist, but it should be verified before accepting paid live orders.

### Phase 7 — Notifications and customer tracking

Deliver:

- email/SMS templates;
- outbox/retry;
- status links;
- delivery/collection updates;
- consent/opt-out;
- support contact.

Dependencies: Phase 4/6; approved provider; templates.

### Phase 8 — Shared storefront template and multi-business onboarding

Deliver:

- configurable shared storefront template;
- storefront provisioning/onboarding;
- branding/config;
- domain mapping;
- independent releases;
- monitoring;
- second-business acceptance.

Dependencies: Phases 1–7; at least one additional business; design-system/domain decisions.

### 16.1 Parallelism

| Work                    | Can run in parallel with | Notes                                 |
| ----------------------- | ------------------------ | ------------------------------------- |
| Phase 1 contract/schema | —                        | First package                         |
| Phase 2 D Sams reads    | Phase 3 delivery/quote   | Both depend on Phase 1                |
| Phase 3 delivery/quote  | Phase 2                  | Collection-only fallback possible     |
| Phase 4 guest orders    | Phase 5 account model    | Order path is independent of accounts |
| Phase 5 accounts        | Phase 4 operations       | Optional, not blocking guest checkout |
| Phase 6 payments        | Phase 4/5                | Do not block catalogue/order          |
| Phase 7 notifications   | Phase 6                  | Can start with polling/status         |
| Phase 8 shared template | After Phase 1–6          | Needs second business                 |

### 16.2 Governance alternatives

#### Extend Milestone 6

Pros:

- one D Sams programme;
- existing operational context;
- fewer new governance artefacts.

Cons:

- M6 is about D Sams internal operational readiness, not reusable public commerce;
- scope creep into catalogue, customers, public API, payments, delivery and privacy;
- acceptance criteria become mixed;
- risk of D Sams-specific decisions in a reusable capability;
- weak home for multi-business onboarding.

#### Separate Storefront Commerce workstream

Pros:

- clear reusable product scope;
- independent acceptance criteria and security gates;
- dedicated ownership for catalogue/order/payment/delivery;
- natural home for shared template and multi-business onboarding;
- explicit dependency on Universal Core/F&B.

Cons:

- additional governance/coordination;
- requires owner approval and package registration;
- must avoid duplicating core/F&B.

**Recommendation:** separate workstream, consuming the Universal Core and F&B rather than duplicating them. Do not register or approve it in this report. The owner retains that decision.

---

## 17. Testing and acceptance strategy

### 17.1 Unit and contract tests

- DTO mapping tests (BOMI → D Sams domain types).
- Quote arithmetic, options, delivery fees, minimums and free thresholds.
- Availability, slot and capacity rules.
- Idempotency key behavior.
- Error taxonomy mapping.
- Guest token hashing/expiry.
- Consent versioning and marketing/required consent separation.
- Customer account/profile/address ownership.
- Money/rounding in kobo.
- Nigeria geography validation and local-area alias handling.

### 17.2 Database and security tests

- Cross-tenant storefront cannot read another storefront’s catalogue/orders.
- Cross-storefront customer/address/order isolation.
- Storefront credential cannot act as an operator.
- Client-supplied tenant/scope ignored.
- Price/fee/slot tampering rejected.
- Quote revision mismatch rejected.
- Duplicate submission returns the same order.
- Concurrent last-item/last-slot order does not oversell.
- Guest token required for order lookup; reference alone fails.
- Customer session cannot access another customer’s profile/orders.
- Marketing consent is not required for order/account.
- Policy acceptance version/timestamp/evidence recorded once.
- Inactive/out-of-zone delivery area rejected.
- Slot cut-off/capacity enforced.
- Rate limits enforced.
- Audit rows written.
- RLS/FORCE RLS verified.
- No service-role use in storefront path.

### 17.3 HTTP and browser tests

- D Sams catalogue/config reads from BOMI fixtures.
- Product detail/options/price.
- Cart persistence.
- Checkout validation, guest and registered paths.
- Geography/LGA/town/area selection.
- Delivery/collection options, fees and slots.
- Quote change warning.
- Order confirmation and reload.
- Customer registration, policy consent, login, profile, saved address and order history.
- Guest tracking link and token expiry.
- Status tracking.
- Mobile 375/768/1440.
- Poor-network retry/duplicate submission.
- Payment sandbox: init, hosted checkout, verify, webhook, duplicate, refund, settlement/reconciliation.

### 17.4 Acceptance criteria for Phase 1

- Contract reviewed and versioned.
- Storefront registry/service auth proven.
- Commerce/geography/delivery/customer/consent schema migrated on disposable DB.
- Quote/order/idempotency/token behaviors proven with tests.
- Cross-tenant, cross-storefront, price-tamper, slot-tamper and customer-ownership tests pass.
- No public exposure of operational tables.

### 17.5 Acceptance criteria for Phase 2

- D Sams UI unchanged in layout/branding.
- Catalogue/config reads from BOMI with cache/revalidation.
- No BOMI secret in browser bundle.
- Local demo mode remains available for design review.
- Owner-approved content replaces sample content.

### 17.6 Acceptance criteria for Phase 3

- Ebonyi service areas configured without code changes.
- Customer sees only valid delivery/collection options.
- Fees, minimums, free thresholds, cut-offs and capacity are server-authoritative.
- No hardcoded state/LGA/town/fee/schedule in D Sams.

### 17.7 Acceptance criteria for Phase 4

- Guest can complete a real order without an account.
- Real order appears in BOMI and F&B/kitchen projection.
- Duplicate/retry does not create a second order.
- Guest can track without enumerable references.
- Internal notes never reach the customer view.

### 17.8 Acceptance criteria for Phase 5

- Account creation is optional.
- Privacy policy acceptance is recorded with version/time/evidence.
- Login does not repeat policy acceptance.
- Customer sees only their own profile/addresses/orders.
- Marketing consent is optional.

### 17.9 Acceptance criteria for Phase 6

- Monnify sandbox transaction verified server-side.
- Webhook signature, duplicate and replay handling pass.
- Order is not fulfilled on redirect alone.
- Payment and settlement reconcile.
- Refund policy/activation constraints are documented and tested.
- Provider failure does not corrupt order state.

---

## 18. Risks, limitations and unresolved decisions

### 18.1 Technical risks

| Risk                                        | Impact                              | Mitigation                                    |
| ------------------------------------------- | ----------------------------------- | --------------------------------------------- |
| No public commerce API                      | Cannot go live                      | Phase 1 contract/module                       |
| No quote authority                          | Price manipulation/incorrect totals | Server quote from IDs                         |
| No customer model                           | Cannot retain/contact customers     | Guest customer model + optional account       |
| No consent/version evidence                 | Privacy/legal non-compliance        | Policy versions + acceptance records          |
| No order status                             | Customers cannot track              | Order events + safe projection                |
| No idempotency                              | Duplicate orders                    | Unique key + retry semantics                  |
| No rate limits                              | Abuse/overselling                   | Edge + API limits, captcha                    |
| No payment abstraction                      | Provider lock-in                    | Provider-neutral interface                    |
| Monnify constraints unclear                 | Refund/settlement surprises         | Contract/sandbox validation before commitment |
| No notifications                            | Poor customer experience            | Outbox + provider                             |
| Private R2 only                             | Product images not public           | Public media bucket/CDN                       |
| Hardcoded delivery data                     | Wrong coverage/fees                 | Configurable geography/zones/slots            |
| Customer account vs operator auth confusion | Privilege leakage                   | Separate customer session/runner              |
| Next version divergence                     | Merge friction                      | Keep separate deployments                     |
| Nested Git repo                             | BOMI cannot version D Sams          | Separate repo/submodule                       |
| Local credential notes                      | Secret exposure                     | Remove/rotate, never copy                     |
| No monitoring                               | Outages invisible                   | OTEL destination + alerts                     |

### 18.2 Product/content risks

- Prices, allergens, ingredients, lead times and availability are still sample data.
- Image rights and photographer attribution need approval.
- Delivery areas/fees/schedules and collection policy are unconfirmed.
- Legal terms, privacy notice and retention are drafts.
- Careers roles/terms are sample content.
- Customer account registration may conflict with current Auth signup-disabled posture until deliberately enabled.

### 18.3 Settled owner decisions

| Decision            | Settled direction                                                                       |
| ------------------- | --------------------------------------------------------------------------------------- |
| D Sams live status  | Demonstration until commerce verified                                                   |
| Guest checkout      | Default                                                                                 |
| Registered accounts | Optional, never required                                                                |
| Consent             | Policy version + timestamp + evidence; no repeated login acceptance; marketing optional |
| Delivery            | Configurable Nigeria/Ebonyi hierarchy; no hardcode                                      |
| Product authority   | Existing BOMI roles/permissions/scopes                                                  |
| Storefront models   | Shared template + custom frontend                                                       |
| Architecture        | Hybrid; BOMI commerce core + separate customer experiences                              |
| Payment provider    | Investigate Moniepoint/Monnify behind abstraction                                       |
| Workstream          | Not settled; owner decision                                                             |

### 18.4 Unresolved owner decisions

1. Authorise Phase 1 implementation; design/contract scope is approved, but engineering is not authorised.
2. Confirm Monnify vs another provider, contract entity, merchant account owner and go-live timing.
3. Confirm customer self-registration (and Supabase Auth enablement) versus invitation/magic-link.
4. Approve the privacy notice, terms of sale, retention/deletion and marketing-consent policy.
5. Approve Nigerian geography source/licence and Ebonyi service areas.
6. Approve delivery fees, minimums, free thresholds, days, slot capacity, cut-offs and collection points.
7. Approve product/catalogue permission codes and role templates.
8. Confirm public media storage/CDN and image rights.
9. Confirm order acceptance SLA, status workflow, cancellation/refund policy.
10. Confirm storefront credential ownership/rotation.
11. Confirm shared template scope, branding/theming and onboarding model.
12. Confirm permanent domain strategy and whether D Sams keeps its custom frontend long-term.

### 18.5 Assumptions requiring validation

- Monnify merchant eligibility for the D Sams legal entity.
- Monnify contract fees/VAT/fee bearer.
- Monnify refund activation and account-transfer-only constraints for D Sams.
- Monnify webhook IP/signature behavior behind Render.
- Vercel plan sufficient for custom domains/wildcard TLS.
- R2 public media or alternative CDN.
- BOMI API latency/SLA for storefront reads.
- Supabase connection limits under storefront traffic.
- Rate-limiting infrastructure choice.
- D Sams owner-approved catalogue and fulfilment facts.

---

## 19. Recommended next workstream

### 19.1 Immediate recommendation

Authorise **Phase 1 — Storefront Commerce Contract and Core Schema** as a scoped design/implementation package. Do **not** start by connecting the D Sams checkout to live orders.

Phase 1 should produce:

1. A reviewed commerce data model.
2. A storefront registry and service-auth design.
3. A commerce catalogue/pricing/publication permission model using the existing grant architecture.
4. A Nigerian geography and delivery-zone/slot/capacity model.
5. A guest and optional registered-customer model with consent/version/evidence.
6. A public commerce API contract with error taxonomy.
7. A quote/order/idempotency/guest-token design.
8. A public media decision.
9. A rate-limit/abuse design.
10. A migration plan that does not reopen accepted packages.
11. A test matrix, including cross-tenant, customer-ownership, price-tamper and slot-tamper cases.

### 19.2 First two weeks

| Work                 | Output                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Owner workshop       | Confirm workstream, provider/contract, guest/account, delivery/Ebonyi coverage, privacy/retention, content ownership |
| Contract spike       | Storefront/catalogue/geography/delivery/customer/quote/order DTOs + OpenAPI sketch                                   |
| Schema spike         | Disposable migration for storefronts/catalogue/geography/delivery/customers/consent/orders                           |
| Permission spike     | Fine-grained catalogue/pricing/publish permissions using existing grants                                             |
| Service-auth spike   | HMAC storefront credential + request runner proof                                                                    |
| D Sams adapter spike | Server-only catalogue adapter behind existing contract; no UI rewrite                                                |
| Payment research     | Monnify contract/eligibility/refund/settlement/fee verification; no account creation                                 |
| Security review      | Threat model, rate limits, guest token, customer auth, media decision                                                |

### 19.3 Explicit non-goals for the first package

- No payment provider integration.
- No registered-customer account implementation (customer/consent schema may be defined in Phase 1).
- No third-party dispatch integration.
- No multi-business storefront template.
- No changes to D Sams visual design.
- No live customer data or production orders.
- No Moniepoint/Monnify account creation.

### 19.4 Decision readiness

The existing frontend is suitable for integration without rebuilding. The recommended architecture is a hybrid: a preserved D Sams custom frontend, a server-side BFF, and a new BOMI commerce core/public API. BOMI can host and support the storefront while retaining a separate frontend boundary. The main missing pieces are commerce catalogue/pricing, customer identity/consent, Nigerian delivery configuration, quotes, orders/status, service auth, rate limits, public media and payments.

The owner has registered **Workstream G — Storefront Commerce** and approved Phase 1 as design/contract only. The safest first step is the commerce contract and schema, followed by D Sams catalogue integration and delivery/quote work, then guest order submission, optional customer accounts and payments. Phase 1 implementation requires separate authorisation.

**Registered governance package:** `docs/implementation/storefront-commerce/` contains the registered **Workstream G — Storefront Commerce** charter, scope, package breakdown, Phase 1 definition, acceptance matrix, decision register and owner summary. Phase 1 is approved as design/contract only; implementation is not authorised.

### 19.5 Consolidated decision summary

1. **Architecture change:** The architecture now explicitly includes guest and optional registered customers, consent/version evidence, a configurable Nigerian geography/delivery model, fine-grained catalogue/pricing permissions, two storefront product models, and a provider-neutral payment layer.
2. **Settled decisions:** D Sams remains a demonstration; guest checkout is default; accounts are optional; consent is recorded once per policy version; delivery is configured, not hardcoded; product authority uses existing BOMI permissions; both shared/custom storefronts are supported; the hybrid architecture is retained; Moniepoint/Monnify is investigated behind an abstraction.
3. **Technical questions needing research:** Monnify merchant eligibility/contract entity, fee bearer/VAT, refund activation and account-transfer constraints, webhook IP visibility behind Render, settlement account, customer self-registration/Auth enablement, geography source/licence, public media, and shared-template scope.
4. **Must be implemented first:** storefront registry/service auth, commerce catalogue and permissions, geography/delivery configuration, customer/guest/consent model, quote/order/token schema, and public commerce contract.
5. **Can be developed in parallel:** D Sams catalogue reads and delivery/quote work; guest order operations and optional account model; payments after order/payment records exist; notifications after order status.
6. **Outside the initial release:** live payments, compulsory accounts, third-party dispatch, shared template rollout, and real customer orders while D Sams remains a demo.
7. **Approved first package:** Storefront Commerce Contract and Core Foundation (Phase 1), design/contract only; no live orders/payments and no Phase 1 implementation yet.
8. **Outstanding owner decisions:** provider contract/account, customer registration, privacy/retention, geography source, delivery rules, permission/role allocation, media rights, order SLA/refund policy, shared-template scope, domain strategy and Phase 1 implementation authorisation.

---

## Appendix A — Source evidence index

| Area                           | Primary files inspected                                                                                                                                                                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D Sams app structure/config    | `DSams Oven & Table/package.json`, `README.md`, `next.config.ts`, `src/app/**`, `src/components/**`                                                                                                                                                                                             |
| D Sams service boundary        | `src/services/contracts.ts`, `index.ts`, `server.ts`, `client.ts`, `src/services/demo/**`                                                                                                                                                                                                       |
| D Sams domain model            | `src/types/index.ts`, `src/data/products.ts`, `categories.ts`, `business.ts`                                                                                                                                                                                                                    |
| D Sams cart/checkout/orders    | `src/components/cart/cart-provider.tsx`, `src/components/checkout/**`, `src/services/demo/orders.ts`, `storage.ts`                                                                                                                                                                              |
| D Sams docs                    | `DSams Oven & Table/docs/FUTURE-BOMI-INTEGRATION.md`, `DSams Oven & Table/docs/POST-DEPLOYMENT-TECHNICAL-AUDIT.md`, `DSams Oven & Table/docs/IMPLEMENTATION-AUDIT-2026-12-02.md`, `DSams Oven & Table/docs/P0-P2-IMPLEMENTATION-REPORT-2026-12-03.md`, `DSams Oven & Table/docs/QA-HANDOVER.md` |
| BOMI architecture              | `docs/architecture/system-context.md`, `docs/security/rls-and-authorisation.md`, `docs/domains/industry-modules.md`, `docs/architecture/BOMI-LOGIN-CUSTOMER-AUTH-PATH-001.md`                                                                                                                   |
| BOMI runtime                   | `apps/server/src/main.ts`, `bootstrap/app.module.ts`, `infrastructure/database/authorised-session.ts`, `public-request-runner.ts`, `infrastructure/auth/verify-supabase-jwt.ts`                                                                                                                 |
| BOMI APIs                      | `apps/server/src/api/*.controller.ts`, `operational-read.controller.ts`                                                                                                                                                                                                                         |
| BOMI F&B                       | `database/migrations/0009_food_and_beverage.sql`, `database/policies/009_food_and_beverage_rls.sql`, `apps/server/src/api/food-and-beverage.controller.ts`, `apps/web/src/lib/fb-workspace.server.ts`                                                                                           |
| BOMI finance/inventory         | `database/migrations/0007_finance.sql`, `0008_procurement_inventory_assets.sql`                                                                                                                                                                                                                 |
| BOMI public forms precedent    | `apps/server/src/api/forms-public.controller.ts`, `public-request-runner.ts`, `database/migrations/0024_forms_foundation.sql`                                                                                                                                                                   |
| BOMI deployment                | `render.yaml`, `.env.example`, `docs/implementation/BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md`                                                                                                                                                                                                |
| BOMI governance                | `docs/implementation/implementation-register.md`, `docs/implementation/deferred-scope-register.md`, `docs/implementation/D-SAMS-OWNER-DECISION-REGISTER-001.md`                                                                                                                                 |
| Monnify online payments        | `developers.monnify.com` — Quickstart, Checkout API, Verify Transactions, Webhooks, Refunds, Settlements, Reconciliation, Going Live; `monnify.com/pricing`; Monnify support onboarding/KYC pages                                                                                               |
| Moniepoint POS API distinction | `docs.pos.moniepoint.com` (terminal/push-payment product) — separate from online Monnify checkout                                                                                                                                                                                               |
| Owner decisions                | Owner direction message of 14 December 2026 (this report revision)                                                                                                                                                                                                                              |

---

## Appendix B — Capability status summary

| Capability                                | Status                                                       |
| ----------------------------------------- | ------------------------------------------------------------ |
| D Sams customer UI                        | **Existing, polished, demo-backed**                          |
| D Sams service abstraction                | **Existing, replaceable; no live transport**                 |
| D Sams live catalogue                     | **Missing**                                                  |
| D Sams live orders                        | **Missing**                                                  |
| D Sams payments                           | **Missing**                                                  |
| BOMI tenancy/RLS/auth                     | **Existing/accepted**                                        |
| BOMI organisation hierarchy               | **Existing**                                                 |
| BOMI permissions                          | **Existing**                                                 |
| BOMI F&B product/menu/order records       | **Partial for commerce**                                     |
| BOMI inventory/finance/workflow/evidence  | **Existing**                                                 |
| BOMI public commerce API                  | **Missing**                                                  |
| BOMI storefront registry                  | **Missing**                                                  |
| BOMI customer model                       | **Missing**                                                  |
| BOMI order/status model                   | **Missing**                                                  |
| BOMI payment provider/webhooks            | **Missing**                                                  |
| BOMI notifications                        | **Missing**                                                  |
| BOMI public media                         | **Missing**                                                  |
| BOMI rate limiting                        | **Missing**                                                  |
| Guest customer model                      | **Missing**                                                  |
| Registered customer accounts/consent      | **Missing**                                                  |
| Nigerian geography/delivery configuration | **Missing**                                                  |
| Fine-grained commerce permissions         | **Missing (existing permission architecture can host them)** |
| Shared storefront template                | **Missing**                                                  |
| Custom storefront contract                | **Proposed; D Sams demo adapter exists**                     |
| Monnify online payment integration        | **Not implemented; capabilities confirmed in provider docs** |

---

## Appendix C — Owner decision register for this revision

| ID    | Decision                                                             | Status      | Consequence                                                   |
| ----- | -------------------------------------------------------------------- | ----------- | ------------------------------------------------------------- |
| OD-01 | D Sams remains a demonstration until commerce is verified            | **Settled** | No real orders/payments; demo labels stay                     |
| OD-02 | Guest checkout is the default                                        | **Settled** | Guest customer/order/token model required                     |
| OD-03 | Registered customer accounts are optional                            | **Settled** | Separate customer account/profile model; no compulsory signup |
| OD-04 | Consent recorded with version/timestamp/evidence; marketing optional | **Settled** | Policy/consent schema required                                |
| OD-05 | Nigeria/Ebonyi delivery is dynamically configurable                  | **Settled** | Geography/service-area/zone/slot model required               |
| OD-06 | Product/catalogue authority uses BOMI permissions/scopes             | **Settled** | Fine-grained commerce permissions + role templates            |
| OD-07 | Support shared template and custom storefronts                       | **Settled** | One commerce core, two frontend models                        |
| OD-08 | Keep hybrid architecture and preserve D Sams frontend                | **Settled** | Separate deployment + BFF                                     |
| OD-09 | Investigate Moniepoint/Monnify behind provider abstraction           | **Settled** | Payment core + Monnify adapter research                       |
| OD-10 | Payment does not block catalogue/order architecture                  | **Settled** | Payment is a later phase                                      |
| OD-11 | Workstream placement                                                 | **Open**    | Owner to approve separate workstream vs M6 extension          |
| OD-12 | Monnify merchant/contract/fee/refund/settlement terms                | **Open**    | Owner/provider validation required                            |
| OD-13 | Customer self-registration/Auth enablement                           | **Open**    | Owner decision; current signup disabled                       |
| OD-14 | Geography source/licence and Ebonyi coverage                         | **Open**    | Owner/ops decision                                            |
| OD-15 | Delivery fees/minimums/slots/capacity                                | **Open**    | Owner/ops decision                                            |
| OD-16 | Privacy/retention/legal policies                                     | **Open**    | Owner/legal decision                                          |
| OD-17 | Public media storage/CDN and rights                                  | **Open**    | Owner decision                                                |
| OD-18 | Order SLA/status/cancellation/refund policy                          | **Open**    | Owner/ops decision                                            |
| OD-19 | Shared template branding/onboarding scope                            | **Open**    | Owner/product decision                                        |
| OD-20 | Permanent domain strategy                                            | **Open**    | Owner decision                                                |

---

## Appendix D — Monnify / Moniepoint public documentation reviewed

These public pages were read on 14 December 2026. They are capability references, not a contract or D Sams approval.

- `https://developers.monnify.com/docs/collections/quickstart`
- `https://developers.monnify.com/docs/collections/one-time-payments/checkout-api`
- `https://developers.monnify.com/docs/collections/one-time-payments/checkout-page`
- `https://developers.monnify.com/docs/collections/manage-payments/verify-transactions`
- `https://developers.monnify.com/docs/collections/manage-payments/refunds`
- `https://developers.monnify.com/docs/collections/manage-payments/reconciliation`
- `https://developers.monnify.com/docs/webhooks`
- `https://developers.monnify.com/docs/webhooks/event-types`
- `https://developers.monnify.com/docs/settlements`
- `https://developers.monnify.com/docs/live`
- `https://monnify.com/pricing`
- Monnify support onboarding/KYC pages for business activation and settlement-account requirements
- `https://docs.pos.moniepoint.com` — Moniepoint POS/terminal API, separate from Monnify online checkout
