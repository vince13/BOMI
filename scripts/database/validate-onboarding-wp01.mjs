// Structural validation of BOMI-IMPL-017 WP01 proposed migration + RLS policy.
// Reads files only. NEVER executes SQL, never connects to a database, never applies anything. No shared/live. No Git.
import { readFileSync } from "node:fs";

const migrationPath = "database/migrations/0015_onboarding_foundation.sql";
const policyPath = "database/policies/015_onboarding_rls.sql";

function stripComments(sql) {
  return sql.replace(/--.*$/gm, "");
}
const migrationRaw = readFileSync(migrationPath, "utf8");
const policyRaw = readFileSync(policyPath, "utf8");
const migration = stripComments(migrationRaw);
const policy = stripComments(policyRaw);
const policySql = policy;
const all = migration + "\n" + policy;

const failures = [];
function check(cond, msg) {
  if (!cond) failures.push(msg);
}
function has(s, sub) {
  return s.includes(sub);
}

// Required tables + relationships (additive only).
for (const table of [
  "onboarding_sessions",
  "onboarding_revisions",
  "onboarding_references",
  "onboarding_sources",
  "onboarding_reviews",
])
  check(has(migration, `CREATE TABLE ${table}`), `missing table ${table}`);

for (const fk of [
  "REFERENCES tenants (id)",
  "REFERENCES user_accounts (id)",
  "REFERENCES organisations (id)",
  "REFERENCES onboarding_sessions (tenant_id, id)",
  "REFERENCES onboarding_revisions (tenant_id, id)",
  "REFERENCES evidence_objects (tenant_id, id)",
  "FOREIGN KEY (tenant_id, session_id)",
])
  check(has(migration, fk), `missing FK ${fk}`);

// Canonical organisation + location reuse; unresolved references; no canonical creation.
for (const canonical of [
  "public.organisations",
  "public.legal_entities",
  "public.businesses",
  "public.brands",
  "public.branches",
  "public.locations",
  "public.evidence_objects",
])
  check(has(migration, canonical), `missing canonical read ${canonical}`);
check(
  has(migration, "reference_state IN ('resolved', 'unresolved', 'unknown')"),
  "unresolved reference state missing",
);
check(
  !/CREATE TABLE (organisations|legal_entities|businesses|brands|branches|locations|tenants|user_accounts|tenant_memberships|evidence_objects|audit_events|permissions|workflow_)/.test(
    migration,
  ),
  "must not create competing canonical/permission/audit table",
);
check(!/INSERT INTO permissions/.test(all), "must not create permission code");
check(
  !/onboarding\.(approve|submit|read|write|manage)/.test(all),
  "must not invent onboarding.* permission",
);
check(
  !/INSERT INTO (legal_entities|businesses|brands|branches|locations|organisations|tenant_memberships|evidence_objects|audit_events|workflow_permission_grants)/.test(
    migration,
  ),
  "must not insert canonical/membership/permission/audit rows",
);
check(
  !/\bUPDATE (public\.)?(legal_entities|businesses|brands|branches|locations|organisations|tenants|user_accounts|evidence_objects)\b/.test(
    migration,
  ),
  "must not update canonical records",
);
check(
  !/ALTER TABLE (legal_entities|businesses|brands|branches|locations|organisations|tenants|evidence_objects|audit_events|workflow_permission_grants|permissions)/.test(
    all,
  ),
  "must not alter existing canonical tables",
);
check(!/\bDROP\b/.test(all), "no DROP in additive migration/policy");

// Lifecycle distinct states; no automatic activation.
for (const s of ["draft", "submitted", "verified", "approved", "activated"])
  check(has(migration, `'${s}'`), `missing state ${s}`);
check(has(migration, "approved"), "approved state required");
check(
  !/NEW.status := 'activated'/.test(migration) && !/SET status = 'activated'/.test(migration),
  "no automatic activation",
);
check(
  !/NEW.status := 'approved'/.test(migration) && !/SET status = 'approved'/.test(migration),
  "no automatic approval",
);

// Draft editable + submitted append-only.
check(has(migration, "kind IN ('draft', 'submitted')"), "draft/submitted kinds required");
check(has(migration, "OLD.kind = 'submitted'"), "submitted immutability check");
check(has(migration, "only draft revision content may change"), "draft-only edit guard");
check(has(migration, "CREATE TRIGGER onboarding_revisions_no_delete"), "revision no-delete");
check(
  has(migration, "CREATE TRIGGER onboarding_reviews_no_mutation"),
  "review append-only trigger",
);
check(
  has(migration, "CREATE TRIGGER onboarding_sources_no_mutation"),
  "source append-only trigger",
);
check(
  has(migration, "CREATE TRIGGER onboarding_references_no_mutation"),
  "reference append-only trigger",
);
check(has(migration, "bomi.reject_onboarding_mutation"), "append-only rejector");

