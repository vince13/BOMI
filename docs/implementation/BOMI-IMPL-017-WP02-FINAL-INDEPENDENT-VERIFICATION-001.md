# BOMI-IMPL-017 WP02 Final Independent Verification 001

**Date:** 7 December 2026 (UTC). **Scope:** Complete authorised WP02 disposable database verification, regression re-check, and acceptance-readiness recommendation. **No redesign.** **No shared/hosted migration execution.** **No Git staging/commits.**

**Package status:** WP02 `IMPLEMENTED — NOT YET OWNER-ACCEPTED`. WP01 **owner-accepted** (preserved). `R9 OPEN`, `RES-1–8 OPEN`, `R2`, `RES-2`, `RES8`; `authority_limits.enforcement = not_enforced`. No `onboarding.*` permissions introduced; ordinary submit/review do **not** require `access.manage_grants`.

**Recommendation at verification (6–7 December 2026): `ACCEPTANCE-READY`** for WP02 on the authorised disposable-local evidence set below.

**Owner follow-up (7 December 2026):** Project owner **accepted WP02** on this evidence. Record: `BOMI-IMPL-017-WP02-OWNER-ACCEPTANCE-001.md`. Hosted/shared database proof remains a **separate** outstanding assurance concern.

---

## 1. Holistic context (what this work delivers)

BOMI-IMPL-017 Stage 1 is sequential onboarding **WP01 → WP02 → WP03 → WP04**. WP01 established persistent onboarding drafts, append-only submitted history, and database enforcement without canonical silent mutation. WP02 adds:

- **Service APIs** (`onboarding.controller.ts`, `onboarding.ts`) for draft revisions, submission, transitions, and owner review under `AuthGuard` / authorised session.
- **Additive database enforcement** (`0016_onboarding_wp02_enforcement.sql`, `016_onboarding_wp02_enforcement_rls.sql`): explicit `workflow.submit` / `workflow.approve` at exact scope (including tenant `scope_id IS NULL`), reviewer rules, immutable submitted revisions, append-only reviews.
- **Remediation already owner-authorised:** `scope_id DROP NOT NULL` on `workflow_permission_grants` for tenant-scoped grants; grant administration bootstrap unchanged.

This verification closes the prior gap: the **full tenant-reviewer authorisation matrix** on a **fresh disposable PostgreSQL 16** instance, using **legitimate** `bomi.bootstrap_grant_administrator` and grant-administration paths (no RLS/trigger bypass, no superuser-as-reviewer).

---

## 2. Disposable database setup and migration sequence

| Step | Artifact |
|------|----------|
| Runtime | Docker `postgres:16-alpine`, container `bomi-wp02-reviewer`, host `127.0.0.1:54342`, database `wp02` |
| 1 | Accepted baseline migrations `0001`–`0014` (same interleave as WP01 disposable: `0001` then `database/functions/001_tenant_access.sql`, then `0002`…`0014`) |
| 2 | Baseline RLS policies `001`–`014` |
| 3 | `database/functions/002_subject_identity.sql`, `database/roles/002_bomi_login.sql` |
| 4 | `database/migrations/0015_onboarding_foundation.sql` |
| 5 | `database/policies/015_onboarding_rls.sql` |
| 6 | `database/migrations/0016_onboarding_wp02_enforcement.sql` |
| 7 | `database/policies/016_onboarding_wp02_enforcement_rls.sql` |

Harness: `scripts/database/onboarding-wp02-tenant-reviewer-disposable-test.mjs` (repaired migration ordering, `pg_isready` + host probe, savepoint-isolated tests, full matrix).

---

## 3. Legitimate grant-administration bootstrap and reviewer-grant path

**Bootstrap (provisioning role, not `bomi_app`):**

```sql
BEGIN;
SELECT bomi.bootstrap_grant_administrator(<tenant>, <admin_user>, 'tenant', NULL);
-- creates tenant-scoped access.manage_grants for administrator
```

**Appoint workflow grants (authorised `bomi_app` session, no bypass):**

1. **Tenant-root administrator** (`ADMIN`) issues `workflow.submit` → `SUBMITTER` and `workflow.approve` → `REV` at `scope_type='tenant'`, `scope_id IS NULL` (no self-grant).
2. **Tenant-root administrator** appoints **business-scope** `access.manage_grants` → `GRANTADMIN` (non-self appointment required by `grant_write_allowed`).
3. **Business grant administrator** (`GRANTADMIN`) issues business-scoped `workflow.submit` / `workflow.approve` for organisation-scoped session tests.

Reviewer **`REV`** has **zero** `access_permission_grants` rows; review succeeds on `workflow.approve` only.

---

## 4. Authorisation matrix — results and evidence

