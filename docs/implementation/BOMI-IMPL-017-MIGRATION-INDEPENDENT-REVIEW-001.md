# BOMI-IMPL-017 — Independent Migration Review 001 (`0015` + `015`)

**Date:** 7 December 2026. **Reviewer:** Independent closure review (documentation only; no SQL executed on shared/live).  
**Artefacts:** `database/migrations/0015_onboarding_foundation.sql`, `database/policies/015_onboarding_rls.sql`.  
**Related (WP02 accepted enforcement; not in scope of this file review but required for production parity):** `database/migrations/0016_onboarding_wp02_enforcement.sql`, `database/policies/016_onboarding_wp02_enforcement_rls.sql`.

**Important:** Disposable-local WP01/WP02/WP04 verification **does not** establish shared, hosted, staging, or production migration safety. This review is static/SQL analysis plus cross-reference to accepted WP evidence.

---

## 1. Executive summary

| Overall classification (`0015` + `015` only) | **PASS WITH CONDITIONS** |
| ---------------------------------------------- | ------------------------ |
| Recommended shared/live apply unit             | **`0014` → `0015` → `015` → `0016` → `016`** (single authorised change set) |
| Blockers before shared/live                    | See §8 remediations; owner authorisation; staging rehearsal |

Applying **`0015` + `015` without `0016`/`016`** is **FAIL** for BOMI-IMPL-017 package closure against owner-accepted WP02 behaviour (tenant-scope `workflow.approve` / `workflow.submit`, grant `scope_id` NULL semantics, duplicate-review index).

---

## 2. Review dimensions

### 2.1 Schema correctness and migration ordering

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| Ordering after `0014_r9_hardening.sql` and before/onboarding policies | **PASS** | Header in `0015`; depends on `bomi.*` session helpers, `record_organisation_change`, `organisation_scope_exists`, `tenants`, canonical org hierarchy (`0002`), workflow grants (`0005`). |
| Additive-only; no canonical table DDL | **PASS** | Five onboarding tables + functions/triggers only. |
| Composite FK `(tenant_id, session_id)` on children | **PASS** | Revisions, references, sources, reviews reference session via tenant+id. |
| `organisation_id` FK references `organisations(id)` without composite `(tenant_id, organisation_id)` | **PASS WITH CONDITIONS** | Superuser/migration-role bypass could insert cross-tenant org id; **`bomi_app` trigger** validates `organisation.tenant_id = NEW.tenant_id` (lines 183–188). Shared apply must use migration role only for DDL, not seeding. |
| `0015` references `bomi.current_actor_holds_workflow_permission` | **PASS WITH CONDITIONS** | Function exists from `0005_workflow.sql`; **tenant `scope_id IS NULL` grants do not match** `0005` equality semantics until **`0016` replaces** the function. |
| Down migration / rollback script in repo | **NOT VERIFIED** | Comment-only rollback narrative in `0015` header; no automated down migration. |

### 2.2 Tenant isolation and RLS (`015`)

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| `REVOKE ALL` from `PUBLIC` on onboarding tables | **PASS** | `015` lines 8–14. |
| `ENABLE` + `FORCE ROW LEVEL SECURITY` on all five tables | **PASS** | Lines 22–31. |
| Policies bind `tenant_id = bomi.current_tenant_id()` + `is_active_member` + `organisation_scope_exists` | **PASS** | Per-table SELECT/INSERT/UPDATE (sessions) patterns. |
| No `DELETE` grants to `bomi_app` | **PASS** | Append-only via grant set + `reject_onboarding_mutation` triggers. |
| Child-table policies join session for scope visibility | **PASS** | Revisions, references, sources, reviews. |
| RLS does not encode `workflow.submit` / `workflow.approve` | **PASS WITH CONDITIONS** | By design — enforcement in triggers/functions; **`0016` required** for full WP02 parity. |

### 2.3 Permission and reviewer authority

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| No `onboarding.*` permissions created | **PASS** | Reuses `workflow.submit` / `workflow.approve` via `current_actor_holds_workflow_permission`. |
| Non-tenant scopes: `workflow.approve` checked on review insert | **PASS** | `enforce_onboarding_review` (`0015` 459–463) when `session_scope_type <> 'tenant'`. |
| Tenant-scope sessions: `workflow.approve` **not** required in `0015` alone | **PASS WITH CONDITIONS** | Documented WP01 conservative gap; **remediated in `0016`** (all scopes). |
| `onboarding_submit_revision` has no `workflow.submit` in `0015` | **PASS WITH CONDITIONS** | Membership + scope only; **`0016` adds submit permission**. |
| No-self-review / no-self-approval | **PASS** | Reviewer ≠ `submitted_by` and ≠ session owner (`0015` 453–457). |
| Exact-node scope snapshot on review row | **PASS** | `scope_type` / `scope_id` copied from session. |

### 2.4 Append-only and audit

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| Submitted revisions immutable | **PASS** | Trigger `enforce_onboarding_revision_write` + `reject_onboarding_mutation` on DELETE. |
| References, sources, reviews append-only | **PASS** | `no_mutation` triggers on UPDATE/DELETE. |
| Audit via `record_organisation_change` | **PASS** | AFTER INSERT/UPDATE triggers on sessions, revisions, references, sources, reviews. |
| Duplicate resolved reference prevention | **PASS** | Partial unique index `onboarding_references_resolved_unique`. |

