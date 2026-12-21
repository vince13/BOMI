# BOMI D Sams Careers Productionisation Report

Mandate: **63838**  
Date: 21 December 2026  
Scope: local implementation, tests, documentation and hosted activation preparation  
Hosted migrations, grants, public ingress, production deploy, opening publication and real candidate processing: **not performed**

## Verdict

**IMPLEMENTED WITH EXCEPTIONS**

Local careers no longer present demonstration recruitment. Public pages list only published BOMI openings, refuse unpublished role URLs, and submit applications through a server-side BFF. BOMI remains the recruitment system of record. The eight existing role write-ups stay unpublished pending owner approval. Hosted activation, privacy approval, private CV storage proof, and live-site cutover remain gated.

This is not `PRODUCTION-READY — AWAITING HOSTED ACTIVATION AND OWNER APPROVAL` because several operational proofs are still incomplete: successful website-to-BOMI persistence through the D Sams BFF, private R2 CV put/download, and hosted management review. It is not `BLOCKED` because the local architecture, UI, tests and activation plan are in place.

---

## 1. Demonstration language and behaviours found, and replacements

### Found on the live public careers experience

Inspected `https://dsamsovenandtable.com/careers` and `/careers/baker` on 21 December 2026. Production is undeployed for this mandate, so the live site still contains the previous demonstration implementation:

- “This build has no recruitment backend.”
- “Submit demonstration application”
- Applications “saved locally”
- Role pages serving the eight static demonstration listings, including Baker
- Browser `localStorage` key `dsams-demo-job-applications`
- Demonstration references of the `DS-JOB-` family
- Demonstration declaration/consent that the application would not be received by D Sams
- Preview/demonstration disclaimers that role specifications required later approval

Those live findings are recorded so the cutover is explicit. They were removed from the local careers implementation.

### Found and replaced in the local careers implementation

| Previous demonstration behaviour | Replacement |
| --- | --- |
| Static eight roles published as if live | Public pages read only published BOMI openings. The eight write-ups remain an internal draft pack in `src/data/careers.ts`. |
| “These role specifications are demonstration content prepared for the website preview.” | Removed. Unpublished roles are simply not listed. |
| “Requirements, employment terms and final role scope require approval by D Sams before live recruitment.” | Removed. Public copy talks about published vacancies or honest unavailability. |
| “This build has no recruitment backend.” | Removed. Applications go through `/api/careers/applications` to BOMI. |
| Local-only submit and `DS-JOB-` references | Browser POSTs FormData to the D Sams BFF. Success requires a BOMI `APP-[A-F0-9]{10,16}` reference. |
| Demonstration declaration that D Sams would not receive the application | Applicant consent plus draft privacy notice `draft-owner-review-2026-12-21`. |
| Claims that applications stay in the browser | Confirmation states the application was recorded. Failure states it was not recorded. |
| `/careers/baker` as a live role page | HTTP 404, `noindex`, heading “This vacancy is not open.” |
| Sitemap advertising `/careers/baker` | Sitemap lists `/careers` and only published opening slugs. |
| Footer “Hiring” badge regardless of real vacancies | Badge appears only when published openings exist. |

Rendered local `/careers` HTML contains no `demonstration`, `DS-JOB-`, `localStorage` application store, or “no recruitment backend”. Remaining `preview` matches are SEO `max-image-preview` metadata. Remaining `placeholder` matches are ordinary search/form input placeholders.

Search terms such as `demo`, `localStorage` and `DS-DEMO-` still exist on non-careers commerce, enquiry and cart surfaces. Those are outside this careers mandate unless they appear on the careers experience. The local careers pages inspected in the browser did not show “Frontend demonstration”.

Site-wide draft policy labels such as “Privacy (draft)” remain because those notices are still unapproved. The careers applicant notice is separately flagged as unapproved.

---

## 2. Status of the eight existing roles

Source: `DSams Oven & Table/src/data/careers.ts`. Useful existing copy was preserved as an **internal draft review pack**. None of these roles were invented as live vacancies. No salaries, benefits or new vacancies were added. All eight require owner approval before publication.

| Role | Slug | Internal status | Public publication | Owner decision |
| --- | --- | --- | --- | --- |
| Baker | `baker` | Unapproved draft | Not published | Approve, revise or withhold |
| Chef | `chef` | Unapproved draft | Not published | Approve, revise or withhold |
| Head Chef | `head-chef` | Unapproved draft | Not published | Approve, revise or withhold |
| Waitress | `waitress` | Unapproved draft | Not published | Approve, revise or withhold |
| Waiter | `waiter` | Unapproved draft | Not published | Approve, revise or withhold |
| Cashier | `cashier` | Unapproved draft | Not published | Approve, revise or withhold |
| Supervisor — HR, Training & Operations | `supervisor-hr-training-operations` | Unapproved draft | Not published | Approve, revise or withhold |
| Cleaner | `cleaner` | Unapproved draft | Not published | Approve, revise or withhold |

