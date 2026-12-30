# MB-WP06A — Owner decision package (release candidate freeze)

**Date:** 31 December 2026  
**Instruction boundary:** Preparation only — **no commit, push, hosted DDL, backup, or deploy**

---

## 1. Owner gate status (recorded)

| Gate | Owner decision (31 Dec 2026) | Package status |
|------|------------------------------|----------------|
| **A** | **ACCEPT** — 0094 trigger limitation + starter-grant classification; **preserve residual SQL hardening risk** in release record | Recorded §5 |
| **B** | **APPROVE** — runbook + order **`0092 → 0094 → 0093`** | [Runbook](../operations/BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md) |
| **C** | **NOT YET APPROVED** | Requirement §4 — **evidence slot empty** |
| **D** | **NOT AUTHORISED** | §8.1 ready for signature |
| **E** | **NOT AUTHORISED** | §8.2 ready for signature |
| **F** | **PENDING** | After D + E + acceptance run |

---

## 2. Release candidate freeze

### 2.1 Base commit vs intended candidate

| Item | Value |
|------|--------|
| **Named baseline (owner)** | `c52a92e13623e2e6e486b449404698e42fe4c297` |
| **Current `HEAD`** | `c52a92e` (same commit; **working tree dirty**) |
| **Commits on `main` not pushed** | `e87038f` (procurement RLS) — **below** `c52a92e` on line; branch **ahead 2** of `origin/main` |

**Frozen release SHA:** **NOT YET ASSIGNED** — owner has not authorised commit/push.  
**Proposed immutable tag (after commit):** `mb-staging-rc-20261231` (suggestion only).

**API SHA = PWA SHA** — monorepo single commit for both surfaces.

### 2.2 Verification (31 Dec 2026, local)

| Suite | Command | Result |
|-------|---------|--------|
| Disposable DB + API | `pnpm test:multi-business-tranche3` | **40/40 pass** |
| Browser PWA (local mock BFF) | `PLAYWRIGHT_CHROME=chrome pnpm --dir apps/web exec playwright test -c playwright.multi-business.config.ts` | **2/2 pass** |

No unrelated test suite was required for MB freeze; forms/procurement regressions remain post-migration on staging (WP04).

### 2.3 Working tree inspection summary

| Category | Count / note |
|----------|----------------|
| Modified tracked files | **35** (~+966 / −264 lines) |
| New untracked (MB-related) | **~45** paths |
| **Must NOT ship** | `DSams Oven & Table/` (untracked), `zList` (untracked) |
| **Exclude from RC commit** | `docs/implementation/*.log` (verification run logs, non-authoritative) |

### 2.4 Intended release manifest (stage only these paths)

**Migrations & disposable schema**

- `database/migrations/0092_multi_business_operating_context.sql`
- `database/migrations/0093_multi_business_scope_and_provisioning.sql`
- `database/migrations/0094_model_a_activation_grant_reconciliation.sql`
- `database/migrations/0021_onboarding_activation_grants.sql` (disposable replay alignment — **not** re-apply on hosted)
- `database/migrations/0023_grant_provisioned_by_update_fix.sql` (disposable replay alignment)
- `scripts/database/core-api-http-disposable-schema.mjs`
- `scripts/database/forms-disposable-schema.mjs`
- `scripts/database/apply-multi-business-0092-operating-context.mjs`
- `scripts/database/apply-multi-business-0093-scope-provisioning.mjs`
- `scripts/database/apply-multi-business-0094-grant-reconciliation.mjs`
- `scripts/database/hosted-migration-ledger-review.mjs`
- `scripts/database/run-multi-business-tranche2-http.mjs`
- `scripts/database/run-multi-business-tranche3-http.mjs`

**Server (API)**

