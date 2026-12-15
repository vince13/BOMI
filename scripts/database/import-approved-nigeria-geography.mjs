#!/usr/bin/env node
/**
 * Repeatable, idempotent import of owner-approved Nigerian geography.
 *
 * Sources (owner-approved 14 December 2026):
 *   - OCHA HDX COD-AB Nigeria (CC BY-IGO): national 37 states + 774 LGAs, p-coded.
 *   - GRID3 NGA Settlement Names (CC BY 4.0): Ebonyi towns/communities.
 *   - Owner-approved Ebonyi areas/neighbourhoods file (optional; never invented).
 *
 * Modes:
 *   --validate-only   Read and validate the local source files without a database.
 *   --verify-only     Read-only post-import verification against DATABASE_ADMIN_URL.
 *   --apply           Apply the idempotent upsert import (requires database access;
 *                     non-local databases require STOREFRONT_GEOGRAPHY_IMPORT_AUTHORISED=1).
 *
 * Duplicate normalized settlement names within the same LGA are withheld and
 * reported as exceptions, not arbitrarily merged or renamed.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const defaultGeographyDir = path.join(root, ".local/geography");
const argValue = (flag) => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const mode = process.argv.includes("--validate-only")
  ? "validate"
  : process.argv.includes("--verify-only")
    ? "verify"
    : process.argv.includes("--apply")
      ? "apply"
      : null;
if (!mode) {
  console.error(
    "Usage: node scripts/database/import-approved-nigeria-geography.mjs --validate-only|--apply|--verify-only [--ocha-dir DIR] [--grid3-file FILE] [--report FILE]",
  );
  process.exit(2);
}

const ochaDir =
  argValue("--ocha-dir") ??
  process.env.OCHA_GEOGRAPHY_DIR ??
  path.join(defaultGeographyDir, "ocha-cod-ab-nga/extracted");
const grid3File =
  argValue("--grid3-file") ??
  process.env.GRID3_GEOGRAPHY_FILE ??
  path.join(defaultGeographyDir, "grid3-settlement-names/ebonyi-settlements.json");
const reportFile = argValue("--report");
const databaseUrl = process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL;

function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
function normalizeName(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}
function compactObject(value) {
  const out = {};
  for (const [key, entry] of Object.entries(value ?? {})) {
    if (entry === null || entry === undefined) continue;
    if (typeof entry === "string" && entry.trim() === "") continue;
    out[key] = entry;
  }
  return out;
}
function parseAliases(raw, name) {
  const aliases = String(raw ?? "")
    .split(/[;|]/)
    .map(normalizeName)
    .filter(Boolean)
    .filter((alias) => alias.toLowerCase() !== name.toLowerCase());
  return [...new Map(aliases.map((alias) => [alias.toLowerCase(), alias])).values()];
}

function loadSources() {
  const countryFile = path.join(ochaDir, "nga_admin0.geojson");
  const statesFile = path.join(ochaDir, "nga_admin1.geojson");
  const lgasFile = path.join(ochaDir, "nga_admin2.geojson");
  for (const file of [countryFile, statesFile, lgasFile, grid3File]) {
    if (!existsSync(file)) {
      throw new Error(`Missing source file: ${file}`);
    }
  }
  const admin0 = JSON.parse(readFileSync(countryFile, "utf8"));
  const admin1 = JSON.parse(readFileSync(statesFile, "utf8"));
  const admin2 = JSON.parse(readFileSync(lgasFile, "utf8"));
  const grid3 = JSON.parse(readFileSync(grid3File, "utf8"));

  const countries = admin0.features ?? [];
  const stateFeatures = admin1.features ?? [];
  const lgaFeatures = admin2.features ?? [];
  const settlements = grid3.records ?? [];

  if (countries.length !== 1 || countries[0].properties?.adm0_pcode !== "NGA") {
    throw new Error("Expected exactly one OCHA admin0 feature with adm0_pcode=NGA.");
  }
  if (stateFeatures.length === 0 || lgaFeatures.length === 0) {
    throw new Error("OCHA admin1/admin2 source files contain no features.");
  }
  if (!Array.isArray(settlements) || settlements.length === 0) {
    throw new Error("GRID3 settlement source contains no records.");
  }

  const states = [];
  const statePcodes = new Set();
  for (const feature of stateFeatures) {
    const p = feature.properties ?? {};
    const code = normalizeName(p.adm1_pcode);
    const name = normalizeName(p.adm1_name);
    if (!code || !name || p.adm0_pcode !== "NGA") {
      throw new Error(`Invalid OCHA admin1 feature: ${JSON.stringify(p)}`);
    }
    if (statePcodes.has(code)) throw new Error(`Duplicate OCHA state pcode: ${code}`);
    statePcodes.add(code);
    states.push({
      code,
      name,
      metadata: compactObject(p),
    });
  }

  const lgas = [];
  const lgaPcodes = new Set();
  for (const feature of lgaFeatures) {
    const p = feature.properties ?? {};
    const code = normalizeName(p.adm2_pcode);
    const name = normalizeName(p.adm2_name);
    const stateCode = normalizeName(p.adm1_pcode);
    if (!code || !name || !stateCode || !statePcodes.has(stateCode)) {
      throw new Error(`Invalid OCHA admin2 parent/feature: ${JSON.stringify(p)}`);
    }
    if (lgaPcodes.has(code)) throw new Error(`Duplicate OCHA LGA pcode: ${code}`);
    lgaPcodes.add(code);
    lgas.push({ code, name, stateCode, metadata: compactObject(p) });
  }

  const ebonyi = states.find((state) => state.name === "Ebonyi");
  if (!ebonyi) throw new Error("OCHA source does not contain Ebonyi State.");
  const ebonyiLgas = lgas.filter((lga) => lga.stateCode === ebonyi.code);
  const ebonyiLgaNames = new Map(ebonyiLgas.map((lga) => [lga.name.toLowerCase(), lga]));

  const seenUniq = new Set();
  const grouped = new Map();
  for (const row of settlements) {
    const uniqId = String(row.uniq_id ?? "").trim();
    const name = normalizeName(row.set_name);
    const lgaName = normalizeName(row.lganame);
    const stateName = normalizeName(row.statename);
    const stateCode = normalizeName(row.statecode);
    if (!uniqId) throw new Error("A GRID3 settlement row is missing uniq_id.");
    if (seenUniq.has(uniqId)) throw new Error(`Duplicate GRID3 uniq_id: ${uniqId}`);
    seenUniq.add(uniqId);
    if (!name) throw new Error(`GRID3 uniq_id=${uniqId} is missing set_name.`);
    if (stateCode !== "EB" || stateName !== "Ebonyi") {
      throw new Error(`GRID3 uniq_id=${uniqId} is outside Ebonyi: ${stateName}/${stateCode}`);
    }
    const lga = ebonyiLgaNames.get(lgaName.toLowerCase());
    if (!lga) {
      throw new Error(`GRID3 uniq_id=${uniqId} references unknown Ebonyi LGA: ${lgaName}`);
    }
    const key = `${lga.code}|${name.toLowerCase()}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({ row, name, lga });
  }

  const duplicateGroups = [];
  const clean = [];
  const withheld = [];
  for (const entries of grouped.values()) {
    if (entries.length > 1) {
      duplicateGroups.push({
        lga: entries[0].lga.name,
        lga_pcode: entries[0].lga.code,
        normalized_name: entries[0].name,
        count: entries.length,
        rows: entries.map(({ row, name, lga }) => ({
          uniq_id: String(row.uniq_id),
          set_id: row.set_id ?? null,
          name,
          lga: lga.name,
          lga_code: row.lgacode ?? null,
          ward_name: row.wardname ?? null,
          ward_code: row.wardcode ?? null,
          is_primary: row.is_primary ?? null,
          source: row.source ?? null,
        })),
      });
      withheld.push(...entries);
    } else {
      clean.push(entries[0]);
    }
  }
  duplicateGroups.sort(
    (a, b) => a.lga.localeCompare(b.lga) || a.normalized_name.localeCompare(b.normalized_name),
  );

  const localities = clean.map(({ row, name, lga }) => ({
    lgaCode: lga.code,
    lgaName: lga.name,
    name,
    level: "community",
    aliases: parseAliases(row.set_altnam, name),
    sourceRecordId: String(row.uniq_id),
    metadata: compactObject(row),
  }));

  const zipFile = path.resolve(ochaDir, "..", "nga_admin_boundaries.geojson.zip");
  const sourceFiles = {
    ocha_admin0_sha256: sha256File(countryFile),
    ocha_admin1_sha256: sha256File(statesFile),
    ocha_admin2_sha256: sha256File(lgasFile),
    ocha_zip_sha256: existsSync(zipFile) ? sha256File(zipFile) : null,
    grid3_ebonyi_sha256: sha256File(grid3File),
  };

  return {
    country: { code: "NG", name: normalizeName(countries[0].properties.adm0_name) },
    states,
    lgas,
    localities,
    duplicateGroups,
    withheldCount: withheld.length,
    settlementCount: settlements.length,
    grid3RetrievedAt: grid3.retrievedAt ?? null,
    grid3SourceService: grid3.service ?? null,
    sourceFiles,
    ebonyi: { code: ebonyi.code, name: ebonyi.name, lgas: ebonyiLgas.length },
  };
}

function sourceMetadata(data, retrievedAt) {
  return {
    ocha: {
      code: "ocha-cod-ab-nga",
      name: "Nigeria - Subnational Administrative Boundaries (COD-AB)",
      publisher:
        "Office of the Surveyor General of the Federation of Nigeria (OSGOF), eHealth Africa, United Nations Cartographic Section; published via OCHA HDX",
      source_url: "https://data.humdata.org/dataset/cod-ab-nga",
      licence_code: "CC-BY-IGO",
      licence_name: "Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO)",
      licence_url: "https://creativecommons.org/licenses/by/3.0/igo/legalcode",
      attribution:
        "Nigeria - Subnational Administrative Boundaries (COD-AB), Office of the Surveyor General of the Federation of Nigeria (OSGOF), eHealth Africa and United Nations Cartographic Section, via OCHA HDX (https://data.humdata.org/dataset/cod-ab-nga). Licensed under CC BY-IGO.",
      dataset_version:
        "COD-AB v01 (HDX metadata modified 2026-12-09; resource modified 2026-12-08; feature valid_from 2019-04-17; dataset reviewed 2025-10-30)",
      retrieved_at: retrievedAt,
      metadata: {
        hdx_dataset_id: "cod-ab-nga",
        resource: "nga_admin_boundaries.geojson.zip",
        hdx_resource_last_modified: "2026-12-08T02:06:06.979271",
        hdx_resource_hash_prefix: "dd55ced0",
        hdx_metadata_modified: "2026-12-09T18:07:56.478310",
        feature_counts: { adm1_states: data.states.length, adm2_lgas: data.lgas.length },
        sha256: data.sourceFiles,
        imported_counts: { states: data.states.length, lgas: data.lgas.length },
      },
    },
    grid3: {
      code: "grid3-nga-settlement-names",
      name: "GRID3 NGA - Settlement Names",
      publisher:
        "GRID3 — eHealth Africa, Proxy Logics, and Oak Ridge National Laboratory (ORNL) / CIESIN",
      source_url: "https://data.grid3.org/datasets/GRID3::grid3-nga-settlement-names",
      licence_code: "CC-BY-4.0",
      licence_name: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
      licence_url: "https://creativecommons.org/licenses/by/4.0/",
      attribution:
        "eHealth Africa, Proxy Logics, and Oak Ridge National Laboratory (ORNL). 2020. Settlement Points in Nigeria. Geo-Referenced Infrastructure and Demographic Data for Development (GRID3). https://grid3.gov.ng/. Licensed under CC BY 4.0.",
      dataset_version:
        "GRID3 NGA - Settlement Names (ArcGIS item 73d8522d1c4d4c75be6c10fa790c685c; created 2020-09-15T18:04:08Z; modified 2025-09-04T12:42:55Z)",
      retrieved_at: retrievedAt,
      metadata: {
        arcgis_item_id: "73d8522d1c4d4c75be6c10fa790c685c",
        feature_service:
          "https://services3.arcgis.com/BU6Aadhn6tbBEdyk/arcgis/rest/services/Settlements_in_Nigeria/FeatureServer/0",
        query_where: "statecode='EB'",
        retrieved_at: data.grid3RetrievedAt,
        national_records_available: 292438,
        ebonyi_records_retrieved: data.settlementCount,
        imported_records: data.localities.length,
        withheld_duplicate_name_records: data.withheldCount,
        duplicate_name_groups: data.duplicateGroups.length,
        sha256: data.sourceFiles.grid3_ebonyi_sha256,
        classification_note:
          "GRID3 Settlement Names provides settlement points/names without a town-vs-community classification; imported at BOMI level 'community' under the LGA. Ward metadata is retained in source_metadata.",
      },
    },
  };
}

async function verifyDatabase(client, data) {
  const counts = (
    await client.query(
      `SELECT
         (SELECT count(*)::int FROM geo_sources) AS sources,
         (SELECT count(*)::int FROM geo_countries) AS countries,
         (SELECT count(*)::int FROM geo_states) AS states,
         (SELECT count(*)::int FROM geo_lgas) AS lgas,
         (SELECT count(*)::int FROM geo_localities) AS localities,
         (SELECT count(*)::int FROM geo_states s
           JOIN geo_countries c ON c.code = s.country_code
          WHERE s.code = 'NGA.011' AND s.name = 'Ebonyi' AND c.code = 'NG') AS ebonyi_state,
         (SELECT count(*)::int FROM geo_lgas l
           JOIN geo_states s ON s.id = l.state_id
          WHERE s.code = 'NGA.011') AS ebonyi_lgas,
         (SELECT count(*)::int FROM geo_localities loc
           JOIN geo_lgas l ON l.id = loc.lga_id
           JOIN geo_states s ON s.id = l.state_id
          WHERE s.code = 'NGA.011') AS ebonyi_localities,
         (SELECT count(*)::int FROM geo_localities WHERE level = 'community') AS community_localities,
         (SELECT count(*)::int FROM geo_localities WHERE level IN ('area','neighbourhood')) AS area_neighbourhood_localities,
         (SELECT count(*)::int FROM geo_states WHERE source_code IS NULL OR source_record_id IS NULL) AS unsourced_states,
         (SELECT count(*)::int FROM geo_lgas WHERE source_code IS NULL OR source_record_id IS NULL) AS unsourced_lgas,
         (SELECT count(*)::int FROM geo_localities WHERE source_code IS NULL OR source_record_id IS NULL) AS unsourced_localities,
         (SELECT count(*)::int FROM geo_states WHERE source_record_id <> code) AS state_pcode_mismatch,
         (SELECT count(*)::int FROM geo_lgas WHERE source_record_id <> code) AS lga_pcode_mismatch`,
    )
  ).rows[0];

  const integrity = (
    await client.query(
      `SELECT
         (SELECT count(*)::int FROM geo_states s
            LEFT JOIN geo_countries c ON c.code = s.country_code WHERE c.code IS NULL) AS orphan_states,
         (SELECT count(*)::int FROM geo_lgas l
            LEFT JOIN geo_states s ON s.id = l.state_id WHERE s.id IS NULL) AS orphan_lgas,
         (SELECT count(*)::int FROM geo_localities loc
            LEFT JOIN geo_lgas l ON l.id = loc.lga_id WHERE l.id IS NULL) AS orphan_localities,
         (SELECT count(*)::int FROM (
            SELECT lga_id,
                   (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)),
                   lower(name)
              FROM geo_localities
             GROUP BY 1, 2, 3
            HAVING count(*) > 1
          ) duplicates) AS duplicate_locality_names,
         (SELECT count(*)::int FROM (
            SELECT source_code, source_record_id
              FROM geo_localities
             WHERE source_code IS NOT NULL AND source_record_id IS NOT NULL
             GROUP BY 1, 2
            HAVING count(*) > 1
          ) duplicates) AS duplicate_locality_source_ids`,
    )
  ).rows[0];

  const sources = (
    await client.query(
      `SELECT code, name, licence_code, licence_name, licence_url, dataset_version,
              retrieved_at, attribution, metadata, status
         FROM geo_sources ORDER BY code`,
    )
  ).rows;

  const expectedStates = data.states.length;
  const expectedLgas = data.lgas.length;
  const expectedEbonyiLgas = data.ebonyi.lgas;
  const expectedLocalities = data.localities.length;
  const checks = {
    nigeria_country_present: counts.countries === 1,
    states_match_source: counts.states === expectedStates,
    lgas_match_source: counts.lgas === expectedLgas,
    ebonyi_state_and_lgas_present:
      counts.ebonyi_state === 1 && counts.ebonyi_lgas === expectedEbonyiLgas,
    ebonyi_localities_match_clean_source: counts.ebonyi_localities === expectedLocalities,
    no_unsourced_rows:
      counts.unsourced_states === 0 &&
      counts.unsourced_lgas === 0 &&
      counts.unsourced_localities === 0,
    pcodes_preserved_on_states_and_lgas:
      counts.state_pcode_mismatch === 0 && counts.lga_pcode_mismatch === 0,
    no_orphan_or_duplicate_locality_records: Object.values(integrity).every((value) => value === 0),
    source_metadata_present:
      sources.length === 2 &&
      sources.every(
        (source) =>
          source.licence_code && source.licence_url && source.attribution && source.metadata,
      ),
    no_invented_area_neighbourhood_rows: counts.area_neighbourhood_localities === 0,
  };
  return { counts, integrity, sources, checks, ok: Object.values(checks).every(Boolean) };
}

async function applyImport(client, data, retrievedAt) {
  const meta = sourceMetadata(data, retrievedAt);
  await client.query("BEGIN");
  try {
    for (const source of [meta.ocha, meta.grid3]) {
      await client.query(
        `INSERT INTO geo_sources
           (code, name, publisher, source_url, licence_code, licence_name, licence_url,
            attribution, dataset_version, retrieved_at, metadata, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::timestamptz,$11::jsonb,'active')
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name,
           publisher = EXCLUDED.publisher,
           source_url = EXCLUDED.source_url,
           licence_code = EXCLUDED.licence_code,
           licence_name = EXCLUDED.licence_name,
           licence_url = EXCLUDED.licence_url,
           attribution = EXCLUDED.attribution,
           dataset_version = EXCLUDED.dataset_version,
           retrieved_at = EXCLUDED.retrieved_at,
           metadata = EXCLUDED.metadata,
           imported_at = now(),
           status = 'active'`,
        [
          source.code,
          source.name,
          source.publisher,
          source.source_url,
          source.licence_code,
          source.licence_name,
          source.licence_url,
          source.attribution,
          source.dataset_version,
          source.retrieved_at,
          JSON.stringify(source.metadata),
        ],
      );
    }

    await client.query(
      `INSERT INTO geo_countries (code, name, status, source_code)
       VALUES ($1,$2,'active',$3)
       ON CONFLICT (code) DO UPDATE SET
         name = EXCLUDED.name,
         status = 'active',
         source_code = EXCLUDED.source_code`,
      [data.country.code, data.country.name, meta.ocha.code],
    );

    await client.query(
      `INSERT INTO geo_states
         (country_code, code, name, status, source_code, source_record_id, source_metadata)
       SELECT $1, entry->>'code', entry->>'name', 'active', $2, entry->>'code',
              COALESCE(entry->'metadata', '{}'::jsonb)
         FROM jsonb_array_elements($3::jsonb) AS entry
       ON CONFLICT (country_code, code) DO UPDATE SET
         name = EXCLUDED.name,
         status = 'active',
         source_code = EXCLUDED.source_code,
         source_record_id = EXCLUDED.source_record_id,
         source_metadata = EXCLUDED.source_metadata`,
      [
        data.country.code,
        meta.ocha.code,
        JSON.stringify(
          data.states.map((state) => ({
            code: state.code,
            name: state.name,
            metadata: state.metadata,
          })),
        ),
      ],
    );

    await client.query(
      `INSERT INTO geo_lgas
         (state_id, code, name, status, source_code, source_record_id, source_metadata)
       SELECT state.id, entry->>'code', entry->>'name', 'active', $2, entry->>'code',
              COALESCE(entry->'metadata', '{}'::jsonb)
         FROM jsonb_array_elements($3::jsonb) AS entry
         JOIN geo_states AS state
           ON state.country_code = $1 AND state.code = entry->>'stateCode'
       ON CONFLICT (state_id, code) DO UPDATE SET
         name = EXCLUDED.name,
         status = 'active',
         source_code = EXCLUDED.source_code,
         source_record_id = EXCLUDED.source_record_id,
         source_metadata = EXCLUDED.source_metadata`,
      [
        data.country.code,
        meta.ocha.code,
        JSON.stringify(
          data.lgas.map((lga) => ({
            code: lga.code,
            name: lga.name,
            stateCode: lga.stateCode,
            metadata: lga.metadata,
          })),
        ),
      ],
    );

    await client.query(
      `INSERT INTO geo_localities
         (lga_id, parent_id, level, name, aliases, status, source_code, source_record_id, pcode, source_metadata)
       SELECT lga.id, NULL, entry->>'level', entry->>'name',
              COALESCE(
                ARRAY(
                  SELECT jsonb_array_elements_text(COALESCE(entry->'aliases', '[]'::jsonb))
                ),
                ARRAY[]::text[]
              ),
              'active', $1, entry->>'sourceRecordId', NULL,
              COALESCE(entry->'metadata', '{}'::jsonb)
         FROM jsonb_array_elements($2::jsonb) AS entry
         JOIN geo_lgas AS lga ON lga.code = entry->>'lgaCode'
         JOIN geo_states AS state ON state.id = lga.state_id AND state.code = $3
       ON CONFLICT (source_code, source_record_id)
         WHERE source_code IS NOT NULL AND source_record_id IS NOT NULL
       DO UPDATE SET
         lga_id = EXCLUDED.lga_id,
         parent_id = EXCLUDED.parent_id,
         level = EXCLUDED.level,
         name = EXCLUDED.name,
         aliases = EXCLUDED.aliases,
         status = 'active',
         source_metadata = EXCLUDED.source_metadata`,
      [
        meta.grid3.code,
        JSON.stringify(
          data.localities.map((locality) => ({
            lgaCode: locality.lgaCode,
            level: locality.level,
            name: locality.name,
            aliases: locality.aliases,
            sourceRecordId: locality.sourceRecordId,
            metadata: locality.metadata,
          })),
        ),
        data.ebonyi.code,
      ],
    );

    const result = await verifyDatabase(client, data);
    if (!result.ok) {
      throw new Error(
        `Post-import verification failed: ${JSON.stringify(
          Object.entries(result.checks).filter(([, ok]) => !ok),
        )}`,
      );
    }
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

function buildReport(data, result, modeName, retrievedAt) {
  const meta = sourceMetadata(data, retrievedAt);
  return {
    ok: Boolean(result?.ok),
    mode: modeName,
    generated_at: retrievedAt,
    country: data.country,
    sources: {
      ocha_cod_ab_nga: {
        code: meta.ocha.code,
        name: meta.ocha.name,
        dataset_version: meta.ocha.dataset_version,
        licence: `${meta.ocha.licence_name} (${meta.ocha.licence_code})`,
        licence_url: meta.ocha.licence_url,
        source_url: meta.ocha.source_url,
        attribution: meta.ocha.attribution,
        sha256: meta.ocha.metadata.sha256,
      },
      grid3_settlement_names: {
        code: meta.grid3.code,
        name: meta.grid3.name,
        dataset_version: meta.grid3.dataset_version,
        licence: `${meta.grid3.licence_name} (${meta.grid3.licence_code})`,
        licence_url: meta.grid3.licence_url,
        source_url: meta.grid3.source_url,
        attribution: meta.grid3.attribution,
        retrieved_records: data.settlementCount,
        imported_records: data.localities.length,
        withheld_duplicate_records: data.withheldCount,
        sha256: meta.grid3.metadata.sha256,
      },
    },
    validation: {
      states: data.states.length,
      lgas: data.lgas.length,
      ebonyi: data.ebonyi,
      grid3_records: data.settlementCount,
      importable_settlements: data.localities.length,
      duplicate_name_groups: data.duplicateGroups.length,
      duplicate_group_rows_withheld: data.withheldCount,
      parent_child_errors: 0,
      blank_names: 0,
      duplicate_source_ids: 0,
    },
    exceptions: {
      duplicate_settlement_names: {
        status: "withheld_pending_owner_disambiguation",
        groups: data.duplicateGroups.length,
        records: data.withheldCount,
        reason:
          "GRID3 records share the same normalized settlement name within one LGA across different wards. Rows are retained in the source and exception report but not imported until ward/community disambiguation is approved.",
        groups_detail: data.duplicateGroups,
      },
      owner_ebonyi_areas_neighbourhoods: {
        status: "not_imported_missing_owner_dataset",
        records: 0,
        reason:
          "No owner-approved Ebonyi area/neighbourhood dataset was supplied. No area or neighbourhood rows were invented.",
      },
      grid3_level_classification: {
        status: "imported_as_community_with_note",
        reason:
          "GRID3 Settlement Names does not classify records as town vs community; all imported settlements use BOMI level 'community' and retain ward metadata in source_metadata.",
      },
      admin3_wards: {
        status: "not_imported_not_in_approved_scope",
        reason:
          "OCHA admin3/ward layer was not approved as part of the current hierarchy import; ward names/codes from GRID3 are retained in locality source_metadata.",
      },
    },
    database:
      result && !data.duplicateGroupsDetailOnly
        ? {
            counts: result.counts ?? null,
            integrity: result.integrity ?? null,
            checks: result.checks ?? null,
            sources: (result.sources ?? []).map((source) => ({
              code: source.code,
              name: source.name,
              licence_code: source.licence_code,
              licence_name: source.licence_name,
              licence_url: source.licence_url,
              dataset_version: source.dataset_version,
              retrieved_at: source.retrieved_at,
              status: source.status,
              has_metadata: Boolean(source.metadata),
            })),
          }
        : null,
  };
}

async function main() {
  const retrievedAt = new Date().toISOString();
  if (mode === "verify") {
    if (!databaseUrl) throw new Error("DATABASE_ADMIN_URL or DATABASE_URL is required.");
    const client = new pg.Client({ connectionString: databaseUrl, ssl: pgSslOption() });
    await client.connect();
    try {
      const result = await verifyDatabase(client, {
        states: { length: 37 },
        lgas: { length: 774 },
        ebonyi: { lgas: 13 },
        localities: [],
      });
      // For verify-only, use database counts rather than local clean-source length.
      result.checks.ebonyi_localities_match_clean_source =
        result.counts.ebonyi_localities > 0 &&
        result.counts.ebonyi_localities === result.counts.community_localities;
      result.ok = Object.values(result.checks).every(Boolean);
      console.log(JSON.stringify({ event: "geography_import_verify", ...result }, null, 2));
      process.exitCode = result.ok ? 0 : 1;
      return;
    } finally {
      await client.end().catch(() => {});
    }
  }

  const data = loadSources();
  if (mode === "validate") {
    const report = buildReport(data, { ok: true }, "validate", retrievedAt);
    if (reportFile) {
      mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
      writeFileSync(reportFile, JSON.stringify(report, null, 2));
    }
    const summary = {
      event: "geography_import_validate",
      ok: true,
      validation: report.validation,
      exceptions: {
        duplicate_name_groups: report.exceptions.duplicate_settlement_names.groups,
        duplicate_rows_withheld: report.exceptions.duplicate_settlement_names.records,
        owner_areas_neighbourhoods: report.exceptions.owner_ebonyi_areas_neighbourhoods.status,
      },
      report_file: reportFile ?? null,
    };
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  if (!databaseUrl) throw new Error("DATABASE_ADMIN_URL or DATABASE_URL is required.");
  let local = false;
  try {
    const host = new URL(databaseUrl).hostname.toLowerCase();
    local = host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    local = false;
  }
  if (!local && process.env.STOREFRONT_GEOGRAPHY_IMPORT_AUTHORISED !== "1") {
    throw new Error("Refusing non-local import without STOREFRONT_GEOGRAPHY_IMPORT_AUTHORISED=1.");
  }
  const client = new pg.Client({ connectionString: databaseUrl, ssl: pgSslOption() });
  await client.connect();
  try {
    const result = await applyImport(client, data, retrievedAt);
    const report = buildReport(data, result, "apply", retrievedAt);
    if (reportFile) {
      mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
      writeFileSync(reportFile, JSON.stringify(report, null, 2));
    }
    console.log(
      JSON.stringify(
        {
          event: "geography_import_apply",
          ok: result.ok,
          counts: result.counts,
          integrity: result.integrity,
          checks: result.checks,
          exceptions: {
            duplicate_name_groups: data.duplicateGroups.length,
            duplicate_rows_withheld: data.withheldCount,
            owner_areas_neighbourhoods: "not_imported_missing_owner_dataset",
          },
          report_file: reportFile ?? null,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      event: "geography_import_fail",
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
});
