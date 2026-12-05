# BOMI-IMPL-012 — F1 remediation options (design investigation)

Date: 1 December 2026
Package: BOMI-IMPL-012 (Hospitality). Status at the time of this investigation: **IMPLEMENTED. NOT ACCEPTED.** The owner later selected Option A′, implemented it, and accepted and closed the package on 2 December 2026; see the owner-decision footer.
Authority: owner-directed investigation only. This document changes nothing: no migration, policy, test, package record, register, or changelog was modified, and no remediation was implemented. The only repository change produced by this task is this file. No source or test was executed for this task; every mechanism claim is taken from source reading or PostgreSQL documentation.

Evidence labels:
- **[verified — source]**: read directly from the cited repository file and line.
- **[verified — probe]**: demonstrated in the focused-review probe run (log `/private/var/folders/vf/jbvmbhdx4bngkrxb3z17q1j80000gn/T/opencode/bomi-review-run.log`, exit code 0, committed harness green).
- **[verified — PostgreSQL]**: stated in PostgreSQL documentation or the referenced commit message.
- **[inferred]**: reasoned from verified facts; not executed.
- **[assumption]**: untested; flagged for the owner.

## 1. F1 mechanism and root cause

### 1.1 Complete trace of `bomi.hospitality_record`

**Reads** — all inside `bomi.enforce_hospitality_write()` (`database/migrations/0012_hospitality.sql:479`), a non-definer `BEFORE INSERT OR UPDATE OR DELETE` trigger function:

| Line | Table branch | Condition | Effect |
| --- | --- | --- | --- |
| 503–505 | `hospitality_room_blocks` | flag = `'open'` | `RETURN NEW` — early return |
| 512–514 | `hospitality_maintenance` | kind ≠ `'requested'` AND flag ≠ `'open'` | raise `a room outage is recorded through the hospitality function` (42501) |
| 515–517 | `hospitality_maintenance` | flag = `'open'` | `RETURN NEW` — early return |
| 520–522 | `hospitality_block_releases` | flag = `'open'` | `RETURN NEW` — early return |
| 525–529 | `hospitality_stay_settlements` | flag ≠ `'open'` → raise (42501); flag = `'open'` → `RETURN NEW` | gate plus early return |

**Writes (set/clear)** — only inside three `SECURITY DEFINER` helper functions, each setting and clearing the flag around its own inserts:

| Function | Defined | Set | Clear | Own checks before setting the flag |
| --- | --- | --- | --- | --- |
| `bomi.record_hospitality_outage` | 0012:778 | 827 | 840 | room-at-node, membership, `module_is_active`, `hospitality.record_maintenance` (803–812); asset-at-node (815–826) |
| `bomi.release_hospitality_outage` | 0012:848 | 876 | 888 | block lookup, membership, `module_is_active`, `hospitality.record_maintenance` (867–874) |
| `bomi.settle_hospitality_stay` | 0012:896 | 941 | 948 | departure lookup, membership, `module_is_active`, `hospitality.record_stay` (914–921); currency (930–933); debit total = quote (934–940) |

**Other touches**: `scripts/database/tenant-isolation.mjs:164` clears the flag in the harness reset helper; `:3657` sets it inside `asMigrationRole` (the flagged-settlement test, wrapped at `:3646`). The disposable probes from the focused review set it directly as the request role. There is no other reader or writer in the repository **[verified — source: repository-wide search for `hospitality_record`]**.

**Inheritance**: the GUC has no database-level or role-level default (`ALTER ROLE … SET`, `ALTER DATABASE … SET`, and `postgresql.conf` assignments are absent from the repository) **[verified — source: search for `hospitality_record` returned only the sites above and prose]**. Every code write uses `pg_catalog.set_config(…, true)`, i.e. `is_local = true`, so the value is **transaction-local**: it is discarded at commit and rolled back at abort **[verified — PostgreSQL: `set_config` with `is_local = true` applies only during the current transaction]**. No code path uses session-level `SET`.

### 1.2 Who can set or clear it

Any role in any session. `bomi.hospitality_record` is a custom (two-part) GUC, therefore USERSET-class, and PostgreSQL provides **no privilege mechanism that can restrict `SET` of a USERSET parameter**. PostgreSQL 15 added `GRANT SET ON PARAMETER`, but per the shipped commit message it exists to let non-superusers set SUSET parameters: *"PGC_USERSET GUCs are unaffected by the SET privilege — one could wish that those were handled by a revocable grant to PUBLIC, but they are not"* (pgsql-committers, 2022-04-06, "Allow granting SET and ALTER SYSTEM privileges on GUC parameters") **[verified — PostgreSQL]**. `REVOKE SET ON PARAMETER` on a USERSET parameter is accepted but records nothing in `pg_parameter_acl` and stops nothing **[verified — PostgreSQL docs for `GRANT`/`REVOKE` ON PARAMETER; corroborating transcripts on PostgreSQL 16/18]**.

