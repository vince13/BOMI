# BOMI / D Sams Careers Recruitment Deployment Closure Report

Mandate: **63839**  
Date: 21 December 2026  
Scope: local closure, isolated validation, hosted preparation. Hosted migrations, grants, production environment changes, deploys, public intake, vacancy publication and real candidate processing were **not** performed.

## Verdict

**IMPLEMENTED — HOSTED DEPLOYMENT AWAITING EXPLICIT AUTHORIZATION**

Local recruitment is proven from the D Sams BFF through BOMI persistence, acknowledgement, private CV handling, Management review and the hire-to-onboarding boundary. Hosted BOMI still has no recruitment tables or routes. The live D Sams careers page still presents the previous demonstration workflow. Public intake remains off.

This is the furthest safe state under the current authorization. Hosted activation needs explicit owner approval.

---

## 1. Completed implementation and commit hashes

Existing 63838 work was preserved. This mandate closed the remaining local gaps without rotating credentials, publishing vacancies, or applying hosted SQL.

Current committed heads, with recruitment work still uncommitted:

| Repository | HEAD | Notes |
| --- | --- | --- |
| BOMI `https://github.com/vince13/BOMI.git` | `11c46f9` | Recruitment schema, API, Management UI and 63839 closure remain local/uncommitted. Render auto-deploys `main`, so this work was not pushed. |
| D Sams `https://github.com/vince13/DSams-Oven-and-Table.git` | `ed659f4` | Careers BFF and truthful unpublished states remain local/uncommitted. |

63839 local closures:

- Disposable private CV store for isolated proof, disabled in production.
- D Sams BFF signing now omits undefined optional fields so POST bodies match the HMAC canonical form.
- Withdrawal/rejection purges private CV objects and metadata.
- Operator retention expiry is available after rejection or withdrawal.
- Migration verification, hosted apply/grant instructions and rollback SQL.

The eight existing vacancies remain unpublished drafts in `DSams Oven & Table/src/data/careers.ts`. Public pages do not list that pack.

---

## 2. Root cause and resolution of authentication failure

The earlier `authentication_failed` result came from the **local** D Sams environment talking to **production** BOMI. Production credentials were not rotated.

Evidence from `scripts/database/recruitment-63839-auth-diagnosis.mjs` on 21 December 2026:

| Check | Result |
| --- | --- |
| Local key prefix last 4 | `aea4` |
| Hosted active D Sams credential | one active credential, prefix last 4 `aea4`, key version 1, no expiry, tenant and storefront match |
| Local signing secret length | 15 |
| Issued BOMI signing secret length | 43 (`base64url` of 32 bytes) |
| Unsigned production catalogue | 401 |
| Local signed production catalogue | 401 `storefront_unauthorized` |
| Production D Sams `/api/storefront/status` | `storefront_unavailable`, not `authentication_failed` |
| Hosted storefront `dsams-oven-and-table` | `publication_state=unpublished`, `status=active` |
| Hosted recruitment openings | 404, tables absent |
| Clock | request timestamps accepted; failure is secret mismatch, not skew |

Cause:

1. The local D Sams prefix matches the hosted storefront credential.
2. The local signing secret is not the issued secret.
3. Production D Sams currently authenticates; catalogue unavailability is the unpublished storefront plus undeployed recruitment routes.
4. Recruitment intake uses the existing storefront HMAC credential. It does not require a distinct storefront capability.

Resolution used for proof: disposable local credentials against local BOMI and local Postgres. Production secrets were left unchanged.

If a later hosted BFF check fails after deploy, the smallest safe action is to confirm the production D Sams server-side secret is the issued storefront secret. Do not widen permissions or rotate unless that confirmation fails.

The first disposable BFF POST also failed with `signature_invalid` because optional `currentRole` / `portfolioUrl` were signed as `undefined`/`null` while JSON omitted those keys. The BFF now signs the same body it sends.

---

## 3. Successful disposable D Sams-to-BOMI persistence evidence

`scripts/database/recruitment-63839-bff-e2e.mjs` ran against local Postgres `127.0.0.1:54329`, local BOMI `:4010` and local D Sams `:3010`.

Result: **28/28 passed, 0 failed**. Evidence: `docs/implementation/BOMI-DSAMS-CAREERS-63839-E2E-EVIDENCE.json`.

| Check | Result |
| --- | --- |
| BFF openings lists published fixture only | 200, count 1 |
| BFF persist with disposable PDF CV | 201, `APP-55F3DA0D239E`, `cvStored=true` |
| Same idempotency key replay | 201, same reference, `replayed=true` |
| Application row in BOMI | 1 row |
| CV magic-byte mismatch | 400 |
| Disposable records and local CV files removed | cleaned |

