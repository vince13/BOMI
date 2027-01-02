# BOMI App Hub & BOMI Moments — Hosted Migration Verification and Apply Report 001

**Date:** 2 January 2027 (UTC)
**Authorization:** Explicit owner authorisation: “I authorise hosted verification including application of migrations 0099–0103 and their associated functions and policies” (2 January 2027).
**Target:** Hosted Supabase project `wadhuazwjgyvdcfceunu` (PostgreSQL `17.12`, pooler host `aws-0-eu-west-1.pooler.supabase.com`, admin role `postgres`). This is the same hosted project recorded as `wadhuazwjgyvdcfceunu` in prior hosted staging/production-accepted records through `0098`.
**Scope performed:** Read-only preflight, verified backup, single-transaction application of App Hub/Moments migrations `0099`–`0103`, functions `010`–`014`, policies `040`–`043`, and read-only post-apply verification.
**Scope NOT performed:** No R2/CORS/secret change, no BOMI or D Sams deployment, no repository push/merge, no production channel/credential registration, no hosted retention scheduler provisioning, no public event/gallery publication, no live guest uploads or invitations.

---

## 1. Pre-apply state and backup

Preflight read-only (`APP_HUB_PREFLIGHT_ONLY=1 node scripts/database/apply-app-hub-wp05-hosted-migrations.mjs`):

- Project ref verified from `DATABASE_ADMIN_URL` username: `wadhuazwjgyvdcfceunu`.
- Runtime: database `postgres`, admin user `postgres`, PostgreSQL `17.12`.
- Prior markers present: tenants, businesses, user accounts, memberships, legal entities, permissions, audit events, storefronts/storefront credentials, BL-03 lifecycle/storefront functions (`bomi.transition_business_lifecycle_status`, `bomi.storefront_hierarchy_active`), 0035 media-maintenance function marker and roles.
- Pre-existing App Hub/Moments tables: **0 of 24**; expected new functions: **none created**; App Hub/Moments permissions: **0**; pre-existing baseline: tenants `11`, businesses `11`, user_accounts `32`, tenant_memberships `23`, legal_entities `10`, permissions `107`, audit_events `4,872`, commerce_storefronts `2`, commerce_storefront_credentials `6`.
- Maintenance roles verified pre-existing with required attributes: `bomi_media_maintenance_owner` NOLOGIN/BYPASSRLS/NOINHERIT, `bomi_media_maintenance` NOLOGIN/NOBYPASSRLS/NOINHERIT; no app/login memberships.

Backup taken before any DDL:

- File: `/Users/newgen/.bomi-backups/bomi-staging-app-hub-wp01-wp05-pre-0099-20270102T083612Z.dump`
- Size: `5,737,843` bytes
- SHA-256: `94250883cc589c53ae167bf547b36bc60a5ddc5652a17ba784a64c5a04b720df`
- Format: `pg_dump -Fc --no-owner --no-acl`; `pg_restore --list` integrity check: `4,074` TOC lines, `219` public tables.
- **Backup identity verification (subsequent infrastructure package, 2 Jan 2027): VERIFIED FOR THIS TARGET.** The `bomi-staging` filename prefix is hardcoded by `hosted-free-backup.mjs`; capture used `.env.local` `DATABASE_ADMIN_URL` whose project ref is `wadhuazwjgyvdcfceunu`, backup header timestamp precedes apply, backup has 219 pre-apply public tables and zero App Hub tables, and backup TOC OIDs exactly match live hosted OIDs for schema `bomi` (17760) and tables `tenants` (17654), `businesses` (17787), `user_accounts` (17665), `permissions` (17906), `audit_events` (17714), `commerce_storefronts` (23215). See `BOMI-APP-HUB-HOSTED-INFRASTRUCTURE-VERIFICATION-001.md` §2.
- Backup not restored into a disposable database in this session; it is a verified custom-format archive, and prior BL-03 restore procedure demonstrated the same dump format can be restored into disposable PG 17.12 with hosted-role/`supabase_vault` stub handling. Restore rehearsal remains an owner recovery prerequisite for release.

## 2. Defects found during hosted pre-apply rehearsal and remediation

