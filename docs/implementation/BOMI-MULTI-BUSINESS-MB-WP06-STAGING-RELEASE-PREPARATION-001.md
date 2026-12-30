# MB-WP06 — Staging release preparation and execution package

**Date:** 31 December 2026  
**Baseline:** MB-WP05 **CONDITIONAL GO**  
**Candidate commit (owner-named):** `c52a92e13623e2e6e486b449404698e42fe4c297`  
**Mode:** Preparation complete — **hosted migration and deploy NOT executed**  
**Follow-on:** [MB-WP06A owner decision package](./BOMI-MULTI-BUSINESS-MB-WP06A-OWNER-DECISION-PACKAGE-001.md) (Gates A/B accepted; RC freeze pending commit auth)

---

## Executive summary

| Item | Status |
|------|--------|
| WP01 conditional findings | **Closed** (see §2) |
| Migration runbook | [BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md](../operations/BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md) |
| Hosted DDL (Gates D) | **Not executed** |
| Staging deploy (Gates E/F) | **Not executed** |
| Disposable evidence | **40/40** (`pnpm test:multi-business-tranche3`) |

**Staging release recommendation after future execution:** Pending owner Gates **D → E → F** — this document does not accept staging.

**Reproducibility note:** Multi-business implementation exists in the working tree **beyond** `c52a92e` (uncommitted changes per owner boundary). **Do not deploy `c52a92e` alone** for multi-business — owner must nominate a **single SHA** that includes MB migrations, API, PWA, verify scripts, and disposable tests (or authorise commit first).

---

## 1. Owner approval gates (pre-execution)

| Gate | Decision required | MB-WP06 status |
|------|-------------------|----------------|
| A — Conditional findings | Accept trigger / `model_a_starter` classification | **Ready** — §2 |
| B — Execution readiness | Approve runbook + sequence `0092 → 0094 → 0093` | **Ready** — runbook |
| C — Backup | Named backup + recovery evidence | **Owner** — not created in WP06 |
| D — Hosted DDL | Authorise apply on staging | **Not authorised** |
| E — Application release | Authorise API + PWA deploy | **Not authorised** |
| F — Staging acceptance | Review post-apply evidence | **Pending D/E** |

---

## 2. WP01 — MB-WP05 conditional findings closed

### A. `enforce_grant_administration` vs repository (0094 trigger discrepancy)

**Finding:** Hosted trigger body **lacks** the early-return block for `inventory.read` / `workforce.read` under `bomi.model_a_starter_grants` (present in repo `0023`). **0094 does not replace the trigger.**

**Control flow (module grant INSERT as `bomi_app`):**

1. Optional **trigger shortcut** (repo only) — early `RETURN NEW`.
2. `onboarding_activation_grant_allowed` — requires `bomi.onboarding_activation` GUC (not set during post-onboarding starter grants).
3. **`grant_write_allowed`** — after **0094**, evaluates **`model_a_starter_self_grant_allowed` first** (primary path used by app).

**Disposable evidence:**

| Test | Result |
|------|--------|
| Tranche 3 Gate A (full Model A HTTP) | Pass (in `pnpm test:multi-business-tranche3`) |
| `multi-business-model-a-starter-grant-database.spec.ts` | **4/4** — owner starter `inventory.read` allowed; cross-actor denied (RLS/trigger); wrong scope denied |

**Security assessment:**

| Question | Answer |
|----------|--------|
| Missing shortcut low risk? | **Yes** for designed paths — shortcut is redundant with `grant_write_allowed` after 0094. |
| `grant_write_allowed` protects Model A starters? | **Yes** when initiate grant + GUC set (matches activation code). |
| Can trigger reject legitimate grants after 0092→0094→0093? | **No** — app uses `grant_write` path; Gate A + starter spec pass. |
| Exploit for unauthorised actors? | **No critical path** — without tenant `shared.initiate_business_activation` + matching GUC + self actor, inserts denied (RLS or `42501`). |
| `model_a_starter_self_grant_allowed` permission codes | **Not SQL-allowlisted** — any module grant code could pass if an actor held initiate + GUC; **app only inserts `inventory.read` and `workforce.read`** (`business-activation.ts`). Disposable test documents finance.read SQL pass as **defense-in-depth gap**. |

**Decision (Gate A):** **Accepted limitation** for staging release — proceed with **0092 → 0094 → 0093** without trigger forward migration. **Optional post-release hardening:** forward migration adding `inventory.read` / `workforce.read` check inside `model_a_starter_self_grant_allowed` (or restore trigger block only) — not blocking staging.

### B. Verification scripts

| Script | Pre-apply (staging 31 Dec) | Post-apply expect | Distinguishes missing vs wrong |
|--------|----------------------------|-------------------|--------------------------------|
| `db:verify-multi-business-0092` | exit **1**, `missing_permissions`, `missing_functions` | exit **0**, both permission codes + 2 functions | **Yes** — lists missing codes/names |
| `db:verify-multi-business-0094` | exit **1**, `onboarding_initiate_path: false`, no starter fn | exit **0**, all three flags true | **Yes** — boolean flags per concern |
| `db:verify-multi-business-0093` | exit **1**, `missing_functions`, no table | exit **0**, RLS+FORCE + 5 functions | **Yes** — `missing_functions` array |

