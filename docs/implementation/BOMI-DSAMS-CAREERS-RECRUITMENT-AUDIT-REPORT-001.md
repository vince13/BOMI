# BOMI D Sams Careers-to-Recruitment Audit and Implementation Report

Date: 21 December 2026  
Scope: `https://dsamsovenandtable.com/careers` and BOMI workforce/recruitment architecture  
Production records, hosted migrations and live intake: unchanged

## Verdict

**NOT CURRENTLY INTEGRATED — IMPLEMENTATION READY**

A current D Sams careers application cannot appear in BOMI. Local reusable recruitment architecture, schema, APIs, screens and disposable tests are prepared for owner review. Production activation remains gated.

## Direct answers

### 1. Can a current D Sams careers application already appear in BOMI?

**NO.**

### 2. Where does a submitted application currently go?

It stays in the candidate’s browser `localStorage` under `dsams-demo-job-applications` for up to 7 days. The live page states that the build has no recruitment backend and that submissions are not received by D Sams. No email, BOMI API, database write or business inbox is used.

### 3. Does BOMI already have a recruitment module?

**NO** in production. Hosted BOMI has no `/api/v1/recruitment` routes and no applicant tables. A local reusable module has now been prepared and is not activated.

### 4. What existing workforce components can be reused?

- `workforce_members`, `employments`, `assignments`, `departments`, `teams`, `positions`
- `POST /api/v1/workforce/staff-onboarding` and `onboardStaffMember`
- Tenant invitations and membership provisioning
- Business-scoped grants and Access & permissions
- Private evidence/R2 storage patterns
- Audit history
- Management People & team screens
- Signed storefront BFF credentials already used for catalogue and orders

Workforce `positions` are organisational responsibilities. They are not public job openings.

### 5. What is missing?

- Recruitment openings, applications, notes, documents and history
- Recruitment permissions distinct from workforce employment authority
- Signed application intake and acknowledgements
- Duplicate and idempotency controls
- Private CV upload
- Administrator recruitment screens in production
- Approved privacy/consent/retention wording
- Website BFF wiring
- Confirmed hire-to-onboarding handoff in production

### 6. What is the recommended integration architecture?

**D Sams Careers Website → D Sams BFF → Secure Application API → BOMI Recruitment → Workforce Onboarding**

BOMI becomes the system of record. The website keeps presentation and collection. Secrets stay on the server.

### 7. What would the D Sams Administrator see and be able to do?

After grants and schema approval, `/management/recruitment` would show totals for new, under review, shortlisted, interview, offer, hired and rejected/withdrawn applications. The register would show applicant, contact, position, date, stage and reviewer. The detail screen would support review, private notes, stage changes, interview/offer records, rejection or withdrawal with a reason, and CV/document metadata. Internal notes stay private to authorised recruitment reviewers.

### 8. How would a successful applicant become an employee?

The administrator marks the application Hired. BOMI then offers **Prepare workforce onboarding**, which returns suggested name, email and scope without creating staff records. After review, **Confirm and start existing onboarding** calls the current staff-onboarding path. Only that confirmed action can create workforce, employment, invitation and assignment records.

### 9. What changes are required in the D Sams website?

Keep the current careers presentation. Later add a server BFF, stop local-only demo storage, send signed applications to BOMI, show a real acknowledgement, replace demonstration consent with approved privacy language, and optionally read published BOMI openings while preserving the current listings until that cutover is approved. This mandate did not rebuild or rewire the live careers page.

### 10. What changes are required in BOMI?

Apply the prepared recruitment schema, RLS, APIs, grants and Management screens; keep public catalogue APIs free of applicant data; store CVs privately; reuse workforce onboarding only after confirmed hire.

### 11. What migrations, credentials or production approvals are needed?

