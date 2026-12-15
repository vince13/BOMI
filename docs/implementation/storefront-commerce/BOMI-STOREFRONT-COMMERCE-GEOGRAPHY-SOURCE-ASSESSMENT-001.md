# BOMI Storefront Commerce — Nigerian geography source assessment 001

**Date:** 14 December 2026; approved and imported 15 December 2026
**Status:** **OWNER-APPROVED — HOSTED STAGING IMPORT COMPLETED** (see `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`). Original assessment recorded no import; the follow-up execution imported 37 states, 774 LGAs and 7,449 Ebonyi GRID3 communities to staging under migration `0034`/`030`; 272 duplicate-name records were withheld and no area/neighbourhood rows were invented. Production import remains separately gated.
**Scope:** SC-DEL authoritative administrative geography for delivery/collection configuration; reusable national hierarchy `Nigeria → State → LGA → town/community → area/neighbourhood`; Ebonyi first staging coverage demonstration.

---

## 1. Requirement

The hierarchy must be source-independent, commercially usable with attribution, sufficiently complete nationally, maintainable over time and safe for delivery eligibility checks. We must not invent localities or silently import unlicensed data. Existing BOMI tables support country, state, LGA and locality levels (`town`, `community`, `area`, `neighbourhood`) with aliases; the import script is `scripts/database/import-storefront-geography.mjs`.

## 2. Options assessed

| Source | Coverage / provenance | Licence / commercial use | Update and quality | Recommendation |
| --- | --- | --- | --- | --- |
| **OCHA HDX — Nigeria Subnational Administrative Boundaries (COD-AB)** `data.humdata.org/dataset/cod-ab-nga` | Admin 0–3: **37 states** (36 + FCT), **774 LGAs**, **714 wards (partial coverage)**. Source: Office of the Surveyor General of the Federation (OSGOF), Ehealth, UN Cartographic Section; QA by OCHA FIS/HDX. P-coded (`adm*_pcode`). | **CC BY-IGO** (Creative Commons Attribution for Intergovernmental Organisations); commercial use permitted with attribution; no licence fee. | Dataset reviewed 30 Oct 2025; resources updated Apr 2026; expected annual update. Caveats: some wards not demarcated (Borno access); admin level 3 partial/operational. | **Recommended primary source for State + LGA** (and wards where available). Use official p-codes as stable codes. |
| **GRID3 NGA — Settlement Names** `data.grid3.org/datasets/GRID3::grid3-nga-settlement-names` | **292,438** named settlement records nationally with state, LGA, ward, `set_name`, alternate names, unique IDs; includes Ebonyi records. | **CC BY 4.0**; commercial use permitted with attribution; no licence fee. | Published 2020, data updated 2025. Settlement points from multiple sources (GRID3, OSGOF, eHA, state programmes); good for town/community names, not legal boundaries. | **Recommended for town/community points under LGA/ward**; validate duplicates/aliases during import. |
| **GRID3 NGA — Operational Wards/LGA/State boundaries** | National ward v4.0 (9,335 records; 36 states + FCT) and LGA/state boundaries. | Wards v4.0 **CC BY-SA 4.0** (share-alike obligations); LGA/state boundaries CC BY 4.0. | Wards v4.0 Oct 2026; note Ebonyi among states still using v1.0 boundaries pending next release. | Secondary/optional where OCHA ward gaps matter; share-alike requires legal review before bundling. |
| **World Bank Data Catalog / ENERGYDATA — Nigeria Administrative Boundaries** | OSGOF 2017 state + LGA boundaries/GeoJSON. | Public / **CC BY 4.0**; commercial use permitted; free. | Dated 2016–2017; no wards/localities. | Usable older fallback/reference; prefer OCHA COD-AB for currency. |
| **OpenStreetMap / Nominatim** | Global, variable Nigerian completeness; place nodes/administrative boundaries. | **ODbL** attribution + share-alike; geocoding usage policy. | Community-maintained, variable completeness/duplication; not authoritative. | Not selected as primary; possible later geocoding aid only after licence/usage-policy review. |
| **Community compilation: open-admin-data/nigeria-administrative-divisions** | 37 states, 774 LGAs, 8,899 wards with coordinates, JSON/NDJSON/CSV. | **CC BY 4.0**; free. | Last updated 2026; provenance is a community compilation from public sources, not directly government-published. | Useful cross-check/secondary source; not primary authority. |
| **Business-maintained local list** | Actual delivery areas/neighbourhoods for a business (e.g. Ebonyi towns/neighbourhoods). | Owner-approved attribution/terms. | Fastest for operational neighbourhoods/areas; requires owner sign-off and review. | **Recommended for `area`/`neighbourhood` level** below town/community until a licensed national neighbourhood dataset exists. |

