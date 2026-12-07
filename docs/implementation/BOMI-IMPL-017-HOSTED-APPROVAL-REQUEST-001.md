# BOMI-IMPL-017 — Hosted Staging Approval (Supabase Free)

**Date:** 7 December 2026 (rev. 3 — **OWNER-APPROVED Free tier**).  
**Tier decision:** **Supabase Free only** — **$0** subscription. **Pro, PITR, and paid add-ons are NOT approved.**

**Hosted migration + assurance:** **OWNER-APPROVED** on Free, subject to project allocation and CLI authentication.

**Feasibility:** `BOMI-IMPL-017-FREE-TIER-FEASIBILITY-001.md`  
**Runbook:** `BOMI-IMPL-017-HOSTED-EXECUTION-RUNBOOK-001.md`

---

## 1. Owner decision (record)

| Item | Decision |
| ---- | -------- |
| Hosting tier | **Supabase Free** |
| Subscription budget | **$0** |
| PITR / daily auto-backup | **Not on Free** — manual `pg_dump` / restore drill (`hosted-free-backup.mjs`) |
| Pro upgrade | **Not approved** |
| Paid compute / add-ons | **Not approved** |
| Project name | `bomi-staging` (dedicated non-production) |
| Region | **`eu-central-1`** preferred |
| Recurring infrastructure spend | **None authorised** |

---

## 2. Why hosted evidence still required

Package closure criteria C-14–C-16 require a **hosted** Supabase project (not local CLI Docker). Free satisfies this at **$0** with documented backup limitations (C-17).

| Criterion | Local/disposable | Hosted Free |
| --------- | ---------------- | ----------- |
| WP01–WP04 | Owner-accepted | Deploy + assure on Free |
| Migration `0015`–`016` | PASS disposable | Apply on Free project |
| Pooler / GUC | Local `pooler-dev` PASS | Repeat on project ref |
| Live API / PWA assurance | Mock only | Staging URLs |

---

## 3. Free tier limits (operational)

| Limit | Value | Mitigation |
| ----- | ----- | ---------- |
| Active projects | **2** per owner/admin orgs | List projects before create |
| Database | **500 MB** | Check size after migrate |
| Pause | After **~7 days** low activity | Daily health activity during assurance |
| Backups | **Manual only** | Pre/post `pg_dump`; restore test to disposable PG |
| Pooler | Included (shared) | Transaction mode; `{user}.{project-ref}` |
| Egress | 5 GB | Staging-only traffic |

---

## 4. Organisation and provisioning

1. `supabase login` (owner or maintainer — **required**; no payment for Free).  
2. `supabase orgs list` — note **org-id**.  
3. `supabase projects list` — confirm **< 2** active Free projects or pause unused.  
4. Create (do **not** pass paid `--size`):

```bash
cd infrastructure/staging
npm exec supabase -- projects create bomi-staging \
  --org-id <ORG_ID> \
  --region eu-central-1 \
  --db-password '<generated>' \
  --yes
```

5. Record **project ref** (non-secret) in `infrastructure/staging/README.md`.  
6. Store DB password and URLs in secret store only.

**Stop if:** dashboard demands paid plan, trial, or card for Free create.

---

## 5. Migration sequence (after provision)

1. `npm run db:hosted-head-check`  
2. Baseline if needed: `apply-reviewed-sql-baseline.mjs`  
3. `hosted-free-backup.mjs` (pre)  
4. `HOSTED_EXECUTION_APPROVED=1 apply-onboarding-migrations.mjs`  
5. `npm run db:hosted-onboarding-post-check`  
6. `hosted-free-backup.mjs` (post)  
7. Pooler rehearsal (adapt `SUPABASE_POOLER_TENANT=<project-ref>`)  
8. Hosted assurance programme (runbook §7)

**SQL order:** baseline through `0014` if required → `0015` → `015` → `0016` → `016`.

---

## 6. Backup / recovery without PITR (C-17)

| Mechanism | Evidence |
| --------- | -------- |
| `scripts/database/hosted-free-backup.mjs` | Pre/post dump files (off-repo) |
| Restore drill | `pg_restore` into disposable local Postgres + head check |
| Re-apply | Migrations from repo if restore impractical |

**Not claimed:** point-in-time recovery, dashboard daily backups.

**Criterion note:** Closure review referenced PITR on Pro. On Free, **acceptable evidence** = manual dump + documented restore drill; if owner later mandates PITR, that requires a **new spend approval** (explicitly denied here).

---

## 7. Hosted assurance completion

Execute `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md` adapted to Free URLs. Mark **platform limitation** when a failure is tier-related (e.g. pause), not implementation defect.

---

## 8. Approvals (two layers)

| Layer | Status |
| ----- | ------ |
| **AUTH-FREE** — Use Supabase Free for `bomi-staging` | **OWNER-APPROVED 7 Dec 2026** |
| **AUTH-H02+H03** — Execute migrations + assurance on that project | **OWNER-APPROVED** with Free directive |
| **Pro / PITR / paid** | **DENIED** |
| **Package C-18** | Owner sign-off after **ACCEPTANCE-READY** |

---

## 9. Current blocker (provisioning)

**Supabase CLI not authenticated** in execution environment (`AccessTokenRequiredError`). Owner/maintainer must run `supabase login` once, then engineering runs runbook §1–7 without further tier approvals.