### 2.5 Canonical onboarding integrity

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| No triggers insert into canonical org/location/business tables | **PASS** | Reference validator reads canonical rows only. |
| Resolved references validated per type + tenant | **PASS** | `validate_onboarding_reference`. |
| Unresolved references allowed without `reference_id` | **PASS** | CHECK + comment. |
| Session status machine allows `approved` / `activated` only via explicit transitions | **PASS WITH CONDITIONS** | `onboarding_session_transition` allows `submitted → approved` (skips verified); **accepted WP01 business rule** — not automatic activation; no trigger sets `activated` on submit/approve. |
| No module activation or permission grants | **PASS** | No DDL touching activations/grants except via separate `0016` workflow grant constraint fix. |

### 2.6 Transactional consistency and rollback

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| Atomic submit in single function with `FOR UPDATE` + revision check | **PASS** | `bomi.onboarding_submit_revision`. |
| Optimistic concurrency on session `revision` | **PASS** | Transition trigger requires `NEW.revision = OLD.revision + 1`; submit uses `expected_revision`. |
| Failed submit leaves no partial state (function semantics) | **PASS WITH CONDITIONS** | Verified disposable-only; **not re-verified on shared/hosted**. |
| Application-level `AuthorisedRequestRunner` rollback | **NOT VERIFIED** | Nest layer; outside `0015`/`015` files. |

### 2.7 Platform compatibility

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| Reuses existing audit, evidence, workflow, organisation model | **PASS** | FKs and helpers align with IMPL-003/005/006. |
| `0016` alters `workflow_permission_grants` CHECK + NULL `scope_id` | **PASS WITH CONDITIONS** | **Platform-wide grant row semantics** — staging must regression-test non-onboarding workflow grants. |
| No conflict with accepted IMPL-001–016 package records | **PASS** | Additive onboarding schema only in `0015`/`015`. |

### 2.8 R9 and RES interaction

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| New functions: `REVOKE ALL FROM PUBLIC`; `GRANT EXECUTE TO bomi_app` | **PASS** | Aligns with R9 hardening direction; **does not close R9**. |
| No new `TEMP`/`BYPASSRLS`/`PUBLIC` table grants | **PASS** | |
| `hospitality_reference` / nested trigger / RES-8 boundaries | **NOT VERIFIED** | Unchanged by onboarding migrations; **R9 remains OPEN**. |
| Evidence bytes / R2 (RES-2) | **NOT VERIFIED** | `evidence_object_id` metadata only; no R2 lifecycle. |

### 2.9 Rollback and recovery

| Finding | Classification | Evidence |
| ------- | -------------- | -------- |
| Documented manual rollback order (children first) | **PASS WITH CONDITIONS** | Header comment only — **remediation:** scripted rollback checklist for authorised DBA. |
| Dropping onboarding objects retains `audit_events` | **PASS** | No audit deletion in rollback narrative. |
| Production rollback with existing onboarding data | **NOT VERIFIED** | Requires owner-approved retention policy if rollback after use. |

---

## 3. Required remediations (before shared/live authorisation)

| ID | Remediation | Severity |
| -- | ----------- | -------- |
| M-01 | Treat **`0016` + `016` as mandatory** in the same authorised migration batch as `0015`/`015` for WP02-aligned enforcement. | **Blocker** |
| M-02 | Produce **written rollback/runbook** (DDL reverse order + verify canonical untouched) for staging rehearsal sign-off. | **Required** |
| M-03 | **Staging regression** for `workflow_permission_grants` after `0016` constraint change (non-onboarding workflows). | **Required** |
| M-04 | Confirm **migration role** apply vs `bomi_app` runtime** separation** in execution plan (no seeding as superuser in prod). | **Required** |
| M-05 | **Pooler/GUC verification** on target host (`bomi.tenant_id`, `bomi.user_account_id` per transaction) — **NOT VERIFIED** in disposable Docker direct connections. | **Required for hosted** |
| M-06 | Resolve **tenant-scope reviewer policy** final owner position (already flagged WP01 §13); `0016` implements conservative grant requirement — document in package closure. | **Governance** |

---

## 4. Disposable evidence cross-reference (does not substitute for §2)

| Evidence | What it supports | What it does **not** prove |
| -------- | ---------------- | -------------------------- |
| `onboarding-wp01-disposable-test.mjs` | `0015`/`015` invariants on throwaway Postgres 16 | Shared DB, pooler, staging roles |
| `onboarding-wp02-tenant-reviewer-disposable-test.mjs` | `0016` matrix | Hosted assurance |
| WP04 orchestrator | Re-runs above locally | Production readiness |

---

## 5. Overall recommendation

**`0015_onboarding_foundation.sql` + `015_onboarding_rls.sql`:** **PASS WITH CONDITIONS** for inclusion in an authorised migration batch **only together with `0016`/`016`** and subject to remediations M-01–M-06 and staging rehearsal.

**Do not execute** against shared, hosted, staging, or live databases without separate owner authorisation per `BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md`.