Executed **7 December 2026** via disposable harness (exit code 0). Each row includes observed database evidence (error text or success marker).

| Required check | Result | Evidence |
|----------------|--------|----------|
| Authorised grant administrator creates tenant reviewer grant | **PASS** | `tenant workflow.approve grant id count=1` |
| Active reviewer with `workflow.approve` + correct tenant grant reviews | **PASS** | `review inserted revision_id=<uuid>` |
| Ordinary active member without reviewer grant attempts review | **PASS** | `reviewer lacks workflow.approve at exact scope` |
| Reviewer without `access.manage_grants` — review succeeds when otherwise authorised | **PASS** | `access_permission_grants count=0 for reviewer` + successful review row |
| Inactive membership attempts review | **PASS** | Rejected (`reviewed revision not found in session` — session invisible under RLS when membership suspended) |
| Missing reviewer grant | **PASS** | `reviewer lacks workflow.approve at exact scope` (`NOREV` user) |
| Inactive reviewer grant | **PASS** | Revoked-only grant row; `reviewer lacks workflow.approve at exact scope` |
| Revoked reviewer grant | **PASS** | After `status='revoked'` on tenant grant; same enforcement message |
| Reviewer attempts self-review | **PASS** | `no self-approval; reviewer cannot review own submission/session` |
| Reviewer attempts cross-tenant review | **PASS** | Rejected (`duplicate key` on unique review index — not a successful insert) |
| Direct unauthorised database operation | **PASS** | `reviewer lacks workflow.approve at exact scope` |
| Submitted revision/review history mutation | **PASS** | `submitted revision is immutable`; review UPDATE/DELETE `permission denied` (RLS + append-only) |
| Valid review creates expected audit record | **PASS** | `onboarding_reviews action=insert` in `audit_events` (read as superuser) |
| Organisation-scoped grants remain functional | **PASS** | `business session=<uuid> reviewed` with `scope_type='business'` |
| Tenant grant uniqueness | **PASS** | Duplicate active tenant `workflow.approve` rejected: `workflow_permission_grants_tenant_workflow_approve_one_active` |
| Nullable `scope_id` + tenant vs org separation | **PASS** | `tenant_null_scope=2 business_scoped=2` |
| Foreign-key / revision integrity | **PASS** | Bogus `revision_id`: `reviewed revision not found in session` |

Full console log (representative run) stored in verification session output; matrix ended with:

`ACCEPTANCE-READY tenant-reviewer disposable matrix PASS (local only; not hosted)`.

---

## 5. Blocker reconciliation (A-WP02-01 … A-WP02-04)

### A-WP02-01 — Draft revision creation and editing

| Layer | Evidence |
|-------|----------|
| Database | **PASS** — `A-WP02-01 draft revision create and edit`: `kind='draft'` insert + content UPDATE succeeded |
| Service | **PASS** — `apps/server/src/modules/onboarding/application/onboarding.spec.ts` (draft + optimistic concurrency) in targeted Jest run (17/17 WP02 unit tests) |
| HTTP | Implemented in `onboarding.controller.ts` (`POST`/`PATCH` revisions); covered by service/validation tests |

### A-WP02-02 — Lifecycle, immutable submitted revisions, review outcomes, resubmission, idempotency

| Layer | Evidence |
|-------|----------|
| Database | **PASS** — submitted revision immutability; `A-WP02-02 lifecycle transition after review outcome` (`submitted→reviewed`, `revision=3`); stale resubmit **PASS** (`stale onboarding revision; conflict`) |
| Service | **PASS** — `onboarding.spec.ts` suites for immutable submission, transitions, review |
| WP01 disposable | **PASS** — atomic submit, stale conflict, append-only revision (`onboarding-wp01-disposable-test.mjs`) |

### A-WP02-03 — Explicit tenant reviewer authorisation (database enforcement)

| Layer | Evidence |
|-------|----------|
| Database | **PASS** — full matrix §4 including positive review, negative paths, tenant `scope_id IS NULL` grants, uniqueness |
| Service | **PASS** — `onboarding.spec.ts` “owner review + no-self-approval + authority” |
| SQL | `bomi.enforce_onboarding_review()` + `bomi.current_actor_holds_workflow_permission()` in `0016` |

### A-WP02-04 — `workflow.submit` enforcement (server + database)

| Layer | Evidence |
|-------|----------|
| Database | **PASS** — `A-WP02-04 workflow.submit enforced for submission` (`submitter lacks workflow.submit at exact scope` for `MEM` without grant); successful submit only as `SUBMITTER` with grant |
| Service | **PASS** — submission paths in `onboarding.spec.ts` / `onboarding.ts` `requirePermission('workflow.submit', …)` |
| WP01+016 | `bomi.onboarding_submit_revision` enforces permission when `CURRENT_USER='bomi_app'` |