The first transactional apply attempts were rolled back in full (no hosted partial state):
1. **014 maintenance function ownership transfer:** hosted `postgres` is not superuser; `ALTER FUNCTION ... OWNER TO bomi_media_maintenance_owner` failed with `permission denied for schema bomi` because the new owner lacked `CREATE` on schema `bomi` during ownership transfer. Fixed in `database/functions/014_moments_governance.sql` by granting `CREATE` on schema `bomi` to `bomi_media_maintenance_owner` immediately before ownership ALTERs (existing post-transfer `REVOKE CREATE` remains, leaving final schema CREATE=false / USAGE=true). Local WP05 disposable suite rerun PASS 5/5.
2. **0100 placement-type seed:** `app_versions` for `bomi.moments` v1.0.0 still declared only three WP01 placement types; hosted post-apply verification exposed that `page_section` and `embedded_component` (required by WP04 placement support) were absent, which makes `app_placement_compatible()` reject those placements. Fixed in `database/migrations/0100_app_placements.sql` by updating the v1.0.0 `supported_placement_types` to all five approved types (`dedicated_page`, `page_section`, `navigation_item`, `embedded_component`, `contextual_action`). Local WP02, WP04 and WP05 disposable suites rerun PASS (6/6, 5/5, 5/5).

Fixes committed locally as `4666f24` (`fix(moments): correct hosted App Hub migration ownership and placement type seed`), preserving accepted history; hosted apply used the corrected hashes below. Verification script added: `scripts/database/apply-app-hub-wp05-hosted-migrations.mjs`.

## 3. Applied files and SHA-256 verification

Applied in one transaction (`BEGIN … COMMIT`) on 2 January 2027 at `2027-01-02T08:46:21.776Z`:

| Order | File | Bytes | SHA-256 |
|---|---|---|---|
| 1 | `database/migrations/0099_app_hub_foundation.sql` | 14027 | `5142f75bc390feaa22ae6209a73d313e3fe6992d372ee8e3e4e5693c5661b3e1` |
| 2 | `database/functions/010_app_hub.sql` | 11180 | `c6c9c0fa18649fd6f1884832d2aadd344d34bd176e5056d28c855f2da660a74b` |
| 3 | `database/policies/040_app_hub_rls.sql` | 7009 | `32d39fdb41a9294890dbda631e18eec355bd8411a9eb155e449a945299de04cf` |
| 4 | `database/migrations/0100_app_placements.sql` | 16543 | `541ccce3550cb99286b07cafa331141a79754eae462bc42bc67640b9ddb90456` |
| 5 | `database/functions/011_app_placements.sql` | 6210 | `916db0ada412d0627eb567e6aa6481fb655bdde5c6381db1ca2c1b9b312cd1be` |
| 6 | `database/policies/041_app_placements_rls.sql` | 9877 | `23a6e04804dcd32f14e1c9428f4f9a78d64ffb83dacf993f00ac6db5843477f3` |
| 7 | `database/migrations/0101_moments.sql` | 22629 | `d8940db49a5255622c4e72aab09d350fa17e6191c30e4740487e4ffd917e1754` |
| 8 | `database/functions/012_moments.sql` | 36374 | `d8e15f6e4ab3c5f3d9b684819432da7eb9548d1266dedfd486a7579383e3286d` |
| 9 | `database/policies/042_moments_rls.sql` | 10709 | `5f3c5b84e43b5d4903b487d882932d33f59b698a01d0dbea406527eb87013242` |
| 10 | `database/migrations/0102_moments_storefront_api.sql` | 546 | `c0a58a3f0746636ba51c19b11c1808f8ef928a920b02fafe6ac0b121f341b6b1` |
| 11 | `database/functions/013_moments_storefront.sql` | 12248 | `381ff44a7291e91e1d6f8496626de51e81d318724b1452fc5a8b0cf5f2efa881` |
| 12 | `database/migrations/0103_moments_governance.sql` | 14389 | `f9df0720c25b2a34a6402450f6fb99db855b4f8053f0f8a97fc1ab417e750abd` |
| 13 | `database/functions/014_moments_governance.sql` | 39842 | `a0c35586326c33e7c8673495473b7c7cc7eedff05a3eb439eefce36c81173362` |
| 14 | `database/policies/043_moments_governance_rls.sql` | 4928 | `110ea5dd9a9d767ae6c61cc53a24fa2a5e0016a46bc980b130ed7353b5bc9392` |

