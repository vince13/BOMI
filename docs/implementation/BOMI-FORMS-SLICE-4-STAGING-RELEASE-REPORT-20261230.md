# Staging release report — Forms Slice 4 + vendor promotion (30 Dec 2026)

**Production:** unchanged. **Hosted DB:** staging Supabase `wadhuazwjgyvdcfceunu` only.

## 1. Release manifest

| Item | Value |
|------|--------|
| Previous `origin/main` | `261aa8894716710b366cc6846bf8026496131512` (`261aa88`) |
| Release commit | `f8d49f7b678c6ad8c75de8cc29e1de85b1a26c86` (`f8d49f7`) |
| Push | `main -> main` success |
| Render API | `https://bomi-gtxf.onrender.com` — auto-deploy `main`, commit **f8d49f7** confirmed |
| Vercel PWA | `https://bomi-murex.vercel.app` — Gate B PWA 3/3 pass |
| Supabase project | `wadhuazwjgyvdcfceunu` |
| Migrations (hosted) | `0087_expense_vendor_procurement_promotion.sql` applied **before** app push |

### Repository exclusions (confirmed)

- `DSams Oven & Table/` — untracked, **not staged**
- `zList` — untracked, **not staged**
- Local verification `*.log` artifacts — **not committed**

## 2. Files in release commit `f8d49f7` (61 files)

- Migration `database/migrations/0087_expense_vendor_procurement_promotion.sql`
- Apply/verify + gates: `apply-forms-0087-expense-vendor-promotion.mjs`, `gate-vendor-promotion-hosted-verification.mjs`, slice4 verification runners
- Server: promotion service, controller, forms vendor save, HTTP tests (canonical + vendor promotion)
- Web: `VendorProcurementPromotion`, `VendorControl`, Playwright vendor promotion suite + 18 screenshots
- Validation schemas, disposable schema, docs and verification JSON

## 3. Pre-release verification (accepted, not re-run)

- `slice4_verification_ok` (2026-12-30T11:32:14Z)
- Builds: `@bomi/validation`, `@bomi/server`, `@bomi/web` pass at release prep

## 4. Hosted migration 0087

| Step | Result |
|------|--------|
| Pre-verify | `forms_0087_verify_fail` (schema absent — expected) |
| Apply | `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-forms-0087` → **`forms_0087_applied`** |
| Post-verify | `pnpm db:verify-forms-0087` → **`forms_0087_verify_ok`** |
| Post-integrity | `scope_pair_violations: 0`, `broken_supplier_fkey_rows: 0`, `expense_vendors_with_link: 0` |
| Schema | 3 columns, FK, CHECK, unique index, guard function + trigger |

Reports: `BOMI-FORMS-0087-HOSTED-APPLY-REPORT-20261230.json`, `BOMI-FORMS-0087-HOSTED-VERIFY-POST-20261230.json`.

**Recovery:** Additive DDL; no link rows pre-apply. Prior hosted applies used named `pg_dump` backups (see daily-expense doc). Supabase PITR depends on plan — not assumed here.

## 5. Post-deployment acceptance (staging)

### A. Vendor promotion (HTTP/DB on hosted)

`HOSTED_EXECUTION_APPROVED=1 pnpm test:gate-vendor-promotion-hosted` → **`gate_vendor_promotion_hosted_ok`** (10/10 Jest on hosted Postgres + Render API context).

Covers: promote, idempotency, permissions, tenant scope, name conflict, body forgery 400, link preserve on save, SQL guard 42501, **concurrent dual POST**, one-way boundary.

### B. Permissions / security

Covered by hosted vendor promotion spec (above) + strict vendor DTO + DB trigger (0087).

### C. Forms Slice 4 (hosted)

`HOSTED_EXECUTION_APPROVED=1 pnpm test:gate-b-hosted` → **`gate_b_hosted_ok`** (canonical posting 6/6 on hosted DB, deploy commit f8d49f7, procurement list APIs 200).

### D. Browser (staging PWA)

`pnpm test:gate-b-hosted-pwa` → **3/3** (procurement documents/lines, PO supplier picker, forms navigation).

Vendor promotion UI: **18 PNGs** (desktop/tablet/mobile) from local integrated gate in commit; post-deploy hosted vendor **API** verified above.

Logs: `BOMI-GATE-B-HOSTED-POST-RELEASE-20261230.log`, `BOMI-GATE-VENDOR-PROMOTION-HOSTED-POST-RELEASE-20261230.log`, `BOMI-GATE-B-HOSTED-PWA-POST-RELEASE-20261230.log`.

## 6. Formal release decision

**STAGING ACCEPTED** (owner assessment, 30 Dec 2026)  
**PRODUCTION NOT AUTHORISED**

Release mandate complete — do not reopen implementation or rerun the full integrated suite for ceremony.

### Accepted staging baseline (frozen)

| Pin | Value |
|-----|--------|
| Application | `f8d49f7` |
| Post-deploy evidence | `70d37b1` |
| Hosted staging schema | `0087` applied and `forms_0087_verify_ok` |
| Production | unchanged — separate approval required |

### Release gate summary

| Gate | Result | Status |
|------|--------|--------|
| Migration 0087 | `forms_0087_verify_ok` | Accepted |
| Release commit | `f8d49f7` | Accepted |
| Render deployment | `buildCommit` match, health OK | Accepted |
| Canonical posting | 6/6 hosted | Accepted |
| Vendor promotion | 10/10 hosted | Accepted |
| Procurement PWA | 3/3 Gate B | Accepted |
| Repo exclusions | D Sams / `zList` excluded | Accepted |
| Production boundary | no prod changes | Confirmed |

## 7. Tracked follow-ups (do not block staging baseline)

| Item | Note |
|------|------|
| `pnpm test:forms-scope-daily` | Pre-existing failure — track in a **separate** mandate; do not mark resolved here |
| Vercel deployed commit SHA | PWA behaviour verified; independent SHA confirmation still open |
| Hosted vendor-promotion browser | HTTP hosted gate + **local** Playwright/screenshots; no post-deploy hosted vendor PNGs |
| Pre-push integrated suite | `slice4_verification_ok` from recorded run; not rerun after release prep |

## 8. What this release establishes

1. Explicit one-way promotion: expense vendor → procurement supplier (registers stay separate).
2. Link fields protected at validation, service, and database layers.
3. Concurrent promotion: one supplier, one link, idempotent retries.
4. Procurement supplier creation does not create expense vendors.
5. Canonical posting and permission split verified on hosted staging.
6. Staging app runs against migrated 0087 schema.

## 9. Rollback pointer

See `BOMI-FORMS-0087-HOSTED-APPLY-001.md` — no column drop after promotions; prefer forward migration + app rollback to compatible commit.