Apply scripts: exit **2** without `HOSTED_EXECUTION_APPROVED`; exit **1** on verify fail after apply.

### C. PWA boundary

**In scope for staging smoke (Gate E/F):**

| Scenario | Covered by |
|----------|------------|
| Operator login (staging) | Manual / existing hosted specs pattern |
| Business switcher visible (2+ contexts) | `multi-business-pwa.spec.ts` (local mock BFF) — **repeat on staging** |
| Operating cookie + `x-operating-business-id` on inventory SSR | Same spec pattern |
| Mobile switcher layout | Same |

**Deferred to Tranche 3.3 (not claimed complete):**

- Single-business-only user cannot switch away
- Direct URL to another business’s records denied
- Refresh / reopen preserves valid context only
- Revoked / invalid operating context handling
- Cross-tenant owner visibility rules
- Full programme desktop/mobile matrix

**Rule:** Staging acceptance uses **API 40/40** + **targeted PWA smoke** — not full 3.3 matrix.

---

## 3. WP02 — Migration execution package

See **[runbook](../operations/BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md)**.

Sequence: **`0092 → 0094 → 0093`** (validated in MB-WP05; unchanged).

---

## 4. WP03 — Application release manifest

| Field | Value |
|-------|--------|
| **Named candidate** | `c52a92e13623e2e6e486b449404698e42fe4c297` |
| **Workspace HEAD** | Same SHA; **dirty tree** with MB implementation not in that commit alone |
| **API path** | `apps/server` (NestJS on Render staging per ops inventory) |
| **PWA path** | `apps/web` (Vercel staging per ops inventory) |
| **Schema coupling** | API **requires** post-0093 functions; pre-migration deploy → **5xx** on `/api/v1/auth/operating-contexts` etc. |
| **Deploy order** | Migrations verify **all pass** → API → PWA |
| **Build** | Render: API build from monorepo; Vercel: `apps/web` root per existing project settings |
| **Health** | `GET /health`, `GET /health/dependencies` (if probe enabled) |
| **Env** | No changes authorised in WP06 — `DATABASE_URL_APP`, `SUPABASE_JWT_*`, `BOMI_API_URL` unchanged |
| **Rollback** | Revert Render/Vercel to prior deployment IDs; schema rollback = backup restore |

**Owner action before Gate E:** Freeze **one deploy SHA** containing MB SQL + server + web + scripts.

---

## 5. WP04 — Hosted staging acceptance (plan; execute after Gate D)

### Schema

- [ ] `db:verify-multi-business-0092/0094/0093` pass
- [ ] `hosted-migration-ledger-review.mjs` post-state
- [ ] Forms `0087`–`0091` verify pass

### Model A activation (API)

- [ ] Gate A disposable suite on staging DB (**40/40**)
- [ ] Manual: owner initiate → confirm → active + starter grants visible

### Operating context

- [ ] Tranche 2/3.2 scenarios on staging API
- [ ] Cross-business / cross-tenant denial cases

### Regression

- [ ] Forms/procurement smoke (existing pilot flows)
- [ ] Single-business tenant without operating header still usable

Report **schema**, **API**, **PWA** counts separately.

---

## 6. WP05 — Deployment smoke (after Gate E; not run)

1. Deploy API to staging Render — record deploy ID.
2. `curl` health endpoints.
3. Deploy PWA to staging Vercel — record deployment URL/ID.
4. Operator login → switch business → open inventory (header check in DevTools).
5. Desktop + mobile viewport screenshots.
6. Capture timestamps in evidence folder.

---

## 7. WP06 — What has / has not been executed

| Action | Executed? |
|--------|-----------|
| Hosted migration 0092/0094/0093 | **No** |
| Backup create/restore | **No** |
| Render/Vercel deploy | **No** |
| Env/credential changes | **No** |
| Read-only hosted probes (prior ledger) | **Yes** (31 Dec) |
| Disposable `pnpm test:multi-business-tranche3` | **Yes** — **40/40** |
| Runbook + verify script hardening | **Yes** |
| Starter-grant security tests | **Yes** |

---

## 8. Evidence paths

| Artefact | Path |
|----------|------|
| MB-WP05 readiness | `docs/implementation/BOMI-MULTI-BUSINESS-MB-WP05-RELEASE-READINESS-001.md` |
| Ledger review | `docs/implementation/BOMI-MULTI-BUSINESS-HOSTED-MIGRATION-LEDGER-REVIEW-001.md` |
| Migration runbook | `docs/operations/BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md` |
| Starter grant tests | `apps/server/test/multi-business-model-a-starter-grant-database.spec.ts` |
| PWA smoke (local) | `apps/web/tests/multi-business-pwa.spec.ts` |

---

## 9. Final authority boundary

MB-WP06 delivers the **execution package** and **closes CONDITIONAL GO findings** for owner review. **Gates D, E, and F** require **separate explicit owner authorisation** before any hosted migration or staging deployment.