Draft copy currently includes employment type, work pattern, location, responsibilities, requirements and “openings: 1”. Those fields are **not owner-approved employment terms**. They must not be published until the business confirms them.

No role is classified as approved-and-open or approved-but-not-recruiting, because none has owner approval.

Public pages do not fall back to this pack. If BOMI is unavailable, the careers page shows “Vacancies unavailable”. If BOMI is ready and empty, it shows that there are no published vacancies.

---

## 3. D Sams website changes

The existing visual identity, navigation and careers presentation were retained.

Public routes:

- `/careers` — published vacancies, honest empty/unavailable states, application panel
- `/careers/[slug]` — published opening only
- `/careers/privacy` — draft applicant privacy notice, `noindex`
- `/careers/not-open` — unpublished vacancy page used to return HTTP 404

Server routes:

- `GET /api/careers/openings` — catalogue JSON; 503 when BOMI cannot be read
- `POST /api/careers/applications` — validates the form, signs the BOMI request server-side, uploads a CV only after persistence

BFF and client:

- Browser never receives `BOMI_STOREFRONT_SIGNING_SECRET`
- Production client bundle `.next/static` contains neither the signing secret nor `dsams-demo-job-applications`
- Applications POST `multipart/form-data` to this origin; the BFF sends signed JSON to BOMI
- CV upload to BOMI is signed JSON base64 because storefront HMAC covers JSON bodies
- Idempotency key is required
- Success acknowledgement is accepted only when the reference matches `APP-[A-F0-9]{10,16}`
- Failed persist returns 503 with no reference: “The application could not be submitted. Please try again. Your details have not been recorded.”
- Upstream Nest messages such as `Cannot POST /api/v1/storefront/recruitment/applications` are not shown to candidates
- If a CV is supplied and private storage fails, the BFF does not claim full success

Form fields retained or completed:

- Position applied for
- Applicant name, phone, email, location
- Relevant experience, availability, current role
- Optional portfolio URL
- CV upload: PDF, DOC, DOCX, 5 MB, type and magic-byte check
- Additional message
- Explicit consent to the draft applicant privacy notice

Unpublished `/careers/baker` currently returns 404 with `x-robots-tag: noindex, nofollow`. Desktop and 375px mobile careers pages kept D Sams branding, collapsed mobile navigation, and no horizontal overflow in the mobile check (`scrollWidth` 375).

README careers rows were updated so they no longer describe a local-only application form.

---

## 4. BOMI recruitment API, schema, permissions and Management UI

Prepared locally and **unapplied on hosted BOMI**.

Schema and policy files:

- `database/migrations/0058_recruitment.sql`
- `database/functions/009_recruitment.sql`
- `database/policies/034_recruitment_rls.sql`

Permissions, distinct from workforce grants:

- `recruitment.read`
- `recruitment.manage`
- `recruitment.hire`

These live on `recruitment_permission_grants`, scoped to a business/node. Workforce permissions do not open candidate records.

Records remain separate:

- `recruitment_openings` is not a workforce position
- `recruitment_applications` is not employment
- Hired is not onboarded

Public signed API: `/api/v1/storefront/recruitment/*`

- `GET openings` and `GET openings/:slug` return published openings only and are not gated by intake
- `POST applications` and CV upload require `BOMI_RECRUITMENT_PUBLIC_INGRESS=1`
- Duplicate active applications for the same business, opening and email return 409
- Matching idempotent retries replay the original acknowledgement

Operator API: `/api/v1/recruitment/*`

- Overview counts by stage
- Openings list/create/update
- Applications register and detail
- Assign reviewer, private notes, stage changes
- Interview outcome and offer decision on notes
- Reject/withdraw with reason
- Document download intent
- Prepare onboarding and confirm onboarding

Management UI: `/management/recruitment`

- Totals and applications by stage
- Draft, published and closed openings
- Create/edit openings
- Applicant details, CV download, notes, stage, reviewer, history
- Hire-to-onboarding confirmation

The web proxy allows `PATCH /api/bomi/recruitment/openings/:id`. CSRF uses `x-bomi-request: 1`.

Hosted evidence on 21 December 2026:

- `GET https://bomi-gtxf.onrender.com/health` → ok
- `GET https://bomi-gtxf.onrender.com/api/v1/storefront/recruitment/openings` → 404 `Cannot GET /api/v1/storefront/recruitment/openings`

Hosted recruitment is therefore still inactive.

---

## 5. Application persistence and duplicate/retry evidence

