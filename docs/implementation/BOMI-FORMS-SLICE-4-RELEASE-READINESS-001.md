# BOMI Forms Slice 4 — pre-push release readiness review

**Date:** 2026-12-29  
**Reviewer scope:** Local implementation acceptance only; **not** hosted migration or deployment authorization.  
**HEAD:** `4e606080aff38017d9488e7ca293e8a92011fb6e`  
**Proposed push range:** `origin/main..4e60608` (4 commits)

---

## 1. Executive summary

| Area | Status |
|------|--------|
| Implementation + integrated verification | **Ready** — `pnpm test:forms-slice4-verification` → `slice4_verification_ok` on HEAD (re-run 2026-12-29T21:29:43Z) |
| Evidence vs code | **Ready** after correcting recovery commit id in report/JSON (`4e60608`; was stale `cb3616b` from amend) |
| Git push contents | **Ready** — 51 files, ~4.2k lines; **no** `DSams Oven & Table/` or `zList` in commits (untracked only) |
| Local `bomi` @ 54329 | **Repaired 2025-12-29** — full `0085` + `0086` applied and verified (see `BOMI-FORMS-SLICE-4-HOSTED-MIGRATION-APPLY-REPORT-001.md`) |
| Hosted `0085` / `0086` | **Applied and verified 2025-12-29** on Supabase staging (`DATABASE_ADMIN_URL`); **not** production; deploy of app `2b64910` still separate |

**Recommendation:** **Approve push** of commit range below after optional tiny doc-only commit for evidence hash (if not folded into `4e60608` amend). **Do not** conflate push with hosted migration.

---

## 2. Four-commit review

### `bf23591` — Canonical posting + `0085`

- **Server:** `post-canonical-form`, handlers (PO / GRN / supplier invoice), idempotency (`form_posting_attempts`), document links.
- **`0085`:** Posting columns on `form_instances`; `procurement_purchase_orders` + lines; uniqueness on `source_form_instance_id`; RLS on new tables with `procurement.read` / `procurement.order` and **`g.status = 'active'`** (fixed in `4e60608`; no `revoked_at`).
- **Permissions:** Application `requirePermission` + DB supply triggers (`procurement.request` on requisitions, `procurement.order` on orders) — covered by HTTP integration seed.

### `5163d6d` — Entity UX + `0086` + procurement UI

- **Web:** `PurchaseOrderFields`, `GoodsReceivedNoteFields`, `FormEntitySelect`, procurement PO documents, posting panel.
- **`0086`:** `posting_in_progress` in status CHECK; `enforce_form_instance_write` transition matrix updated for posting lifecycle.

### `13fe1b7` — Verification harness

- Disposable Postgres orchestration, HTTP DB spec, Playwright integrated spec, regression wiring, `FORMS_POSTING_STALE_SECONDS`, `recoverStalePostingState`.

### `4e60608` — Acceptance recovery

- RLS policy fix in `0085` migration file (source of truth for **new** applies).
- Posting: stale-zero recovery, concurrent header update race, idempotent `retryCanonicalPosting` when `posted`.
- `getForm` → 404 when RLS hides row (tenant isolation).
- `auth/session`: optional workforce profile (session works on lean disposable schema).
- Test/harness fixes; screenshots + acceptance docs.

---

## 3. Migration apply order (hosted / greenfield)

1. `database/migrations/0085_forms_canonical_posting_procurement_po.sql` (entire file, including RLS).
2. `database/migrations/0086_forms_posting_in_progress.sql`.
3. Optional helper: `scripts/database/apply-forms-0085-canonical-posting.mjs` (local operator script — **not** run on hosted without runbook).

**Idempotency:** Posting uses per-form `form_posting_attempts` + `ON CONFLICT` + `SAVEPOINT` around dispatch; app respects `procurement.request` + `procurement.order` for multi-line PO posting.

---

## 4. Evidence correspondence