The acknowledgement reference was a genuine BOMI `APP-[A-F0-9]{10,16}` value after persistence.

Local BFF against current production BOMI still cannot persist, because hosted recruitment routes are absent. A disposable POST to local D Sams using production BOMI returned 503 and “Your details have not been recorded.”

---

## 4. Migration validation, exact hosted SQL and rollback plan

Validated on a fresh local database `bomi_recruitment_63839` at `127.0.0.1:54329`. Production was not used.

`scripts/database/recruitment-63839-migration-verify.mjs`: **migration passed, rollback passed**.

Applied order:

1. Existing storefront/workforce schema files from `scripts/database/storefront-commerce-schema.mjs`
2. `database/migrations/0058_recruitment.sql`
3. `database/functions/009_recruitment.sql`
4. `database/policies/034_recruitment_rls.sql`
5. `database/rollback/recruitment_63839_rollback.sql`

Verified:

- Recruitment tables and three permissions exist after apply
- Application RLS is forced
- Workforce and storefront tables remain
- Rollback removes recruitment objects and leaves `workforce_members`

Hosted inspection: recruitment tables absent; workforce tables present. `0057_commerce_limited_availability.sql` is unrelated and must not be applied as part of recruitment.

Exact hosted SQL, not applied:

- `database/migrations/0058_recruitment.sql`
- `database/functions/009_recruitment.sql`
- `database/policies/034_recruitment_rls.sql`
- Sequence notes: `database/hosted/recruitment_63839_apply.sql`
- Grants after administrator naming: `database/hosted/recruitment_63839_grants.sql`

`0058` `CREATE TABLE` statements are not idempotent. Apply once, as database owner, after the pre-checks in the hosted sequence file.

Rollback/recovery:

- Use `database/rollback/recruitment_63839_rollback.sql` only with owner approval and only if hosted recruitment holds no production applicant records, or after an approved export.
- Rollback does not modify workforce tables.
- If apply fails mid-sequence, do not enable intake. Re-run verification queries, then either complete the remaining files or roll back.

Do not apply these migrations or grants without explicit approval.

---

## 5. Private CV upload, retrieval and authorization evidence

Live evidence-bucket writes were not performed. Local BOMI R2 credential values are empty. Hosted Render has R2 names configured, but the existing evidence bucket is not assumed suitable for CVs.

Isolated proof used `BOMI_RECRUITMENT_LOCAL_OBJECT_DIR`, which is disabled when `NODE_ENV=production`.

| Requirement | Evidence |
| --- | --- |
| Valid CV upload succeeds | BFF 201, `cvStored=true` |
| Type, size and magic-byte validation | BFF 400 on mismatched PDF bytes; BOMI HTTP test 400 |
| Objects stored privately | local disposable disk under tenant/recruitment prefix; download `public=false` |
| Unauthorized retrieval denied | unsigned local token 403; tenant B download 404 |
| Authorized reviewer access | tenant A download 200 and PDF bytes returned |
| Signed access expires | 1-second URL returned 403 `download_expired` |
| Withdrawal / retention | withdrawal removed document metadata; retention endpoint exists after rejected/withdrawn |
| No public object URL | download URL was a signed local path, not an R2 public URL |

Hosted CV storage still needs owner approval of a private bucket, retention and reviewer access. A dedicated private recruitment bucket is the safer choice unless the owner confirms the current evidence bucket is private, non-public and retention-compatible.

Additional hosted environment names if a separate bucket is approved: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Values must stay server-side. Do not place disposable CVs in the live bucket without approval.

---

## 6. Recruitment Management acceptance results

Operator HTTP acceptance on disposable data, plus Management UI typecheck:

| Administrator action | Result |
| --- | --- |
| Stage counts / overview | 200 |
| Applications register | persisted BFF application visible |
| Application detail, notes, history | documents and events present |
| Private CV download | authorized 200 |
| Assign reviewer | 201 |
| Notes, interview outcome, offer decision | 201 |
| Shortlist, interview, offer, reject/withdraw path | stage transitions 201; withdrawal 201 |
| Opening list including drafts | 200, drafts visible to operators only |
| Tenant isolation | tenant B cannot read or download tenant A records |

`apps/web` typecheck passed. `/management/recruitment` pages cover overview, register, detail, openings, publication status and hire confirmation. Hosted Management UI was not exercised because recruitment is undeployed and this mandate did not authorize a production deploy.

---

## 7. Hire-to-onboarding confirmation test

Isolated environment, no hosted Supabase service role, no invitation sent, no workforce member created.

| Step | Result |
| --- | --- |
| Mark Hired | 201; `hired_workforce_member_id` null; workforce member count unchanged at 0 |
| Prepare onboarding | 201; `createsWorkforceRecords=false` |
| Confirm without `workforce.manage_employment` | 403 `permission_denied`; no staff row |
| Confirm with employment authority and tenant grant-administration, invitation credentials unset | 503 `provisioning_not_configured`; no staff row; no invitation |

