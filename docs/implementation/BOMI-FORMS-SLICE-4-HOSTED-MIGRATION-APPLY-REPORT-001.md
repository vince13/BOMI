# BOMI Forms Slice 4 — hosted and local migration apply report

**Date:** 2026-12-29 (UTC)  
**Scope:** Database provisioning for Procurement PO tables and Forms canonical posting lifecycle (`0085`, `0086`). Reconciliation for adjacent migrations `0079`–`0084` on hosted Supabase.  
**Not in scope:** Production release acceptance, application deploy, supplier/vendor register unification.

---

## 1. Authoritative evidence model

BOMI does **not** maintain a hosted PostgreSQL migration ledger table for application DDL (see storefront staging verification notes). For this workstream, distinguish three separate concepts:

| Concept | Meaning | Evidence for this apply |
|--------|---------|-------------------------|
| **Register entry** | Human record in `BOMI-MIGRATION-REGISTER-001.md` that an environment is expected to have received a migration | Updated in §4 below for `0080`–`0086` |
| **SQL execution** | The migration file was run against a target database via an apply script or operator session | Logged in §3 per migration and target |
| **Schema verification** | Independent read-only checks that resulting objects match the migration intent | `schema_migrations_0079_0086_hosted.json` snapshot (this report §5) + apply-script verify gates |

**Do not** treat “script is idempotent” as proof that re-execution was harmless without verification and, where possible, backup.

---

## 2. Targets

| Target | Connection role | Notes |
|--------|-----------------|-------|
| **Hosted Supabase (staging)** | `DATABASE_ADMIN_URL` in `.env.local` (pooler, project `wadhuazwjgyvdcfceunu`) | API staging uses `DATABASE_URL_APP` on same project |
| **Local dev `bomi`** | `postgresql://postgres:postgres@127.0.0.1:54329/bomi` | Had **partial** `0085`; repaired 2026-12-29 |

---

## 3. SQL execution log (what was actually run)

Gate for hosted apply scripts: `HOSTED_EXECUTION_APPROVED=1` + `DATABASE_ADMIN_URL`.

| Migration | Hosted SQL executed on 2026-12-29? | Local `bomi` SQL executed? | Apply / verify tooling |
|-----------|-----------------------------------|----------------------------|-------------------------|
| **0079** | **Yes — re-executed** during operator probe (`apply-ai-0079-hosted.mjs` has no verify-only mode; script always applies) | No | `scripts/database/apply-ai-0079-hosted.mjs` |
| **0080** | **Yes — applied** (schema was missing `0080` functions before session) | No | `apply-ai-0080-hosted.mjs` |
| **0081** | **No** (already applied 2025-12-28 per register; verify-only passed) | No | `apply-forms-0081-vendor-banking.mjs` |
| **0082** | **Yes — applied** | No | `apply-ai-0082-hosted.mjs` |
| **0083** | **No** (verify-only passed before `0085`) | No | `apply-forms-0083-purchase-date-edit.mjs` |
| **0084** | **No** (verify-only passed before `0085`) | No | `apply-forms-0084-paid-unlock.mjs` |
| **0085** | **Yes — first full apply**; verify `forms_0085_verify_ok` | **Yes — repair** (completed missing PO tables + `form_posting_attempts`) | `apply-forms-0085-canonical-posting.mjs` |
| **0086** | **Yes — applied**; verify `forms_0086_verify_ok` | **Yes — applied**; verify ok | `apply-forms-0086-posting-in-progress.mjs` (new) |

### 0079–0082 operator note

Scripts `apply-ai-0079-hosted.mjs`, `apply-ai-0080-hosted.mjs`, and `apply-ai-0082-hosted.mjs` **always execute** migration SQL when invoked; they do not support verify-only. Accidental re-invocation during head probing **re-ran** `0079` SQL on hosted. Treat that as **execution without a fresh backup in this session**; post-apply independent verification (§5) is the acceptance evidence for current schema shape, not assumptions about idempotency.

---

## 4. Register updates (hosted staging)

| Migration | Register status after this report |
|-----------|-----------------------------------|
| 0079 | Applied (prior); **SQL re-executed** 2026-12-29 — verify §5 |
| 0080 | **Applied** 2026-12-29 (first apply this session) |
| 0081 | Applied 2025-12-28 (unchanged) |
| 0082 | **Applied** 2026-12-29 |
| 0083 | Applied (pre-existing on hosted; verify-only 2026-12-29) |
| 0084 | Applied (pre-existing on hosted; verify-only 2026-12-29) |
| 0085 | **Applied** 2026-12-29 — `forms_0085_verify_ok` |
| 0086 | **Applied** 2026-12-29 — `forms_0086_verify_ok` |