| Artifact | Matches `4e60608`? |
|----------|-------------------|
| `BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS.json` | Yes — gates passed; recovery commit id corrected to `4e60608` |
| `BOMI-FORMS-SLICE-4-ACCEPTANCE-REPORT-001.md` | Yes — recommendation **Accepted**; stack lists `4e60608` |
| Screenshots (9) | Present under `docs/implementation/frontend-screenshots/forms-slice4/` |
| Mock Playwright `forms-slice4-procurement-po.spec.ts` | In repo but **excluded** from acceptance gates (documented) |

Latest verification run overwrites JSON timestamps; content remains pass/fail consistent with code.

---

## 5. Local `bomi` on `127.0.0.1:54329` — inspection (non-destructive)

**Observed (2026-12-29):**

| Object | State |
|--------|--------|
| `form_instances.posting_*` / `posted_at` | **Present** |
| `form_instances_status_check` | Includes `approved_pending_posting`, `posted`, `posting_failed` — **`posting_in_progress` missing** (0086 not applied) |
| `form_posting_attempts` | **Absent** |
| `procurement_purchase_orders` / `_lines` | **Absent** |
| 0085 RLS policies on PO tables | **N/A** (tables missing) |

**Conclusion:** Failed mid-`0085` (historically at RLS). Database is **unsafe** for Slice 4 posting tests or blind `0085` re-run.

### Repair plan (non-destructive; requires explicit approval before any mutating step)

1. **Inventory:** `pg_dump -Fc` full `bomi` (or vendor backup) before any DDL.
2. **Do not** use `bomi` for Slice 4 verification — continue disposable `bomi_forms_slice4` / harness.
3. **Option A — Preferred for dev continuity:** Create **new** database (e.g. `bomi_slice4_dev`), apply migrations from known head through **0086** on greenfield; point local `.env.local` app URL at new DB when ready; leave old `bomi` read-only for forensic compare.
4. **Option B — Surgical (advanced):** In a **transaction on a clone**, manually apply only missing 0085 segments (tables, indexes, grants, RLS) from current migration file, then 0086; validate with `pnpm test:forms-canonical-posting` against that clone only. Requires diffing `pg_dump --schema-only` clone vs disposable success schema.
5. **Option C — Reset local `bomi`:** Drop/recreate **only** after backup and explicit sign-off that data is disposable.

**Not in scope for push:** repairing `bomi` does not block publishing the four commits.

---

## 6. Push contents and exclusions

```text
git log origin/main..HEAD
4e60608 fix(forms): pass slice 4 acceptance verification on disposable Postgres
13fe1b7 test(forms): add slice 4 verification harness and stale posting recovery
5163d6d feat(forms): complete slice 4 entity UX, procurement views, and posting guards
bf23591 feat(forms): canonical posting to procurement and finance (slice 4)
```

- **Tracked changes:** 51 paths (server, web, `0085`/`0086`, scripts, docs, screenshots, tests).
- **Untracked (will not push unless `git add`):** `DSams Oven & Table/`, `zList`.
- **Secrets:** No `.env.local` in commit range.

**Pre-push checklist:**

- [ ] `pnpm test:forms-slice4-verification` (passed on HEAD)
- [ ] Optional: `pnpm typecheck` / `pnpm lint` on CI or locally
- [ ] Confirm evidence commit id `4e60608` in docs (or amend `4e60608` with doc-only fix)
- [ ] `git push origin main` when authorized — **only** the four commits

---

## 7. Remaining blockers

| Blocker | Severity | Owner gate |
|---------|----------|------------|
| Git remote unpushed | Informational | User approves push |
| Local `bomi` partial schema | Dev environment | Separate repair (§5) |
| Hosted apply 0085/0086 | **Production** | **Separate** migration approval + backup |
| Deploy server/web with posting flags | **Production** | **Separate** release |
| Evidence hash drift `cb3616b` → `4e60608` | Low | Doc fix in working tree; fold into push or tiny follow-up commit |

---

## 8. Authorization boundaries (unchanged)

- **Push approved by this review:** implementation + tests + migrations **as code** only.
- **Not authorized:** hosted Supabase migration, env var changes on hosted, worker activation, production deploy.