Hired remains distinct from staff. Confirmation calls the existing `onboardStaffMember` path and stops at that path’s authorization and provisioning checks.

---

## 8. D Sams desktop and mobile acceptance results

Local production build at `http://127.0.0.1:3010`, pointed at current production BOMI:

| Check | Result |
| --- | --- |
| Desktop `/careers` | branding retained; “Vacancies unavailable”; applications closed |
| Mobile 375px `/careers` | `scrollWidth=375`; no horizontal overflow; collapsed nav opens |
| Demonstration copy | absent locally |
| `/careers/baker` | “This vacancy is not open.” HTTP 404 from curl |
| `/careers/privacy` | draft notice, “not an approved privacy policy” |
| Signing secret in `.next/static` | 0 hits |
| `dsams-demo-job-applications` in client static | absent |
| Failed submit | 503, no reference, details not recorded |

Live `https://dsamsovenandtable.com/careers` still shows 8 demonstration roles and “Submit demonstration application”. That live page remains undeployed for this work. The replacement must go live only after hosted intake is proven, and the demonstration workflow must not remain after that cutover.

D Sams unit tests: **74/74 passed**. Typecheck passed.

---

## 9. Privacy and vacancy approval register

Draft materials for owner review. This wording is **not** legally approved.

### Proposed applicant privacy notice

Version: `draft-owner-review-2026-12-21`  
Public draft page: `/careers/privacy`

The notice states that it is prepared for owner and legal review. It covers recipient, purpose, private CV handling, reviewer access, unapproved retention, and correction/deletion subject to owner-confirmed contact.

### Consent wording

> I have read the applicant privacy notice and consent to D Sams Oven & Table processing this application for recruitment.

### Proposed retention and deletion, pending approval

- Unsuccessful applications: retain only through the recruitment decision plus any legally required period. Proposed starting point for owner decision: 6 months after rejection or withdrawal, unless a complaint or legal hold applies.
- Hired applications: retain according to the later employment record rules after onboarding.
- CV objects: delete on withdrawal or rejection, or through the retention-expiry operator action.
- Applicants request correction or deletion through an owner-confirmed contact. Proposed contact pending confirmation: `hello@dsamsovenandtable.com`.

### CV handling

PDF, DOC or DOCX, 5 MB, declared type plus magic bytes. Stored privately. Reviewers open a short-lived signed URL after recruitment authorization. No public object URL.

### Eight-role vacancy approval register

None of these roles is approved or published. Salary is unconfirmed for every role. Opening count in the draft pack is `1` and is unconfirmed.

| Role | Draft employment type | Draft hours / pattern | Draft location | Openings | Owner decisions required |
| --- | --- | --- | --- | --- | --- |
| Baker | Full-time | Early shifts, including weekends | Court Area Okposi, Ohaozara LGA | 1 | Approve title, salary, type, hours, location, count, copy; then publish or withhold |
| Chef | Full-time | Shift-based, including weekends | Court Area Okposi, Ohaozara LGA | 1 | Same |
| Head Chef | Full-time | Leadership role; flexible schedule including weekends | Court Area Okposi, Ohaozara LGA | 1 | Same |
| Waitress | Full-time | Shift-based, including weekends | Court Area Okposi, Ohaozara LGA | 1 | Same |
| Waiter | Full-time | Shift-based, including weekends | Court Area Okposi, Ohaozara LGA | 1 | Same |
| Cashier | Full-time | Shift-based, including weekends | Court Area Okposi, Ohaozara LGA | 1 | Same |
| Supervisor — HR, Training & Operations | Full-time leadership | Rotational leadership schedule including weekends | Court Area Okposi, Ohaozara LGA | 1 | Same |
| Cleaner | Full-time | Shift-based, including weekends | Court Area Okposi, Ohaozara LGA | 1 | Same |

Technical deployment can proceed with **zero published openings**. The careers page can then truthfully say that no vacancies are currently available.

---

## 10. Exact production environment and deployment requirements

Do not change these without approval. Names only.

### BOMI Render `srv-dcbdslflk1mc73d6v2qg`

Already present: `DATABASE_URL_APP`, `STOREFRONT_CREDENTIAL_KEYS`, `STOREFRONT_CREDENTIAL_KEY_VERSION`, `SUPABASE_*`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.

Required for recruitment deploy, still absent or to be confirmed:

| Name | Intended value / source |
| --- | --- |
| `BOMI_RECRUITMENT_PUBLIC_INGRESS` | omit or `0` until Phase 4; set `1` only after privacy approval and technical gates |
| `R2_BUCKET` | owner-approved **private** CV bucket; do not assume the evidence bucket |
| `NODE_ENV` | production, so the disposable local CV store stays disabled |

