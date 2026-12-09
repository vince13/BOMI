# BOMI — Workstream C kickoff and C-PKG-01 authorisation gate 001

**Date:** 8 December 2026 (updated after local C-PKG-01 delivery + owner confirmation package)  
**Status:** **G-C1**, **G-C3**, and **G-C2 (Vercel production)** satisfied. C-PKG-01 production customer path **complete** per `BOMI-WORKSTREAM-C-PKG-01-COMPLETION-REPORT-001.md` (9 December 2026). Owner sign-off recommended; programme residuals unchanged.

**Owner confirmation package (rev 002 — anon/JWT/SQL evidence):** `BOMI-WORKSTREAM-C-PKG-01-OWNER-CONFIRMATION-PACKAGE-001.md`

---

## 0. Executive summary

C-PKG-01 is **closed** for production customer authentication: local acceptance (`BOMI-WORKSTREAM-C-PKG-01-ACCEPTANCE-REPORT-001.md`) plus production completion (`BOMI-WORKSTREAM-C-PKG-01-COMPLETION-REPORT-001.md`, 9 December 2026). **G-C2** applied on Vercel; hosted SQL **0018** applied; operator regression **PASS**.

**Follow-up only:** Supabase dashboard Site URL / redirect URL hygiene (non-blocking).

---

## 1. Phase 1 — Current position and artefact consistency

### 1.1 Required documents (present)

| Artefact | Path | Role |
| -------- | ---- | ---- |
| Post-R2 operational status | `docs/implementation/BOMI-POST-R2-OPERATIONAL-STATUS-REPORT-001.md` | Production evidence bytes, CORS, §J–§K; customer Auth still **BLOCKED** on Vercel env |
| Workstream B final status | `docs/implementation/BOMI-WORKSTREAM-B-FINAL-STATUS-AND-ACCEPTANCE-REPORT-001.md` | Deliverable matrix; B **not** wholly closed |
| Evidence milestone acceptance | `docs/implementation/BOMI-EVIDENCE-MILESTONE-OWNER-ACCEPTANCE-RECORD-001.md` | Owner checklist — **AWAITING** |
| Workstream C execution plan | `docs/architecture/BOMI-WORKSTREAM-C-EXECUTION-PLAN-001.md` | C-PKG-01 first package; §10 acceptance criteria |
| Implementation register | `docs/implementation/implementation-register.md` | B closure pointer + C next step |
| Deferred scope register | `docs/implementation/deferred-scope-register.md` | 8 Dec addendum; R9/RES preserved |
| Approval register | `docs/implementation/approval-register.md` | G-C baseline rows **AWAITING** |

### 1.2 Internal consistency (verified)

- **Evidence milestone** technical proof lives in POST-R2 §J.6–J.7; owner acceptance record explicitly does **not** waive R9/RES/P1-001 or close whole Workstream B.
- **Workstream B final report** open items match **deferred-scope** addendum (customer Auth → C-PKG-01; workers/OTEL/R9/RES unchanged).
- **C execution plan** §10 scope matches kickoff directive: session bridge, tenant discovery, no open org creation in C-PKG-01.
- **approval-register.md** rows for evidence milestone, B handover, and C baseline remain **AWAITING** — unchanged in this pass.

### 1.3 Workstream B residuals preserved (not waived)

| Ref | Status |
| --- | ------ |
| **R9** | OPEN — `TEMP`/hospitality boundary; independent Supabase verification outstanding |
| **RES-1–8** | OPEN — inherited from accepted IMPL packages |
| **P1-001** | Customer Auth blocked on Vercel until G-C2 |
| **P1-003** | Playwright/mac environment limitations documented |
| **authority_limits.enforcement** | `not_enforced` |
| **Worker activation** | Outbox/`0015`/`BOMI_WORKER_MODE` not hosted-verified |
| **OTEL** | Exporter not configured |
| **Operational visual grants** | Beyond assurance tenant slice |
| **In-app evidence download UI** | **NOT RUN** (API path PASS) |
| **900 s presigned URL expiry** | **NOT RUN** (tampered/unsigned **400** only) |
| **GATE-STAGING** | Full staging gate execution outstanding |

---

## 2. Phase 2 — Approval gate status and checklist

