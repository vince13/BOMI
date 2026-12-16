# BOMI Storefront Commerce — SC-NOT H5 hosted staging verification 001

**Recorded:** 2026-12-16 (UTC)  
**Package:** SC-NOT — Notifications (H5 hosted staging migration apply)  
**Status:** **H5 COMPLETE — STAGING MIGRATION APPLIED AND POSTFLIGHT PASS (MOCK-ONLY)**

---

## 1. Owner authorisation

Owner explicitly authorised H5 on the existing BOMI **staging** Supabase project: recoverable backup, apply `0036` / `006` / `031`, non-destructive postflight and mock-only verification. **Not authorised:** production, provider activation, real messages, Render/Vercel deploy, worker credential provisioning, new maintenance login.

---

## 2. Execution evidence

| Step | Command / artefact | Result |
|------|-------------------|--------|
| Preflight | `pnpm db:preflight-sc-not` | **PASS** — `0035` function present; `commerce_notifications` absent; baseline counts captured |
| Backup | `BACKUP_LABEL=pre-sc-not-20261216 node scripts/database/hosted-free-backup.mjs` | **PASS** — `.local/backups/bomi-staging-pre-sc-not-20261216.dump` (≈2.8 MiB; `pg_restore -l` TOC **3317** entries) |
| Apply | `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-sc-not` | **PASS** — transactional apply with session-local `SET LOCAL createrole_self_grant='set,inherit'` (same pattern as migration `0035`; migration files unmodified) |
| Postflight | `pnpm db:verify-sc-not` | **PASS** — all integrity checks true |
| Baseline preservation | counts in apply JSON | **PASS** — orders **0**, order_events **0**, commerce_media **13**, geo_states **37** unchanged |

**Apply script:** `scripts/database/apply-sc-not-notifications-migration.mjs`  
**Package scripts:** `db:preflight-sc-not`, `db:apply-sc-not`, `db:verify-sc-not`

---

## 3. Postflight integrity (hosted)

| Check | Result |
|-------|--------|
| Six notification tables present | ✅ |
| 19 `bomi.*` notification functions — owner `bomi_notification_owner`, SECURITY DEFINER, `search_path=pg_catalog`, exact app/worker EXECUTE matrix | ✅ |
| Tables FORCE RLS; app SELECT-only; no worker direct table access | ✅ |
| Six SELECT RLS policies | ✅ |
| Permission seed `commerce.notification.read` / `.operate` | ✅ |
| Roles `bomi_notification_owner`, `bomi_notification_worker` | ✅ |
| Schema `bomi` USAGE-only for owner/worker (no CREATE) | ✅ |
| `bomi_notification_worker_login` | **Not created** (expected — owner provisions worker login separately) |

Notification row counts after apply: **settings 0**, **notifications 0** (empty additive schema only).

---

## 4. Mock-only verification scope

| Layer | Performed on staging? |
|-------|----------------------|
| SQL postflight (`db:verify-sc-not`) | ✅ |
| Disposable replay (`pnpm test:storefront-disposable`) | Not re-run on hosted (local evidence retained from H1–H4) |
| HTTP/Jest notification integration against staging | **Not performed** — would mutate synthetic fixtures; out of H5 scope |
| Playwright / provider / worker runtime | **Not performed** — not authorised |

---

## 5. Prohibited actions (confirmed not performed)

- No production database or deploy  
- No Render/Vercel deployment  
- No `DATABASE_URL_NOTIFICATION_WORKER` / worker password / `NOTIFICATION_RECIPIENT_HASH_SECRET` on Render  
- No real email/SMS provider activation  
- No git commit/push in this mandate  
- Migration **0035** not reapplied  

---

## 6. Rollback note

Recover from `.local/backups/bomi-staging-pre-sc-not-20261216.dump` via owner-controlled `pg_restore` into a fresh staging restore window (Supabase Free — no PITR). Register entry updated in `BOMI-MIGRATION-REGISTER-001.md`.

---

## 7. Next authorisation

| Gate | Requirement |
|------|-------------|
| **Worker on Render** | Provision `bomi_notification_worker_login` (if absent), `DATABASE_URL_NOTIFICATION_WORKER`, `NOTIFICATION_RECIPIENT_HASH_SECRET`, optional `BOMI_NOTIFICATION_WORKER=1` — separate ops mandate |
| **App deploy** | Deploy server/web commits that include SC-NOT operator APIs and PWA to staging before hosted API/UI verification |
| **H6** | Provider activation, real messages, legal/commercial gates |

---

## 8. Reference

- Owner acceptance H1–H4: `BOMI-STOREFRONT-COMMERCE-SC-NOT-OWNER-ACCEPTANCE-001.md`  
- Local verification: `BOMI-STOREFRONT-COMMERCE-SC-NOT-VERIFICATION-CLOSURE-001.md`  
- Implementation: `BOMI-STOREFRONT-COMMERCE-SC-NOT-IMPLEMENTATION-001.md`