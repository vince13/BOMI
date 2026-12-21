# BOMI / D Sams Recruitment Hosted Deployment Package

Mandate: **63840**  
Date: 21 December 2026  
Status: prepared, not executed. Hosted apply, grants, deploys, intake and vacancy publication still require explicit owner approval.

This package is the executable continuation of the 63839 closure. It does not itself change production.

## Identity

| Item | Value |
| --- | --- |
| Tenant | `b98b020f-3696-4309-bf8d-30870d0890fa` |
| Business | `4f7342ef-3379-48dc-94df-ec7c6329c752` D Sams Oven & Table |
| Storefront | `127c440f-a853-4794-a00b-53dacaed8564` / `dsams-oven-and-table` |
| Candidate recruitment administrator | D Sams Administrator `652180de-295c-4157-9c27-dcd343494a07` |
| Grant owner | business owner `62caf84d-a558-4e02-bf41-23776f8e1ea0` |
| BOMI API | `https://bomi-gtxf.onrender.com` / Render `srv-dcbdslflk1mc73d6v2qg` |
| BOMI PWA | `https://bomi-murex.vercel.app` / Vercel `bomi` |
| D Sams | `https://dsamsovenandtable.com` / Vercel `d-sams-oven-and-table` |

Do not apply `0057_commerce_limited_availability.sql` as part of recruitment.

## Preferred release sequence

1. Hosted database and permissions.
2. BOMI API and Management deployment, with public intake disabled.
3. Hosted recruitment administrator acceptance.
4. D Sams BFF and website deployment.
5. Disposable end-to-end application and private CV verification.
6. Owner approval of privacy and consent.
7. Owner approval of vacancies.
8. Public intake activation.

Technical deploy can proceed with zero published openings.

## 1. Hosted database and permissions

Read-only preflight, safe now:

```bash
node scripts/hosted/recruitment-63840-db-preflight.mjs
psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 -f database/hosted/recruitment_63840_preflight.sql
```

Expected before first apply:

- recruitment tables absent
- recruitment permission count `0`
- workforce and storefront tables present
- storefront `dsams-oven-and-table` unpublished and active
- one active credential, prefix last 4 `aea4`, key version 1
- candidate administrator active in the D Sams tenant

Apply only after explicit approval, as database owner:

```bash
psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 <<'SQL'
SELECT set_config('bomi.recruitment_apply_authorized', '63840', false);
\i database/hosted/recruitment_63840_apply.sql
SQL
```

Exact order inside that file:

1. Authorization gate
2. Preflight
3. `database/migrations/0058_recruitment.sql`
4. `database/functions/009_recruitment.sql`
5. `database/policies/034_recruitment_rls.sql`
6. Postflight
7. Commit

The apply file refuses to run unless `bomi.recruitment_apply_authorized=63840`. It also refuses a second apply.

Expected after apply:

- `recruitment_openings`, `recruitment_applications`, `recruitment_application_documents`, `recruitment_permission_grants` exist
- three recruitment permissions exist
- `recruitment_applications` has RLS enabled and forced
- workforce tables remain

Grants only after the owner confirms the named administrator:

```bash
psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 <<'SQL'
SELECT set_config('bomi.recruitment_grants_authorized', '63840', false);
\i database/hosted/recruitment_63840_grants.sql
SQL
```

Required grants, business-scoped only:

- `recruitment.read`
- `recruitment.manage`
- `recruitment.hire`

Scope: `business` / `4f7342ef-3379-48dc-94df-ec7c6329c752`.

Hire confirmation still separately requires `workforce.manage_employment`. Invitation still requires tenant `access.manage_grants` or tenant-scoped `workforce.manage_employment`. The candidate administrator already holds those employment and grant-administration authorities. Other employment managers exist and must not receive recruitment grants unless the owner names them.

## 2. Environment names

Do not change values without approval. Names only.

### Render BOMI API `srv-dcbdslflk1mc73d6v2qg`

Already present: `DATABASE_URL_APP`, `STOREFRONT_CREDENTIAL_KEYS`, `STOREFRONT_CREDENTIAL_KEY_VERSION`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `COMMERCE_PUBLIC_MEDIA_BUCKET`, `COMMERCE_PUBLIC_MEDIA_BASE_URL`.

Required for recruitment:

| Name | Required state at API deploy |
| --- | --- |
| `NODE_ENV` | `production`, so the disposable local CV store stays disabled |
| `BOMI_RECRUITMENT_PUBLIC_INGRESS` | omit or `0` until Phase 8 |
| `R2_BUCKET` | owner-approved private CV bucket; do not assume the evidence bucket or the public commerce media bucket |
| `BOMI_RECRUITMENT_LOCAL_OBJECT_DIR` | must remain unset |

### BOMI Vercel `bomi`

