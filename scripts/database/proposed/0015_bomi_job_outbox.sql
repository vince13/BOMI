-- OWNER-EXECUTED PROPOSAL (not applied by agents).
-- Durable job outbox until pgmq (ADR-008) is activated on staging Postgres.

CREATE TABLE IF NOT EXISTS bomi_job_outbox (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  kind text NOT NULL,
  payload jsonb NOT NULL,
  attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  visible_at timestamptz NOT NULL DEFAULT now(),
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  dead_letter boolean NOT NULL DEFAULT false,
  failure_reason text
);

CREATE INDEX IF NOT EXISTS bomi_job_outbox_poll_idx
  ON bomi_job_outbox (visible_at)
  WHERE dead_letter = false AND locked_at IS NULL;

ALTER TABLE bomi_job_outbox ENABLE ROW LEVEL SECURITY;