// Provenance + append-only audit reuse.
check(has(migration, "submitted_by"), "submitted_by required");
check(has(migration, "submitted_at"), "submitted_at required");
check(has(migration, "bomi.current_user_account_id()"), "server-derived actor");
check(has(migration, "bomi.record_organisation_change"), "existing append-only audit reuse");
check(!/CREATE TABLE audit/.test(migration), "no competing audit");
check(has(migration, "NEW.tenant_id := bomi.current_tenant_id()"), "no client tenant injection");
check(
  has(migration, "NEW.submitted_by := bomi.current_user_account_id()"),
  "no client submitted_by injection",
);
check(
  has(migration, "NEW.reviewer_user_account_id := bomi.current_user_account_id()"),
  "no client reviewer injection",
);
check(
  has(migration, "NEW.owner_user_account_id := bomi.current_user_account_id()"),
  "no client owner injection",
);

// Review + no-self-approval + reviewer authority (existing permission, no parallel).
for (const d of ["approve", "reject", "request-clarification"])
  check(has(migration, `'${d}'`), `review decision ${d}`);
check(has(migration, "no self-approval"), "no self-approval message");
check(
  has(migration, "reviewer_user_account_id = revision_submitted_by"),
  "no self-review vs submitter",
);
check(has(migration, "reviewer_user_account_id = session_owner"), "no self-review vs owner");
check(
  has(migration, "bomi.current_actor_holds_workflow_permission('workflow.approve'"),
  "reuse workflow.approve exact-node",
);
check(has(migration, "only submitted revisions can be reviewed"), "review only submitted");
check(!/CREATE TABLE.*permission.*onboarding/i.test(migration), "no parallel permission table");

// Tenant isolation + RLS + exact node.
check(has(migration, "bomi.current_tenant_id()"), "current tenant");
check(has(migration, "bomi.is_active_member"), "active membership");
check(has(migration, "bomi.organisation_scope_exists"), "exact-node scope check");
check(has(migration, "FOR UPDATE"), "row lock");
check(has(migration, "stale onboarding revision"), "optimistic concurrency conflict");
check(has(migration, "40001"), "serialization conflict code");

// Atomic submission transaction + concurrency.
check(
  has(migration, "CREATE OR REPLACE FUNCTION bomi.onboarding_submit_revision"),
  "atomic submit function",
);
check(has(migration, "revision = session_row.revision + 1"), "revision increment");
check(has(migration, "revision = expected_revision"), "conditional update concurrency");

for (const table of [
  "onboarding_sessions",
  "onboarding_revisions",
  "onboarding_references",
  "onboarding_sources",
  "onboarding_reviews",
]) {
  check(has(policy, `REVOKE ALL ON TABLE`), "revoke public");
  check(has(policy, `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`), `${table} RLS enable`);
  check(has(policy, `ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`), `${table} RLS force`);
}
check(has(policy, "FROM PUBLIC;"), "REVOKE FROM PUBLIC");
check(!/GRANT[^;]*PUBLIC/i.test(policy), "no grant to PUBLIC");
check(!/BYPASSRLS/i.test(all), "no BYPASSRLS");
check(!/\bFOR (ALL|DELETE)\b/i.test(policySql), "no FOR ALL/FOR DELETE");
for (const t of ["onboarding_references", "onboarding_sources", "onboarding_reviews"]) {
  check(
    !new RegExp(`CREATE POLICY[^;]*ON ${t}[^;]*FOR (UPDATE|DELETE|ALL)`, "i").test(policySql),
    `no UPDATE/DELETE policy on append-only ${t}`,
  );
}
check(!/CREATE POLICY[^;]*FOR DELETE/i.test(policy), "no DELETE policy");
check(!/REVOKE ALL ON TABLE[^;]*GRANT/i.test(policy), "grants separate");
check(has(policy, "TO bomi_app"), "bomi_app only");
check(!/TO PUBLIC/i.test(policy), "no TO PUBLIC");

// Balanced dollar-quoted bodies (basic structural sanity, no execution).
for (const [name, sql] of [
  ["migration", migration],
  ["policy", policy],
]) {
  const dollars = (sql.match(/\$\$/g) || []).length;
  check(dollars % 2 === 0, `${name}: unbalanced $$ quoting`);
}

if (failures.length) {
  console.error("FAIL");
  for (const f of failures) console.error(" - " + f);
  process.exit(1);
}
console.log("PASS: structural validation (no SQL executed, no database contacted)");