Disposable local Postgres `127.0.0.1:54329`, fixtures `fixture-published`, `fixture-draft`, `fixture-closed`. No real candidates.

Re-run of `scripts/database/recruitment-63838-disposable-test.mjs` on 21 December 2026: **6/6 passed**.

| Check | Result |
| --- | --- |
| Public listing returns only `fixture-published` | Pass |
| Draft and closed openings cannot be applied to | 400, “Choose a published opening.” |
| Successful persist | 201, reference `APP-38DAC1330963` |
| Same idempotency key replay | Same reference, `replayed: true` |
| Second application, same email and opening | 409, one stored row |
| Application appears in tenant A register | Pass |
| Intake disabled | 503, no reference |
| Tenant B list of applications | Empty |
| Invalid CV bytes | 400, content-type mismatch |
| Mark hired | `hired_workforce_member_id` null; workforce member count unchanged |

Local D Sams BFF against current production BOMI:

- `POST /api/careers/applications` with a disposable payload returned **503** and no reference
- Candidate message did not include `Cannot POST`
- Missing idempotency key returned 400
- Form on `/careers` is closed while vacancies cannot be loaded, so a candidate cannot be shown a false success

Successful website-to-BOMI persistence through the D Sams BFF was **not** proven in this environment, because local D Sams is pointed at production BOMI and hosted recruitment routes are unapplied. Persistence was proven at the BOMI HTTP/database boundary.

Unit tests: recruitment domain and hire boundary **8/8**. D Sams unit tests **74/74**, including “careers service no longer lists demonstration roles or stores applications locally”.

---

## 6. Private CV storage and access-control evidence

Implemented:

- Allowed types PDF/DOC/DOCX, max 5 MB
- Server-side declared-type and magic-byte checks on both D Sams BFF and BOMI
- Object key `${tenantId}/recruitment/${applicationId}/${documentId}`
- Bucket check rejects `public`
- One CV per application
- Operator download uses a short-lived private intent after recruitment authorisation
- Public catalogue/order APIs are not used for CVs

Proven:

- Invalid disposable bytes rejected with 400
- Documents table requires a non-public bucket and tenant-prefixed object keys

Not proven end-to-end:

- Successful private R2 put of a disposable CV
- Authorised download of that object
- Unauthorised tenant denial of a stored object

R2 credentials exist locally. This mandate did not write disposable CVs into the hosted evidence bucket. Hosted CV storage remains an activation check.

Tenant isolation of application **records** was proven: tenant B could not see tenant A applications.

---

## 7. Privacy and consent wording requiring approval

Prepared, **not approved**. Version: `draft-owner-review-2026-12-21`.

Applicant-facing notice: `/careers/privacy`

The notice states that it is prepared for owner and legal review and is not an approved privacy policy. It covers:

- Who receives and processes the application: D Sams Oven & Table; recorded in BOMI
- Why information is collected: assess a published vacancy, contact the applicant, keep an auditable record
- CV handling: private storage, no public URL, authorised reviewers through BOMI
- Access: authorised D Sams administrators with recruitment permissions; other businesses cannot read or change D Sams applications
- Retention: period requires owner and legal approval
- Correction or deletion: applicant may ask, subject to legal obligations; contact route requires owner confirmation

Consent checkbox:

> I have read the applicant privacy notice and consent to D Sams Oven & Table processing this application for recruitment.

Owner/legal decisions still required:

- Approve or replace the notice and consent
- Set a retention period
- Confirm the correction/deletion contact route
- Confirm the legal entity and privacy contact
- Approve CV storage location and reviewer access
- Approve whether unsuccessful applications are deleted, anonymised or retained

The form currently tells candidates the full notice is awaiting owner and legal approval. Live recruitment should not open until that approval exists.

---

## 8. Hire-to-workforce handoff evidence

Required sequence is implemented:

1. Application received
2. Application reviewed
3. Candidate marked Hired
4. Administrator reviews proposed onboarding details
5. Administrator explicitly confirms onboarding
6. BOMI calls existing `onboardStaffMember`

`prepareHireOnboarding` returns suggested name, email and scope and sets `createsWorkforceRecords: false`. It refuses applications that are not Hired.

`confirmHireOnboarding` is the only recruitment path that creates workforce records, and only after Hired.

Evidence:

- `hireCreatesWorkforceRecords()` is false
- Disposable HTTP test marked the fixture application Hired and found no new workforce member and a null `hired_workforce_member_id`
- Management copy states that a hired applicant is not a workforce member until onboarding is confirmed

`confirm-onboarding` was not executed in the disposable HTTP suite. That remains an activation/acceptance check after hosted grants exist.

---

## 9. Test results and known exceptions