### 2.1 Gate table

| Gate | Requirement | Status | Evidence |
| ---- | ----------- | ------ | -------- |
| **G-C1** | Approve Workstream C plan + **C-PKG-01** | **APPROVED** | `approval-register.md`; acceptance report |
| **G-C3** | Restricted / provision-only linking | **APPROVED** | Owner directive 8 Dec 2026; local implementation |
| **G-C2 (in principle)** | Intended Vercel + Supabase + Render JWT configuration | **APPROVED IN PRINCIPLE** | §2.2 summary; full prod checklist in **OWNER-CONFIRMATION-PACKAGE-001** §A |
| **G-C2 (execution)** | Apply production env + dashboard changes | **NOT APPROVED** | Awaits explicit owner “G-C2 execution authorised”; **no** env mutation until then |
| **Hosted SQL 0018** | `authorised_tenant_labels` on Supabase | **AWAITING** | SQL review **OWNER-CONFIRMATION-PACKAGE-001** §B |
| **C-PKG-01 hosted sign-off** | Prod smoke §A.5 | **COMPLETE** | `BOMI-WORKSTREAM-C-PKG-01-COMPLETION-REPORT-001.md` |

**Note:** `BOMI-WORKSTREAM-C-EXECUTION-PLAN-001.md` §9 also lists **G-C4** (per-domain hosted grants SQL) and **G-C5** (production verification per package). Those are **out of scope** for starting C-PKG-01 but remain for later C slices.

### 2.2 G-C2 — Environment authorisation checklist (no secret values)

#### Vercel — Next.js PWA (`apps/web`)

| Variable | Classification | Purpose |
| -------- | -------------- | ------- |
| `BOMI_API_URL` | **Server-only** (Route Handlers) | Base URL for Render API, e.g. `https://bomi-gtxf.onrender.com` |
| `SUPABASE_URL` | **Server-only** | Supabase project URL for Auth REST (`/auth/v1/token`, `/signup` if ever enabled) |
| `SUPABASE_ANON_KEY` | **Server-only** | Supabase **anon** key used only in Route Handlers — **must not** be exposed via `NEXT_PUBLIC_*` |
| `BOMI_CUSTOMER_AUTH_ENABLED` | **Server-only** | Set `true` to enable customer email login UI + `/api/auth/customer/login` |
| `BOMI_REGISTRATION_ENABLED` | **Server-only** | Keep **`false`** or unset for C-PKG-01 (registration out of scope) |

**Public client bundle:** No Supabase anon key in client components today (`supabase-auth.server.ts` is server-only). **Do not** add `NEXT_PUBLIC_SUPABASE_*` without a separate security review.

**Deployment targets:** Apply G-C2 separately per Vercel environment (**Production** `https://bomi-murex.vercel.app`, **Preview**, optional **Development**). **Do not** change production env until owner explicitly authorises G-C2 for production.

#### Render — Nest API (already configured for JWT verification)

| Variable | Classification | Purpose |
| -------- | -------------- | ------- |
| `SUPABASE_JWT_SECRET` | **Secret** | HS256 verification (`auth.guard.ts`) |
| `SUPABASE_JWT_ISSUER` | Config | Typically `https://<project-ref>.supabase.co/auth/v1` |
| `SUPABASE_JWT_AUDIENCE` | Config | Default `authenticated` |
| `DATABASE_URL_APP` | **Secret** | Pooler login — unchanged for C-PKG-01 |

G-C2 for C-PKG-01 is primarily **Vercel** customer Auth enablement; Render JWT vars are **already** required for Supabase-issued customer tokens and operator-assurance tokens minted with the same secret.

#### Supabase Dashboard — Auth settings (owner-operated)

| Setting | Guidance |
| ------- | -------- |
| **Site URL** | PWA canonical origin (production: `https://bomi-murex.vercel.app`) |
| **Redirect URLs** | Allow same origin(s) used by the PWA; include preview URLs if previews will test customer login |
| **Email confirmation** | Owner policy: if **required**, password grant fails until verified — document for support |
| **Password / signup** | C-PKG-01: sign-in for **existing** Supabase users linked to BOMI; unrestricted public signup remains **out of scope** (`BOMI_REGISTRATION_ENABLED` off) |

