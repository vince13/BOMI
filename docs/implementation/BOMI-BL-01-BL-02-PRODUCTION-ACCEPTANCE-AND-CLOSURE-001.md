# BOMI — BL-01, BL-02 & BL01-PROD-001 Production Acceptance and Closure Record

**Document ID:** `BOMI-BL-01-BL-02-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001`  
**Closure Date (UTC):** 2027-01-02  
**Owner Decision:** **PRODUCTION ACCEPTED / CLOSED**  
**Closed Work Packages:**
- **BL-01** — Onboarding Completion & Identity Clarity
- **BL-02** — Organisational & Business Profile Management
- **BL01-PROD-001** — Tenant-root Activation Authority Remediation (Option A)

---

## 1. Preserved Release & Deployment Evidence

| Artefact / Environment | Accepted Production Reference | Verification Result |
|---|---|---|
| **GitHub (`vince13/BOMI`, `main`)** | Commit `296214ae22cbbf63167b47e1bd8b9a310acc672d` (base BL-01/BL-02 commit `9617d573b3c09fa3f8d7d8d9a3bc0ce2c925b172`) | Pushed without force-push; `DSams Oven & Table/` and `zList` excluded. GitHub Actions **4/4 green**: `foundation / verify`, `foundation / browser`, `analyze`, `disposable-postgresql`. |
| **Hosted Database (Supabase `wadhuazwjgyvdcfceunu`, PG 17.12)** | Migration `0096` (`025f619a8a2c9b904c0b8f396d0f8a6861da1930100f5f5e81568fee72b62057`, untouched) + Migration `0097` (`656bb2cce9590ec89e12091b752a5d1169286d5529723e6a252351f434066812`) | Pre-0097 verified PG 17 backup: `/Users/newgen/.bomi-backups/bomi-wadhuazwjgyvdcfceunu-pre-0097-20270101T230245Z.dump` (`5,287,473` bytes, `4,362` TOC entries, SHA-256 `b87fe4c72b546f2f7d719653303bd7b52ea68094e5424b4d0b31f1cb94f2c360`). Migration `0097` applied once inside a single transaction (`BEGIN; ... COMMIT;`). Post-flight confirmed Option A helper, `SECURITY DEFINER` provisioning function, starter-grant trigger alignment, `bomi_app` EXECUTE / `PUBLIC` revoked ACLs, and `ENABLE` + `FORCE ROW LEVEL SECURITY` on `public.business_activation_requests`. |
| **Render API (`bomi-api`, `srv-dcbdslflk1mc73d6v2qg`)** | Deploy **`dep-dcs323c0916s73c99ou0`** (`https://bomi-gtxf.onrender.com`) on `296214ae22cbbf63167b47e1bd8b9a310acc672d` | `live`; `GET /health` `200`; `GET /health/grant-routing` `200` (`buildCommit: 296214ae22cbbf63167b47e1bd8b9a310acc672d`, `commerce_storefront_write_grantable: true`, `recruitment_read_grantable: true`). Zero env-var or credential changes. |
| **Vercel PWA (`bomi-web`)** | Deploy **`MazUCDMT1koUmhfAZXKDFvgx4XCL`** (`https://bomi-murex.vercel.app`) on `296214ae22cbbf63167b47e1bd8b9a310acc672d` | `success`; `GET /api/health` `200`; `GET /login` `200`; unauthenticated protected routes redirect `307 -> /login?next=...`; authenticated tenant-root `access.manage_grants` session (`POST /api/session` `201`) loaded `/businesses/add`, `/onboarding/new`, `/management/organisation`, and `/management/access` with `200` and `hasAccessRestricted: false`. |

---

## 2. Preserved Live Production Functional, Security & Regression Evidence

1. **Negative Security (executed prior to positive writes in `Pooler Rehearsal Tenant A` `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`):**
   - Unauthenticated `POST /api/v1/business-activations` → `401`.
   - Ordinary member Model A & Model B initiation → `403`.
   - Business-scoped `access.manage_grants` admin (without and with `X-Bomi-Operating-Business-Id`) → `403`.
   - Live API grant-and-revoke lifecycle (`POST /api/v1/organisation/access-grants` `201` → draft `201` → `PATCH /api/v1/organisation/access-grants/:id { status: "revoked" }` `200`) → immediate `403` on new initiation and owner confirmation of own prior draft.
   - Cross-tenant confirm-owner attempt refused (`409`, RLS hid host row); `Hosted Assurance Tenant B` isolated from Model A business; multi-tenant `X-Tenant-Id` selection enforced (`403 tenant_selection_required` without header once multi-tenant).
2. **Model A Production Activation (`IMPL-018 Pilot Activation Tenant (disposable)` `a0190180-0000-4000-8000-000000000001`, tenant-root `access.manage_grants`-only initiator):**
   - Request `a9b87a99-85f5-4dfb-8232-bacc65ad6a2d` initiated (`201`) → owner confirmed (`200`, `awaiting_review`) → onboarding session `f96b6c87-f843-4aa5-9776-1d7b7dca2ede` created (`201`) → linked (`200`) + idempotent retry (`200`, `idempotent: true`) → submitted (`201`) → approved by independent reviewer (`201`) → activated (`200`, business `04a8ca3c-f33b-47db-ad70-87c65bdba723`) → retry activate (`200`, `1` business row, zero duplicates).
3. **Model B Independent-Tenant Provisioning (`IMPL-018 Pilot Activation Tenant (disposable)`):**
   - Request `712b8432-f191-4d7c-9546-60001a0b54c7` initiated (`201`) → owner confirmed (`200`, `awaiting_review`) → provisioned independent tenant `8d6fb300-b666-4dfe-b4f6-79f8423d7fbc` (`200`) → retry (`200`, `idempotent: true`, same tenant ID, zero duplicates).
   - Verified owner bootstrap grants in independent tenant: `access.manage_grants`, `workflow.read`, `workflow.submit`, and **no** `workflow.approve`.
4. **Audit Trail:** `58` immutable `audit_events` generated (`business_activation_owner_confirmed`, `independent_tenant_provisioned`, onboarding/business/grant lifecycle). Zero audit deletions and zero raw SQL cleanup performed.
5. **Regressions & Data Integrity:**
   - **BL-02**, **CI-03**, **MB-WP11**, and **MB-WP09** all verified green in production.
   - **D Sams Oven & Table** (`b98b020f-3696-4309-bf8d-30870d0890fa`) and **Acme Building And Construction Nig Ltd** (`283da677-d491-4140-895e-de6eee730f46`) verified byte-for-byte unchanged (`2` businesses, `2` legal entities, `6` memberships, `12` access grants, `1` storefront, `2` F&B products, `0` business activation requests).

---

## 3. Closure Policy

BL-01, BL-02, and BL01-PROD-001 are **PRODUCTION ACCEPTED / CLOSED** and shall not be reopened unless a newly identified production defect is logged. Next authorised programme priority is **BL-03 — Business & Tenant Lifecycle Management** (pending owner approval of scope and acceptance gates).
