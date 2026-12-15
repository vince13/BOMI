# BOMI Storefront Commerce — SC-DEL geography, delivery and collection

**Status:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; owner-approved Nigerian geography sources imported to hosted staging (`0034`/`030`); owner Ebonyi area/neighbourhood dataset and duplicate-name disambiguation still open.
**Date:** 14 December 2026; geography approval/import addendum 15 December 2026
**Workstream:** G — Storefront Commerce
**Package:** SC-DEL — Geography, Delivery and Collection
**Implementation authority:** Local implementation accepted 14 December 2026 (engineering commit `00e3cf8b955952320365514e71201b037dd8c462`). Hosted staging deployment separately authorised after acceptance; owner-approved geography import authorised 14–15 December 2026; production launch remains separately gated.

---

## 1. Delivered

- Geography read API for operator setup and the customer BFF:
  - countries, states, LGAs, localities with hierarchy and aliases;
  - no hardcoded Nigerian geography in application logic.
- Delivery administration workspace at `/storefront/[id]/delivery`:
  - create delivery zones;
  - delivery/collection toggles;
  - delivery fee, minimum order, free-delivery threshold;
  - lead time and per-slot capacity;
  - coverage area creation at state, LGA or locality level;
  - delivery slots with day, time window, cut-off and capacity;
  - collection point creation.
- Existing SC-FND delivery calculation authority is reused for fees, minimums, free thresholds, slot eligibility and capacity. No competing calculation was added.
- Customer template handles delivery/collection selection, geography selectors when an authoritative dataset exists, delivery notes, collection information and slot/service display.
- Illustrative delivery coverage visual in the design studio; clearly labelled sample-only. Maps are optional and no map provider account is required.
- Server-side geography import script: `scripts/database/import-storefront-geography.mjs` and `pnpm db:storefront-geography-import`.
  - source-independent JSON format;
  - idempotent upserts for country/state/LGA/locality;
  - local-only by default; non-local database requires explicit authorisation flag and separate hosted authorisation.
- Storefront setup checklist checks delivery zones, coverage and collection/delivery readiness.

## 2. Geography data-source assessment

No authoritative Nigerian state/LGA/town dataset is bundled or fabricated.

| Candidate source | Consideration | Decision |
| --- | --- | --- |
| Official Nigerian federal/state publications | Authoritative in principle; currency and reproduction terms vary | Preferred; owner must confirm source, licence and update process |
| OpenStreetMap / Nominatim extracts | Broad coverage; ODbL attribution/share-alike obligations and completeness vary | Requires owner/licence review before import |
| Humanitarian/open administrative datasets (for example GRID3-style sources) | Useful administrative boundaries/localities; licence and currency must be checked | Requires owner review; not imported |
| Business-maintained local list | Strong operational fit for a business's actual coverage | Must be owner-approved and clearly attributed; not a substitute for canonical state/LGA data |
| Synthetic fixtures | Safe for tests and design review | Used only in disposable tests and sample previews, never seeded as production geography |

**Owner decision (recorded 15 December 2026): approved.** OCHA HDX COD-AB Nigeria (CC BY-IGO) for 37 states/774 LGAs, GRID3 NGA Settlement Names (CC BY 4.0) for towns/communities, and an owner-approved Ebonyi-specific dataset for areas/neighbourhoods. Implementation, validation, exceptions and staging import results are recorded in `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`: migration `0034`/`030` added source/licence metadata and stable identifiers; staging now holds 37 states, 774 LGAs and 7,449 Ebonyi GRID3 communities. 272 duplicate-name records were withheld pending disambiguation, and no area/neighbourhood rows were invented because the owner-specific dataset has not yet been supplied.

The first practical configuration target is Ebonyi State; its 13 LGAs and communities are imported, while areas/neighbourhoods and delivery commercial rules remain owner/ops configuration.

## 3. Import format

```json
{
  "country": { "code": "NG", "name": "Nigeria" },
  "states": [
    {
      "code": "EB",
      "name": "Ebonyi",
      "lgas": [
        {
          "code": "EB-01",
          "name": "Example LGA",
          "localities": [
            { "name": "Example Town", "level": "town", "aliases": [] }
          ]
        }
      ]
    }
  ]
}
```

The example names above are illustrative placeholders, not bundled data.

## 4. Verification

- Disposable schema applies migration `0032` and policies `029` on fresh and existing baselines; **64/64** checks pass.
- Integration test confirms geography list returns the synthetic state/LGA/locality fixtures used only in the disposable database.
- Full Jest run: **66 passed suites / 251 passed tests** (52 skipped tests in 12 skipped suites across the repository).
- Browser E2E `apps/web/tests/storefront-demo.spec.ts`: **4/4** passing, including delivery/collection selection, preview-mode isolation and setup studio delivery section.
- Bounded acceptance review verified delivery and collection journeys on two independent disposable storefronts, server-authoritative fees/minimums/slots, cross-storefront/tenant isolation, collection-only behaviour, out-of-coverage refusal, missing-policy refusal, unconfigured geography filtering and UI pending-dataset/pending-configuration states; see `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`.
- Acceptance review fix: public storefront loader now aggregates delivery and collection capabilities across active zones instead of assuming the first zone.
- Delivery UI and public template captured at desktop and mobile in `docs/implementation/storefront-commerce/screenshots/`; production build, typecheck, ESLint changed files, Prettier on changed code and `git diff --check` passed.
- Existing SC-FND delivery/fee/slot tests remain green.

## 5. Residual scope and decisions

- Representative geography provenance/licence metadata is stored in `geo_sources`; national state/LGA hierarchy and Ebonyi GRID3 communities are staged. Owner Ebonyi area/neighbourhood dataset and duplicate-name disambiguation remain owner decisions, and production import still requires separate authorisation.
- Branch/location-specific commerce permission resolution remains deferred per the SC-REG boundary.
- Dispatch foundations (driver assignment, route batches) are not implemented; the current scope provides zones, slots, capacity, collection and fulfilment data needed for a later dispatch package.
- A map-tile provider and customer-facing map licence are not selected; the setup coverage visual is illustrative only.
- Hosted delivery zone/commercial configuration for the synthetic storefronts remains pending; full hosted public customer journey is blocked on owner infrastructure access.