- `apps/server/src/api/business-activation.controller.ts` (new)
- `apps/server/src/api/auth.controller.ts`
- `apps/server/src/api/evidence.controller.ts`
- `apps/server/src/api/operational-list-query.ts`
- `apps/server/src/api/operational-read.controller.ts`
- `apps/server/src/api/reporting-operational.controller.ts`
- `apps/server/src/api/workforce.controller.ts`
- `apps/server/src/bootstrap/app.module.ts`
- `apps/server/src/bootstrap/outbox-worker.bootstrap.ts`
- `apps/server/src/infrastructure/database/authorised-request-runner.ts`
- `apps/server/src/infrastructure/database/authorised-session.ts`
- `apps/server/src/infrastructure/workers/outbox-job-worker.ts`
- `apps/server/src/infrastructure/workers/worker-operating-context.ts` (new)
- `apps/server/src/modules/organisation/application/business-activation.ts` (new)
- `apps/server/src/modules/organisation/application/operating-*.ts` (new)
- `apps/server/src/modules/evidence/application/evidence-access.ts`
- `apps/server/src/modules/forms/application/forms.ts`
- `apps/server/src/modules/inventory/application/operational-insights.ts`
- `apps/server/src/modules/onboarding/application/onboarding-activation.ts`
- `apps/server/src/modules/organisation/application/apply-role-template.ts`
- `apps/server/src/modules/organisation/application/require-permission.ts`
- `apps/server/src/modules/organisation/application/role-templates.ts`
- `apps/server/src/modules/procurement/application/list-purchase-order-documents.ts`
- `apps/server/test/multi-business-*.spec.ts` (all 6 specs)

**Web (PWA)**

- `apps/web/src/components/app-frame/BusinessContextSwitcher.tsx` (new)
- `apps/web/src/app/(app)/businesses/add/page.tsx` (new)
- `apps/web/src/app/api/session/operating-context/route.ts` (new)
- `apps/web/src/app/(app)/layout.tsx`, `page.tsx`
- `apps/web/src/components/app-frame/AppFrame*.tsx`
- `apps/web/src/lib/api.server.ts`, `app-session.server.ts`, `session*.ts`, `nav-access.ts`
- `apps/web/tests/multi-business-pwa.spec.ts`
- `apps/web/playwright.multi-business.config.ts`

**Contracts & tooling**

- `packages/contracts/src/index.ts` (if MB DTO/header types only — review at commit)
- `package.json` (MB scripts: `test:multi-business-*`, `db:*multi-business*`)

**Documentation (MB programme)**

- `docs/architecture/BOMI-MULTI-BUSINESS-ENABLEMENT-ADR-001.md`
- `docs/implementation/BOMI-MULTI-BUSINESS-*` (reports, matrix, ledger, MB-WP05/06, notification scope, register pending)
- `docs/operations/BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md`

**Explicit exclusions from RC commit**

- `DSams Oven & Table/**`
- `zList/**`
- `docs/implementation/BOMI-FORMS-*-*.log`
- `docs/implementation/BOMI-SLICE4-*.log`

### 2.5 Unrelated-change assessment

| Area | In diff? | MB-related? |
|------|----------|-------------|
| Storefront policy UX | In **base** `c52a92e` only | Unrelated to MB; **already on branch** — owner should confirm joint staging deploy acceptable |
| Procurement supplier RLS (`e87038f`) | On branch history | Unrelated to MB; already deployed on hosted forms path |
| MB operating context / activation | Working tree | **In scope** |

**Architectural constraint:** Release commit should **not** modify `DSams Oven & Table/` or `zList/`. Tranche 3.2 accepted code paths are preserved; changes are additive MB enforcement + staging artefacts.

### 2.6 Reproducible commit (pending owner authorisation)

When authorised, operator should:

```bash
# From repo root — EXAMPLE ONLY; not executed in MB-WP06A
git add <paths from §2.4 only>
git status   # confirm no DSams / zList / *.log
git commit -m "$(cat <<'EOF'
Multi-Business staging release candidate: migrations 0092–0094, operating context, activation, evidence, tests and runbooks.

EOF
)"
# Optional: git tag -a mb-staging-rc-20261231 -m "MB staging RC"
```

Record resulting **`git rev-parse HEAD`** as **API SHA = PWA SHA**.

---

## 3. Residual SQL hardening risk (Gate A record)

| Risk | Classification | Mitigation |
|------|----------------|------------|
| `model_a_starter_self_grant_allowed` not permission-code-bound | **Residual — accepted for staging** | App inserts only `inventory.read` / `workforce.read`; disposable spec documents SQL behaviour |
| Hosted `enforce_grant_administration` lacks repo starter shortcut | **Accepted limitation** | `grant_write_allowed` path after 0094; tests 40/40 |
| Optional future forward migration | **Tracked** | Catalogue allowlist in SQL or trigger parity — post-staging hardening |

---

## 4. Gate C — Backup requirement (operator evidence)

**Not created in MB-WP06A.** Owner/ops must complete before Gate D.