Passed:

- D Sams typecheck, production build, 74 unit tests
- BOMI web and server typecheck
- Recruitment unit tests 8/8
- Disposable recruitment HTTP tests 6/6
- Local `/careers` 200, no demonstration copy
- Local `/careers/baker` 404, “This vacancy is not open.”, no apply form
- Local `/careers/privacy` 200, owner-review wording
- Failed BFF submit 503, no reference, no upstream route leak
- Browser localStorage has no `dsams-demo-job-applications`
- Careers Playwright: unpublished baker, non-demo form, and privacy notice passed on mobile, tablet and desktop
- Desktop careers footer test passed
- Sitemap no longer includes `/careers/baker`

Exceptions:

- Live `https://dsamsovenandtable.com/careers` still serves demonstration content because this work is undeployed
- Local D Sams storefront status against production BOMI is `authentication_failed`; catalogue requests return 503. Secrets were not rotated
- Careers Playwright footer tests on mobile and tablet failed **after** careers assertions succeeded, because `/api/storefront/catalogue` returned 503
- SEO sitemap tests failed because product URLs such as `party-jollof-rice` were absent while the catalogue was unavailable
- Some SEO browser-health tests failed on catalogue 503 or checkout-context 401
- Successful BFF-to-BOMI application persist was not shown locally against production
- Successful private R2 CV store/download was not shown
- Management UI could not be exercised against hosted recruitment because those routes are absent
- Confirm-onboarding was not run against a disposable hired application
- Privacy wording, retention and the eight roles remain unapproved

No real candidate application was submitted. No external communication was sent.

---

## 10. Hosted activation plan and remaining owner decisions

Stop here. The following actions are **not authorised** by mandate 63838 and were not performed.

Identity in force:

- Storefront `127c440f-a853-4794-a00b-53dacaed8564`
- Slug `dsams-oven-and-table`
- Tenant `b98b020f-3696-4309-bf8d-30870d0890fa`
- Business `4f7342ef-3379-48dc-94df-ec7c6329c752`

### Owner decisions required first

1. Approve, revise or withhold each of the eight draft roles, including employment type, hours, location and “openings: 1”.
2. Approve the applicant privacy notice, consent, retention period and correction/deletion contact.
3. Approve private CV storage in the evidence bucket.
4. Name the D Sams administrators who should receive `recruitment.read`, `recruitment.manage` and `recruitment.hire` on the D Sams business.
5. Authorise hosted schema, API/web deploy, D Sams website deploy, opening publication and later public intake.
6. Repair or confirm the production D Sams storefront credential if `authentication_failed` is still present at activation. Do not widen that credential beyond storefront scope.

### Exact hosted activation sequence

1. Keep `BOMI_RECRUITMENT_PUBLIC_INGRESS` unset or `0`.
2. Apply hosted `database/migrations/0058_recruitment.sql`.
3. Apply hosted `database/functions/009_recruitment.sql`.
4. Apply hosted `database/policies/034_recruitment_rls.sql`, including `bomi_app` grants and RLS.
5. Insert active `recruitment_permission_grants` for the authorised D Sams administrators at business `4f7342ef-3379-48dc-94df-ec7c6329c752`. Do not grant these through workforce permission tables.
6. Confirm `R2_BUCKET` is the private evidence bucket and is not `public`.
7. Deploy the BOMI API so `/api/v1/recruitment/*` and `/api/v1/storefront/recruitment/*` exist. Leave public intake off.
8. Deploy BOMI web so `/management/recruitment` is available to granted administrators.
9. Signed `GET /api/v1/storefront/recruitment/openings` should return `[]` until openings are published.
10. Deploy the D Sams website, including BFF routes and the careers pages from this mandate.
11. In BOMI, create **draft** openings only from owner-approved copy. Do not auto-publish the current eight drafts.
12. Publish only approved openings.
13. Confirm the public careers page lists those openings and that draft/closed slugs 404.
14. Enable `BOMI_RECRUITMENT_PUBLIC_INGRESS=1` only after intake approval.
15. Submit one disposable test application and optional disposable CV. Confirm BOMI persistence, register visibility, private CV access, idempotent retry, duplicate 409, and honest failure if intake is turned off.
16. Withdraw or otherwise close the disposable test record. Do not contact a real applicant.
17. Only then accept real candidate applications.

Do not apply hosted `0057`. Do not change production secrets unless a later authorised credential repair is approved. Do not publish openings or enable intake before the owner decisions above.

---

## Closing statement

The local careers experience now behaves as an official D Sams recruitment channel connected to BOMI, and it no longer presents demonstration applications. It is not live. Hosted activation, owner approval of roles and privacy wording, private CV storage proof, and deploy remain outstanding.