**Callback URLs:** Current implementation uses **server-side password grant** (`grant_type=password`), not a browser OAuth redirect loop. Redirect URL configuration still matters for Supabase project hygiene and any future magic-link/OAuth slice.

### 2.3 G-C3 — Restricted provisioning policy (confirmation text for owner)

Owner should confirm the following **before** Phase 4:

1. **No** open self-service organisation creation in C-PKG-01.
2. **No** invitation emails or automatic module/role grants in C-PKG-01.
3. **No** enabling `BOMI_REGISTRATION_ENABLED` without a separate reviewed provisioning package.
4. Customer access requires **prior** `user_accounts.supabase_user_id` alignment **and** active `tenant_memberships` (admin/SQL or future approved provisioning API).
5. Tenant isolation: client-supplied `tenantId` is validated only against server-side membership list (`/api/auth/customer/login`, `POST /api/session`).

**Open owner decision (linking):** Execution plan §10 mentions idempotent **account link**. `user_accounts` has **no** email column; mapping today is `bomi.user_account_for_subject(sub)`. Owner should choose:

- **(Recommended for C-PKG-01)** Admin provisions `supabase_user_id` when creating the BOMI account (seed/SQL pattern used in assurance).
- **(Optional later slice)** Server-side one-time link keyed on verified JWT `sub` + audited rule — **not** implemented; requires explicit approval and must not create memberships or orgs.

### 2.4 Unresolved technical prerequisites (before prod smoke)

| Prerequisite | Blocker? | Notes |
| ------------ | -------- | ----- |
| G-C2 **execution** | **Yes** | See **OWNER-CONFIRMATION-PACKAGE-001** §A |
| Hosted SQL **0018** | **Yes** for `legalName` on prod API | Local/disposable baseline already includes function |
| Vercel + Render **deploy** with C-PKG-01 code | **Yes** when git authorised | Prod may lack function + code until push/deploy |
| Pre-linked test user in hosted DB | **Yes** for hosted E2E | Administrative provisioning only (G-C3) |
| JWKS verification | **No** | IMPL-002 exception; HS256 path remains |

---

## 3. Phase 3 — C-PKG-01 implementation readiness

### 3.1 Existing architecture (reuse)

| Concern | Location | State |
| ------- | -------- | ----- |
| Supabase password grant | `apps/web/src/lib/supabase-auth.server.ts` | Complete |
| Customer login + tenant pick | `apps/web/src/app/api/auth/customer/login/route.ts`, `CustomerLoginPanel.tsx` | Complete; picker shows **legalName** |
| Session cookies | `ACCESS_COOKIE` + `TENANT_COOKIE` via `/api/v1/auth/session` | Same as operator bridge |
| Operator assurance login | `apps/web/src/app/api/session/route.ts`, `/login?mode=operator` | Unchanged |
| JWT verification | `apps/server/src/infrastructure/authentication/auth.guard.ts` | Supabase HS256 |
| Subject → account | `bomi.user_account_for_subject` | Lookup only; null → **401/403** |
| Tenant list | `GET /api/v1/tenants` → `listAuthorisedTenants` | Returns `{ tenantId, legalName }[]` via `bomi.authorised_tenant_labels` |
| PWA API proxy | `apps/web/src/app/api/bomi/[...path]/route.ts` | **401** if no session |
| Registration | `apps/web/src/app/api/register/route.ts` | Gated; **out of C-PKG-01** |

### 3.2 Implementation breakdown (after gates)

| Step | Work | Layer |
| ---- | ---- | ----- |
| **C01-1** | Enable and verify Vercel env per G-C2 (owner); smoke `customerAuthEnabled()` on `/login` | Ops |
| **C01-2** | Extend `listAuthorisedTenants` (or thin SQL/view) to return **membership-safe labels** (e.g. `tenants.legal_name`) without widening to domain business tables | API + optional migration review |
| **C01-3** | PWA tenant picker: display **label**; keep `tenantId` internal for second login POST | Web |
| **C01-4** | Implement **idempotent link** per owner G-C3 choice: if “provision only”, document + tests; if “link API”, `SECURITY DEFINER` function with strict rules (no membership insert) | API + DB (proposed SQL only until authorised) |
| **C01-5** | Harden error mapping: unauthenticated proxy **401**; unknown subject **403** with stable codes; tenant tamper **403** | Web + API (mostly present) |
| **C01-6** | Hide or de-emphasise `/register` for customer builds when registration disabled | Web UX |
| **C01-7** | Automated tests (below) + update implementation evidence doc | Test + docs |