Single transaction committed successfully; in-transaction verification passed before COMMIT. Evidence JSON: `.local/app-hub-wp05-hosted-apply-2027-01-02T08-46-21-776Z.json`.

## 4. Post-apply verification (read-only, independent rerun)

`APP_HUB_VERIFY_ONLY=1 node scripts/database/apply-app-hub-wp05-hosted-migrations.mjs` exit 0 (`app_hub_wp05_verify_ok` at `2027-01-02T08:46:44.317Z`; evidence `.local/app-hub-wp05-hosted-verify-2027-01-02.json`):

- **Tables:** 24/24 expected tables present (`app_*` 12; `moments_*` 12).
- **Rows seeded:** `app_catalogue` has `bomi.moments` published/available; `app_versions` v1.0.0 published, contract `v1`, supported placement types all five, required permissions all four Moments permissions; adapters `dsams_nextjs` and `bomi_shared_storefront` active.
- **Permissions:** 11 new permission codes present; total permissions `107 → 118`.
- **Functions:** 52 non-maintenance functions + 7 maintenance functions present; no missing functions; all expected non-maintenance functions owned by `postgres`, `PUBLIC` execute false, `bomi_app` execute true where expected, `bomi_login` execute false; all 7 maintenance functions owned by `bomi_media_maintenance_owner`, `PUBLIC`/`bomi_app`/`bomi_login` execute false, `bomi_media_maintenance` execute true.
- **Roles/ACLs:** role attributes match expected; no app/login membership in maintenance caller/owner; maintenance owner schema `bomi` `CREATE=false`, `USAGE=true`.
- **RLS/grants:** FORCE RLS enabled on all 24 new tables (`relrowsecurity=true`, `relforcerowsecurity=true`); zero DELETE grants to `bomi_app`; 55 policies on new tables.
- **Data integrity:** tenants `11`, businesses `11`, user_accounts `32`, tenant_memberships `23`, legal_entities `10`, audit_events `4,872`, commerce_storefronts `2`, commerce_storefront_credentials `6` — unchanged before/after; only expected permission increase `+11` and app catalogue/version/adapter seed rows added.
- **Local migration defect fixes verified:** WP02 6/6, WP04 5/5, WP05 5/5 local disposable reruns PASS after fixes.

## 5. Result and remaining hosted gates

**Hosted migration application and database verification: PASSED** for `0099`–`0103` + functions `010`–`014` + policies `040`–`043` on `wadhuazwjgyvdcfceunu`.

**Production classification remains `NOT PRODUCTION READY — NO-GO`**: migration gate is now closed, but the other separately authorised hosted verification gates remain outstanding:
- Hosted R2 upload/presigned PUT/CORS/read/download/deletion round-trip and private bucket verification.
- Hosted retention worker provisioning/scheduler verification (maintenance login/role assignment not created by this apply; local worker verified).
- Production environment/secret checklist verification.
- BOMI API/web and D Sams deployment order and combined hosted/live integration smoke test.
- Hosted monitoring exporter/alerting verification.
- Owner/legal review of privacy notice/consent/removal/retention wording.
- Backup restore rehearsal and recovery confirmation for the new migration state.

No protected operation beyond the explicitly authorised hosted migration application was performed. No repository was pushed; no deployment, R2/CORS change, secret change, scheduler activation, public publication or live upload occurred.


---

## Migration 0104 corrective addendum (2 January 2027)

Hosted production acceptance evidenced a post-delete FK defect in 0103: `moments_consent_records` composite FK `ON DELETE SET NULL` nulled NOT NULL `tenant_id` when a session was purged, causing media/session purge finalization to fail after R2 object deletion. Additive migration `database/migrations/0104_moments_consent_session_fk_fix.sql` replaces it with column-scoped `ON DELETE SET NULL (upload_session_id)`. Applied transactionally hosted at 2027-01-02T10:04:25Z after backup `/Users/newgen/.bomi-backups/bomi-staging-app-hub-pre-0104-20270102T094600Z.dump` (SHA-256 `ea35d802…4a7b9`); hosted constraint verified; disposable WP05 suite 5/5 PASS; retry purge cleaned media/session rows with audits. Do not reapply 0099–0104. See `BOMI-APP-HUB-HOSTED-DEPLOYMENT-AND-ACCEPTANCE-001.md` §3.
