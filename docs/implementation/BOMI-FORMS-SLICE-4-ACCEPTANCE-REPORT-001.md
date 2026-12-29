# BOMI Forms Slice 4 — final acceptance report

**Date:** 2026-12-29  
**Commits (preserved stack):** `bf23591`, `5163d6d`, `13fe1b7`, `4e60608` (acceptance recovery)  
**Command:** `pnpm test:forms-slice4-verification`  
**Machine evidence:** `docs/implementation/BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS.json`  
**Recommendation:** **Accepted** for Slice 4 canonical posting, procurement presentation, and integrated verification gates on a clean disposable database. **Not deployed** — no push, no hosted migration apply.

---

## 1. Environment and disk (WP1)

| Finding | Detail |
|---------|--------|
| Host `/System/Volumes/Data` | ~55 GiB free after recovery (~75% used); sufficient once Docker VM had headroom |
| Root cause of prior failure | Docker Desktop **VM volume** exhaustion (`No space left on device` during Postgres checkpoint), not host root full |
| Targeted cleanup performed | `docker volume prune -f` on **unused** volumes only (~18.67 GB); **did not** run `docker system prune --volumes` or delete `bomi` / attached project volumes |
| Preserved | Active volumes (e.g. `bomi-pg-63838` ~126 MB), existing `127.0.0.1:54329` / database `bomi` left intact |

---

## 2. Partial 0085 on local `bomi` (WP2) — not verification target

| State | Detail |
|-------|--------|
| Applied (inconsistent) | `form_instances` posting columns; status CHECK extended for posting states (pre-`posting_in_progress` attempt) |
| Missing / failed | `form_posting_attempts`, `procurement_purchase_orders`, `procurement_purchase_order_lines`; RLS/grants after `g.revoked_at` policy error |
| Action taken | **No** blind re-apply on `bomi`; **no** drop/recreate |
| Acceptance DB | Disposable `bomi_forms_slice4` (Docker port **54348** or fallback server `CREATE DATABASE` only) with full migration list from `forms-disposable-schema.mjs` |

---

## 3. Verification execution summary (WP4)

| Gate | Executed | Passed | Mocked only |
|------|----------|--------|-------------|
| Disposable SQL (`forms-canonical-posting-disposable-test.mjs`) | Yes | Yes | No |
| HTTP integration (`forms-canonical-posting-http-database.spec.ts`, 6 tests) | Yes | Yes | No |
| Regression Jest (3 suites, 21 tests) | Yes | Yes | No |
| Playwright integrated (`forms-slice4-integrated.spec.ts`, desktop/tablet/mobile) | Yes | Yes | No |
| Playwright mock (`forms-slice4-procurement-po.spec.ts`) | — | — | **Yes (excluded)** |

**Latest run:** `slice4_verification_ok` — finished `2026-12-29T21:16:04.071Z`, duration ~272s.

---

## 4. Integrated HTTP coverage (real server + JWT)

Executed on disposable Postgres with seed grants (`session_replication_role = replica` for test grant bootstrap):

- Multi-line PO create → save → submit → approve without `procurement.order` → `posting_failed` with no PO rows → grant `procurement.request` + `procurement.order` → retry `post-canonical` → posted → single header/lines → procurement documents + document links → GRN → posted once → duplicate `post-canonical` idempotency (200/409).
- Self-approval denied; cross-tenant read returns **404** `form_not_found` (tenant B header).
- Bad `itemId` rollback (zero PO rows).
- Revision conflict + concurrent duplicate posting (one 200, one 409).
- Supplier invoice approve + idempotent `post-canonical` when already posted.
- **`GET /api/v1/auth/session`** regression (workforce profile optional).

---

## 5. Playwright integrated UI (real Next + API)

- Session via `POST /api/session` (operator JWT + tenant UUID).
- Screenshots (9) under `docs/implementation/frontend-screenshots/forms-slice4/`:
  - `po-workbench-{desktop,tablet,mobile}.png`
  - `procurement-documents-{desktop,tablet,mobile}.png`
  - `form-detail-{desktop,tablet,mobile}.png`
- Chrome channel on macOS 13 (bundled Chromium unsupported); tablet/mobile use Chrome with viewport emulation.

---

## 6. Implementation fixes in recovery tranche (WP5)

| Area | Change |
|------|--------|
| `0085` RLS | `procurement_permission_grants.status = 'active'` (not `revoked_at`) |
| Posting idempotency | `FORMS_POSTING_STALE_SECONDS=0` treats in-progress as stale; safer race when header update wins zero rows; `retryCanonicalPosting` allows `posted` / `posting_in_progress` |
| Forms | `getForm` missing row → 404 `form_not_found` |
| Auth session | Workforce profile lookup wrapped so session survives without workforce RLS row |
| HTTP / disposable tests | Grant admin bypass; `procurement.request` for requisition trigger; disposable procurement grants |
| Web | `GoodsReceivedNoteFields.tsx` import fix; Playwright locators + session bootstrap |
| Harness | Build `@bomi/validation`, health wait, JWT env on API process, Chrome projects |

---

## 7. Regression and safety boundaries

- **Hosted Supabase / deploy / push:** not performed.  
- **`DSams Oven & Table/`**, **`zList/`:** not modified.  
- **Local `bomi` on 54329:** remains partially migrated; repair is out of scope for this acceptance run.

---

## 8. Final recommendation

Slice 4 meets the mandated integrated gates: disposable migrations, HTTP posting with permissions and concurrency, regression Jest, and non-mocked Playwright across desktop, tablet, and mobile with captured evidence. **Accept Slice 4 locally.** Schedule hosted `0085`/`0086` only after separate operational approval and capacity checks on `bomi` repair or fresh environment.