Consequence: probe P1's result — the request role setting the flag itself **[verified — probe]** — is not a misconfiguration. It is unfixable at the GUC layer, and any remediation must therefore control **whether the flag is honoured**, not whether it can be set.

### 1.3 Executability of the functions that touch it

All nine `bomi.*` hospitality functions are `REVOKE ALL … FROM PUBLIC` and `GRANT EXECUTE … TO bomi_app` (0012:962–973), including the three flag-setting helpers **[verified — source]**. `bomi_app` is `NOLOGIN NOSUPERUSER NOBYPASSRLS` (0001:10,15); sessions authenticate as an admin/login role and drop to the request role with `SET ROLE bomi_app` (harness `tenant-isolation.mjs:154,559,686`; `session-lifecycle.mjs:128,178–179`) **[verified — source]**. The migration/admin role is the connection's original role, restored with `RESET ROLE` (`asMigrationRole`, `tenant-isolation.mjs:147–157`); in the verification environment that role is the PostgreSQL superuser. Whether the production deploy/owner role is a superuser is **[assumption]** (see section 10).

### 1.4 Indirect exposure through `SECURITY DEFINER`

The three helpers set the flag **internally**; no helper accepts a flag argument and none returns it. Inside a `SECURITY DEFINER` function, `current_user` is the function's owner (the migration/deploy role), not the caller **[verified — PostgreSQL: `current_user` "changes during the execution of functions with the attribute SECURITY DEFINER"; `CREATE FUNCTION` reference]**. So a request-role *call* to a helper raises the flag under the **owner's** identity; the caller cannot use that to flag its own separate statements, because the helpers clear the flag before returning (0012:840/888/948) and any mid-function error aborts the transaction and discards the transaction-local value **[inferred from is_local semantics — verified — PostgreSQL]**.

### 1.5 Transaction-locality and pooling

All writes use `is_local = true`, so the flag cannot survive the transaction that set it. Connection-pool reuse across transactions is therefore safe **for this flag as written** **[verified — PostgreSQL; corroborated by the harness reset helper at `tenant-isolation.mjs:158–165` and the session-lifecycle cleanliness assertions at `session-lifecycle.mjs:122–140`]**. A future session-level `SET bomi.hospitality_record = 'open'` would persist on a pooled connection; nothing in the repository does that today **[verified — source search]**, and remediation Option A′ below makes even a leaked session-level value inert for the request role.

### 1.6 Request-role invocation

Directly: `SELECT set_config('bomi.hospitality_record', 'open', true)` as `bomi_app` **[verified — probe P1]**. Through SQL functions: `set_config`/`current_setting` are granted to `PUBLIC` by default and are not revoked anywhere **[verified — source search: no `REVOKE` on `set_config` exists]**. The request role cannot invoke the *trusted effect* indirectly after remediation under any option below; today it can (F1).

### 1.7 Check ordering

For the three early-return tables the flag is read at 503/515/520, **before**: the `current_user = 'bomi_app'` gate (531–533); tenant and owner assignment (535–539); `organisation_scope_exists` (540–542); `module_is_active('hospitality', …)` (543–547); the permission mapping and `current_actor_holds_hospitality_permission` check (549–564); and every node/reference check (reservation room 578–590; room for blocks/housekeeping/maintenance 618–628; asset 633–646; block for releases 648–657; stays 659–672; departures 674–686; guest requests 688–707; service links 709–735) **[verified — source]**.

The early return exits only `enforce_hospitality_write`. It does **not** suppress the sibling triggers bound on the same tables: `_owner` (`reject_inactive_owner`, e.g. 0012:1082), `_scope` (`reject_unknown_organisation_scope`, e.g. :1084), and `_audit` (`record_organisation_change`, e.g. :1086) still fire **[verified — source; corroborated by probe P4, where the scope trigger raised 23514 on the flagged path]**. For settlements, the deferred constraint trigger `hospitality_stay_settlements_must_match` (0012:1065–1069, `AFTER INSERT … DEFERRABLE INITIALLY DEFERRED`) still applies, as does the `UNIQUE (tenant_id, departure_id)` / `(tenant_id, journal_id)` pair (0012:177–178) **[verified — source; corroborated by the harness flagged-settlement case]**.

### 1.8 Affected tables and operations

INSERT only: `UPDATE` and `DELETE` are refused for every role before any flag read (0012:494–499). Of the four flag branches, three guard tables the request role can insert into — `hospitality_room_blocks` (`GRANT SELECT, INSERT`, policy `012_hospitality_rls.sql:32`; insert policy :101–102), `hospitality_block_releases` (:33; :106–107), `hospitality_maintenance` (:38; :129–131) — and one guards a table it cannot (`hospitality_stay_settlements`, `GRANT SELECT` only :36; select policy only :119–120) **[verified — source; corroborated by probe P9: `permission denied for table hospitality_stay_settlements`]**.

