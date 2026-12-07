# BOMI-IMPL-017 — Migration Execution Plan 001 (STOP before shared/live)

**Date:** 7 December 2026. **Status:** PROPOSED — AWAITING OWNER AUTHORISATION.  
**Review basis:** `BOMI-IMPL-017-MIGRATION-INDEPENDENT-REVIEW-001.md`.

**STOP BOUNDARY:** No step below marked “staging/shared/live” may run until the owner explicitly authorises target environment, credentials, and maintenance window.

---

## 1. Exact migration dependency chain

Apply in order on a database already at accepted baseline through **`0014_r9_hardening.sql`** + **`014_r9_hardening_rls.sql`**:

| Step | Artefact | Role |
| ---- | -------- | ---- |
| 1 | `database/migrations/0015_onboarding_foundation.sql` | Tables, functions, triggers |
| 2 | `database/policies/015_onboarding_rls.sql` | RLS policies + grants |
| 3 | `database/migrations/0016_onboarding_wp02_enforcement.sql` | Workflow permission helper, submit/review enforcement, grant constraint |
| 4 | `database/policies/016_onboarding_wp02_enforcement_rls.sql` | Supplemental FORCE RLS / grants |

Prerequisites: `002_subject_identity.sql`, `002_bomi_login.sql`, `0005_workflow.sql` functions, organisation RLS helpers, audit triggers.

---

## 2. Environments

| Environment | Purpose | Authorised now? |
| ----------- | ------- | ---------------- |
| **Disposable Docker Postgres 16** (local) | Regression matrices (`pnpm test:onboarding-wp04`, WP01/WP02 scripts) | **Yes** — already used for WP evidence |
| **Dedicated local migration rehearsal DB** | Dry-run apply + rollback script drill | **Yes** — executed; see `BOMI-IMPL-017-LOCAL-ROLLBACK-REHEARSAL-001.md` |
| **Staging / hosted Supabase (or equivalent)** | Pre-production assurance, pooler GUC, role matrix | **NO** — separate owner authorisation |
| **Production** | Live apply | **NO** — separate owner authorisation |

---

## 3. Pre-migration verification (per environment)

- [ ] Confirm current migration head matches production/staging inventory (no drift).
- [ ] Manual `pg_dump` before/after hosted apply (`hosted-free-backup.mjs`); PITR **not** on Free / **not approved**.
- [ ] `pnpm test:onboarding-wp04` **PASS** on CI or maintainer workstation (disposable).
- [ ] Optional: fresh disposable apply of steps 1–4 + full matrix — **PASS**.
- [ ] Review open transactions / long locks plan.
- [ ] Identify migration role (not `bomi_app`) for DDL apply.

---

## 4. Apply procedure (staging/live — not executed)

1. Maintenance mode or read-only window if required by ops policy.
2. Apply SQL files **in §1 order** as migration role in a single tracked migration transaction per operational standard.
3. Verify: `\d onboarding_sessions`, policies present, `FORCE ROW LEVEL SECURITY` on all five tables.
4. Smoke: `bomi_app` session with test tenant — create draft session (or via API once deployed).
5. Run **post-migration checklist** (§5).

---

## 5. Post-migration verification criteria

| Check | Expected |
| ----- | -------- |
| All five `onboarding_*` tables exist; RLS forced | Pass |
| `bomi.onboarding_submit_revision` exists; granted to `bomi_app` only | Pass |
| Cross-tenant SELECT as `bomi_app` returns zero foreign rows | Pass |
| Workflow grant regression (sample non-onboarding task read/submit) | Pass |
| Nest onboarding API smoke against same DB (if API deployed) | Pass |
| No new `PUBLIC` grants on onboarding objects | Pass |

---

## 6. Rollback and recovery

**Manual rollback (no automated down migration):**

1. Drop policies `015` / `016` onboarding-related policies.
2. Drop onboarding triggers on five tables.
3. Drop tables (order): `onboarding_reviews` → `onboarding_sources` → `onboarding_references` → `onboarding_revisions` → `onboarding_sessions`.
4. Drop onboarding-specific functions if unused elsewhere.
5. **If `0016` applied:** run platform inverse per `scripts/database/rollback-0016-platform.sql` plus re-apply `0005` / `0015` function bodies (see harness `impl017-0016-full-rollback-verification.mjs`). Evidence: `BOMI-IMPL-017-0016-FULL-ROLLBACK-VERIFICATION-001.md` — **PASS** on disposable PostgreSQL 16 (local only).

**Recovery:** Restore from pre-migration backup if rollback fails; `audit_events` retained.

**Local rehearsal:** Onboarding teardown drill — `BOMI-IMPL-017-LOCAL-ROLLBACK-REHEARSAL-001.md` (**PASS**). Full `0016` platform rollback — document above (**PASS**). Staging authorisation still pending.

---

## 7. Risks

| Risk | Mitigation |
| ---- | ---------- |
| `0016` workflow grant constraint change breaks existing grants | Staging regression + grant inventory export pre/post |
| Pooler drops session GUCs | Staging test via Supavisor/PgBouncer path (`R9` programme) |
| Partial apply | Single transactional migration tooling; no manual half-apply |
| Long-running DDL lock | Low row-count new tables; still schedule window |

---

## 8. Permissions required (for owner authorisation request)

| Permission | Holder | Use |
| ---------- | ------ | --- |
| DDL migration role | DBA / migration CI | Apply `0015`–`016` |
| `bomi_app` login | Application | Runtime only |
| Read backup / restore | Ops | Rollback |
| Staging Supabase project admin | Owner-designated | Staging rehearsal only |

---

## 9. Owner decision requested

Authorise **one** of:

1. **Local rehearsal only** (disposable + optional dedicated local DB rollback drill) — no hosted action.
2. **Staging apply** of steps 1–4 with post-checks in §5.
3. **Defer** until package closure review accepts staging evidence.

**No authorisation is implied by this document.**