Local `bomi`: `0085` + `0086` applied and verified; prior partial state documented in `BOMI-FORMS-SLICE-4-RELEASE-READINESS-001.md` §5 (superseded for repair outcome by this report).

---

## 5. Independent schema verification (hosted, read-only)

Executed 2026-12-29T22:49:00Z against `DATABASE_ADMIN_URL` (no DDL):

```json
{
  "mig_0079_archive_fn": true,
  "mig_0079_update_connection": true,
  "mig_0080_update_model": true,
  "mig_0080_delete_test": true,
  "mig_0081_vendor_banking_cols": 2,
  "mig_0082_manage_providers_in_record_test": true,
  "mig_0083_daily_expense_lock": true,
  "mig_0084_paid_unlock": true,
  "mig_0085_po_table": true,
  "mig_0085_attempts": true,
  "mig_0086_posting_in_progress": true
}
```

Full snapshot path: `docs/implementation/BOMI-FORMS-SLICE-4-MIGRATION-SCHEMA-VERIFY-HOSTED-20251229.json` (written at verification time).

---

## 6. Application readiness (explicitly outstanding)

| Item | Status |
|------|--------|
| Hosted DB schema for Slice 4 Procurement / posting | **Ready** (this report) |
| Local `bomi` schema | **Repaired** |
| App commit `2b64910` (error mapping, optional `purchaseOrderId`) | Pushed; **deploy not confirmed** |
| Local API smoke against `54329` | **Next verification stage** |
| Hosted staging E2E PO → post → GRN → invoice | **Next verification stage** |
| Supplier ↔ daily-expense vendor sync | **Out of scope** — separate business-party decision |

Successful migration verification is **not** production or staging **release acceptance**.

---

## 7. Verification exercise (2026-12-29, post-apply)

| Step | Result |
|------|--------|
| Commit `apply-forms-0086-posting-in-progress.mjs` + evidence | **Done** — `43d3fbe` |
| `pnpm test:forms-slice4-verification` | **PASS** — `slice4_verification_ok` (disposable Postgres @ 54348; HTTP + Playwright + regression) |
| Local API + `bomi` @ 54329 HTTP integration | **PASS** — `pnpm test:gate-a-local` → `gate_a_local_ok` (2026-12-29) |
| Hosted staging deploy of `2b64910` | **Not executed** — requires explicit deployment approval |
| Hosted staging Procurement / Forms E2E | **Outstanding** — after deploy |

Disposable verification proves application code against a greenfield `0085`/`0086` schema; it does not substitute for operator-local or hosted-staging smoke with real `.env.local` routing.

---

## 8. Local API against `54329` — configuration (Gate A)

**Root causes (resolved in gitignored `.env.local`, not committed):**

1. **Duplicate `DATABASE_URL_APP`** — hosted pooler entry overrode local routing. Hosted value moved to commented `DATABASE_URL_APP_HOSTED_STAGING`; active `DATABASE_URL_APP` targets `127.0.0.1:54329`.
2. **Wrong role** — `.env.example` showed `bomi_app`; on this baseline `bomi_app` is **NOLOGIN**. Request pools must use **`bomi_login`** (then `SET ROLE bomi_app` in `authorised-session.ts`).
3. **Password** — `change-me` was invalid. Local `bomi_login` has a **non-empty** password (consistent with disposable / fallback seed on the shared Docker instance). Resolved via `BOMI_LOCAL_LOGIN_PASSWORD` in `.env.local` only; no `ALTER ROLE` performed.

**Tooling:** `scripts/database/probe-local-app-database.mjs`, `scripts/database/gate-a-local-verification.mjs` (probe + canonical posting HTTP spec against `DATABASE_ADMIN_URL_LOCAL`).

**Gate A exit:** `gate_a_local_ok` + Nest on `PORT=4000` smoke of `/procurement` and PO line APIs (with / without `purchaseOrderId`).

---

## 9. Recommended follow-ups

1. Push `43d3fbe` when authorized (0086 script + migration evidence).
2. Fix local env routing for `DATABASE_URL_APP` / `bomi_app` credentials; rerun HTTP smoke or `forms-canonical-posting-http-database.spec.ts` against `54329`.
3. **Hosted deploy** of `2b64910` only after explicit deployment approval and target confirmation.
4. Repeat Procurement + Forms checks on hosted staging post-deploy (full PO → approve → post → GRN → invoice workflow).
5. Optional: add verify-only modes to `apply-ai-0079/0080/0082-hosted.mjs` to prevent accidental re-apply during probes.
6. **No** supplier ↔ daily-expense vendor synchronization in this release.