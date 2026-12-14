# BOMI Storefront Commerce — SC-CAT catalogue, pricing, media and publication

**Status:** IMPLEMENTED LOCALLY — READY FOR OWNER ACCEPTANCE
**Date:** 14 December 2026
**Workstream:** G — Storefront Commerce
**Package:** SC-CAT — Catalogue, Pricing, Media and Publication
**Implementation authority:** Local engineering only. Hosted migration, deployment and external media/CDN provisioning remain separately authorised.

---

## 1. Delivered

- Catalogue administration workspace at `/storefront/[id]/catalogue` with product list, publication status, prices, availability, category labels and actions.
- Product creation with name, slug, description, category, price, prep time, availability, optional second option/variant and image URL. Creating a product also ensures a price list, sets prices/availability and publishes to the selected storefront.
- Product withdrawal and re-publication through the existing SC-FND publication contract.
- Category creation and listing, plus business-scoped validation.
- Variant/option support: default variant plus an optional second priced option in the quick-add workflow; the accepted SC-FND model supports further variants.
- Price-list creation and price setting through existing SC-FND price contracts; no duplicate pricing engine.
- Availability management through existing SC-FND availability contracts.
- Media library with:
  - external public HTTPS image URL metadata;
  - public R2 upload-intent abstraction using a separate `COMMERCE_PUBLIC_MEDIA_BUCKET` (never the private evidence bucket);
  - approval and rights/alt metadata;
  - image previews.
- Bulk CSV import with per-row isolation and clear row-level failures. Each imported product is priced and published to the storefront.
- Service periods (migration `0032`, policies `029`) with create/withdraw UI and public storefront display.
- Public catalogue response now includes service periods, a catalogue revision timestamp and safe `publicConfig` branding inputs.
- Storefront setup checklist and completion indicators integrating catalogue state.
- Storefront appearance editor and live customer template preview.
- Catalogue changes feed the same customer-facing template preview and public API contracts.

## 2. Customer storefront template

The reusable customer-facing template is implemented at `/store/demo` with sample content and `/store/[slug]` for configured storefronts. It shares the BOMI server-side BFF signing contract and no storefront secrets reach browser code.

Delivered journey:

- editorial homepage with hero, service strip, categories, featured menu, story and visit sections;
- category filtering and product cards;
- product detail with gallery, options, quantity and availability;
- persistent local bag with subtotal, delivery/fee/free-threshold calculation and quantity controls;
- delivery/collection checkout with consent evidence and safe error states;
- preview confirmation and order-tracking states;
- responsive desktop and mobile layouts, desktop/mobile preview toggle, fallback imagery, focus styles and semantic controls.

The template is structured through `publicConfig` (name, tagline, description, hero/story copy and imagery, accent colour, contact details, delivery/collection notes, logo mark), not an unrestricted page builder.

## 3. Justified contract additions

- `commerce_service_periods` table and public/operator API.
- `GET /api/v1/commerce/geography` for operator selectors; `GET /api/v1/storefront/geography` for the customer BFF.
- `POST /api/v1/commerce/products/import` with per-row savepoint isolation.
- `GET /api/v1/commerce/media`, `POST /api/v1/commerce/media/upload-intent`.
- `GET /api/v1/commerce/storefronts/:id/catalogue` for operator publication state.
- Public catalogue `revision`, `servicePeriods` and `storefront.publicConfig`.
- `/api/bomi` proxy accepts the `commerce` root and scoped PATCH operations.

Existing SC-FND price, availability, media, publication, permission and RLS contracts are reused without a competing model.

## 4. Verification

- Fresh database migration apply and existing `0029` baseline upgrade include `0032`/`029`; disposable suite **64/64**.
- SC-CAT integration checks include service-period create/public-read/withdraw, geography listing and partial product import with duplicate-row isolation.
- Full Jest run: **65 passed suites / 246 passed tests** (41 skipped tests in 10 skipped suites across the repository); standalone `media-upload.spec.ts` fail-closed checks **2/2**.
- Web unit tests (**8**) cover cart totals, CSV import parsing, BFF request signing parity, signing/type helpers and catalogue client contracts.
- Browser E2E `apps/web/tests/storefront-demo.spec.ts`: **3/3** passing (desktop journey, phone viewport, setup studio sections).
- Production Next.js build, workspace typecheck, ESLint on changed files (0 errors; one expected `<img>` warning in `StorefrontImage.tsx`), Prettier on changed code and `git diff --check` passed.
- **14** rendered screenshots captured in `docs/implementation/storefront-commerce/screenshots/` covering studio overview/catalogue/delivery/appearance/preview and template home/product/cart/checkout/confirmation on desktop and mobile.

## 5. Residual scope and decisions

- Dedicated menus beyond categories/service periods remain a later SC-CAT increment.
- Inventory/F&B automatic availability synchronisation remains pending an explicit integration contract; manual availability is implemented.
- Commerce role templates and access UI remain part of the permission/administration polish.
- Media replacement/unlinking UI can be added on top of the existing media link records; upload requires public bucket/CDN provisioning.
- A public CDN/custom media domain remains an owner/infrastructure decision. External HTTPS image URLs work without it.
- Legal policy wording and media rights review remain owner decisions.
- No hosted migration, deployment, live storefront or real order is claimed.