**Sequence rule:** Ship **C01-2 + C01-3 + C01-5 + C01-7** together with session bridge so tenant discovery and labels match customer UX acceptance.

### 3.3 Technical dependencies

- **Supabase Auth** project `wadhuazwjgyvdcfceunu` (approved platform choice).
- **Render API** reachable from Vercel (`BOMI_API_URL`).
- **PostgreSQL** existing RLS/grants; no new privileges for anonymous customers.
- **Assurance regression:** `scripts/hosted/hosted-assurance-a2-a7.mjs`, `apps/server/test/core-api*.spec.ts`, operator `POST /api/session`.

### 3.4 Acceptance tests and criteria

| # | Criterion | Verification method |
| - | --------- | ------------------- |
| AC-1 | Verified customer can sign in (email/password → workspace) | Manual + Playwright on Vercel with G-C2 env |
| AC-2 | Unauthenticated `/api/bomi/*` → **401** | Playwright or HTTP spec (existing proxy behaviour) |
| AC-3 | Tenant list = active memberships only | API test + disposable PG matrix pattern from IMPL-014 |
| AC-4 | Client cannot access another tenant by tampering `tenantId` | POST login + `POST /api/session` with non-member UUID → **403** |
| AC-5 | Account linking idempotent | Repeat sign-in/session; no duplicate accounts; DB `supabase_user_id` stable |
| AC-6 | Operator path unchanged | `hosted-assurance-a2-a7` or local HS256 session + one protected route |
| AC-7 | Automated customer journey | New Playwright: login → (picker if multi-tenant) → home loads authenticated |
| AC-8 | No UUID in primary customer UX | UI shows labels; runbook operator flow still available under `mode=operator` |

**Package evidence artefact (after Phase 4):** `BOMI-WORKSTREAM-C-PKG-01-ACCEPTANCE-REPORT-001.md` with command outputs and environment notes (no secrets).

---

## 4. Phase 4 — Implementation boundary

Implementation begins **only after** owner approval is **explicitly recorded** for **G-C1, G-C2, and G-C3**.

When authorised:

- Implement locally in coherent increments (§3.2).
- Complete frontend, backend, session bridge, and tenant discovery **together**.
- Prepare database changes under `scripts/database/proposed/` — **do not execute** hosted SQL without separate authorisation.
- **Do not** push, merge, or deploy without separate authorisation.

---

## 5. Outstanding owner decisions (consolidated)

**Authoritative detail:** `BOMI-WORKSTREAM-C-PKG-01-OWNER-CONFIRMATION-PACKAGE-001.md` §D.

1. **G-C2 execution** — Confirm and apply production checklist (§A of confirmation package). **Not approved in this update.**
2. **Hosted SQL 0018** — Apply after §B review acceptance.
3. **Provision** hosted test customer (Supabase + `user_accounts` + membership).
4. **Git commit / push / deploy** when satisfied with local + hosted evidence.
5. **C-PKG-01 hosted package acceptance** after smoke.
6. **Evidence milestone / Workstream B handover** — still **AWAITING** (separate).
7. Keep **`BOMI_REGISTRATION_ENABLED` off** (G-C3).

**Completed:** G-C1, G-C3, local C-PKG-01 implementation (`BOMI-WORKSTREAM-C-PKG-01-ACCEPTANCE-REPORT-001.md`).

---

## 6. Confirmation — owner confirmation package pass (no execution)

| Operation | Performed? |
| --------- | ---------- |
| G-C2 **execution** approval recorded | **No** |
| Production / preview env mutation | **No** |
| Hosted SQL 0018 | **No** |
| User provisioning | **No** |
| Git commit, push, merge, deploy | **No** |

---

*Next: Owner reviews **OWNER-CONFIRMATION-PACKAGE-001** §A–B, then explicitly authorises G-C2 execution and SQL 0018 apply when ready.*