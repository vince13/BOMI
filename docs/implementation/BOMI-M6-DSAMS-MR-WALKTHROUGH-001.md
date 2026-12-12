# BOMI — M6 D Sams MR walkthrough (production PWA)

**Tracker:** [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md) steps **6.19**, **6.23**  
**Tenant:** `b98b020f-3696-4309-bf8d-30870d0890fa` · **Business:** `4f7342ef-3379-48dc-94df-ec7c6329c752`  
**Production PWA:** `https://bomi-murex.vercel.app` (or current `BOMI_PRODUCTION_PWA_URL`)

## Before the MR

| Check                     | Command / action                                                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API deployed              | `pnpm m6:deploy-preflight` → `m6_deploy_preflight_pass`                                                                                                                            |
| Render invites            | `SUPABASE_SERVICE_ROLE_KEY` + `SUPABASE_URL` on **Render API** → `pnpm m6:invite-posture` PASS                                                                                     |
| API spine (automated)     | `pnpm m6:wp6c-spine`                                                                                                                                                               |
| D Sams writes (automated) | `pnpm m6:dsams-write-smoke`                                                                                                                                                        |
| Full suite                | `pnpm m6:hosted-suite`                                                                                                                                                             |
| M6 forms (automated)      | `pnpm m6:pwa-forms` — root `.env.local` `BOMI_CUSTOMER_TEST_*` must be a **D Sams** member (not Hosted Assurance only). macOS 13: uses system Chrome (`PLAYWRIGHT_CHROME=chrome`). |
| Reconciliation API        | `pnpm m6:reconciliation-smoke`                                                                                                                                                     |

## MR script (owner witnesses — no SQL)

Use **admin** login (provisioned tenant member). Scope = D Sams business.

1. **Login** — customer auth; tenant auto-bound; land on home shell.
2. **People / Access** — list members; optional tenant invite (needs Render service role).
3. **Management** — staff onboarding form visible if `workforce.manage_employment` granted.
4. **Onboarding** — sessions list loads (post-activation may be empty).
5. **F&B** — menus / service or kitchen views readable for scope.
6. **Procurement** — suppliers list; receipt path if data exists.
7. **Inventory** — stock levels; **Record stock count** form submits.
8. **Finance** — record invoice → note returned id → **Record payment** links invoice.
9. **Procurement** — **Invoice match** when receipt + invoice exist.
10. **Reporting** — operational summary; **Record exception**; second user **Review exception** (recorder ≠ reviewer).
11. **Finance reconciliation** — `/finance/reconciliation?scopeType=business&scopeId=4f7342ef-3379-48dc-94df-ec7c6329c752` loads read-only panels.

## Pass criteria (MR **6.23**)

- No 5xx on spine pages for admin role.
- At least one successful **write** each: payment or count, and exception (or owner accepts single combined demo).
- Tenant isolation: admin cannot switch into assurance / foreign tenant data (login + scope enforced).

## Evidence to capture

- Screenshot or short recording per section 1–11.
- JSON summary from `pnpm m6:hosted-suite` (no JWTs in shared logs).

## Owner programme (parallel — not MR blockers for “user-ready”)

Gate B (**6.11**), opening stock/finance (**6.12–6.13**), training / parallel run / Gate F (**6.16–6.18**) — [WP5 pack](./BOMI-MILESTONE-2-WP5-PILOT-READINESS-PACK-001.md).
---

## Transaction provenance (required for 6.23)

The owner must distinguish these in the walkthrough record. Do not present synthetic data as trading history.

| Class                      | Source                                                                                                      | How to identify                                                                                                                       | Counts as                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| **Synthetic verification** | `pnpm m6:hosted-suite` (`m6:dsams-write-smoke`, `m6:wp6c-spine` with `HOSTED_M6_WRITE_SMOKE=1`), API smokes | Records created during smoke runs (e.g. exception review by operator, test invoices/counts); often labelled smoke/test in description | Engineering evidence only |
| **Owner/staff test**       | MR steps performed by the owner or staff during the walkthrough                                             | Created during the witnessed session                                                                                                  | Pilot acceptance evidence |
| **Genuine business**       | Real D Sams trading after go-live                                                                           | Created in normal operations                                                                                                          | Business records          |

Smoke runs are repeatable and idempotent where possible, but may add rows. The owner should record the walkthrough date/time so synthetic and witnessed records are separable.

## Owner sign-off (6.23)

| Field                                                 | Value                                                 |
| ----------------------------------------------------- | ----------------------------------------------------- |
| Walkthrough date/time                                 |                                                       |
| Witness (owner)                                       |                                                       |
| Admin login used                                      | `okposidigital@gmail.com` (never record the password) |
| Sections completed (1–11)                             |                                                       |
| Writes witnessed (payment/count, exception)           |                                                       |
| Synthetic rows acknowledged                           | ☐                                                     |
| Tenant isolation observed (no assurance/foreign data) | ☐                                                     |
| Decision                                              | ☐ PASS ☐ PASS WITH NOTES ☐ FAIL                       |

## Outstanding owner requirements (not engineering)

| Tracker | Item                                 | Status  |
| ------- | ------------------------------------ | ------- |
| 6.11    | Gate B workbook validated            | OPEN    |
| 6.12    | Physical opening stock count         | OPEN    |
| 6.13    | Opening finance balances             | OPEN    |
| 6.14    | External cash/bank SOP               | OPEN    |
| 6.15    | Staff logins accepted                | PARTIAL |
| 6.16    | Training (WP5 T1–T7)                 | OPEN    |
| 6.17    | Parallel run (WP5 weeks 1–3)         | OPEN    |
| 6.18    | Gate F authorisation                 | OPEN    |
| 6.25    | MVP user-ready declaration signature | OPEN    |

Engineering does not sign these on the owner's behalf.