### 1.9 Root cause

F1 is the conjunction of two facts, neither defective alone:

1. The flag is an unrestricted USERSET GUC — settable by the request role, unavoidably so in PostgreSQL (section 1.2).
2. Three early returns (0012:503, 515, 520) run **before** the exact-node and module-activation checks on exactly the tables where `bomi_app` holds `INSERT`.

The probes demonstrated the resulting writes (cross-node maintenance/block/release, P3/P7b/P8b; inactive-module maintenance, P6b) and the intact barriers (cross-tenant scope, P4; RLS permission, P5; settlement grants, P9) **[verified — probe]**.

## 2. Existing privilege and function analysis

| Layer | Object | Privilege state | Citation |
| --- | --- | --- | --- |
| Role | `bomi_app` | NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, NOBYPASSRLS | 0001:10,15 |
| Role | `bomi_login` | same attributes; used via `SET SESSION AUTHORIZATION` by the admin connection | `database/roles/002_bomi_login.sql:10,15`; `session-lifecycle.mjs:178–179` |
| Tables | `hospitality_room_blocks`, `hospitality_block_releases`, `hospitality_maintenance` | `GRANT SELECT, INSERT … TO bomi_app` | 012 policy :32, :33, :38 |
| Table | `hospitality_stay_settlements` | `GRANT SELECT` only; no INSERT policy exists | 012 policy :36, :119–120 |
| RLS | all 15 hospitality tables | `ENABLE` + `FORCE ROW LEVEL SECURITY`; insert policies require `is_active_member` + `tenant_id = current_tenant_id()` + the table's permission on the row's scope | 012 policy :43+; e.g. :101–102, :106–107, :129–131 |
| Functions | nine `bomi.*` hospitality functions | `REVOKE ALL FROM PUBLIC`; `GRANT EXECUTE TO bomi_app` | 0012:962–973 |
| Definer helpers | outage / release / settle | `SECURITY DEFINER`; self-perform membership, module-activation, permission, and node checks before raising the flag | 0012:778–948 (checks at 803–812, 815–826, 867–874, 914–921) |
| Direct-call guards | `hospitality_reference`, `refuse_room_double_booking`, `enforce_hospitality_settlement` | refuse direct invocation via `pg_trigger_depth() < 1` | 0012:334–336, 396–398, 749–751 |
| Server write surface | hospitality module | exactly one operation: `bomi.settle_hospitality_stay` | `apps/server/src/modules/hospitality/application/settle-hospitality-stay.ts:42–43` (only hospitality server files besides its spec) **[verified — source]** |

Schema note: no migration or policy grants `CREATE` on schema `bomi` (or any schema) to `bomi_app` **[verified — source search for schema grants]**, so the request role cannot manufacture its own `SECURITY DEFINER` wrapper. If any deployment adds such a grant, this conclusion must be revisited **[assumption: production grants mirror the migration files]**.

## 3. Intended boundary and the established package pattern

The package record states the intent: `bomi.hospitality_record` is "a database-owner flag … The flag alone does not [authorise the request role]" (`docs/implementation/BOMI-IMPL-012.md:62–64`; also :27) **[verified — source]**. The intent was: trusted helpers and the database owner may raise the flag for controlled writes (outage+block atomicity, settlement-after-ledger, owner administration); ordinary request-role writes were meant to keep passing the full trigger chain.

The established repository pattern for separating trusted internal flags from request-role execution has two verified forms:

| Package | Flag | Mechanism | Why the request role cannot abuse it |
| --- | --- | --- | --- |
| IMPL-007 finance | `bomi.journal_post` | Gate: journals/lines raise unless the flag matches (0007:405–417); flag set only inside `record_posted_journal` (0007:314/327/343, `SECURITY DEFINER` at :250) | `GRANT SELECT` only on `finance_journals`/`finance_journal_lines` (007 policy :21–22); no INSERT grant exists anywhere; EXECUTE on the helper granted to `bomi_app` (0007:521/529) |
| IMPL-008 supply | `bomi.goods_receipt`, `bomi.stock_move` | Gates (0008:608, :615); set inside definer receivers (0008:409–438, 521–537) | `procurement_receipts`, `inventory_movements` are `GRANT SELECT` only (008 policy :28, :33) |
| IMPL-009 F&B | `bomi.fb_record` | Gate (0009:691) | `fb_production_batches`, `fb_production_consumptions`, `fb_service_settlements`, `fb_waste_records` are `GRANT SELECT` only (009 policy :28, :29, :32, :35) |
| IMPL-010 reporting | `bomi.reporting_record` | Gate (0010:457–459); set inside definer publishers (0010:656–834) | `management_reports` is `GRANT SELECT` only (010 policy :18) |
| IMPL-011 AI | `bomi.ai_record` | Gate (0011:508–510); set inside definer recorders (0011:760–1036) | all `ai_*` tables are `GRANT SELECT` only (011 policy :21–25) |
| IMPL-006 grants | `bomi.grant_bootstrap` | Honored **only** inside `IF CURRENT_USER <> 'bomi_app'` (0006:173–181); the bootstrap function additionally refuses `CURRENT_USER = 'bomi_app'` outright (0006:203–204) | Role-binding: the flag has no effect for the request role even though the request role could set it |

