# BOMI / D Sams Recruitment Deployment Continuation Report

Mandate: **63840**  
Date: 21 December 2026  
Scope: resume from the 63839 closure, close remaining safe technical deployment gaps, and prepare an executable hosted package. Hosted migrations, grants, production credentials, production environment changes, deploys, public intake, vacancy publication and real candidate processing were **not** performed.

## Verdict

**IMPLEMENTED — HOSTED DEPLOYMENT AWAITING EXPLICIT AUTHORIZATION**

Local recruitment remains proven. The hosted package is now executable after approval. Hosted BOMI still has no recruitment tables or routes. Live D Sams careers still presents the demonstration workflow. Public intake remains off.

---

## 1. Work resumed and commits produced

Existing 63838 and 63839 work was preserved. No branch reset, rewrite or discard was performed.

| Repository | HEAD | Working tree |
| --- | --- | --- |
| BOMI `https://github.com/vince13/BOMI.git` | `11c46f9` on `main`, tracking `origin/main` | Recruitment implementation and 63840 package remain uncommitted. Render auto-deploys `main`, so this work was not pushed. |
| D Sams `https://github.com/vince13/DSams-Oven-and-Table.git` | `ed659f4` on `main`, tracking `origin/main` | Careers BFF and unpublished states remain local/uncommitted. |

**Commits produced in this mandate:** none. The user did not request a commit.

Unrelated dirty files, including `database/migrations/0057_commerce_limited_availability.sql` and unrelated docs, remain outside the recruitment deploy set.

Port `3010` was free. The D Sams QA server was **not** started. Desktop and mobile careers checks were already complete, and this mandate made no D Sams careers UI change.

---

## 2. New code and environment changes

No production environment variable, credential or secret was changed.

Local package and safety changes:

- Concatenated hosted apply SQL with authorization gate, preflight, `0058` → `009` → `034`, postflight and transaction: `database/hosted/recruitment_63840_apply.sql`
- Candidate grant SQL for D Sams Administrator, pending owner confirmation: `database/hosted/recruitment_63840_grants.sql`
- Hosted rollback with application-data guard: `database/hosted/recruitment_63840_rollback.sql`
- Read-only hosted preflight SQL and scripts
- Hosted smoke script for `predeploy`, `post-api` and `post-dsams`
- Deployment runbook: `docs/implementation/BOMI-DSAMS-CAREERS-RECRUITMENT-HOSTED-DEPLOYMENT-PACKAGE-63840.md`
- Dockerfile build gate now also requires `recruitment.read`, `recruitment.manage` and `recruitment.hire`
- `/health/ready` now reports `recruitment_public_ingress` and `recruitment_cv_storage` without secret values
- Local `render.yaml` and `infrastructure/render.yaml` document `BOMI_RECRUITMENT_PUBLIC_INGRESS=0`. Those blueprint values were not applied to Render.

The eight vacancies remain unpublished drafts.

---

## 3. Authentication and persistence evidence

63839 disposable proof remains the persistence baseline: BFF persist `APP-55F3DA0D239E`, 28/28. Those tests were not rerun because the BFF signing and persistence code did not change in this mandate.

63840 reconfirmed authentication without rotating credentials:

| Check | Result |
| --- | --- |
| Hosted active D Sams credential | one active credential, prefix last 4 `aea4`, key version 1, tenant and storefront match |
| Local prefix last 4 | `aea4` |
| Local signing secret length | 15 |
| Issued secret typical length | 43 |
| Unsigned production catalogue | 401 |
| Local signed production catalogue | 401 `storefront_unauthorized` |
| Production D Sams `/api/storefront/status` | `storefront_unavailable`, not `authentication_failed` |
| Hosted storefront | `publication_state=unpublished`, `status=active` |
| Hosted recruitment openings | 404, tables absent |

Cause remains the local secret mismatch. Production D Sams currently authenticates. Recruitment uses the existing storefront HMAC credential.

Hosted persistence cannot succeed until recruitment routes are deployed. After D Sams deploy, confirm production still uses the issued storefront secret. Do not copy the local 15-character secret to Vercel.

---

## 4. CV security evidence

63839 isolated CV proof remains the security baseline: authorized download 200, unsigned local token 403, tenant B download 404, signed URL expiry 403, withdrawal purge. Those tests were not rerun because CV storage code did not change in this mandate.

Hosted Render currently has `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` and a separate `COMMERCE_PUBLIC_MEDIA_BUCKET`. Recruitment storage uses `R2_BUCKET` and refuses a bucket named `public`. The existing evidence bucket is still not assumed suitable for CVs. A dedicated private recruitment bucket remains the safer owner decision. Disposable CVs were not written to live R2.

`BOMI_RECRUITMENT_LOCAL_OBJECT_DIR` remains disabled when `NODE_ENV=production`.

---

## 5. Migration validation and rollback readiness

Validated on a fresh local database `bomi_recruitment_63840` at `127.0.0.1:54329`. Production was not used.

`scripts/database/recruitment-63840-migration-verify.mjs`:

- unauthorized concatenated apply refused
- authorized concatenated apply passed
- re-apply refused because tables already existed
- unauthorized rollback refused
- authorized rollback passed
- workforce tables remained

Hosted read-only preflight on 21 December 2026:

- recruitment tables absent
- recruitment permission count 0
- workforce tables present
- storefront unpublished/active
- candidate administrator D Sams Administrator active

Rollback readiness: `database/hosted/recruitment_63840_rollback.sql` refuses to run without authorization and refuses to drop schema while applications exist unless an approved export flag is set. Application rollback can disable intake and revert Render/Vercel without dropping schema.

Do not apply `0057` as part of recruitment.

---

## 6. Recruitment administrator and onboarding results