## 3. Recommended source combination

**Primary recommendation (zero licence fee; attribution required):**

1. **States and LGAs:** OCHA HDX COD-AB Nigeria (OSGOF-sourced, p-coded, updated 2026, CC BY-IGO). This gives full national 37-state / 774-LGA hierarchy and stable p-codes, including Ebonyi State and its 13 LGAs.
2. **Towns/communities:** GRID3 NGA Settlement Names (CC BY 4.0) filtered to State/LGA/ward fields; map to BOMI locality level `town` or `community`, preserving aliases and stable GRID3 `uniq_id`/`set_id`.
3. **Areas/neighbourhoods:** owner-approved business-maintained local lists for initial Ebonyi coverage demonstration (e.g. Abakaliki neighbourhoods), labelled with source/owner. Do not claim them as national administrative units.
4. **Wards:** optional (OCHA partial or GRID3 v4.0 after share-alike review); not required to launch Ebonyi delivery/collection if LGA + town/community + local area list is accepted.

**Why this combination:** provenance is strongest at State/LGA level (OSGOF via OCHA), settlement coverage is broad and openly licensed for towns/communities, and no source fabricates Nigerian administrative units. Licence cost is **$0**; obligations are attribution in BOMI documentation/admin UI and retention of source metadata. No paid subscription, API contract or provider agreement is required.

## 4. Import and identifier considerations

- Stable identifiers: use OCHA `adm1_pcode` / `adm2_pcode` as state/LGA `code` values; keep GRID3 `uniq_id`/`set_id` and source name in locality metadata. Current `geo_localities` lacks a dedicated `source`/`source_id` column; before a bulk national import, add an additive migration for `source`, `source_id`, `pcode` (and unique constraint per LGA/source id) so re-imports are idempotent by official ID rather than name.
- Import format mapping for the existing `scripts/database/import-storefront-geography.mjs`:
  - `country`: `{ "code": "NG", "name": "Nigeria" }`
  - `states[]`: OCHA Admin 1 rows → `{ code: pcode, name: adm1_name }`
  - `lgas[]`: OCHA Admin 2 rows → `{ code: pcode, name: adm2_name }`
  - `localities[]`: GRID3 settlement rows → `{ name: set_name, level: "town"|"community", aliases: alt names }`; business approved areas → `{ name, level: "area"|"neighbourhood", parentName: town }`
- Required attribution text to display/store with imported data: OCHA/OSGOF COD-AB citation and GRID3/CIESIN citation; retain dataset version/date.
- Ebonyi staged demonstration after approval: import only Ebonyi (13 LGAs) + selected Abakaliki-area towns/communities + owner-approved neighbourhood list first, verify delivery zone coverage and quotes, then expand nationally without changing schema or storefront code.

## 5. Owner decision and import outcome

**Owner decision (recorded 15 December 2026): APPROVED.** The approved source combination is OCHA HDX COD-AB Nigeria (CC BY-IGO) + GRID3 NGA Settlement Names (CC BY 4.0) + owner-approved Ebonyi area/neighbourhood dataset. Exact versions, validation, provenance metadata, staging import counts and exceptions are recorded in `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md` and `geography/BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.json`.

Staging import result: 37 states, 774 LGAs, 7,449 Ebonyi GRID3 communities; `geo_sources` stores both licences and attribution; 272 duplicate-name records withheld pending disambiguation; owner Ebonyi area/neighbourhood dataset still required (0 rows invented). No production import was performed. The original assessment above noted no import at the time of writing; it is retained as historical assessment context.