Two patterns, both sound: **(P-α)** gate a path the request role cannot reach because it holds no INSERT privilege (007–011); **(P-β)** bind the flag's effect to a non-request role (006). IMPL-012 followed neither: it combined an early return that skips checks with INSERT grants to `bomi_app` on the gated tables — and added nothing equivalent to 006's role test. The remediation below repairs this by adopting P-β (and, in Options B/C, elements of P-α).

## 4. Remediation options

### Option A (as specified): remove request-role access to the internal flag

**Assessment: the literal mechanism does not exist in PostgreSQL.** A custom GUC is USERSET-class; `GRANT/REVOKE SET ON PARAMETER` cannot restrict USERSET parameters (section 1.2) **[verified — PostgreSQL]**. There is no server hook, no per-parameter default-deny, and no way to mark a custom GUC as superuser-only. The flag **cannot** be made unsettable by the request role. The intent — "the request role gains nothing by setting it" — is achievable only by controlling where the flag is *honoured*. That viable realisation is Option A′.

### Option A′ (viable form of A): role-bind the flag's effect

**Change**: in `enforce_hospitality_write`, honour the flag only when the executing role is not the request role. Concretely, four conditions become role-bound:

- 503: `IF current_user <> 'bomi_app' AND pg_catalog.current_setting('bomi.hospitality_record', true) = 'open' THEN`
- 515: same form
- 520: same form
- 525 (settlement gate): `IF current_user = 'bomi_app' OR pg_catalog.current_setting('bomi.hospitality_record', true) IS DISTINCT FROM 'open' THEN RAISE …` (request role never passes; non-app role still needs the flag)

This is exactly the IMPL-006 precedent (`CURRENT_USER <> 'bomi_app'`, 0006:173) applied to the flag reads. Inside the three definer helpers `current_user` is the function owner **[verified — PostgreSQL]**, so their internal inserts keep working unchanged; migration/owner sessions (`RESET ROLE`) keep working unchanged; the harness flagged-settlement case runs inside `asMigrationRole` (`tenant-isolation.mjs:3646`) and is unaffected **[verified — source]**.

