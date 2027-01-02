# BOMI App Hub & BOMI Moments — Release Deployment Manifest 001

**Date:** 2 January 2027 (UTC)
**Status:** **DEPLOYED — HOSTED ACCEPTANCE PASSED FOR DEPLOYED APPLICATION SCOPE; PRODUCTION CLASSIFICATION NOT PRODUCTION READY — NO-GO** (remaining owner/legal privacy sign-off, owner-selected OTEL/APM monitoring destination/dashboards, R2 recovery/versioning decision and explicit release GO).

## BOMI repository (`vince13/BOMI`)

| Item | Commit / reference |
|---|---|
| Accepted App Hub/Moments history preserved | WP01–WP05 through `58cabff` (includes migration compatibility fix `4666f24`, hosted evidence; no history rewrite/squash/force-push) |
| Reconciled `origin/main` BL-04 closure | `5253d9e` merged in `612c652` (duplicate package script cleanup `cd6df34`) |
| Release PR | PR #12 `release/app-hub-moments-20270102` → merge **`cee515d7d4d8a46f1656840041881b2012f8fed0`** |
| Corrective fix/ops PR | PR #13 `fix/moments-0104-retention-and-ops` → merge **`88d15307ccac3fe9088388063a77057c67f4379e`** (migration 0104 + retention/health workflows) |
| CI | Foundation (verify/browser/disposable PostgreSQL), CodeQL and AI-governance PASSED for PRs and pushed commits |
| Final runtime code | Functionally unchanged from `88d15307...`; docs-only acceptance commits follow on `main` |
| Render API live | Service `srv-dcbdslflk1mc73d6v2qg` (`BOMI`), deploy `dep-dcsd3lqfngtc73f6ild0` at `88d15307...`, `https://bomi-gtxf.onrender.com` |
| Vercel web live | Project `bomi`, deployment `dpl_56pfKhhhnAh3PTKng8uwBFQM4D2B` at `88d15307...`, `https://bomi-murex.vercel.app` |
| Hosted database | Supabase `wadhuazwjgyvdcfceunu` PG 17.12; migrations `0099`–`0103` applied previously (not reapplied); new corrective migration `0104` applied 2027-01-02T10:04:25Z, SHA-256 `beaf14d38bef0d71b9185a1b616648726b48bbafdc89f0701454571fc4faf7b7` |
| Pre-0104 backup | `/Users/newgen/.bomi-backups/bomi-staging-app-hub-pre-0104-20270102T094600Z.dump`, SHA-256 `ea35d80204a1f72787f664eca93d87eac227e8f96b8e8f24797b9f944c14a7b9` |
| Post-acceptance backup (restore rehearsal PASS) | `/Users/newgen/.bomi-backups/bomi-staging-app-hub-post-acceptance-20270102T104900Z.dump`, SHA-256 `c26ca98dbe565c1b8c5bb773a067072be2a1554cdee6a72d1d9c48bd7d4178f8` |
| Runtime env additions on Render | `MOMENTS_PUBLIC_BASE_URL=https://bomi-murex.vercel.app`; `BOMI_WEB_PUBLIC_URL=https://bomi-murex.vercel.app`; `BOMI_DEPENDENCY_PROBE=1` |
| Retention identity | `bomi_moments_maint_login` (least privilege; member only of `bomi_media_maintenance`) |
| Scheduled retention | `.github/workflows/moments-retention.yml` (every 15 min + dispatch); verified run `53284966000`; 5 GitHub Actions secrets (maintenance URL + private R2 values) |
| Scheduled health monitor/alert | `.github/workflows/hosted-health-monitor.yml` (every 10 min + dispatch); verified run `53284969507`; failure alert issue #14 created/closed during verification |
| Production bucket/origin | Existing private `R2_BUCKET` (shared private evidence bucket, distinct public commerce bucket); `MOMENTS_R2_BUCKET` unset; no R2 policy/CORS/lifecycle/credential change; uploads originate from BOMI web origin already allowed; D Sams does not direct-upload |

## D Sams repository (`vince13/DSams-Oven-and-Table`)

| Item | Commit / reference |
|---|---|
| Accepted WP02/WP04 history preserved | `2c59397`, `a39b048` |
| Release PR | PR #1 `release/moments-integration-20270102` → merge **`bbf84818924006ee1f8359465500815923f4bc12`** |
| Vercel live | Project `d-sams-oven-and-table`, deployment `dpl_9nSpYujBRaie6VDEj6J281H6VWqT` at `bbf84818...`, `https://dsamsovenandtable.com` |
| Verification | Unit 94/94; checkout 7/7; connected BOMI verification passed (35 products); live pages 200; `/api/storefront/status` connected/healthy; combined hosted integration PASS; no commerce/payment behaviour change |

## Rollback / recovery references

- D Sams/App Hub exposure: placement unpublish/suspend or installation uninstall; D Sams fails closed without published placements (verified during cleanup).
- Worker: disable/disable scheduled workflow; never purge held media; restore from verified backup only in coordinated recovery.
- Database: forward-fix preferred; post-acceptance backup restored to disposable PG17 with 0 errors and 0 row mismatches across 243 tables; R2 bytes are not in PostgreSQL dump (separate R2 backup/versioning policy owner decision).
- Full acceptance/evidence index: `BOMI-APP-HUB-HOSTED-DEPLOYMENT-AND-ACCEPTANCE-001.md`.
