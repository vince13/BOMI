# BOMI Storefront Commerce — owner-approved Nigerian geography import 001

**Date:** 15 December 2026
**Status:** **OWNER-APPROVED SOURCES — HOSTED STAGING IMPORT COMPLETED (LOCAL/STAGING VERIFIED); PRODUCTION IMPORT NOT PERFORMED**
**Scope:** SC-DEL reference geography for the hierarchy `Nigeria → State → LGA → town/community → area/neighbourhood`, with national state/LGA hierarchy and Ebonyi initial coverage demonstration.
**Authority:** Owner Workstream G approvals and execution authorisation (recorded 15 December 2026), approving OCHA HDX COD-AB Nigeria, GRID3 NGA Settlement Names and an owner-approved Ebonyi area/neighbourhood dataset, with staging import authorised after validation. Production import requires separate authorisation.
**Evidence:** Machine-readable import report and withheld-duplicate list: `docs/implementation/storefront-commerce/geography/BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.json`. Existing natural-language assessment: `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-SOURCE-ASSESSMENT-001.md`.

---

## 1. Sources, exact versions and provenance

| Source | Version / retrieval | Licence | Attribution stored in `geo_sources` |
| --- | --- | --- | --- |
| **OCHA HDX — Nigeria Subnational Administrative Boundaries (COD-AB)** `https://data.humdata.org/dataset/cod-ab-nga` | HDX dataset id `cod-ab-nga`; HDX metadata modified `2026-12-09T18:07:56Z`; resource `nga_admin_boundaries.geojson.zip` modified `2026-12-08T02:06:06Z`; HDX resource hash prefix `dd55ced0`; local zip SHA-256 `3454eda6164c448e89052e4565d36a6a87875ebb54eb194b1ec13d87143a5277`; extracted features carry `version=1, valid_from=2019-04-17`; HDX notes record dataset review 30 October 2025; retrieved 14–15 December 2026. | **CC BY-IGO** — Creative Commons Attribution for Intergovernmental Organisations; `https://creativecommons.org/licenses/by/3.0/igo/legalcode`; zero licence fee; attribution required; commercial use permitted with attribution. | “Nigeria - Subnational Administrative Boundaries (COD-AB), Office of the Surveyor General of the Federation of Nigeria (OSGOF), eHealth Africa and United Nations Cartographic Section, via OCHA HDX (https://data.humdata.org/dataset/cod-ab-nga). Licensed under CC BY-IGO.” |
| **GRID3 NGA — Settlement Names** `https://data.grid3.org/datasets/GRID3::grid3-nga-settlement-names`; ArcGIS item `73d8522d1c4d4c75be6c10fa790c685c`; feature service `https://services3.arcgis.com/BU6Aadhn6tbBEdyk/arcgis/rest/services/Settlements_in_Nigeria/FeatureServer/0` | ArcGIS item created `2020-09-15T18:04:08Z`, modified `2025-09-04T12:42:55Z`; national count observed `292,438`; Ebonyi query `statecode='EB'` returned `7,721` records at `2026-12-14T22:51:18Z`; local Ebonyi extract SHA-256 `7e392c72d802adfc737516e506ea11339833fa2f00e17fb116b31808597c6222`. | **CC BY 4.0** — Creative Commons Attribution 4.0 International; `https://creativecommons.org/licenses/by/4.0/`; zero licence fee; attribution required; commercial use permitted with attribution. | “eHealth Africa, Proxy Logics, and Oak Ridge National Laboratory (ORNL). 2020. Settlement Points in Nigeria. Geo-Referenced Infrastructure and Demographic Data for Development (GRID3). https://grid3.gov.ng/. Licensed under CC BY 4.0.” |
| **Owner-approved Ebonyi areas/neighbourhoods** | **Not supplied.** No owner-approved dataset was bundled or invented. | Owner-approved terms required before import. | No source row created; exception recorded. |

The exact source URLs, versions, licences, licence URLs, attribution text and dataset metadata are stored in `geo_sources` by `0034_storefront_geography_provenance.sql` and updatable through the repeatable import script. No `geo_sources` row or geography record is writable by `bomi_app`; the application role has read-only `SELECT` with forced RLS.

## 2. Schema and import implementation

- **Migration `0034_storefront_geography_provenance.sql` + policy `030_storefront_geography_provenance_rls.sql`:**
  - new `geo_sources` reference table with source code/name/publisher/URL/licence/attribution/version/retrieval/metadata;
  - provenance columns on `geo_countries`, `geo_states`, `geo_lgas`, `geo_localities` (`source_code`, `source_record_id`, `source_metadata`; `pcode` on localities);
  - unique idempotency indexes on `(source_code, source_record_id)` and `(source_code, pcode)`;
  - RLS + FORCE RLS on `geo_sources`; `bomi_app` SELECT only; no write grant.
- **Repeatable import script:** `scripts/database/import-approved-nigeria-geography.mjs` (`pnpm db:geography-import-approved`), supporting `--validate-only`, `--apply`, `--verify-only`, optional `--report`; transactional; non-local apply requires `STOREFRONT_GEOGRAPHY_IMPORT_AUTHORISED=1`; all writes use idempotent upserts keyed by source identifiers and p-codes.
- **Assignment of hierarchy:**
  - OCHA `adm1_pcode` is stored as `geo_states.code` / `source_record_id` (state p-codes preserved, e.g. Ebonyi `NGA.011`; 37 states).
  - OCHA `adm2_pcode` is stored as `geo_lgas.code` / `source_record_id` (LGA p-codes preserved, e.g. Abakaliki `NGA.011.001`; 774 LGAs).
  - GRID3 `uniq_id` is stored as `geo_localities.source_record_id`; `set_id`, ward name/code, LGA/state source fields and raw attributes are retained in `source_metadata`; `set_altnam` nonblank values are retained as aliases (105 Ebonyi records have a nonblank alternate-name value).
  - GRID3 settlements do not carry a town-vs-community classification; clean records are imported at BOMI level `community` below the LGA, with the classification limitation recorded in source metadata and report.
  - OCHA admin3/ward layer was not imported; it was not in the approved import scope. GRID3 ward context is retained in locality metadata.

## 3. Validation performed before import

- **OCHA COD-AB:** 1 country (`NGA` / Nigeria), **37 states**, **774 LGAs**; 37 unique state p-codes, 774 unique LGA p-codes; all `adm0_pcode = NGA`; all 774 LGA parent state p-codes resolve to an Admin 1 state; zero blank names, zero duplicate p-codes, zero orphan parent references.
- **GRID3 Ebonyi extract:** **7,721 records**; unique `uniq_id` = 7,721; all `statecode='EB'` / `statename='Ebonyi'`; all 7,721 map to the 13 Ebonyi LGA names in OCHA; zero blank `set_name`; zero blank LGA; zero missing LGA parents.
- **Duplicate detection:** 125 normalized-name groups within the same LGA involve 272 GRID3 records; every group spans different wards (0 same-ward groups; 0 shared `set_id`). These are distinct source rows/wards but ambiguous as a single LGA-level delivery locality. To avoid arbitrarily merging or renaming source records, all 272 affected rows were **withheld pending owner disambiguation** and reported with `uniq_id`, `set_id`, ward and source fields. The remaining **7,449 Ebonyi communities** were importable.
- **No invented geography:** no states, LGAs, towns, communities, areas or neighbourhoods were fabricated; no owner area/neighbourhood rows were created.

## 4. Hosted staging import results

- **Pre-apply backup:** `.local/backups/bomi-staging-pre-geography-0034-20261215.dump` (2.2 MB; Supabase Free has no PITR; backup stored off-repo).
- **Migration apply/verify:** `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-geography-provenance` applied `0034` + policy `030`; `pnpm db:verify-geography-provenance` returned `ok:true` (sources table, RLS forced, policy, SELECT/ no INSERT grants, provenance columns on states/LGAs/localities, five indexes).
- **Import:** `STOREFRONT_GEOGRAPHY_IMPORT_AUTHORISED=1 pnpm db:geography-import-approved -- --apply --report ...` completed transactionally after validation. Full result details are in the machine-readable report.
- **Database counts after import:**

| Entity | Count | Notes |
| --- | ---: | --- |
| `geo_sources` | 2 | OCHA COD-AB + GRID3 Settlement Names, each with licence/attribution/metadata |
| Countries | 1 | Nigeria (`NG`), sourced to OCHA COD-AB |
| States | 37 | All 36 states + Federal Capital Territory; OCHA p-codes |
| LGAs | 774 | National hierarchy; OCHA p-codes; parent-child verified |
| Ebonyi State | 1 | `NGA.011`, 13 LGAs |
| Ebonyi towns/communities | 7,449 | GRID3 clean records imported as `community` under 13 LGAs |
| Areas/neighbourhoods | 0 | Owner dataset not supplied; no rows invented |
| Unsourced state/LGA/locality rows | 0 | All imported rows have `source_code` and `source_record_id` |
| Orphan parent/child rows | 0 | Verified by joins |
| Duplicate names per LGA | 0 | Duplicate-name groups withheld |
| State/LGA p-code mismatches | 0 | `source_record_id = code` for all OCHA states/LGAs |

- **Ebonyi LGA coverage (13):** Abakaliki, Afikpo North, Afikpo South, Ebonyi, Ezza North, Ezza South, Ikwo, Ishielu, Ivo, Izzi, Ohaozara, Ohaukwu, Onicha. Clean community counts by LGA: Abakaliki 426; Afikpo North 387; Afikpo South 630; Ebonyi 445; Ezza North 411; Ezza South 631; Ikwo 725; Ishielu 667; Ivo 222; Izzi 649; Ohaozara 640; Ohaukwu 764; Onicha 852. Withheld duplicate-name records by LGA: Abakaliki 4 groups/8 rows; Afikpo North 17/37; Afikpo South 25/51; Ebonyi 6/12; Ezza North 14/32; Ezza South 8/18; Ikwo 13/35; Ishielu 8/16; Ivo 5/10; Izzi 9/21; Ohaozara 5/10; Ohaukwu 5/10; Onicha 6/12.
- **Idempotency verification:** the import script was re-run against staging with the same sources; counts and source metadata remained unchanged with no duplicate rows (verified by `pnpm db:geography-import-approved -- --verify-only`). The rerun used the batched upsert implementation added after the initial run; see §6.

## 5. Exceptions and required owner/ops decisions

1. **Duplicate settlement names within same LGA — withheld (125 name groups / 272 source rows).** All are different GRID3 records in different wards with the same normalized name (examples: Agubata in Ikwo across 4 wards; Ezi Ogbuu in Afikpo South across 2 wards; Amodida in Ohaozara across 2 wards; Unwana in Afikpo North across 2 wards with different source/primary evidence). They were not merged, renamed, or imported. **Owner/ops action:** decide whether to expose ward-qualified labels (e.g. `Unwana (Uwana A and B)`) or select a canonical record per name. Full row-level detail is in `geography/BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.json` under `exceptions.duplicate_settlement_names.groups_detail`.
2. **Owner-approved Ebonyi area/neighbourhood dataset — not supplied.** Zero `area`/`neighbourhood` rows were imported; nothing was inferred from the illustrative sample UI or D Sams pilot locations. **Owner/ops action:** provide the approved list with `name`, `level` (`area` or `neighbourhood`), parent `town/community` or LGA, aliases and attribution/source terms; repeatable import support can then load it under the same provenance model.
3. **GRID3 classification limitation:** GRID3 Settlement Names does not distinguish town vs community; all imported records use level `community` and retain source ward metadata. This is a deliberate neutral mapping, not an invented administrative classification.
4. **Wards/admin3:** OCHA admin3/ward layer was not in the approved scope and was not imported; GRID3 ward fields are retained in locality metadata for future disambiguation.
5. **Not imported to production:** staging import is complete/verified; no production import, production geography change or public production launch occurred.

## 6. Verification and repeatability evidence

- Source validation (`--validate-only`): passed all parent-child, identifier, blank, duplicate and ownership checks; 37 states / 774 LGAs / 7,721 GRID3 records → 7,449 importable / 272 duplicate-name rows withheld.
- Migration postflight (`pnpm db:verify-geography-provenance`): `ok:true`.
- Import postflight (script internal `verifyDatabase`): `ok:true`; 2 sources, 1 country, 37 states, 774 LGAs, 13 Ebonyi LGAs, 7,449 Ebonyi communities, 0 orphans, 0 unsourced rows, 0 p-code mismatches, source metadata present.
- Idempotent rerun: same counts (37 / 774 / 7,449), no duplicate rows, source metadata retained.
- Schema/disposable: migration `0034` + policy `030` added to the disposable workflow; fresh-schema and existing-0029 upgrade paths pass; geography provenance check added (disposable total 66/66 after rerun). Full Jest, typecheck, build, lint/format checks recorded in final handover.
- Hosted staging RLS/boundary: `geo_sources` and all geometry/geography tables have RLS + FORCE RLS; `bomi_app` can SELECT reference geography only, cannot write geography/source rows.
- Hosted API geography read after import: authenticated synthetic-tenant `GET /api/v1/commerce/geography` → `200` with 1 country, 37 states, 774 LGAs, 7,449 localities (Ebonyi `NGA.011`, Abakaliki `NGA.011.001`, `Okposi` present); unauthenticated public geography → `401`.
- Repository evidence commit pushed to `origin/main`: `4fe3ac633b32f6a9cce3d3b28fbd168467e6837c` (`Import approved Nigerian geography and record SC-ORD acceptance`), with final docs/evidence commit recorded in the handover. Runtime API/web code unchanged in this increment; migration/import applied directly to staging and verified.
- Backup `.local/backups/bomi-staging-pre-geography-0034-20261215.dump`; no production database touched; no paid service, CDN or provider commitment created.
