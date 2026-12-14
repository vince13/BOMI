// Source-independent geography import for SC-DEL. This script does not ship or invent Nigerian data.
// Usage: DATABASE_ADMIN_URL=... node scripts/database/import-storefront-geography.mjs path/to/source.json
import { readFileSync } from "node:fs";
import pg from "pg";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/database/import-storefront-geography.mjs <source.json>");
  process.exit(1);
}
const connectionString = process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_ADMIN_URL or DATABASE_URL is required.");
  process.exit(1);
}
const local = /(^|\/\/)(localhost|127\.0\.0\.1)(:|\/|$)/.test(connectionString);
if (!local && process.env.STOREFRONT_GEOGRAPHY_IMPORT_AUTHORISED !== "1") {
  console.error(
    "Refusing a non-local database without STOREFRONT_GEOGRAPHY_IMPORT_AUTHORISED=1 and separate hosted authorisation.",
  );
  process.exit(1);
}
let source;
try {
  source = JSON.parse(readFileSync(file, "utf8"));
} catch {
  console.error("The source file must be valid JSON.");
  process.exit(1);
}
if (!source?.country?.code || !source?.country?.name || !Array.isArray(source.states)) {
  console.error("Source must contain country {code,name} and states[].");
  process.exit(1);
}
for (const state of source.states) {
  if (!state.code || !state.name || !Array.isArray(state.lgas)) {
    console.error("Each state needs code, name and lgas[].");
    process.exit(1);
  }
  for (const lga of state.lgas) {
    if (!lga.code || !lga.name || !Array.isArray(lga.localities ?? [])) {
      console.error("Each LGA needs code, name and optional localities[].");
      process.exit(1);
    }
  }
}

const client = new pg.Client({ connectionString });
try {
  await client.connect();
  await client.query("BEGIN");
  const countryCode = String(source.country.code).toUpperCase().slice(0, 2);
  await client.query(
    `INSERT INTO geo_countries (code, name, status) VALUES ($1,$2,'active')
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, status = 'active'`,
    [countryCode, String(source.country.name).trim()],
  );
  let states = 0;
  let lgas = 0;
  let localities = 0;
  for (const state of source.states) {
    const stateRow = await client.query(
      `INSERT INTO geo_states (country_code, code, name, status) VALUES ($1,$2,$3,'active')
       ON CONFLICT (country_code, code) DO UPDATE SET name = EXCLUDED.name, status = 'active'
       RETURNING id`,
      [countryCode, String(state.code).trim(), String(state.name).trim()],
    );
    const stateId = stateRow.rows[0].id;
    states += 1;
    for (const lga of state.lgas) {
      const lgaRow = await client.query(
        `INSERT INTO geo_lgas (state_id, code, name, status) VALUES ($1,$2,$3,'active')
         ON CONFLICT (state_id, code) DO UPDATE SET name = EXCLUDED.name, status = 'active'
         RETURNING id`,
        [stateId, String(lga.code).trim(), String(lga.name).trim()],
      );
      const lgaId = lgaRow.rows[0].id;
      lgas += 1;
      for (const locality of lga.localities ?? []) {
        if (!locality.name) throw new Error("A locality is missing a name.");
        const level = ["town", "community", "area", "neighbourhood"].includes(locality.level)
          ? locality.level
          : "town";
        let parentId = null;
        if (locality.parentName) {
          const parent = await client.query(
            `SELECT id FROM geo_localities WHERE lga_id = $1 AND name = $2 LIMIT 1`,
            [lgaId, locality.parentName],
          );
          parentId = parent.rows[0]?.id ?? null;
        }
        const existing = await client.query(
          `SELECT id FROM geo_localities
            WHERE lga_id = $1 AND parent_id IS NOT DISTINCT FROM $2::uuid AND name = $3
            LIMIT 1`,
          [lgaId, parentId, locality.name],
        );
        if (existing.rows[0]) {
          await client.query(
            `UPDATE geo_localities SET level = $2, aliases = $3::text[], status = 'active' WHERE id = $1`,
            [existing.rows[0].id, level, Array.isArray(locality.aliases) ? locality.aliases : []],
          );
        } else {
          await client.query(
            `INSERT INTO geo_localities (lga_id, parent_id, level, name, aliases, status)
             VALUES ($1,$2,$3,$4,$5::text[],'active')`,
            [
              lgaId,
              parentId,
              level,
              locality.name,
              Array.isArray(locality.aliases) ? locality.aliases : [],
            ],
          );
        }
        localities += 1;
      }
    }
  }
  await client.query("COMMIT");
  console.log(
    JSON.stringify({
      ok: true,
      country: countryCode,
      states,
      lgas,
      localities,
      note: "Geography rows imported without fabricating coverage. Review licence/source attribution before production use.",
    }),
  );
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
