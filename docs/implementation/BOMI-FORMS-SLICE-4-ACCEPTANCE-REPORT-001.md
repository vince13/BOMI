# BOMI Forms Slice 4 — final acceptance report

**Date:** 2026-12-29  
**Commits reviewed:** `bf23591` (foundation + 0085), `5163d6d` (entity UX + 0086), plus verification tranche (local, unpushed)  
**Recommendation:** **Not accepted** — integrated verification could not execute on this host due to **disk exhaustion** (`No space left on device` for Docker Postgres and local `CREATE DATABASE`). Harness and HTTP/E2E specs are in-tree; re-run when disk is available.

---

## 1. Commits and changed-file inventory (verification tranche)

| Area | Files (representative) |
|------|-------------------------|
| Disposable infra | `scripts/database/disposable-postgres.mjs`, `scripts/database/run-forms-canonical-posting-verification.mjs`, `scripts/database/forms-canonical-posting-disposable-test.mjs` |
| HTTP integration | `apps/server/test/forms-canonical-posting-http-database.spec.ts` |
| Posting recovery | `apps/server/src/modules/forms/application/canonical-posting/idempotency.ts`, `post-canonical-form.ts` |
| Playwright (integrated) | `apps/web/playwright.forms-slice4.config.ts`, `apps/web/tests/forms-slice4-integrated.spec.ts` |
| Playwright (mock — not acceptance) | `apps/web/tests/forms-slice4-procurement-po.spec.ts` |
| Package scripts | `pnpm test:forms-slice4-verification`, `pnpm test:forms-canonical-posting` |

Full inventory: `git log bf23591..HEAD --stat`.

---

## 2. Migration sequence

1. `0085_forms_canonical_posting_procurement_po.sql` — posting lifecycle, multi-line PO tables, `form_posting_attempts`, document link types.  
2. `0086_forms_posting_in_progress.sql` — `posting_in_progress` status + trigger transitions.

**Local apply on this host:** **Failed** — Postgres returned `53100` / `No space left on device` while applying 0085 to existing `bomi` on `127.0.0.1:54329`. **Hosted Supabase:** not applied (per mandate).

---

## 3. Disposable database execution

| Suite | Executed | Result |
|-------|----------|--------|
| `pnpm test:forms-canonical-posting` | Attempted | **Not run** (Docker init failed: no disk) |
| `pnpm test:forms-slice4-verification` | Attempted | **Not run** (fallback `CREATE DATABASE` failed: no disk) |
| SQL savepoint / uniqueness checks in disposable script | — | Blocked |

**Evidence:** Docker log `initdb: could not create directory ... No space left on device`; local `CREATE DATABASE bomi_forms_slice4` → `could not create directory "base/39375": No space left on device`.

---

## 4. Full end-to-end workflow (WP1)

| Step | Mocked UI (`forms-slice4-procurement-po.spec.ts`) | Integrated HTTP (`forms-canonical-posting-http-database.spec.ts`) | Integrated Playwright (`forms-slice4-integrated.spec.ts`) |
|------|---------------------------------------------------|---------------------------------------------------------------------|-------------------------------------------------------------|
| Multi-line PO + save/reload | Partial (mock API) | Spec written | Spec written (needs API + Next) |
| Submit / separate approver | No | Spec written | Partial screenshots only |
| Posting + procurement | No | Spec written | Partial |
| GRN + stock once | No | Spec written | No |
| Failure + retry | No | Spec written | No |

**Executed integrated E2E on this host:** **No.**

---

## 5. HTTP permission and tenant isolation (WP2)

Spec covers: approve without `procurement.order` → `posting_failed`; retry after grant; no-self-approval; cross-tenant read; revision conflict; concurrent `post-canonical`; bad `itemId` rollback; supplier invoice idempotent retry.

**Executed:** **No** (no disposable DB).

---

## 6. Concurrency and rollback (WP3)

**Design (code review):**

- `SELECT … FOR UPDATE` on `form_instances` before posting gate.
- `recoverStalePostingState()` + `FORMS_POSTING_STALE_SECONDS` (tests use `0`).
- `SAVEPOINT canonical_posting` around `dispatchPosting`.
- Unique `form_posting_attempts` + `ON CONFLICT` handling.

**Proven by automated run:** **No.**

---

## 7. GRN and invoice idempotency

Covered in HTTP spec (GRN duplicate `post-canonical`; invoice count stable on retry). **Not executed.**

---

## 8. Regression (WP5)

| Suite | Executed | Result |
|-------|----------|--------|
| `form-submit-readiness.spec.ts` | Yes | Pass |
| `forms-canonical-posting.spec.ts` | Yes | Pass |
| `form-workbench-sync.spec.ts` | Yes | Pass |
| `inv-ops-01-operational-read-openapi.spec.ts` | Yes | Pass |
| Full Playwright procurement/forms suites | No | Not run (disk / time) |

---

## 9. Screenshots

Directory prepared: `docs/implementation/frontend-screenshots/forms-slice4/`.  
**Captured on this host:** **None** (integrated Playwright did not run).

---

## 10. Outstanding defects and limitations

1. **Environment:** Disk full prevents Docker and local DB provisioning — blocks acceptance.  
2. **GRN:** Form line quantities remain audit-only; posting receives full fulfilment lines.  
3. **Payment voucher / petty cash:** Still `form_posting_not_supported`.  
4. **`bomi` DB on 54329:** Partial failed 0085 apply may need manual cleanup after disk recovery.

---

## 11. Deployment and rollback runbook

1. Free disk / restore disposable Postgres capability.  
2. On target Postgres: apply `0085` then `0086` (never applied on hosted per mandate).  
3. Deploy server + web together.  
4. Run `pnpm test:forms-slice4-verification` (or CI equivalent with Postgres service).  
5. Rollback: revert app; DB objects from 0085/0086 may remain (non-destructive to legacy rows).

---

## 12. Final recommendation

**Not accepted** for Slice 4 release until:

1. `pnpm test:forms-slice4-verification` completes with **disposableSql**, **httpIntegration**, **regressionJest**, and **playwrightIntegrated** all `executed: true` and passing.  
2. Multi-line PO → approve → post once → procurement document → form link → controlled failure → retry is demonstrated on integrated HTTP or Playwright (not mocks).  
3. Screenshots captured for desktop, tablet, and mobile.

**Conditionally acceptable path:** Run the same verification script on CI or another host with ≥2 GB free disk and working Postgres; attach `BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS.json` and screenshot folder as evidence.

---

## How to re-run verification (after disk recovery)

```bash
# Optional: custom admin URL if not using Docker
export FORMS_SLICE4_FALLBACK_PG_ADMIN='postgresql://postgres:postgres@127.0.0.1:54329/postgres'
pnpm test:forms-slice4-verification
```

Results JSON: `docs/implementation/BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS.json`.