# BOMI — Programme production deployment gate (owner decision package)

**Date:** 9 December 2026  
**Status:** **GATED** — no hosted C4 SQL, no further grant scripts, no push/deploy until owner signs this sequence.

---

## 1. Migration-history safety assessment

### What “0018” means on hosted vs in the repo

| Artefact | Location | Nature |
| -------- | -------- | ------ |
| `0018_authorised_tenant_labels` | `scripts/database/proposed/0018_authorised_tenant_labels.sql` | **Function-only** DDL (`bomi.authorised_tenant_labels`); C-PKG-01 hosted patch |
| Same function in reviewed baseline | `database/functions/003_authorised_tenant_labels.sql` | Included in **disposable baseline** apply lists |
| `0017_construction_c4.sql` | `database/migrations/0017_construction_c4.sql` | **New schema** (8 tables + permission catalogue + trigger/function replacements) |
| `017_construction_c4_rls.sql` | `database/policies/017_construction_c4_rls.sql` | RLS companion |

There is **no** file `database/migrations/0018_*.sql`. Hosted “0018 applied” is an **operations label** for the tenant-label function, not a competing numbered migration in `database/migrations/`.

### Hosted evidence (read-only, admin URL)

| Check | Result |
| ----- | ------ |
| `bomi.authorised_tenant_labels` | **Present** |
| `onboarding_sessions` (0015+) | **Present** |
| `construction_boq_versions` | **Absent** |
| Permissions `construction.manage_boq` / `manage_budget` | **Absent** |

### Can `0017` apply **after** hosted `0018`?

**Yes — safe and intended.**

- `0018` touches **one function** only.
- `0017` adds tables, two permission rows, and `CREATE OR REPLACE` on existing construction enforcement functions.
- **No object-name collision** and **no ordering dependency** between them.

### Will the migration runner “recognise” state?

The repo does **not** use a single Supabase migration history table for the full `0001`–`0016` chain. Recognition is by **artefact probes**:

- Today: `hosted-migration-head-check.mjs` → `ONBOARDING_THROUGH_0016` when onboarding + 0016 index present.
- After C4: probe `to_regclass('public.construction_boq_versions')` and permission codes (see `apply-construction-c4-migration.mjs` pre/post checks).

**Numeric inversion** (`0017` filename vs ops label `0018`) is **documentation-only** if apply order is:

1. Baseline `0001`–`0016` (+ policies/functions per runbook) — **already on hosted**
2. Hosted `0018_authorised_tenant_labels` — **already on hosted**
3. **`0017_construction_c4.sql` + `017_construction_c4_rls.sql`** — **not yet applied**

**Do not** renumber migrations or edit hosted history. **Do not** apply C4 SQL until owner authorises this gate.

**Corrective strategy if C4 were applied out of order:** None required relative to `0018`; if C4 were partially applied, stop and restore from backup — no down migration shipped.

---

## 2. SQL execution order (when authorised)

```text
# Pre-flight (read-only)
node scripts/database/hosted-migration-head-check.mjs
# Expect: ONBOARDING_THROUGH_0016; construction_boq_versions absent

# Apply (migration role only)
HOSTED_EXECUTION_APPROVED=1 node scripts/database/apply-construction-c4-migration.mjs

# Post-flight (read-only)
node scripts/database/hosted-migration-head-check.mjs  # extend probe manually for boq table
node scripts/database/g-industry-postflight.mjs         # expect 22/22 after grants step below
```

---

## 3. Permission grants (after C4 DDL only)

Re-run (idempotent):

```bash
node scripts/database/hosted-operational-grants-industry.mjs
```

**Current G-INDUSTRY:** **20/22** at business `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab` for admin `55555555-5555-4555-8555-555555555555`.

| Missing (expected until C4 permissions exist in DB) | Present in expected set |
| --------------------------------------------------- | ----------------------- |
| `construction.manage_boq` | Yes |
| `construction.manage_budget` | Yes |

**Not missing:** FB dispatch/return codes (applied in prior run).  
**Negative cases:** Grant script does not grant to non-admin actors; effective-permissions API must still return 403 for ungranted construction commercial POSTs.

**AI grants (separate track):** `hosted-operational-grants-ai.mjs` — **3/3 verified**; independent of G-INDUSTRY count.

---

## 4. D Sams configuration status

| Item | State |
| ---- | ----- |
| Root cause of recipe_line **400** | `apply-d-sams-configuration.mjs` sent `quantity` as **number**; API Zod expects **decimal string** (`positiveAmount`) |
| Pilot inventory / products / menu / link | **Present** on hosted (verify script) |
| Recipe line BRD-LOAF / FLR-001 | **Completed** via `--only=recipe-lines` after fix → **201** |
| Config file | `docs/pilot/d-sams-configuration.local.json` — **gitignored** (`docs/pilot/*.local.json`); **not** in commit |
| Idempotency | Apply script hydrates from operational reads; skips existing rows; supports `--only=recipe-lines` |

Read-only inventory:

```bash
node scripts/pilot/d-sams-verify-configuration.mjs
```

---

## 5. C4 verification (local disposable)

```bash
pnpm test:construction-c4-disposable
```

Covers: BOQ v1 + line, BOQ v2 revision chain, project budget + line, **no finance journal side-effects**, permission denial without `manage_boq`.

**Engineering status (9 Dec 2026):** `pnpm test:construction-c4-disposable` → **`construction_c4_disposable_ok`** (local disposable DB only).

**API scope bound to approved C4 tranche 1:** POST only for `boq-versions`, `boq-lines`, `project-budgets`, `project-budget-lines`. Rate build-ups, estimates — **tables in migration; no HTTP/PWA in tranche 1**.

---

## 6. Deployment commits (after git commit; deploy when authorised)

| Service | Action |
| ------- | ------ |
| **Git** | Single programme commit on `main` (SHA returned separately) |
| **Render** (API) | Deploy after **C4 SQL + industry grants** |
| **Vercel** (web) | Deploy after API or in parallel once `/construction/commercial` routes exist |

---

## 7. Production verification commands

```bash
# After deploy + grants
pnpm --filter @bomi/web test:e2e:workstream-c-production
# Expect: 27 journeys (incl. /construction/commercial, /intelligence)

node scripts/database/g-industry-postflight.mjs
# Expect: 22/22 SQL + API effective permissions

node scripts/hosted/industry-production-read-smoke.mjs
```

---

## 8. Cost, operational, rollback implications

| Topic | Note |
| ----- | ---- |
| **Cost** | No new paid tier; one additional migration apply + two deploys |
| **Downtime** | `CREATE OR REPLACE` functions + DDL — apply in maintenance window; API need not redeploy before SQL but **will 500** on commercial routes until SQL matches |
| **Rollback** | Drop C4 tables **not** scripted; rely on **pre-migration backup** / PITR. Revoke new grants via `status='revoked'` on construction commercial codes. Redeploy previous API/web if needed |
| **Residuals** | R9, RES-1–8, `authority_limits.enforcement = not_enforced`, GATE-DSAMS owner gates, deferred P09 H2+, P10 C5–C12 unchanged |

---

## 9. Owner sign-off checklist

- [ ] Accept migration order in §1–§2  
- [ ] Authorise `apply-construction-c4-migration.mjs` on hosted  
- [ ] Authorise `hosted-operational-grants-industry.mjs` re-run  
- [ ] Authorise Render + Vercel deploy of programme commit  
- [ ] Run production E2E + G-INDUSTRY postflight