| Field | Required value |
|-------|----------------|
| **Project** | BOMI staging Supabase (existing staging project — ref from ops credential register) |
| **Database target** | Primary staging Postgres (`DATABASE_ADMIN_URL` database name: `postgres`) |
| **Backup identifier** | e.g. `bomi-staging-pre-mb-0092-0094-0093-<UTC-timestamp>.dump` |
| **Storage path** | e.g. `.local/backups/<filename>` or Supabase snapshot ID |
| **Timestamp (UTC)** | _Operator to fill_ |
| **Recovery point** | Logical snapshot immediately **before** first `0092` apply |
| **SHA-256** | _Operator to fill_ |
| **Restore verified** | Yes/No + method (clone branch / disposable restore) |
| **Responsible operator** | Name + date |

**Evidence attachment:** Paste verify output path or ticket ID in Gate C approval line below.

**Gate C approval (owner):** ☐ Approved on _________ evidence: _______________

---

## 5. Migration execution (Gates A + B approved)

**Order:** `0092 → 0094 → 0093`  
**Runbook:** [BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md](../operations/BOMI-MULTI-BUSINESS-STAGING-MIGRATION-RUNBOOK-001.md)

**SQL files (exact):**

1. `database/migrations/0092_multi_business_operating_context.sql`
2. `database/migrations/0094_model_a_activation_grant_reconciliation.sql`
3. `database/migrations/0093_multi_business_scope_and_provisioning.sql`

**Commands (require `HOSTED_EXECUTION_APPROVED=1` + Gate D):**

```bash
MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092   # pre: fail
HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0092
MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092   # post: pass

HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0094
MULTI_BUSINESS_0094_VERIFY_ONLY=1 pnpm db:verify-multi-business-0094

HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0093
MULTI_BUSINESS_0093_VERIFY_ONLY=1 pnpm db:verify-multi-business-0093

node scripts/database/hosted-migration-ledger-review.mjs
pnpm test:multi-business-tranche3    # staging DATABASE_URL_* 
```

**Stop conditions:** Any verify fail; unexpected pre-apply pass; missing Gate C backup.

---

## 6. Application deployment manifest (Gate E — after schema)

| Surface | Build root | Staging host (ops) | Candidate SHA |
|---------|------------|-------------------|---------------|
| **API** | `apps/server` | Render staging API | **TBD** — §2.6 commit |
| **PWA** | `apps/web` | Vercel staging | **Same SHA** |

**Preconditions:** All migration verifies pass; Gate D complete.

**Build / deploy (not executed):** Existing Render + Vercel project settings; `pnpm`/`npm` build per service README.

**Health:** `GET /health`, `GET /health/dependencies` (if enabled).

**Rollback:** Revert Render/Vercel to prior deployment ID; DB rollback = Gate C restore only.

---

## 7. Rollback and containment

| Phase | Containment |
|-------|-------------|
| Mid-migration fail | Stop; no Gate E; restore from Gate C backup |
| Migration OK, API tests fail | Hold PWA; revert API deploy if already done; schema restore per owner |
| Deploy OK, smoke fail | Revert API+PWA; schema unchanged or restore |

---

## 8. Authorisation statements (owner signature)

### 8.1 Gate D — Hosted DDL

> I authorise application of migrations **0092**, **0094**, and **0093** to the **BOMI staging** database only, in order **0092 → 0094 → 0093**, using the approved runbook, with **Gate C backup evidence** on file, during window: _______________.

**Signed:** _______________ **Date:** _______________

### 8.2 Gate E — Application release

> I authorise deployment of API and PWA at release candidate SHA _______________ to **staging** Render and Vercel only, **after** all migration verification scripts pass, during window: _______________.

**Signed:** _______________ **Date:** _______________

---

## 9. What MB-WP06A executed vs not

| Action | Done? |
|--------|-------|
| Working tree / manifest inspection | **Yes** |
| Verification 40/40 + PWA 2/2 | **Yes** |
| Git commit / tag / push | **No** |
| Backup create/restore | **No** |
| Hosted migration | **No** |
| Staging deploy | **No** |

---

## 10. Next step for owner

1. Authorise **release commit** (§2.6) and record **frozen SHA**.
2. Complete **Gate C** with operator backup evidence.
3. Sign **Gate D**, execute runbook, archive fingerprints.
4. Sign **Gate E**, deploy, run staging acceptance (MB-WP06 §WP04–WP05).
5. **Gate F** review.