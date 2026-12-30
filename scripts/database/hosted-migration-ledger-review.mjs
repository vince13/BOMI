#!/usr/bin/env node
/**
 * Read-only hosted migration ledger review (evidence-based; no BOMI SQL ledger table).
 * Uses DATABASE_ADMIN_URL from .env.local. Does not apply DDL.
 */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error(JSON.stringify({ event: "ledger_review_refused", reason: "DATABASE_ADMIN_URL required" }));
  process.exit(2);
}

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function fnSnippet(name) {
  const r = await client.query(
    `SELECT md5(pg_get_functiondef(p.oid)) AS md5,
            length(pg_get_functiondef(p.oid)) AS len,
            pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = $1
      ORDER BY p.oid`,
    [name],
  );
  if (!r.rowCount) return { present: false };
  const def = r.rows[0].def ?? "";
  return {
    present: true,
    md5: r.rows[0].md5,
    len: r.rows[0].len,
    initiate_path: /shared\.initiate_business_activation/.test(def),
    workflow_approve_only:
      /workflow\.approve/.test(def) && !/shared\.initiate_business_activation/.test(def),
    model_a_starter: /model_a_starter/.test(def),
    access_grants_exists: /access_permission_grants/.test(def),
  };
}

try {
  const ver = await client.query("SELECT version()");
  const reconcile018 = {
    mig_0021_activation_grant_fn: (await fnSnippet("onboarding_activation_grant_allowed")).present,
    mig_0023_provisioned_by_fix: (await fnSnippet("enforce_grant_administration")).present,
  };

  const mb = {
    verify_0092: await client.query(
      `SELECT count(*)::int AS n FROM permissions
        WHERE code IN ('shared.initiate_business_activation', 'shared.view_group_reporting')`,
    ),
    verify_0093_table: await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_name = 'business_activation_requests'`,
    ),
    fn_0092: await fnSnippet("authorised_operating_contexts"),
    fn_0093: await fnSnippet("scope_within_operating_business"),
    model_a_starter_fn: await fnSnippet("model_a_starter_self_grant_allowed"),
  };

  const forms = {
    form_posting_attempts: await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_name = 'form_posting_attempts'`,
    ),
    posting_in_progress: await client.query(
      `SELECT 1 FROM pg_constraint WHERE conrelid = 'form_instances'::regclass AND contype = 'c'
         AND pg_get_constraintdef(oid) LIKE '%posting_in_progress%'`,
    ),
    forms_0087: await client.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'expense_vendors'
         AND column_name = 'linked_procurement_supplier_id'`,
    ),
    forms_0089: await client.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'procurement_suppliers'
         AND column_name = 'archived_at'`,
    ),
  };

  const report = {
    event: "hosted_migration_ledger_review",
    at: new Date().toISOString(),
    server_version: ver.rows[0].version.split(",")[0],
    ledger_model:
      "No public BOMI migration ledger table; compare BOMI-MIGRATION-REGISTER-001.md + executable verify scripts to live schema fingerprints.",
    impl_018: {
      onboarding_activation_grant_allowed: await fnSnippet("onboarding_activation_grant_allowed"),
      grant_write_allowed: await fnSnippet("grant_write_allowed"),
      model_a_starter_self_grant_allowed: await fnSnippet("model_a_starter_self_grant_allowed"),
      enforce_grant_administration: await fnSnippet("enforce_grant_administration"),
      reconcile018,
    },
    multi_business: {
      permissions_initiate_and_group: mb.verify_0092.rows[0].n,
      business_activation_requests: mb.verify_0093_table.rowCount > 0,
      authorised_operating_contexts: mb.fn_0092.present,
      scope_within_operating_business: mb.fn_0093.present,
      model_a_starter_self_grant_allowed: mb.model_a_starter_fn.present,
    },
    forms_head: {
      through_0085: forms.form_posting_attempts.rowCount > 0,
      through_0086: forms.posting_in_progress.rowCount > 0,
      through_0087: forms.forms_0087.rowCount > 0,
      through_0089: forms.forms_0089.rowCount > 0,
    },
    inferred_head: null,
    pending_repo_migrations: [],
  };

  if (mb.verify_0093_table.rowCount > 0 && mb.fn_0093.present) {
    report.inferred_head = "0093_applied_or_partial";
    if (!mb.model_a_starter_fn.present) {
      report.pending_repo_migrations.push("0094_model_a_activation_grant_reconciliation.sql (recommended if 0021 body diverges)");
    }
  } else if (mb.fn_0092.present) {
    report.inferred_head = "0092_only";
    report.pending_repo_migrations.push("0093_multi_business_scope_and_provisioning.sql");
  } else if (forms.forms_0089.rowCount > 0) {
    report.inferred_head = "through_0091_forms_procurement_verified";
    report.pending_repo_migrations.push(
      "0094_model_a_activation_grant_reconciliation.sql (before Model A on hosted if 0021 diverges)",
      "0092_multi_business_operating_context.sql",
      "0093_multi_business_scope_and_provisioning.sql",
    );
  } else {
    report.inferred_head = "below_0089_or_drift";
  }

  console.log(JSON.stringify(report, null, 2));
} finally {
  await client.end();
}