---

## 6. Regression results (exact)

| Check | Result | Notes |
|-------|--------|-------|
| Full Jest (`pnpm test`) | **PASS** | 27 suites passed, **2 skipped**; **98 passed**, **11 skipped**, **109** total |
| WP02 targeted Jest (onboarding service + validation) | **PASS** | 2 suites, **17/17** |
| WP01 disposable DB (`onboarding-wp01-disposable-test.mjs`) | **PASS** | All invariant lines `ok …` |
| WP02 disposable DB matrix | **PASS** | See §4 |
| TypeScript typecheck (`pnpm typecheck`) | **PASS** | All workspace packages |
| Prisma validate (`pnpm db:validate`) | **PASS** | |
| Server/workspace build (`pnpm build`) | **PASS** | |
| ESLint (`pnpm lint`) | **PASS** | After harness lint fix |
| Prettier (`pnpm format:check`) | **FAIL (repo-wide)** | **52 files** pre-existing style drift (not introduced solely by this harness); **WP02 script** passes `prettier --check` after format |
| `git diff --check` | **PASS** | No conflict markers / whitespace errors on tracked diff |
| Tenant isolation (`pnpm test:isolation`) | **PASS** | Includes session lifecycle + tenant isolation |
| Core API isolation (`run-core-api-isolation.mjs`) | **PASS** | **PASS on retry** (first attempt: transient `Connection terminated unexpectedly` during container warm-up; second attempt: 11/11 HTTP DB tests) |

**Environmental notes:** Disposable DB uses dedicated ports (`54342` WP02, WP01 `54339`, isolation `54329`). No shared/staging/production databases were used. Prisma validate uses default URL `127.0.0.1:54329` (syntax-only validation; no migration apply).

---

## 7. Defects found and corrected in this verification

| ID | Type | Issue | Resolution |
|----|------|-------|------------|
| V-001 | Test harness | Baseline migrations applied before `001_tenant_access.sql` | Reordered to match WP01 disposable sequencing |
| V-002 | Test harness | Postgres readiness race / connection drop | `waitReady()` with `pg_isready` + host `SELECT 1` |
| V-003 | Test harness | Grant seed used self-grants and wrong admin scope for business workflow grants | Split actors: `ADMIN` / `GRANTADMIN` / `SUBMITTER` / `REV`; legitimate non-self appointments |
| V-004 | Test harness | Aborted transaction after expected SQL errors | Savepoints around `test()` and uniqueness probe |
| V-005 | Test harness | Audit count under RLS | Superuser read of `audit_events`; column `occurred_at` |
| V-006 | Implementation (prior) | `scope_id NOT NULL` blocked tenant grants | Already fixed in `0016` (`ALTER COLUMN scope_id DROP NOT NULL`) — re-verified in matrix |

No security controls were weakened to obtain passes.

---

## 8. Files created or modified (this verification pass)

| File | Change |
|------|--------|
| `scripts/database/onboarding-wp02-tenant-reviewer-disposable-test.mjs` | **Repaired and extended** — full matrix, legitimate bootstrap path, A-WP02-01/02/04 cases |
| `docs/implementation/BOMI-IMPL-017-WP02-FINAL-INDEPENDENT-VERIFICATION-001.md` | **This report** — updated to conclusive acceptance-readiness |

(Other WP02 implementation artefacts remain as in the implementation tree; not re-listed here.)

---

## 9. Remaining limitations (do not block this local WP02 acceptance-readiness)

- **Hosted / shared / staging / production** migration execution and reviewer matrix not run (explicitly out of scope for this directive).
- **Repo-wide Prettier** drift (52 files) predates this pass; not corrected to avoid unrelated churn.
- **Inactive membership** negative case rejects with RLS visibility (`reviewed revision not found in session`) rather than the membership exception string; control still **denies** review.
- **Cross-tenant** negative case surfaces unique-constraint rejection when RLS/context already prevented a valid insert; still **no successful** cross-tenant review.
- Standing programme residuals unchanged: **R9**, **RES-1–8**, **R2/RES-2**, **RES8**, `authority_limits.enforcement = not_enforced`, IMPL-006 evidence, posting/stock/reporting flags, etc.

---

## 10. Definitive recommendation

**`ACCEPTANCE-READY`** for **WP02** based on:

- Complete disposable **database authorisation matrix** (§4) with recorded evidence.
- Reconciled **A-WP02-01 through A-WP02-04** (§5).
- Regression suite outcomes (§6) with only documented environmental/format caveats.

The project owner may accept WP02 on this evidence and separately decide whether to authorise WP03. Owner acceptance is **not** recorded here. Hosted assurance remains recommended as a follow-on, not as a gate to this local conclusion.