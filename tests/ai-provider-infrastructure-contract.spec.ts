import { readFileSync } from "node:fs";
import { join } from "node:path";

const migration = readFileSync(
  join(process.cwd(), "database/migrations/0074_ai_provider_infrastructure.sql"),
  "utf8",
);
const policy = readFileSync(
  join(process.cwd(), "database/policies/038_ai_provider_infrastructure_rls.sql"),
  "utf8",
);

const APP_FUNCTIONS = [
  "create_ai_provider_connection",
  "rotate_ai_provider_credential",
  "revoke_ai_provider_connection",
  "create_ai_executable_model",
  "create_ai_task_run",
  "cancel_ai_task_run",
  "review_ai_task_run",
] as const;

const WORKER_FUNCTIONS = [
  "read_ai_execution_target",
  "claim_ai_task_run",
  "renew_ai_task_run_lease",
  "record_ai_task_run_failure",
  "complete_ai_task_run",
  "record_ai_task_run_context",
  "ai_task_worker_cancel_requested",
  "record_ai_task_run_abandoned_attempt",
  "load_ai_task_context",
] as const;

const INTERNAL_FUNCTIONS = [
  "reject_invalid_ai_permission",
  "require_ai_infrastructure_function",
  "require_ai_task_worker_caller",
  "ai_task_actor_has_module_permission",
  "ai_task_validate_usage",
  "ai_task_validate_context_manifest",
  "ai_task_validate_output",
  "ai_task_context_queries",
] as const;

const ALL_FUNCTIONS = [...APP_FUNCTIONS, ...WORKER_FUNCTIONS, ...INTERNAL_FUNCTIONS];