Do not set `BOMI_RECRUITMENT_LOCAL_OBJECT_DIR` in production.

### D Sams server-side

| Name | Intended value / source |
| --- | --- |
| `BOMI_API_URL` | `https://bomi-gtxf.onrender.com` |
| `BOMI_STOREFRONT_KEY_PREFIX` | existing hosted D Sams prefix |
| `BOMI_STOREFRONT_SIGNING_SECRET` | issued storefront secret already used by production D Sams; not the 15-character local value |

Browser bundles must continue to exclude the signing secret.

### Deploy order after approval

1. Apply `0058`, then `009`, then `034`.
2. Insert named administrator recruitment grants.
3. Deploy BOMI API with public intake disabled.
4. Deploy BOMI Management UI.
5. Verify hosted Management access and tenant isolation.
6. Deploy D Sams BFF/frontend, replacing demonstration handling.
7. Confirm production BFF authentication with the issued storefront secret.
8. Run one disposable hosted application, then delete the test record and CV.
9. Keep intake disabled until privacy approval.
10. Enable `BOMI_RECRUITMENT_PUBLIC_INGRESS=1` only after Phase 4 gates.
11. Publish openings only after vacancy approval.

BOMI Render auto-deploys `main`. Do not push recruitment commits until deploy is authorized.

---

## 11. Deployment phases completed and remaining

| Phase | Status |
| --- | --- |
| Phase 1 — Local and isolated validation | **Completed.** Migrations, rollback, unit/HTTP tests, BFF persistence, private CV proof, Management HTTP acceptance, hire boundary. |
| Phase 2 — Hosted infrastructure preparation | **Completed as preparation.** Exact SQL, grants template, env names, order and rollback are ready. Hosted apply is not authorized. |
| Phase 3 — Hosted activation after approval | **Not started.** Requires explicit approval for migrations, grants, deploys and disposable hosted e2e. |
| Phase 4 — Public intake activation | **Not started.** Requires privacy/consent/retention approval. Vacancy publication is separate. Intake flag stays off. |

---

## 12. Owner approvals required

| Decision | Consequence if approved | Consequence if withheld |
| --- | --- | --- |
| Apply hosted `0058` / `009` / `034` | Recruitment schema exists on hosted BOMI | Hosted intake cannot start |
| Grant `recruitment.read/manage/hire` to named D Sams administrators | Management can review applications | Applications cannot be reviewed in hosted BOMI |
| Approve private CV bucket and retention | Hosted CV upload/download can be proven | CV applications cannot complete privately |
| Commit and deploy BOMI API and Management UI | Hosted recruitment routes and UI become available | Live careers cannot replace demonstration handling |
| Deploy D Sams BFF/frontend | Live site can stop demonstration handling | Live site continues to show demonstration applications |
| Confirm production D Sams uses the issued storefront secret | BFF can authenticate to hosted BOMI | Hosted persistence will fail closed |
| Approve privacy notice, consent, retention and correction contact | Public intake may be considered | Keep `BOMI_RECRUITMENT_PUBLIC_INGRESS` off; careers can show no openings or unavailable |
| Approve each of the eight vacancies, including salary, type, location, hours and count | That opening may be published | Keep the opening unpublished |
| Enable public intake after the gates above | Live careers can receive real applications | No real applications are recorded |
| Optional later: publish storefront catalogue | Unrelated to recruitment table creation; catalogue publication is a separate commerce decision | Storefront catalogue remains unpublished |

---

## Test counts

| Suite | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| Recruitment domain + hire unit | 8 | 0 | 0 |
| Recruitment HTTP disposable Postgres | 6 | 0 | 0 |
| Migration verify + rollback | passed | 0 | 0 |
| D Sams unit | 74 | 0 | 0 |
| D Sams BFF e2e | 28 | 0 | 0 |
| BOMI server typecheck/build | passed | 0 | 0 |
| BOMI web typecheck | passed | 0 | 0 |
| D Sams typecheck/build | passed | 0 | 0 |
| Local desktop/mobile careers browser | passed | 0 | 0 |

Not run / not claimed:

- Hosted Management browser session
- Hosted private R2 CV put/get
- Full D Sams Playwright suite in this mandate
- Production BFF persistence, because hosted recruitment is undeployed

Unresolved exceptions:

- Live careers still demonstration content
- Hosted recruitment schema absent
- Privacy and vacancies unapproved
- Local `.env.local` signing secret is not the issued secret
- Hosted CV bucket suitability unconfirmed

No hosted migration, grant, credential rotation, production env change, public intake, vacancy publication, real application, invitation or paid infrastructure change was made.
