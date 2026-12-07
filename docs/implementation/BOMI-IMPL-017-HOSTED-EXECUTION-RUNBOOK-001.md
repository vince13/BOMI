# BOMI-IMPL-017 — Hosted Staging Execution Runbook 001 (Supabase Free)

**Date:** 7 December 2026 (rev. 3). **Tier:** **Supabase Free** — **$0**; **Pro/PITR/paid add-ons denied.**

**Approval:** `BOMI-IMPL-017-HOSTED-APPROVAL-REQUEST-001.md` §8 — Free hosting + hosted migration/assurance **OWNER-APPROVED**.

**Scope:** Hosted **staging** only. No production. No git commit of secrets.

---

## 0. Prerequisites

| Item | Detail |
| ---- | ------ |
| Tier | **Free** — do not select Pro, trial, PITR, or `--size` paid compute |
| CLI auth | `npm exec supabase -- login` (**required** — fails without token) |
| Project slots | ≤ **2** active Free projects org-wide — `projects list` first |
| Local evidence | `npm run test:onboarding-wp04` **PASS** |
| Feasibility | `BOMI-IMPL-017-FREE-TIER-FEASIBILITY-001.md` |

---

## 1. Provision Free project

```bash
cd infrastructure/staging
npm exec supabase -- login
npm exec supabase -- orgs list
npm exec supabase -- projects list   # confirm allocation
npm exec supabase -- projects create bomi-staging \
  --org-id <ORG_ID> \
  --region eu-central-1 \
  --db-password '<generated-strong-password>' \
  --yes
```

**Do not:** `--plan pro`, `--size small|micro|…`, PITR enablement, or any flow requiring payment.

**Stop** if dashboard requires card/paid commitment for Free.

Record non-secret in `infrastructure/staging/README.md`:

- Project **ref**
- Region `eu-central-1`
- Tier **Free**
- Environment `staging`
- Created date

**Inactivity:** Free projects may **pause after ~7 days** without DB activity — run daily health checks during assurance.

---

## 2. Secrets (never commit)

| Secret | Use |
| ------ | --- |
| `DATABASE_ADMIN_URL` | Migrations (direct connection from dashboard; prefer **session** mode for DDL) |
| Pooler URI (transaction, port 6543) | App + pooler rehearsal |
| JWT / anon / service_role | API + Playwright |
| `BOMI_API_URL` | Hosted assurance |

Link project: `npm exec supabase -- link --project-ref <ref>` (optional for CLI dump).

---

## 3. Migration head reconciliation

```bash
export DATABASE_ADMIN_URL='<direct postgres URL from dashboard>'
npm run db:hosted-head-check
```

| `migration_head` | Action |
| ---------------- | ------ |
| `EMPTY_OR_NO_BASELINE` | Step 4 baseline |
| `BASELINE_THROUGH_0014` | Step 5 onboarding |
| `ONBOARDING_THROUGH_0016` | Post-check + assurance only |
| Drift states | **STOP** — owner reconcile |

---

## 4. Baseline (`0001`–`0014` + policies + identity)

```bash
node scripts/database/apply-reviewed-sql-baseline.mjs
node scripts/database/bomi-staging-preflight-queries.mjs
npm run db:hosted-head-check
```

---

## 5. Backup (Free — before onboarding)

```bash
npm run db:hosted-free-backup
# BACKUP_LABEL=pre-onboarding npm run db:hosted-free-backup
```

Store dumps **off-repo** (`.local/backups/` gitignored). **No PITR claim.**

---

## 6. Onboarding batch

```bash
export HOSTED_EXECUTION_APPROVED=1
node scripts/database/apply-onboarding-migrations.mjs
npm run db:hosted-onboarding-post-check
npm run db:hosted-head-check
npm run db:hosted-free-backup   # post-onboarding
```

Order: `0015` → `015` → `0016` → `016`.

---

## 7. Pooler and session context (hosted)

```bash
export SUPABASE_POOLER_TENANT=<project-ref>
export SUPABASE_POOLER_HOST=<pooler-host-from-dashboard>
export SUPABASE_POOLER_PORT=6543
export POSTGRES_POOLER_PASSWORD=<postgres-password>
export BOMI_LOGIN_POOLER_PASSWORD=<bomi_login-password>
# After: ALTER ROLE bomi_login LOGIN PASSWORD '...' via direct admin
node scripts/database/bomi-staging-pooler-rehearsal.mjs
```

Username pattern: `{role}.{project-ref}` (not local `pooler-dev`).

---

## 8. Hosted assurance

Deploy staging API + PWA, then `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`.

| ID | Pass criterion |
| -- | -------------- |
| A1 | Post-check exit 0 |
| A2–A7 | Assurance matrix |
| A8 | **Manual backup** file exists + optional restore drill to disposable PG |
| A9 | Pooler rehearsal PASS |

Classify Free-tier pause/size limits as **platform limitation**, not code defect.

---

## 9. Rollback / recovery (Free)

| Level | Method |
| ----- | ------ |
| Pre-migration | Pre-dump restore via `pg_restore` to **disposable** Postgres |
| Onboarding | Execution plan §6 manual SQL |
| Catastrophic | Re-provision Free project + re-apply baseline + onboarding from repo |

---

## 10. Package closure

Update `BOMI-IMPL-017-PACKAGE-CLOSURE-CONSOLIDATED-001.md` C-14–C-17 with **actual** logs → recommend **ACCEPTANCE-READY** → owner signs `BOMI-IMPL-017-PACKAGE-OWNER-ACCEPTANCE-RECORD-DRAFT-001.md`.