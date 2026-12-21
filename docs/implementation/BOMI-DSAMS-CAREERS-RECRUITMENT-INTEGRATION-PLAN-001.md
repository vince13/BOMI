# BOMI D Sams Careers-to-Recruitment Integration Plan

Status: prepared for owner review. Not applied to hosted databases. Public intake remains disabled.

## Recommended architecture

```
D Sams Careers Website
  → D Sams BFF (server-only storefront signing)
    → BOMI signed storefront recruitment API
      → BOMI Recruitment (system of record)
        → confirmed hire
          → existing workforce onboarding
```

The public website continues to present roles and collect applications. BOMI stores applications, stages, notes, documents and hiring decisions. A candidate never receives a BOMI operator credential, signing secret or administrative API.

## Distinctions that must stay intact

| Concept | BOMI record | Must not be treated as |
| --- | --- | --- |
| Recruitment opening | `recruitment_openings` | Workforce `positions` |
| Candidate | Application contact fields | Workforce member |
| Application | `recruitment_applications` | Employment record |
| Hired applicant | Application stage `hired` | Already onboarded employee |

Marking an application Hired does not create a workforce member, employment, login, assignment or invitation. Those records are created only after an administrator reviews the suggested onboarding payload and confirms `POST /api/v1/recruitment/applications/:id/confirm-onboarding`, which reuses `onboardStaffMember`.

## Positions migration path

1. Keep the existing D Sams static careers listings and page presentation.
2. Create matching BOMI openings only after the business approves the live role copy. Do not invent salaries, terms or new vacancies.
3. Publish approved openings in BOMI.
4. Switch the D Sams careers read path to published BOMI openings, with the current static listings as fallback until the published set is complete.
5. Leave unpublished or unapproved roles off the live intake path.

## Website changes still required

The nested D Sams site was left intact in this mandate. Later, after approval:

- Add a server-only BFF route such as `POST /api/storefront/recruitment/applications`.
- Sign the BOMI request with the existing storefront credential. Never put that secret in browser JavaScript.
- Keep the current form fields, then add approved privacy/consent wording and, later, private CV upload.
- Stop writing applications to `localStorage`.
- Show a real acknowledgement reference from BOMI.
- Read published openings from BOMI only after the migration step above.

## BOMI changes prepared locally

- Migration `database/migrations/0058_recruitment.sql`
- Functions `database/functions/009_recruitment.sql`
- RLS `database/policies/034_recruitment_rls.sql`
- Operator API `/api/v1/recruitment/*`
- Signed public API `/api/v1/storefront/recruitment/*`, gated by `BOMI_RECRUITMENT_PUBLIC_INGRESS=1`
- Management screens under `/management/recruitment`

## Production approvals required

- Apply 0058, 009 and 034 to the hosted database.
- Grant `recruitment.read`, `recruitment.manage` and `recruitment.hire` to authorised D Sams administrators.
- Approve applicant privacy notice, consent wording and retention/deletion rules.
- Approve CV storage in the private evidence bucket, never the public commerce bucket.
- Enable public ingress and deploy API plus web.
- Authorise the D Sams BFF and careers-form switch.
- Do not create real applicant records or send candidate communications until that approval.

## Security notes

- Storefront credentials stay on the D Sams server.
- Public catalogue and order APIs do not expose recruitment data.
- Duplicate active applications for the same business, opening and email are rejected.
- Idempotent retries reuse the original acknowledgement when the request fingerprint matches.
- Internal notes are operator-only.
- CVs must use private object keys under `tenants/{tenantId}/recruitment/...`.