63839 local Management HTTP and hire-boundary results remain the acceptance baseline:

- overview, register, detail, notes, assignment, stage changes, draft openings and tenant isolation passed
- Mark Hired did not create a workforce member
- confirm without `workforce.manage_employment` returned 403
- confirm with employment authority and unset invitation credentials returned 503 `provisioning_not_configured`

Those tests were not rerun because Management and hire code did not change in this mandate. Hosted Management acceptance still requires deploy.

Hosted identity for the grant package:

| Person | User account | Recruitment-relevant authority already present |
| --- | --- | --- |
| D Sams Administrator | `652180de-295c-4157-9c27-dcd343494a07` | tenant member, `workforce.manage_employment` at D Sams business, `access.manage_grants` at business and tenant |
| Business owner | `62caf84d-a558-4e02-bf41-23776f8e1ea0` | grant owner candidate |
| Vincent Ibekwe | `cfa8e1f3-e446-446a-9abe-0baaedb3cdd0` | employment manager; not named for recruitment unless the owner decides |
| Ndidi Fred | `e48e002e-fa0d-4111-a27d-98fce7a89d6f` | employment manager; not named for recruitment unless the owner decides |

The grant SQL is prepared for D Sams Administrator only, and still requires owner confirmation before apply.

---

## 7. Exact hosted deployment commands and required approvals

Full sequence, env names, smoke commands and rollback are in `docs/implementation/BOMI-DSAMS-CAREERS-RECRUITMENT-HOSTED-DEPLOYMENT-PACKAGE-63840.md`.

Safe now:

```bash
node scripts/hosted/recruitment-63840-db-preflight.mjs
node scripts/hosted/recruitment-63840-smoke.mjs predeploy
```

Predeploy smoke on 21 December 2026: **7/7 passed**. API healthy, recruitment routes 404, Management recruitment redirects to login, live careers still demonstration.

After explicit approval only:

```bash
psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 <<'SQL'
SELECT set_config('bomi.recruitment_apply_authorized', '63840', false);
\i database/hosted/recruitment_63840_apply.sql
SQL

psql "$DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 <<'SQL'
SELECT set_config('bomi.recruitment_grants_authorized', '63840', false);
\i database/hosted/recruitment_63840_grants.sql
SQL
```

Then, still with intake disabled:

1. Approve private CV bucket.
2. Commit recruitment files only.
3. Push BOMI `main` so Render rebuilds the API.
4. Deploy BOMI PWA.
5. Run `node scripts/hosted/recruitment-63840-smoke.mjs post-api`.
6. Complete hosted administrator acceptance.
7. Deploy D Sams.
8. Run `node scripts/hosted/recruitment-63840-smoke.mjs post-dsams`.
9. Run one disposable hosted application and private CV proof, then delete the test record.
10. Obtain privacy/consent approval.
11. Obtain vacancy approval separately.
12. Set `BOMI_RECRUITMENT_PUBLIC_INGRESS=1` only after those gates.

Required approvals before any hosted change:

- apply `0058` / `009` / `034`
- grant recruitment permissions to the named administrator
- approve private CV bucket
- commit and deploy BOMI API and Management
- deploy D Sams
- later: privacy/consent, vacancies, public intake

---

## 8. Remaining blockers

### Technical, gated by authorization rather than missing local implementation

| Blocker | Why it remains |
| --- | --- |
| Hosted recruitment schema absent | Apply is prepared and locally proven; hosted apply is not authorized |
| Hosted recruitment grants absent | Candidate SQL is prepared; grant apply is not authorized |
| Hosted API and Management undeployed | Code is local; Render auto-deploys `main`, so push/deploy is not authorized |
| Live D Sams careers still demonstration | Replacement is local; website deploy is not authorized |
| Hosted disposable persistence and private CV put/get | Requires deployed routes and an approved private bucket |
| Production Vercel env values not re-listed | Vercel CLI is not installed locally; required names are documented from code and prior production reports |

### Owner approval

| Decision | Needed for |
| --- | --- |
| Confirm D Sams Administrator as recruitment administrator | Grant apply |
| Approve private CV bucket and retention | Hosted CV proof |
| Approve privacy notice, consent, retention and correction contact | Public intake |
| Approve each of the eight vacancies | Publication |
| Enable `BOMI_RECRUITMENT_PUBLIC_INGRESS=1` | Live applications |

Local `.env.local` signing secret remains the non-issued 15-character value. That blocks local signed calls to production. It does not currently block production D Sams authentication.

---

## 9. Next single action

**Owner authorization to apply the hosted recruitment schema and named-administrator grants, with public intake remaining disabled.**

That approval should also confirm:

1. D Sams Administrator `652180de-295c-4157-9c27-dcd343494a07` may receive `recruitment.read`, `recruitment.manage` and `recruitment.hire` at the D Sams business.
2. The private CV bucket to be used after schema apply.

Until that approval, no hosted migration, grant, deploy, intake, vacancy publication or real application processing will be performed.

---

## Test counts this mandate

| Suite | Result |
| --- | --- |
| Concatenated 63840 apply / rollback on isolated Postgres | passed |
| Hosted read-only DB preflight | passed |
| Hosted predeploy smoke | 7/7 |
| Auth diagnosis, no secret printed | completed; production credential unchanged |
| Health and grant-table Jest | 7/7 |
| BOMI server typecheck and build | passed |
| Dockerfile recruitment grant gate against local build | passed |

Not rerun, because underlying accepted code did not change:

- 63839 BFF e2e 28/28
- 63839 migration verify
- recruitment unit/HTTP tests
- D Sams unit/typecheck
- desktop/mobile careers browser checks

Not claimed:

- hosted Management browser session
- hosted private R2 CV put/get
- production BFF persistence
