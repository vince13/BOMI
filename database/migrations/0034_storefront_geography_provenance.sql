-- Workstream G — geography source, licence and stable identifier metadata.
-- Additive. Reference geography remains shared read-only data for bomi_app.
-- Imports are performed by the database owner/operator role, never by the web runtime role.

CREATE TABLE geo_sources (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9][a-z0-9-]{2,62}$'),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  publisher text NOT NULL CHECK (length(btrim(publisher)) > 0),
  source_url text NOT NULL CHECK (length(btrim(source_url)) > 0),
  licence_code text NOT NULL CHECK (length(btrim(licence_code)) > 0),
  licence_name text NOT NULL CHECK (length(btrim(licence_name)) > 0),
  licence_url text NOT NULL CHECK (length(btrim(licence_url)) > 0),
  attribution text NOT NULL CHECK (length(btrim(attribution)) > 0),
  dataset_version text,
  retrieved_at timestamptz NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired'))
);

COMMENT ON TABLE geo_sources IS
  'Provenance, version, licence and attribution metadata for imported reference geography. No geography is fabricated by application code.';

ALTER TABLE geo_countries
  ADD COLUMN source_code text REFERENCES geo_sources (code);

ALTER TABLE geo_states
  ADD COLUMN source_code text REFERENCES geo_sources (code),
  ADD COLUMN source_record_id text,
  ADD COLUMN source_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE geo_lgas
  ADD COLUMN source_code text REFERENCES geo_sources (code),
  ADD COLUMN source_record_id text,
  ADD COLUMN source_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE geo_localities
  ADD COLUMN source_code text REFERENCES geo_sources (code),
  ADD COLUMN source_record_id text,
  ADD COLUMN pcode text,
  ADD COLUMN source_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX geo_states_source_record_idx
  ON geo_states (source_code, source_record_id)
  WHERE source_code IS NOT NULL AND source_record_id IS NOT NULL;

CREATE UNIQUE INDEX geo_lgas_source_record_idx
  ON geo_lgas (source_code, source_record_id)
  WHERE source_code IS NOT NULL AND source_record_id IS NOT NULL;

CREATE UNIQUE INDEX geo_localities_source_record_idx
  ON geo_localities (source_code, source_record_id)
  WHERE source_code IS NOT NULL AND source_record_id IS NOT NULL;

CREATE UNIQUE INDEX geo_localities_source_pcode_idx
  ON geo_localities (source_code, pcode)
  WHERE source_code IS NOT NULL AND pcode IS NOT NULL;

CREATE INDEX geo_localities_lga_name_idx
  ON geo_localities (lga_id, lower(name));

COMMENT ON TABLE geo_countries IS
  'Canonical reference geography. Country rows are sourced from geo_sources; business configuration must not fabricate coverage.';
COMMENT ON COLUMN geo_states.code IS
  'Official state code from the imported source (OCHA COD-AB adm1_pcode, e.g. NGA.011).';
COMMENT ON COLUMN geo_states.source_record_id IS
  'Stable source record identifier for idempotent re-import (e.g. OCHA adm1_pcode).';
COMMENT ON COLUMN geo_lgas.code IS
  'Official LGA code from the imported source (OCHA COD-AB adm2_pcode, e.g. NGA.011.001).';
COMMENT ON COLUMN geo_lgas.source_record_id IS
  'Stable source record identifier for idempotent re-import (e.g. OCHA adm2_pcode).';
COMMENT ON COLUMN geo_localities.source_record_id IS
  'Stable source record identifier for idempotent re-import (e.g. GRID3 uniq_id).';
COMMENT ON COLUMN geo_localities.pcode IS
  'Official p-code where the source provides one; null when the source has no p-coded locality identifier.';
COMMENT ON COLUMN geo_localities.source_metadata IS
  'Source row identifiers and context (ward/set/source fields) retained for audit and future disambiguation.';