describe("AI provider infrastructure SQL contract (prepared, unapplied)", () => {
  it("adds the two AI permissions and extends the AI grant guard", () => {
    expect(migration).toContain("'ai.manage_providers'");
    expect(migration).toContain("'ai.run_task'");
    expect(migration).toMatch(/CREATE OR REPLACE FUNCTION bomi\.reject_invalid_ai_permission/);
    expect(migration).toContain("'ai.manage_providers',\n    'ai.run_task'");
  });

  it("creates distinct worker roles and a dedicated owner boundary", () => {
    expect(migration).toContain("CREATE ROLE bomi_ai_task_worker_owner");
    expect(migration).toContain("NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS");
    expect(migration).toContain("CREATE ROLE bomi_ai_task_worker");
    expect(migration).toContain(
      "NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS",
    );
    expect(migration).toContain("bomi_ai_task_worker_login must be LOGIN");
    expect(migration).toContain("GRANT bomi_ai_task_worker TO bomi_ai_task_worker_login");
    expect(migration).toContain(
      "IF session_user IS NULL\n     OR NOT pg_catalog.pg_has_role(session_user, 'bomi_ai_task_worker', 'MEMBER')",
    );
    expect(migration).toMatch(
      /ALTER TABLE public\.ai_provider_connections OWNER TO bomi_ai_task_worker_owner/,
    );
    expect(migration).toMatch(
      /ALTER FUNCTION bomi\.load_ai_task_context\([^)]*\) OWNER TO bomi_ai_task_worker_owner/,
    );
  });

  it("creates executable connection/model tables separate from label-only ai_model_versions", () => {
    for (const table of [
      "ai_provider_connections",
      "ai_provider_credentials",
      "ai_executable_models",
      "ai_task_runs",
      "ai_task_run_attempts",
      "ai_task_run_citations",
      "ai_task_run_reviews",
    ]) {
      expect(migration).toMatch(new RegExp(`CREATE TABLE ${table} \\(`));
    }
    expect(migration).not.toMatch(/ALTER TABLE ai_model_versions/);
    expect(migration).not.toMatch(/ALTER TABLE ai_analyses/);
  });

  it("never stores a plaintext credential column and encrypts with dedicated key material", () => {
    expect(migration).toContain("ciphertext text NOT NULL");
    expect(migration).toContain("iv text NOT NULL");
    expect(migration).toContain("tag text NOT NULL");
    expect(migration).toContain("key_version integer NOT NULL CHECK (key_version > 0)");
    expect(migration).toContain("fingerprint text NOT NULL CHECK (length(fingerprint) = 16)");
    expect(migration).not.toMatch(/\bapi_key\s+text/i);
    expect(migration).not.toMatch(/\bplaintext\s+text/i);
    expect(migration).not.toMatch(/\bsecret\s+text/i);
    const auditPayloads = [...migration.matchAll(/append_audit_event\(([\s\S]*?)\);/g)].map(
      (match) => match[1],
    );
    expect(auditPayloads.length).toBeGreaterThan(0);
    for (const payload of auditPayloads) {
      expect(payload).not.toMatch(/ciphertext|credential_ciphertext|credential_iv|credential_tag/i);
    }
  });

  it("restricts writes to SECURITY DEFINER functions and refuses direct DML", () => {
    expect(migration).toContain("bomi.require_ai_infrastructure_function()");
    expect(migration).toContain(
      "IF current_user IS DISTINCT FROM 'bomi_ai_task_worker_owner' THEN",
    );
    for (const table of [
      "ai_provider_connections",
      "ai_provider_credentials",
      "ai_executable_models",
      "ai_task_runs",
      "ai_task_run_attempts",
      "ai_task_run_citations",
      "ai_task_run_reviews",
    ]) {
      expect(migration).toContain(
        `CREATE TRIGGER ${table}_function_write\n  BEFORE INSERT OR UPDATE OR DELETE ON ${table}`,
      );
    }
    for (const fn of ALL_FUNCTIONS) {
      expect(migration).toContain(`CREATE OR REPLACE FUNCTION bomi.${fn}(`);
      expect(migration).toContain(`'${fn}'`);
      expect(migration).toMatch(
        new RegExp(`ALTER FUNCTION bomi\\.${fn}\\([^)]*\\) OWNER TO bomi_ai_task_worker_owner;`),
      );
    }
    expect(migration.match(/SECURITY DEFINER/g)?.length ?? 0).toBeGreaterThanOrEqual(15);
  });

  it("grants application and worker RPC execution only to the intended roles", () => {
    expect(migration).toContain("REVOKE ALL ON FUNCTION %s FROM PUBLIC");
    for (const fn of ALL_FUNCTIONS) {
      expect(migration).toMatch(new RegExp(`'${fn}'`));
    }
    for (const fn of APP_FUNCTIONS) {
      expect(migration).toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION bomi\\.${fn}\\([^)]*\\) TO bomi_app;`),
      );
      expect(migration).not.toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION bomi\\.${fn}\\([^)]*\\) TO bomi_ai_task_worker;`),
      );
    }
    for (const fn of WORKER_FUNCTIONS) {
      expect(migration).toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION bomi\\.${fn}\\([^)]*\\) TO bomi_ai_task_worker;`),
      );
      expect(migration).not.toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION bomi\\.${fn}\\([^)]*\\) TO bomi_app;`),
      );
    }
    for (const fn of INTERNAL_FUNCTIONS) {
      expect(migration).not.toMatch(
        new RegExp(
          `GRANT EXECUTE ON FUNCTION bomi\\.${fn}\\([^)]*\\) TO bomi_(app|ai_task_worker);`,
        ),
      );
    }
    expect(migration).toContain("REVOKE ALL ON TABLE\n  public.ai_provider_connections");
    expect(migration).toContain("FROM bomi_ai_task_worker;");
  });

  it("blocks platform-managed connections and validates endpoints/network parity in SQL", () => {
    expect(migration).toContain(
      "IF ownership = 'platform_managed' THEN\n    RAISE EXCEPTION 'platform-managed provider connections are not available' USING ERRCODE = '23514';",
    );
    expect(migration).toContain(
      "provider endpoint must be HTTPS without embedded credentials or fragment",
    );
    expect(migration).toContain("provider allowed hosts must match the approved provider host");
    expect(migration).toContain("private provider endpoint host must be explicitly allowlisted");
    expect(migration).toContain("private network access is not permitted for this provider");
    expect(migration).toContain("provider timeout is invalid");
    expect(migration).toContain("provider response size limit is invalid");
  });

  it("implements idempotent creation, leases, fencing, cancellation and retry", () => {
    expect(migration).toContain("UNIQUE INDEX ai_task_runs_idempotency_uidx");
    expect(migration).toContain(
      "ON CONFLICT (tenant_id, requested_by_user_account_id, scope_type, scope_id, idempotency_key)",
    );
    expect(migration).toContain("idempotency key was already used for a different task request");
    expect(migration).toContain("FOR UPDATE SKIP LOCKED");
    expect(migration).toContain("lease_token = pg_catalog.gen_random_uuid()");
    expect(migration).toContain("runs.lease_token = expected_lease_token");
    expect(migration).toContain("ai task run lease was lost");
    expect(migration).toContain("lease_expires_at < now()");
    expect(migration).toContain("cancel_requested_at IS NOT NULL");
    expect(migration).toContain("attempt >= runs.max_attempts");
    expect(migration).toContain("next_status := 'queued'");
    expect(migration).toContain("retry_after_seconds");
    expect(migration).toContain("available_at");
  });

  it("fences expired leases in every worker lease mutation and context load", () => {
    const expiredLeaseGuards = migration.match(/AND runs\.lease_expires_at >= now\(\)/g) ?? [];
    expect(expiredLeaseGuards.length).toBeGreaterThanOrEqual(6);
    expect(migration).toContain("record_ai_task_run_abandoned_attempt");
    expect(migration).toContain("ON CONFLICT (tenant_id, run_id, attempt_number) DO NOTHING");
    expect(migration).toContain("'estimated_cost_status', usage_result->>'estimated_cost_status'");
  });

  it("keeps worker context loading transactional, static and permission-checked", () => {
    expect(migration).toContain("CREATE OR REPLACE FUNCTION bomi.load_ai_task_context(");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION bomi.ai_task_context_queries()");
    expect(migration).toContain("bomi.ai_task_actor_has_module_permission");
    expect(migration).toContain("task module permission is not granted");
    expect(migration).toContain("ai_task_validate_context_manifest");
    expect(migration).toContain("context manifest does not match the task run");
    expect(migration).toMatch(/inventory_items/);
    expect(migration).toMatch(/commerce_orders/);
    expect(migration).toMatch(/procurement_receipts/);
    expect(migration).toMatch(/operational_exceptions/);
    expect(migration).toMatch(/finance_commitments/);
  });

  it("validates supplied citations/output, usage/cost and distinguishes provenance", () => {
    expect(migration).toContain("task output cites a record that was not supplied");
    expect(migration).toContain("Every AI statement must cite one of these supplied citation ids.");
    expect(migration).toContain("supplied citation metadata is duplicated");
    expect(migration).toContain("task output observations are invalid");
    expect(migration).toContain("task output inferences are invalid");
    expect(migration).toContain("task output recommendations are invalid");
    expect(migration).toContain("(item->>'requiresHumanApproval')::boolean IS DISTINCT FROM true");
    expect(migration).toContain("task output assumptions are invalid");
    expect(migration).toContain("task output limitations are invalid");
    expect(migration).toContain("ai_task_run_citations");
    expect(migration).toContain("ai_task_validate_usage");
    expect(migration).toContain("input token usage is invalid");
    expect(migration).toContain("estimated_cost_status");
    expect(migration).toContain("provider_reported_cost_usd");
    expect(migration).toContain("resulting_status := 'cancelled'");
    expect(migration).toContain("usage_input_tokens");
    expect(migration).toMatch(/WHEN resulting_status = 'succeeded' THEN run_output ELSE NULL END/);
  });

  it("requires a distinct human reviewer for the human-reviewed-AI provenance record", () => {
    expect(migration).toContain(
      "target_run.requested_by_user_account_id = bomi.current_user_account_id()",
    );
    expect(migration).toContain("an AI output review is a different actor");
    expect(migration).toContain("human_reviewed_ai");
    expect(migration).toContain(
      "review_decision NOT IN ('accepted', 'accepted_with_changes', 'rejected')",
    );
  });

  it("denies direct credential reads and forces RLS with SELECT-only safe metadata policies", () => {
    expect(policy).toContain("REVOKE ALL ON TABLE");
    expect(policy).toContain("public.ai_provider_credentials");
    expect(policy).toContain("FROM bomi_app;");
    const grants = [
      ...policy.matchAll(/GRANT SELECT \(([\s\S]*?)\) ON TABLE ([\s\S]*?) TO bomi_app;/g),
    ];
    expect(grants.length).toBe(6);
    for (const [, columns, table] of grants) {
      expect(table).not.toContain("ai_provider_credentials");
      if (table.includes("ai_task_runs")) {
        expect(columns).not.toMatch(/\blease_owner\b|\blease_token\b|\blease_expires_at\b/);
      }
    }
    expect(policy).toContain("ai_provider_credentials is deny-all for bomi_app");
    for (const table of [
      "ai_provider_connections",
      "ai_provider_credentials",
      "ai_executable_models",
      "ai_task_runs",
      "ai_task_run_attempts",
      "ai_task_run_citations",
      "ai_task_run_reviews",
    ]) {
      expect(policy).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(policy).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(policy).not.toMatch(/CREATE POLICY[^\n]*ai_provider_credentials/);
    expect(policy).not.toMatch(/CREATE POLICY[\s\S]*?FOR (INSERT|UPDATE|DELETE)/);
    expect(policy).toContain("bomi.current_actor_holds_ai_permission('ai.manage_providers'");
    expect(policy).toContain("bomi.current_actor_holds_ai_permission('ai.run_task'");
    expect(policy).toContain("bomi.current_actor_holds_ai_permission('ai.review_output'");
    expect(policy).toContain("bomi.current_actor_holds_ai_permission('ai.read'");
  });

  it("has no DELETE policy on any new table and uses explicit tenant filters", () => {
    expect(policy).not.toMatch(/FOR DELETE/);
    const policies = [...policy.matchAll(/CREATE POLICY ([\s\S]*?);/g)].map((match) => match[1]);
    expect(policies.length).toBe(6);
    for (const clause of policies) {
      expect(clause).toContain("bomi.is_active_member(tenant_id)");
      expect(clause).toContain("tenant_id = bomi.current_tenant_id()");
      expect(clause).toContain("FOR SELECT TO bomi_app");
    }
  });
});