- Hosted apply of `0058_recruitment.sql`, `009_recruitment.sql` and `034_recruitment_rls.sql`
- Recruitment grants for authorised administrators
- Existing D Sams storefront signing credential, used only by the BFF
- `BOMI_RECRUITMENT_PUBLIC_INGRESS=1` only after approval
- Privacy, consent, retention and CV-storage approval
- No new public R2 bucket and no browser-exposed BOMI secret

### 12. What is the estimated implementation scope and remaining risk?

Local foundation is in place. Remaining work is owner-approved migration, grants, website BFF, privacy wording, private CV upload, deploy and hosted acceptance. Main risks are premature public intake, treating a job opening as a workforce position, converting candidates into staff too early, and storing CVs on a public URL.

## Careers page audit

Inspected live pages:

- `https://dsamsovenandtable.com/careers`
- `https://dsamsovenandtable.com/careers/baker`
- `https://dsamsovenandtable.com/privacy`

Findings:

- Eight roles come from static website content in `DSams Oven & Table/src/data/careers.ts`.
- Roles are demonstration listings, not BOMI-managed openings.
- An application form exists on `/careers` and each `/careers/[slug]` page.
- Fields: role, full name, phone, email, location, experience, availability, optional current role, optional CV/portfolio URL, message, demonstration declaration.
- No file input is present. The page says CV upload will come with a hiring backend.
- Submission writes browser storage only.
- Confirmation is shown locally with a `DS-JOB-` demonstration reference.
- Duplicate prevention is limited to local reference collision, not business receipt.
- Privacy language is a draft placeholder. The form asks the candidate to confirm the application will not be received by D Sams.
- Retention is 7-day browser expiry plus a local clear control.

No fabricated application was submitted into a real recruitment workflow.

## Submission-path evidence

- Live HTML contains “This build has no recruitment backend.”
- Live careers chunk `3975-ce243ac0145fe7c2.js` writes `dsams-demo-job-applications` and returns a `DS-JOB` reference.
- `GET https://dsamsovenandtable.com/api/storefront/applications` → 404
- `GET https://dsamsovenandtable.com/api/careers` → 404
- `GET https://bomi-gtxf.onrender.com/api/v1/recruitment/applications` → 404
- `GET https://bomi-gtxf.onrender.com/api/v1/storefront/applications` → 404
- Existing site test `DSams Oven & Table/tests/careers.spec.ts` asserts demonstration submit transmits nothing.

## BOMI workforce audit

Production and source currently provide workforce structure and onboarding, not recruitment:

- Tables: `departments`, `teams`, `positions`, `workforce_members`, `employments`, `assignments`, `workforce_permission_grants`
- APIs: `/api/v1/workforce/*`, including `staff-onboarding`
- UI: `/management`, `/management/people`, `/management/access`
- Permissions: `workforce.read`, `workforce.manage_structure`, `workforce.manage_employment`
- Evidence: private R2 upload/download intents
- Public storefront API: catalogue, delivery, quotes, orders, payments, notification opt-out. No applications.

## Local implementation prepared

- `packages/validation/src/recruitment.ts`
- `database/migrations/0058_recruitment.sql`
- `database/functions/009_recruitment.sql`
- `database/policies/034_recruitment_rls.sql`
- `apps/server/src/modules/recruitment/application/*`
- `apps/server/src/api/recruitment.controller.ts`
- `apps/server/src/api/recruitment-public.controller.ts`
- `apps/web/src/app/(app)/management/recruitment/*`
- Disposable fixture `apps/server/test/fixtures/recruitment-disposable.json`

Public intake stays off unless `BOMI_RECRUITMENT_PUBLIC_INGRESS=1`.

## Test evidence

- Domain and hire-boundary unit tests: 14 passed
- Validation, server and web typecheck: passed
- Hosted migration: not applied
- Production applicant records: not created
- D Sams careers page: not rebuilt

## Remaining owner decisions

Approve live role copy, privacy notice, retention, CV handling, hosted migration, recruitment grants, BFF wiring and public ingress before any real candidate data is accepted.