Already required: `BOMI_API_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `BOMI_CUSTOMER_AUTH_ENABLED`. No recruitment signing secret belongs on the PWA.

### D Sams Vercel `d-sams-oven-and-table`

Server-side only:

| Name | Source |
| --- | --- |
| `BOMI_API_URL` | `https://bomi-gtxf.onrender.com` |
| `BOMI_STOREFRONT_KEY_PREFIX` | existing hosted D Sams prefix |
| `BOMI_STOREFRONT_SIGNING_SECRET` | issued storefront secret already used by production D Sams |
| `BOMI_PUBLIC_MEDIA_BASE_URL` | existing public media origin if already used |
| `NEXT_PUBLIC_SITE_URL` | public site URL |

The browser bundle must not contain the signing secret. Local `.env.local` currently holds a 15-character secret and is not the issued production secret. Do not copy the local secret to Vercel.

## 3. BOMI API and PWA deployment

Render auto-deploys `main`. Do not push until deploy is authorized.

After database apply and grants:

1. Confirm `BOMI_RECRUITMENT_PUBLIC_INGRESS` is unset or `0`.
2. Confirm private CV bucket approval.
3. Commit only recruitment files. Leave unrelated dirty docs and `0057` out of the recruitment commit.
4. Push BOMI `main` only after approval. Render rebuilds `apps/server/Dockerfile`.
5. Confirm `/health/grant-routing` reports `recruitment_read_grantable: true`.
6. Deploy BOMI PWA `bomi` so `/management/recruitment` is available.
7. Keep public intake disabled.

Hosted smoke after API deploy:

```bash
node scripts/hosted/recruitment-63840-smoke.mjs post-api
```

Expected:

- `/health` 200
- `/health/grant-routing` `recruitment_read_grantable: true`
- unsigned `GET /api/v1/storefront/recruitment/openings` 401
- `/health/ready` `recruitment_public_ingress: disabled`
- `/management/recruitment` 307 to login

Then sign in as the named administrator and confirm overview, openings drafts, tenant isolation, and that no openings are published.

## 4. D Sams website deployment

Deploy D Sams only after hosted BOMI recruitment routes exist and intake remains disabled.

1. Confirm production Vercel has the issued storefront secret, not the local 15-character value.
2. Deploy `d-sams-oven-and-table`.
3. Run:

```bash
node scripts/hosted/recruitment-63840-smoke.mjs post-dsams
```

Expected:

- `/api/careers/openings` is present
- live `/careers` no longer offers demonstration submission
- with zero published openings, the page reports that no vacancies are available or that applications are closed
- production `/api/storefront/status` continues to authenticate; `storefront_unavailable` remains acceptable while the catalogue storefront is unpublished

## 5. Disposable hosted end-to-end proof

Only after D Sams deploy, intake still disabled except for an approved disposable window if POST remains gated.

Preferred proof path:

1. Create one unpublished disposable opening in Management, or keep zero public openings.
2. If POST remains gated, temporarily enable intake only for the disposable proof after owner approval of that window.
3. Submit one disposable application with a disposable PDF CV through the D Sams BFF.
4. Confirm a genuine `APP-[A-F0-9]{10,16}` reference.
5. Confirm Management can list the application and open a private signed CV URL.
6. Confirm an unsigned or foreign-tenant retrieval is denied.
7. Withdraw or reject the disposable application and confirm CV purge.
8. Disable intake again unless privacy approval has already been given.

Do not use real candidate data. Do not write disposable CVs to a live bucket until the private bucket is approved.

## 6. Public ingress activation

Enable public intake only after:

- hosted schema and grants
- BOMI API and Management deploy
- administrator acceptance
- D Sams deploy
- disposable persistence and private CV proof
- owner approval of privacy notice, consent, retention and correction contact

Then set Render `BOMI_RECRUITMENT_PUBLIC_INGRESS=1` and restart/redeploy the API.

Vacancy publication is a separate owner decision for each of the eight unpublished drafts.

## 7. Rollback and recovery

Immediate application rollback, no schema change:

1. Set `BOMI_RECRUITMENT_PUBLIC_INGRESS` to `0` or unset it.
2. Unpublish any openings.
3. Roll D Sams Vercel back to the previous production deployment if the careers cutover must be reversed.
4. Roll BOMI PWA back if Management recruitment pages must be withdrawn.
5. Redeploy or roll Render back to commit `11c46f9` if the API recruitment routes must be withdrawn.

Schema rollback only with owner approval:

```bash
psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 <<'SQL'
SELECT set_config('bomi.recruitment_rollback_authorized', '63840', false);
\i database/hosted/recruitment_63840_rollback.sql
SQL
```

If any application exists, export first, then also set `bomi.recruitment_rollback_allow_data=EXPORT_CONFIRMED`. Rollback removes recruitment objects and leaves workforce tables in place.

If apply fails mid-sequence, the concatenated file is transactional. Re-run preflight, then either complete apply or roll back. Do not enable intake on a partial schema.

## Current baseline smoke

```bash
node scripts/hosted/recruitment-63840-smoke.mjs predeploy
```

Expected until approval: recruitment API 404, live careers still demonstration, Management recruitment redirects to login.