- **Who can invoke each function**: unchanged (grants at 0012:962–973 untouched).
- **Can the request role manufacture or reuse the capability?** No. It can still `SET` the GUC (unpreventable), but the value is never honoured while `current_user = 'bomi_app'`. It cannot become another role: `SET ROLE` requires membership, and `bomi_app` is granted no roles **[verified — source: no `GRANT … TO bomi_app` of any role exists]**.
- **Tenant isolation**: unchanged — RLS `WITH CHECK tenant_id = bomi.current_tenant_id()` and the separate scope triggers (e.g. 0012:1025/1034/1084) apply on every path.
- **Exact-node scope**: for request-role writes the trigger now always reaches the node checks (618–657 etc.); probes P3/P7b/P8b would flip to REFUSED 23514 **[inferred — directly from control probes P2/P7/P8 which already produce exactly those refusals]**.
- **Module activation**: `module_is_active` (543–547) now always runs for request-role writes; P6b flips to REFUSED 42501 **[inferred — control P6 produces exactly this refusal]**.
- **Actor identity**: unchanged — derived from the authorised session's `bomi.user_account_id`/`bomi.tenant_id` GUCs set by the application after authentication (existing architecture; see section 10).
- **RLS**: unchanged and still effective (P5's 42501 is produced by the insert policy, which this option never touches).
- **Pooling / transactions**: improved in depth — even a (hypothetical) session-level leaked flag is inert for the request role. Transaction-local behaviour otherwise unchanged.
- **Migration/owner workflows**: preserved — `RESET ROLE` + flag + insert behaves exactly as today; the helpers behave exactly as today.
- **Tests and contracts**: the committed harness needs no change **[inferred — every harness flag use is either a clear or inside `asMigrationRole`]**; the disposable probes would change expectation, which is the point.
- **Migration/rollback**: one new migration file with `CREATE OR REPLACE FUNCTION bomi.enforce_hospitality_write()`; rollback is the inverse `CREATE OR REPLACE`. No table, policy, grant, or Prisma change. Atomic DDL; no data movement.
- **Residual risks**: (i) the trusted path (non-app + flag) still skips node/activation checks — that is the *intended* owner capability the record describes, but see Option B if the owner wants it closed too; (ii) the flag remains settable-but-inert for the request role, which may confuse future readers — mitigated by a comment at each site; (iii) any future definer function must not be owned by `bomi_app` (section 10).

### Option B: remove the early-return bypass (flag authorises the trusted path only)

**Change**: restructure `enforce_hospitality_write` so that no branch returns before the structural checks:

1. Delete the early returns at 503–505, 515–517, 520–522.
2. Replace the role gate at 531–533 with: refuse only when `current_user <> 'bomi_app'` **and** the flag is not `'open'` — the flag's sole remaining meaning is "a trusted non-app write that substitutes owner authority for the application permission check".
3. Run tenant/owner assignment (535–539), scope (540–542), `module_is_active` (543–547), and **all node/reference checks (566–735) unconditionally, on every path**.
4. Keep the outage-kind gate (512–514) but role-bind it (`NEW.kind <> 'requested' AND current_user = 'bomi_app' AND flag <> 'open' …`), or equivalently keep requiring the flag for non-`'requested'` kinds — with step 1 gone, the flag no longer skips anything.
5. Keep the settlement branch (524–529) as-is; the request role cannot reach it at all (no INSERT grant, probe P9).

- **Who can invoke**: unchanged.
- **Manufacture/reuse**: as A′ — the flag must be paired with a non-app role to mean anything.
- **Tenant / node / activation**: node and activation checks now bind **every** writer, including the database owner. An owner can no longer record a block at a foreign node even deliberately; if that administrative freedom is genuinely needed, it must be re-introduced deliberately (see section 10) **[assumption: no migration workflow needs cross-node writes — none was observed in the harness]**.
- **Actor identity, RLS, pooling**: as A′.
- **Migration/owner workflows**: the flagged owner path still works for *same-node* writes with all structural checks applied. The harness flagged-settlement case still passes (settlement branch untouched; same-tenant, same-node).
- **Tests/contracts**: committed harness unchanged **[inferred]**; the outage/release/settle helpers re-execute checks they already perform (0012:803–826, 867–874, 914–921), so behaviour is unchanged and the duplication becomes defence-in-depth.
- **Migration/rollback**: one migration file with the rewritten function; same rollback shape as A′. Larger diff than A′ (the branch structure changes, not four conditions).
- **Residual risks**: larger blast radius for a subtle regression in the shared trigger (mitigated by the full harness plus section 7 tests); the settlement branch keeps a flag dependence, so the GUC cannot be deleted outright.

### Option C: separate trusted-owner and application write paths (function-only writes)

**Change**: adopt pattern P-α fully for the three tables:

1. `REVOKE INSERT ON hospitality_room_blocks, hospitality_block_releases, hospitality_maintenance FROM bomi_app;` and drop the three insert policies (012 policy :101–102, :106–107, :129–131).
2. Introduce owner-authority definer functions for the operations the application legitimately needs — e.g. `bomi.record_hospitality_block(…)`, `bomi.release_hospitality_block(…)`, `bomi.record_hospitality_maintenance(…)` — `SECURITY DEFINER`, owned by the deploy role, `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO bomi_app`, each performing membership/activation/permission/node checks exactly as `record_hospitality_outage` already does.
3. Delete the flag branches for these tables; keep a role check in the trigger (`current_user <> 'bomi_app'` for trusted/maintenance writes) in place of the GUC.
4. Owner/migration writes continue as direct inserts under the owner role, which bypasses RLS only if it is a superuser **[assumption — see section 10]**; otherwise add narrowly-scoped owner policies.

- **Manufacture/reuse**: the request role holds no INSERT privilege at all; there is no flag to forge and no policy to satisfy. Strongest option.
- **Tenant/node/activation/actor/RLS**: all enforced inside the functions plus the (still unconditional) trigger chain; RLS SELECT policies unchanged.
- **Pooling**: no session state involved at all on the write path.
- **Migration/owner workflows**: preserved via direct owner inserts.
- **Tests/contracts**: **breaking for the write contract** — any future screen or route that would insert these rows must go through the new functions; today only the settlement route exists (`apps/server/…/settle-hospitality-stay.ts`) so nothing breaks now **[verified — source]**, but this option pre-decides the architecture for future hospitality packages. Harness impact: any harness case inserting these tables as `bomi_app` would need to call the functions instead **[inferred — the harness inserts reservations/stays/departures directly (unaffected; those tables keep INSERT) and reaches blocks/maintenance via the outage/release helpers in the fixture path; a full audit of every harness insert would be part of implementation]**.
- **Migration/rollback**: new functions + revokes + policy drops; rollback restores grants/policies. Larger and contract-changing.
- **Residual risks**: over-engineering for the present need; diverges from the package record's documented owner-flag capability; requires the owner-role RLS question (section 10) to be answered first.

### Comparison summary

| Aspect | A′ role-bind flag | B no early return | C function-only writes |
| --- | --- | --- | --- |
| Closes F1 (request role) | Yes | Yes | Yes |
| Closes owner-path node/activation skip | No (by design) | Yes | Yes |
| Diff size | 4 conditions | one function restructure | functions + revokes + policies |
| Contract change | None | None visible | Write API becomes functions |
| Harness change expected | None | None | Some cases move to functions |
| Mirrors verified precedent | 0006 (P-β) | 0006 + structural | 0007–0011 (P-α) |

## 5. Recommended option

**Recommend Option A′ as the remediation, with Option B recorded as the owner's further hardening choice.**

Rationale:

1. F1 is precisely "the request role can raise and use the flag". A′ removes exactly that, with the smallest possible diff, using a mechanism that is **verified to work in PostgreSQL** (`current_user` reflects `SET ROLE` and `SECURITY DEFINER` ownership — PostgreSQL docs §9.28 and `CREATE FUNCTION`) and is **already the repository's own precedent** for a role-sensitive flag (0006:173–181, 203–204) — adopted here because the mechanism fits, not because it resembles another package.
2. It preserves every documented and tested workflow: the three definer helpers, the migration-role flagged writes in the harness, the settlement contract, and the package's stated owner capability.
3. It adds pooling-resilience beyond the current state: even a session-level leaked flag becomes inert for the request role.
4. Option B is strictly stronger (it also binds the owner path to node/activation checks) and remains available as a follow-up decision; its only cost relative to A′ is a larger trigger rewrite and removal of the owner's deliberate cross-node capability, whose necessity is an open question for the owner (section 10). Option C is architecturally cleanest but pre-commits the write API and depends on the unresolved owner-RLS assumption.

Principal trade-offs of A′: the owner path retains the ability to skip node/activation checks (intended, but it is the residual the record must describe accurately); the GUC remains settable by anyone (harmless, but must be documented as inert for the request role); and a subtle wrong-role refactor of the helpers (e.g. a future helper owned by `bomi_app`) would reopen the hole — guarded by the regression tests in section 7.

## 6. Mandatory security invariants

| # | Invariant | Enforcing mechanism (under A′) | Proving test |
| --- | --- | --- | --- |
| 1 | Request role cannot set, retain, or reuse the trusted capability | Flag honoured only when `current_user <> 'bomi_app'` (0012:503/515/520/525 as amended); `bomi_app` holds membership in no other role; `SET ROLE` therefore cannot escape | T1, T2, T3 (section 7): set flag as `bomi_app` → writes still refused |
| 2 | No application write bypasses exact-node validation | Unamended node checks (0012:618–657) now always execute for `bomi_app` inserts; separate `_scope` triggers (0012:1025/1034/1084) | T4 |
| 3 | No application write bypasses module activation | `module_is_active` (0012:543–547) always executes for `bomi_app` | T5 |
| 4 | Tenant isolation independent of the flag | RLS `WITH CHECK tenant_id = bomi.current_tenant_id()` (012 policy insert policies) + `reject_unknown_organisation_scope` (0002:320–331) | T6 |
| 5 | Actor identity from the authorised session | `bomi.user_account_id`/`bomi.tenant_id` set by the app per transaction (`withActor` pattern, `tenant-isolation.mjs:84–96`); triggers read only these GUCs and session roles, never caller-supplied columns (assignment 0012:535–536 overwrites `NEW.owner_user_account_id`) | T7; existing session-lifecycle suite |
| 6 | RLS and permission checks effective | `FORCE ROW LEVEL SECURITY` on all 15 tables; insert policies (012 policy :101–131); trigger permission check (0012:562) | T8 |
| 7 | Trusted-owner operations distinguishable | Trusted path implies `current_user <> 'bomi_app'` at execution time; definer helpers and `RESET ROLE` sessions are the only such paths; `owner_user_account_id`/`tenant_id` are assigned from the session on the request path (0012:535–536) **[inferred: in-row distinguishability beyond this does not exist today — see section 10]** | T9; audit assertion T14 |
| 8 | No capability leaks into later pooled work | All flag writes use `is_local = true` (transaction-local) **[verified — PostgreSQL]**; A′ additionally makes any leaked value inert for `bomi_app`; harness reset helper (`tenant-isolation.mjs:158–165`) clears all flags | T10 |
| 9 | Existing reservation/settlement/outage/block constraints remain effective | Unchanged constraint surface: overlap rules (`refuse_room_double_booking`, 0012:385–431), settlement uniqueness (0012:177–178) and deferred match (0012:739–776, trigger 1065–1069), occupancy (0012:588–590), kind gate (512–514) | T11, T12 |
| 10 | Audit provenance accurate | `AFTER INSERT` audit triggers (`record_organisation_change`, e.g. 0012:1027/1036/1063/1086) fire on every successful insert regardless of the BEFORE-path taken; owner/tenant columns come from the session on the request path | T14 |

## 7. Regression-test specification

All cases are specified for the committed harness style (`expectFailure` logs the SQLSTATE; `expectZeroRows`; assertions). None of this modifies or executes the harness now. Expected SQLSTATEs: `23514` check-violation raises from trigger functions, `42501` insufficient-privilege / RLS, `23505` unique-violation.

| Test | Setup | Expected result | SQLSTATE / message |
| --- | --- | --- | --- |
| T1 flag is inert for request role | `bomi_app` session; `set_config('bomi.hospitality_record','open',true)`; insert maintenance at Business A naming a Business B room | REFUSED | `23514` `the room is not at this node` |
| T2 control | Same as T1 without setting the flag | REFUSED | `23514` `the room is not at this node` |
| T3 flag inert — releases and blocks | As T1 for a room block and a block release at the foreign node | REFUSED | `23514` `the room is not at this node` / `the room block is not at this node` |
| T4 node validation always applies | Request role, permission at own node, flag set; insert naming foreign room/asset/block | REFUSED | `23514` node messages |
| T5 module activation always applies | Request role, permission granted, flag set; node where hospitality is inactive | REFUSED | `42501` `hospitality is not active at this node` |
| T6 tenant isolation | Session tenant B, row tenant A, flag set | REFUSED | `23514` `organisation scope is not visible in this tenant` (and/or `42501` RLS) |
| T7 actor identity | Missing/blank `bomi.user_account_id`; insert at valid node | REFUSED | `42501` `hospitality access is not granted` (0012:537–539) |
| T8 permission still binds | Request role without `hospitality.record_maintenance` at the row's scope; with and without flag | REFUSED | `42501` `new row violates row-level security policy for table "hospitality_maintenance"` |
| T9 trusted owner path works | `RESET ROLE` (migration role) + flag; insert block/maintenance/release; and flagged settlement insert citing a matching journal | ALLOWED; then rolled back by the harness pattern | — |
| T10 migration role without capability | `RESET ROLE`, flag **not** set; direct settlement insert | REFUSED | `42501` `a stay is settled through the hospitality function` (existing harness case) |
| T11 settlement constraints unchanged | Amount ≠ quote; journal from another transaction; second settlement of one departure | REFUSED | `23514` `a stay settlement must match the reservation`; `23505` on `UNIQUE (tenant_id, departure_id)` |
| T12 reservation/block constraints unchanged | Overlapping reservation; reservation over unreleased block; `guest_count > occupancy`; cancellation after check-in | REFUSED | `23514` (`a room is already reserved` / `a room cannot hold that many guests` / `a checked-in reservation is closed by departure`) |
| T13 pooling / transaction boundary | Transaction 1: set flag `is_local=true`, COMMIT. Transaction 2 on the same pooled connection **without** setting the flag: repeat T1's insert; also verify `current_setting('bomi.hospitality_record', true)` reads empty | REFUSED; empty value | `23514`; `""` |
| T14 audit provenance | After T9 and after a normal request-role write, assert `record_organisation_change` produced a row carrying the session actor as owner | ALLOWED assertions | — |
| T15 helper self-sufficiency | Request role calls `bomi.record_hospitality_outage` / `release_hospitality_outage` / `settle_hospitality_stay` with permission (ALLOWED) and without permission (REFUSED) — proves the definer path neither needs the caller's flag nor skips its own checks | ALLOWED / REFUSED | — / `42501` `hospitality access is not granted` |
| T16 direct settlement by request role | `bomi_app` inserts into `hospitality_stay_settlements` directly, flag set | REFUSED | `42501` `permission denied for table hospitality_stay_settlements` (grant boundary — unchanged) |

T1–T3 are the F1 probes; they fail on the current code and must pass after remediation. T9–T16 protect the intended trusted path and the existing contracts; they must pass before and after.

## 8. Migration and rollback considerations

- **Shape (A′)**: one new migration file (next sequence number) containing only `CREATE OR REPLACE FUNCTION bomi.enforce_hospitality_write() …` with the four role-bound conditions and a comment citing this document. No table, index, policy, grant, or Prisma change. Function replacement is DDL-local, transactional, and takes no table locks beyond the function itself.
- **Order of operations**: the function body is replaced atomically inside the migration transaction; there is no window where the old and new logic mix. Existing connections pick up the new body on their next statement (function cache is invalidated at commit) **[verified — PostgreSQL DDL behaviour]**.
- **Rollback**: a reverse migration re-applying the 0012 body restores current behaviour exactly; no data migration exists to reverse. Because the change only *adds* refusals for the request role, rolling forward can only break a flow that was depending on F1 — none exists in the server (`settle-hospitality-stay.ts` is the only hospitality write path and goes through the definer helper) **[verified — source]**.
- **Option B/C deltas**: B is the same single-function migration with a larger body; C additionally ships `REVOKE INSERT`, policy drops, and new functions, and its rollback must restore grants and policies.
- **pg_parameter_acl**: no catalog change is proposed anywhere (verified unnecessary and ineffective, section 1.2).

## 9. Package-record corrections required after owner approval

Corrections are **additive and dated**; no existing sentence is rewritten, no history is altered, and the seven inherited residuals (IMPL-002/006/007/008/009/010/011) are untouched. Edits happen only after the owner selects an option.

1. `docs/implementation/BOMI-IMPL-012.md:27` — *"A database owner can set `bomi.hospitality_record` and insert a settlement, an outage, or a block in that transaction."* Correction (append, dated): the flag is settable by **any** session role including the request role (focused-review probe P1); before the F1 remediation the flag also bypassed node and module-activation checks for direct request-role inserts into room blocks, block releases, and maintenance (probes P3/P6b/P7b/P8b); after remediation the flag is honoured only for non-request roles [Option A′] / the early return is removed [Option B] / writes are function-only [Option C].
2. `docs/implementation/BOMI-IMPL-012.md:62` — *"adds an eighth residual of the same class"* and *"a database-owner flag"*: append a correction stating the residual is **not** of the same class as the earlier flags — the gated tables are insertable by the request role, unlike finance/F&B/reporting/AI — and that "database-owner flag" described intent, not mechanism.
3. `docs/implementation/BOMI-IMPL-012.md:64` — *"The flag alone does not."*: append the correction that, pre-remediation, the flag alone (with the request role's existing INSERT grants) sufficed for the writes demonstrated in P3/P6b/P7b/P8b.
4. The eighth residual remains open and numbered; only its description gains the dated correction. The seven inherited residuals are not restated, renumbered, closed, or reclassified.
5. `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md` — **do not edit**; it is a dated review record. Its F1/F2 findings and its section-9 option list are superseded in exactly one place: the package record's correction note and a new `CHANGELOG.md` entry (appended per existing convention) naming the chosen option and citing this document. If the owner prefers the review file itself to show disposition, add a short dated "Disposition" footer rather than altering findings.
6. `CHANGELOG.md` — new appended entry only: remediation of F1 per the chosen option, referencing this document; no edit to the existing IMPL-012 lines (47–48).
7. Status line (`BOMI-IMPL-012.md:3`) remains `IMPLEMENTED. NOT ACCEPTED.` at the time of this investigation; acceptance remains a separate owner act after remediation and re-verification. The owner completed that act on 2 December 2026; see the owner-decision footer.

## 10. Outstanding uncertainties and residual risks

1. **Owner-role RLS posture [assumption]**: the verification environment's migration role is the PostgreSQL superuser, which bypasses RLS even under `FORCE`. If the production deploy/owner role is not a superuser, owner-side direct inserts would be denied by the `TO bomi_app`-scoped policies today (pre-existing condition, independent of F1). Option C depends on the answer; A′/B do not.
2. **Owner cross-node administrative need [owner decision]**: whether any legitimate workflow requires the database owner to write at a node other than the row's scope determines A′ (capability retained) versus B (capability removed). Nothing observed in the harness requires it **[inferred]**.
3. **Actor-identity GUCs are equally unrestricted**: `bomi.user_account_id`/`bomi.tenant_id` are USERSET custom GUCs too; a client with raw SQL access as `bomi_app` could assert any actor. This is the existing trust model — the request role is driven only by the authenticated application — and is outside F1's scope, but it is the same class of assumption and is worth an explicit owner acknowledgement **[inferred; existing architecture]**.
4. **Function-ownership drift**: A′'s guarantee depends on no future `SECURITY DEFINER` function being owned by `bomi_app` and no schema-`CREATE` grant to `bomi_app` (currently absent **[verified — source]**). A cheap guard is a migration-time assertion or a documentation rule; listed here rather than prescribed.
5. **In-row distinguishability (invariant 7)**: today a trusted-path row and a request-path row are distinguishable at execution time (`current_user`) but not from the stored row alone. If the owner wants forensic distinguishability, that is a small additive change (e.g. record `current_user` in the audit trigger); out of scope for F1.
6. **Session-level SET hygiene**: no repository code uses session-level `SET` for these flags **[verified — source]**; A′ makes a future occurrence harmless for the request role, but the harness reset helper should remain the belt-and-braces (it already clears `bomi.hospitality_record`, `tenant-isolation.mjs:164`).
7. **Harness gap**: the committed harness contains no F1 regression; section 7 specifies it. Until implemented and run, remediation is unverified — re-verification (full harness, exit code and environment reported) is a precondition of any acceptance.
8. **Settlement deferral interaction**: the settlement match is a deferred constraint trigger (0012:1065–1069); any future change to the settlement branch must preserve the deferral contract used by `settle_hospitality_stay`. No option above touches it.

---

*End of design investigation. No remediation implemented; no repository file other than this document created or modified; awaiting the owner's selection.*

## Owner decision — 2 December 2026

Option A′ was selected, implemented, and accepted with BOMI-IMPL-012. The owner accepted and closed the package with F1, F2 and F3 resolved and all eight residuals remaining open. This document remains the design investigation; it does not itself accept the package or close any residual. See `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md` and `BOMI-IMPL-012-F1-REMEDIATION.md`.
