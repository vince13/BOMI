# BOMI-IMPL-017 — Supabase Free Tier Feasibility 001

**Date:** 7 December 2026. **Owner decision:** **Supabase Free only** — $0 subscription; **no Pro, PITR, or paid add-ons.**

Sources: [Supabase pricing](https://supabase.com/pricing), [Free pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [Free backups FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups), [Billing](https://supabase.com/docs/guides/platform/billing-on-supabase).

---

## 1. Owner-approved boundary

| Item | Status |
| ---- | ------ |
| Hosting tier | **Supabase Free** |
| Subscription budget | **$0** |
| PITR | **Not approved** |
| Pro / paid compute / paid add-ons | **Not approved** |
| Hosted migration + assurance on Free | **Approved** (separate from tier choice) |

---

## 2. Free limits relevant to IMPL-017

| Capability | Free tier | IMPL-017 impact |
| ---------- | --------- | ---------------- |
| Active projects (owner/admin orgs) | **2 max** | Must confirm allocation before create |
| Database size | **500 MB** / project | BOMI baseline + onboarding fit in disposable proofs; **monitor size** during apply |
| Postgres | Dedicated DB, RLS supported | **Compatible** with reviewed SQL |
| Auth / API | Included | Hosted assurance **feasible** |
| Supavisor pooler | **200** pooler / **60** direct conn (shared compute class) | Session-context tests **feasible** (parity with local rehearsed pattern) |
| Automatic daily backups | **No** | C-17 satisfied via **manual dump procedure** (§4), not PITR |
| PITR | **Not available** | **Not claimed** |
| Egress | 5 GB | Low staging traffic assumed sufficient |
| Pause after inactivity | **~7 days** low DB activity | **Ops risk:** schedule light daily health ping during assurance window |
| Region `eu-central-1` | Supported on Free (confirm at create) | Preferred |

---

## 3. Features verified as compatible (no Pro required)

- DDL as dashboard `postgres` (non-superuser) — **Option A harness** already validated locally.
- `CREATE EXTENSION pgcrypto`, RLS, FORCE RLS — applied on local Supabase CLI PG 17.
- Onboarding batch `0015`–`016` — disposable **PASS**.
- JWT Auth + REST — platform feature on Free.

---

## 4. Backup and recovery (Free — replaces paid PITR for C-17)

| Step | Mechanism |
| ---- | --------- |
| Pre-migration | `pg_dump` / `supabase db dump` to owner-controlled storage (not in repo) |
| Post-migration | Second dump after successful onboarding apply |
| Restore test | `pg_restore` or replay migrations into **disposable local** Postgres (verify procedure, not production) |
| RPO | **Last manual dump** only — **not** point-in-time |
| RTO | Owner-dependent restore + re-apply migrations |

**Criterion mapping:** Original closure review cited backup/PITR on hosted staging. On Free, **evidence = documented manual dump + restore drill to disposable**, not dashboard PITR. If owner requires Pro-grade RPO, that would require a **different approval** (explicitly **not** granted).

---

## 5. Provisioning prerequisite (current environment)

**CLI authentication required:** `supabase login` or `SUPABASE_ACCESS_TOKEN` before `projects list` / `projects create`.

**Check performed 7 Dec 2026:** `supabase orgs list` → **AccessTokenRequiredError** — provisioning **blocked until owner authenticates CLI** (no payment step required for Free).

---

## 6. Assurance limitations vs defects

| Observation | Classification |
| ----------- | ---------------- |
| No auto backup | **Platform / tier limitation** |
| Project may pause if idle | **Ops limitation** — mitigate with activity |
| 500 MB cap | **Platform limit** — track `pg_database_size` post-migrate |
| Playwright/API on Free | **Feasible** if staging deploy exists |

---

## 7. Conclusion

**Supabase Free is technically feasible** for IMPL-017 hosted migration validation and assurance, subject to:

1. Available project slot in owner org.
2. CLI login for provision.
3. C-17 evidenced via **manual backup/restore drill**, not PITR.
4. Active monitoring during assurance to avoid pause.

**Pro is not required** for RLS, onboarding migrations, or pooler session tests at staging scale.