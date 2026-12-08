# BOMI — Post-R2 operational status report 001

**Date:** 8 December 2026 (updated ~19:30 UTC — Workstream B evidence milestone closure).  
**Scope:** R2 PUT + evidence authorisation investigation. No hosted SQL executed. No secrets, presigned URLs, or keys recorded below.

**Supersedes outdated R2 lines in** `BOMI-LIVE-DEPLOYMENT-AND-OPERATIONAL-ACCEPTANCE-REPORT-001.md` **for configuration status** (see §C).

---

## A. What has succeeded

| Capability | Environment | Deploy / ref | Evidence |
| ---------- | ------------- | ------------ | -------- |
| Git `main` on remote | GitHub | `8f5f549` | `origin/main` at `8f5f5495bd1e77218ef03480afc926273ec0404f` |
| Render API live | Production API | Deploy `dep-dcc0me7lk1mc73fu1450` (trigger: env update), image commit `8f5f549` | `GET /health` → 200 |
| Postgres pooler session + RLS | Hosted Supabase | Render `DATABASE_URL_APP` | `workstream-a-http-evidence.mjs` A2–A7 **PASS** (2026-12-08) |
| R2 **configuration** recognised | Render API | Same deploy after R2 env added | `GET /health/ready` → `r2_credentials: ok`, `database_url: ok` |
| R2 capabilities flag | Render API | Authenticated GET | `GET /api/v1/evidence/capabilities` → 200, `r2Configured: true`, `uploadSupported: true` |
| Auth rejection (unauthenticated) | Render API | — | `GET /api/v1/evidence/capabilities` without bearer → **401** |
| Cross-tenant / wrong-scope upload intent | Render API | Seed tenant `aaaaaaaa-…` | `POST upload-intents` with foreign `scopeId` → **403** `permission_denied` |
| Vercel PWA reachable | Production | `dpl_GZwXvdct8zP3PfWNVupxQmWebPnt` Ready | `https://bomi-murex.vercel.app/login` → 200 |
| Vercel → Render proxy contract | Production | `BOMI_API_URL` on Vercel | `GET /api/bomi/evidence/capabilities` without cookies → **401** (not open proxy) |

---

## B. R2 verification

### B.1 Configuration (Render + shape)

| Check | Status | Notes |
| ----- | ------ | ----- |
| `R2_*` keys on Render | **PASS** | All four keys present (inventory only) |
| API `readR2Configuration()` | **PASS** | `/health/ready` → `r2_credentials: ok` |
| Account ID format | **PASS** | 32-char hex; endpoint `{accountId}.r2.cloudflarestorage.com` matches code in `create-r2-storage.ts` (`region: auto`) |
| Bucket name (non-secret) | **PASS** | `bomi-evidence-staging` — matches owner-local env used for diagnostics |
| Signing / presign host | **PASS** (code) | AWS SDK presigner uses same S3 client endpoint; no separate “region” mismatch in app |
| `HeadBucket` (live credential test) | **PASS** | SDK can reach bucket with current account + bucket + token |
| `PutObject` (live credential test) | **PASS** | Owner replaced R2 API token with **write** scope; SDK `PutObject` + delete probe **PASS** (2026-12-08, local env aligned with Render) |
| Presigned PUT client headers (R2 quirk) | **PASS** (deployed) | Content-Type-only client headers on presign; deployed on Render (`651a23f` / later `1d3c30b` per git); production browser PUT **PASS** (§J.6) |
| R2 only on API (not Vercel) | **PASS** | No `R2_*` on Vercel production env list |
| OTEL | **NOT CONFIGURED** | `otel_exporter: not_configured` |

**Owner Cloudflare action (no credential rotation by agent):** In R2 → **Manage API tokens**, create or replace a token with **Object Read & Write** (or “Admin Read & Write”) scoped to bucket **`bomi-evidence-staging`** only. Update **`R2_ACCESS_KEY_ID`** and **`R2_SECRET_ACCESS_KEY`** on Render (and local gitignored env if used for scripts). **`R2_ACCOUNT_ID`** and **`R2_BUCKET`** are already consistent with a reachable bucket. Redeploy or restart API after secret change.

### B.2 Upload intent and presign (API)

| Check | Status | Notes |
| ----- | ------ | ----- |
| Create upload intent (hosted seed admin subject `66666666-…`) | **FAIL** → **PASS** | Historical **403** before grants; **201** after owner grants (`hosted-evidence-grants-assurance.mjs`, 2026-12-08) |
| Create upload intent (hosted submitter subject `33333333-…`) | **FAIL** | Historical **403** (expected — submitter not assurance admin actor) |
| Presigned PUT URL issued by API | **FAIL** → **PASS** | Issued with upload intent **201**; PUT **200** production |
| File type / size validation | **NOT RUN** | No negative matrix re-run beyond contract defaults |

**Test scope used:** tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, business scope id `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`, file `live-verify.txt` (small plaintext), SHA-256 checksum per contract.

### B.3 Bytes to bucket (S3-compatible)

| Check | Status | Notes |
| ----- | ------ | ----- |
| `scripts/r2/disposable-r2-roundtrip.mjs` | **PASS** | `r2.roundtrip_ok`, PUT **200**, GET **200**, byte match (2026-12-08, after write token + presign header fix) |
| Presigned GET + byte match | **PASS** | Included in round-trip script |
| Bytes in R2 after browser upload | **NOT RUN** | Agent session did not complete browser upload in this pass |
| Metadata registration after PUT | **NOT RUN** | Depends on successful intent + PUT |
| Presigned GET + byte match | **NOT RUN** | — |
| Expired / tampered presigned URL | **NOT RUN** | — |

### B.4 Security (partial)

| Check | Status |
| ----- | ------ |
| Unauthenticated evidence API | **PASS** (401) |
| Upload without `evidence.capture` | **PASS** (403, not silent allow) |
| Tenant prefix in object keys (code) | **PASS** (enforced server-side in `EvidenceR2Service`; live PUT not demonstrated) |

### B.5 Browser evidence flow

| Step | Status | Notes (historical → see **§J**) |
| ---- | ------ | -------------------------------- |
| Bucket CORS for Vercel origin | **NOT VERIFIED** → **FAIL** → **PASS** | §J.3 (preflight **403**); **§J.6** (preflight **204** after owner CORS) |
| `/evidence` upload UI | **NOT RUN** → **BLOCKED** → **PASS** | **§J.6** — Playwright (Chrome) upload toast + R2 PUT from PWA |
| Metadata registration after PUT | **NOT RUN** → **PASS** (API) → **PASS** (browser) | **§J.6** — proxy `GET /api/bomi/evidence/objects` lists new row by checksum |
| In-app download + byte compare | **NOT RUN** → **NOT RUN** (UI) → **PASS** (session API) | **§J.6** — `download-intent` + presigned GET via session cookie; bytes match (no download button in UI) |
| Expired presigned URL | **NOT RUN** → **PASS** (API) | §J.3 — tampered signature / URL without query **400** (unchanged) |

**Historical note:** Arrows preserve earlier states; authoritative browser-byte pass is **§J.6** (2026-12-08).

### B.6 R2 conclusion

**Historical (pre-remediation):** Configuration **PASS**; object write + full workflow **FAIL** (read-only token, grants, CORS).  
**Current (2026-12-08):** Configuration **PASS**; API + production browser evidence workflow **PASS** (§J.7). **RES-2 / PLAT-R2-LIFECYCLE** platform residual remains partially open for retention drill and multi-tenant operational closure — see `deferred-scope-register.md` addendum 8 Dec 2026.

---

## C. Deployment status (reconciled)

| Item | Prior live report | Current status |
| ---- | ----------------- | -------------- |
| Git push | Partial | **PASS** — `8f5f549` on `origin/main` |
| Render API | PASS | **PASS** — https://bomi-gtxf.onrender.com , live deploy after R2 env update |
| Render commit | `773f887` / `517e257` | **PASS** — running build tied to `8f5f549` (latest on remote) |
| `database_url` readiness | Misleading `missing` | **PASS** — `database_url: ok` |
| R2 on Render | BLOCKED | **PASS** (config only) — see §B |
| Vercel frontend | PARTIAL / old build | **PARTIAL** — production **Ready** `dpl_GZwXvdct8zP3PfWNVupxQmWebPnt` (2026-12-08 ~13:10 UTC+1), alias `bomi-git-main-…`; **exact Git SHA not returned by CLI inspect** — assume Git-connected `main` but treat as **not proven** at commit `8f5f549` until dashboard shows SHA |
| Hosted HTTP assurance | PASS | **PASS** (re-run 2026-12-08) |
| `BOMI_DEPENDENCY_PROBE` | NOT SET | **NOT RUN** — `operational` dependencies `not_probed` |
| `BOMI_WORKER_MODE` | NOT SET | **BLOCKED** — not in Render env keys |

---

## D. Authentication and registration

| Check | Status | Notes |
| ----- | ------ | ----- |
| Operator HS256 + tenant session | **PASS** | Assurance A2; `/login?mode=operator` on PWA |
| Customer Supabase login on Vercel | **BLOCKED** | No `SUPABASE_ANON_KEY` / `BOMI_CUSTOMER_AUTH_ENABLED` in Vercel production env (visible keys) |
| Customer login routes in code | **PASS** (dormant) | On `main` (`517e257`); inactive without env |
| Registration | **BLOCKED** | `BOMI_REGISTRATION_ENABLED` not on Vercel; signup does not provision `user_accounts` + tenant without owner workflow |
| Mapping Supabase `sub` → `user_accounts` | **PASS** (existing users) | DB function `bomi.user_account_for_subject`; **new** Supabase users remain unmapped until provisioning |

**Remaining for secure customer journey:** Vercel server env (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, flags); email verification policy; **approved** provisioning (admin SQL or future Nest endpoint) linking Supabase user → `user_accounts` → `tenant_memberships` → module grants — **no** auto-admin.

---

## E. Database and workers

| Item | Status | Verification |
| ---- | ------ | -------------- |
| `0015_bomi_job_outbox.sql` | **NOT RUN** (owner SQL) | No agent query against hosted DB; `BOMI_WORKER_MODE` absent on Render |
| `0017_hosted_evidence_grants_assurance.sql` | **PASS** (owner) | Org nodes + bootstrap via SQL Editor; evidence grants via `hosted-evidence-grants-assurance.mjs` (2026-12-08); post-flight shows `evidence.capture` / `evidence.read` active at business `…aaab` |
| `0017_hosted_operational_visual_grants.sql` | **NOT RUN** | Finance/procurement (separate from evidence) |
| Organisation nodes / module activation | **PARTIAL** | Business fixture `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab` used in tests; **confirm row exists** on hosted via pre-flight in SQL file |
| Durable worker processing on hosted | **NOT RUN** | In-process worker code on `main`; not enabled or proven |

---

## F. Frontend operational verification (deployed browser)

| Module / flow | Status | Notes |
| ------------- | ------ | ----- |
| Automated Playwright on production | **NOT RUN** | This pass API-first |
| Login pages | **PARTIAL** | Production `/login` 200; customer Auth likely disabled UI |
| Evidence upload UI + R2 bytes | **BLOCKED** | API path blocked (§B); prior local screenshots in `frontend-screenshots/tranche-2/` not re-run on prod |
| Finance / procurement write forms | **BLOCKED** | Grants (owner SQL) |
| Other operational modules | **NOT RUN** | Read shells likely; write paths need grants |

Distinguish: **permission_denied** vs **r2_not_configured** — production API now reports R2 configured; failures are **permission** and **S3 PUT 403**, not missing Render R2 env.

---

## G. Remaining work

| # | Issue | Owner / agent | Action | Depends on | Risk if deferred |
| - | ----- | ------------- | ------ | ---------- | ---------------- |
| 1 | R2 token **write** permission | **Owner** | **Object Read & Write** on `bomi-evidence-staging`; update Render keys; `HeadBucket` already PASS; expect `PutObject` + round-trip **PASS** | Cloudflare | PUT 403 |
| 2 | `evidence.capture` / `evidence.read` | **Owner** | Run `scripts/database/proposed/0017_hosted_evidence_grants_assurance.sql` (after pre-flight); re-test upload-intent **201** | Hosted SQL | Intent 403 |
| 3 | CORS on bucket | **Owner** | Allow `PUT`/`GET` from `https://bomi-murex.vercel.app` | Bucket settings | Browser upload fails after (1)–(2) |
| 4 | End-to-end browser evidence test | **Owner/agent** | Sign in → upload → download → verify hash; delete test object in R2 | (1)–(3) | RES-2 open |
| 5 | Customer Auth on Vercel | **Owner** | `SUPABASE_ANON_KEY`, `BOMI_CUSTOMER_AUTH_ENABLED` | Supabase dashboard | Customers stuck on operator path |
| 6 | Registration provisioning | **Agent + owner** | Approved design for org creation; not unrestricted signup | Product decision | Insecure or broken onboarding |
| 7 | Outbox `0015` + `BOMI_WORKER_MODE` | **Owner** | SQL then Render env | Migration package | No durable jobs |
| 8 | Vercel commit provenance | **Owner** | Confirm production deployment Git SHA = `8f5f549` in Vercel UI | — | Stale PWA features |
| 9 | `BOMI_DEPENDENCY_PROBE=1` | **Owner** (optional) | Live DB on `/health/dependencies` | — | LB may mark degraded while app works |
| 10 | Backup / PITR demonstration | **Owner** | Supabase backup drill | — | DR not evidenced |

---

## H. Overall readiness

| Dimension | Assessment |
| --------- | ---------- |
| **API readiness** | **CONDITIONAL PASS** — session, isolation, onboarding, health; not “fully operational” for evidence bytes |
| **Frontend readiness** | **PARTIAL** — deployed and proxies API; latest commit SHA unverified; customer Auth off |
| **Evidence / R2 readiness** | **FAIL** for bytes — config **PASS**; PUT and upload-intent paths **FAIL/BLOCKED** |
| **Authentication readiness** | **PARTIAL** — operator **PASS**; customer **BLOCKED** |
| **Core operational readiness** | **FAIL** — write paths (evidence, finance, etc.) not demonstrated live |
| **Overall BOMI readiness** | **NO-GO** for “fully operational” per deployment directive; **GO** for operator-assured API + shell PWA smoke |

---

## Commands reference (no secrets in output)

```bash
curl -sS https://bomi-gtxf.onrender.com/health/ready
# {"checks":{"database_url":"ok","r2_credentials":"ok",...}}

set -a && . ./.env.local && set +a
BOMI_API_URL=https://bomi-gtxf.onrender.com NODE_TLS_REJECT_UNAUTHORIZED=0 \
  node scripts/hosted/workstream-a-http-evidence.mjs

pnpm --filter @bomi/server build
BOMI_R2_TEST_TENANT=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa \
  node scripts/r2/disposable-r2-roundtrip.mjs
# Expect exit 0 after owner fixes token; currently exit 1 (PUT 403)
```

---

## I. Post-fix verification checklist (owner + agent)

After items **G.1** and **G.2**:

```bash
# 1) Bytes (exit 0)
pnpm --filter @bomi/server build
BOMI_R2_TEST_TENANT=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa \
  node scripts/r2/disposable-r2-roundtrip.mjs

# 2) Upload intent (expect 201) — admin JWT sub 66666666-…, tenant aaaaaaaa-…
# POST /api/v1/evidence/upload-intents { scopeType: business, scopeId: aaaaaaaa-…aaab, ... }

# 3) Browser — https://bomi-murex.vercel.app/evidence (CORS required)
```

**CORS policy (owner):** allow `PUT`, `GET`, `HEAD` from `https://bomi-murex.vercel.app` on bucket `bomi-evidence-staging`. Exact JSON: **§J.2**.

---

## J. Production browser evidence verification (2026-12-08 ~18:40 UTC)

**Scope:** Code inspection + live API + production PWA `/evidence` (operator assurance). No grant changes, no deploy, no credential rotation. Presigned URLs not recorded below.

### J.1 Application contract (from code)

| Step | Implementation |
| ---- | -------------- |
| Upload intent | Browser `POST /api/bomi/evidence/upload-intents` → Nest `POST /api/v1/evidence/upload-intents` — expect **201** with `uploadUrl`, `method`, `headers`, `bucket`, `objectKey`, `expiresInSeconds` (`EvidenceUploadField.tsx`, `evidence-r2.service.ts`) |
| Browser PUT | `fetch(uploadUrl, { method: 'PUT', headers, body: file })` — **cross-origin** to `*.r2.cloudflarestorage.com`; **`headers` from API are only `content-type`** (no client `x-amz-*` after presign fix) |
| Metadata registration | **Automatic in UI** after successful PUT — `POST /api/bomi/evidence/objects` with `storageProvider`, `bucket`, `objectKey`, checksum, scope — expect **201** `{ "ok": true, "id": "<uuid>" }` (`evidence.controller.ts`) |
| Download | API only: `GET /api/v1/evidence/objects/:id/download-intent` → `{ url, expiresInSeconds }`; **no** `/evidence` download UI in current PWA |

### J.2 Cloudflare R2 CORS JSON (`bomi-evidence-staging`)

Derived from `EvidenceUploadField.tsx` (PUT headers) and presigned GET (no extra request headers). **Do not** add `*` origins or unused `x-amz-*` request headers.

```json
[
  {
    "AllowedOrigins": [
      "https://bomi-murex.vercel.app"
    ],
    "AllowedMethods": [
      "PUT",
      "GET",
      "HEAD"
    ],
    "AllowedHeaders": [
      "content-type"
    ],
    "ExposeHeaders": [
      "etag"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

Apply in Cloudflare Dashboard → R2 → `bomi-evidence-staging` → **Settings** → **CORS policy**.

### J.3 Verification matrix (first pass — before bucket CORS)

| Check | Result | Evidence |
| ----- | ------ | -------- |
| Bucket CORS configured | **FAIL** | `OPTIONS` on presigned PUT URL with `Origin: https://bomi-murex.vercel.app` → **403**; no CORS allow headers (2026-12-08) |
| Upload intent (operator API) | **PASS** | **201** — tenant `aaaaaaaa-…`, business `…aaab`, admin JWT sub `66666666-…` |
| Presigned PUT (server-side fetch) | **PASS** | **200** after grants + write token |
| Browser PUT from PWA origin | **BLOCKED** | CORS **FAIL** (§J.3 row 1); automation could not attach file in MCP browser; operator session on `/evidence` **PASS** (UI + business scope selectable) |
| Metadata registration `POST …/objects` | **PASS** | **201**, body `{ ok, id }` (e.g. id issued 2026-12-08; UUID not required for acceptance) |
| Download intent (authorised API) | **PASS** | **200** `{ url, expiresInSeconds }` |
| Presigned GET + byte equality | **PASS** | GET **200**; SHA-256 bytes match upload |
| Browser GET from PWA | **NOT RUN** | No download UI; would need CORS **GET** once policy applied |
| Unauthenticated upload intent / register / download intent | **PASS** | Render API **401**; Vercel proxy `POST /api/bomi/evidence/upload-intents` without session **401** |
| Tampered / unsigned presigned GET | **PASS** | Bad signature or URL without query → **400** |
| True TTL expiry (≥900 s) | **NOT RUN** | Not waited; tamper/unsigned probes suffice for negative control |

### J.4 Browser `/evidence` (production — first pass)

| Step | Result |
| ---- | ------ |
| Operator sign-in (`/login?mode=operator`) | **PASS** |
| `/evidence` load, R2 upload section visible | **PASS** |
| Scope **business** + **Hosted Assurance Business** (`…aaab`) | **PASS** |
| End-to-end file upload toast “uploaded and registered” | **BLOCKED** | Pending bucket CORS (§J.2) |

### J.5 Conclusion (first pass — superseded by §J.7)

**API evidence byte lifecycle:** **PASS** (intent → PUT → register → download → bytes).  
**Production browser bytes:** **BLOCKED** until owner applies **§J.2** CORS on `bomi-evidence-staging`, then re-run upload on `/evidence`.

### J.6 CORS + browser re-verification (after owner CORS — 2026-12-08 ~18:45 UTC)

Fresh upload intent **201** → presigned PUT host `bomi-evidence-staging.*.r2.cloudflarestorage.com`.

| Check | Result | Evidence |
| ----- | ------ | -------- |
| CORS `OPTIONS` preflight | **PASS** | **204**; `Access-Control-Allow-Origin: https://bomi-murex.vercel.app`; `Access-Control-Allow-Methods: PUT, GET, HEAD`; `Access-Control-Allow-Headers: content-type`; `Access-Control-Max-Age: 3600` |
| Browser PUT from `/evidence` | **PASS** | Operator assurance login; scope **business** / `…aaab`; toast “Evidence file uploaded and registered.”; no failed requests to `cloudflarestorage.com` |
| Metadata registration (UI chain) | **PASS** | Session `GET /api/bomi/evidence/objects` **200**; new object located by checksum (e.g. `d82d8987-df5a-42e9-81b4-a712ca53649e`) |
| Download intent + GET + bytes | **PASS** | Session `GET …/download-intent` **200**; presigned GET **200**; plaintext bytes equal uploaded file |
| In-app download control | **NOT RUN** | Still no download UI; verified via session API + presigned GET (same CORS **GET** allowance) |

### J.7 Conclusion (current)

**API evidence byte lifecycle:** **PASS**.  
**Production browser evidence workflow:** **PASS** (intent → browser PUT → automatic metadata registration → download-intent → bytes) with **§J.2** CORS on `bomi-evidence-staging`.

**Explicit limitations (remain open):**

- **In-app download control** — **NOT RUN**; download verified via authenticated session API + presigned GET only (§J.6).
- **True 900 s presigned URL expiry** — **NOT RUN**; tampered/unsigned URLs **400** (§J.3).
- **Unrelated Workstream B residuals** — workers, OTEL, customer Auth, privileged form grants, Vercel SHA provenance — **open** until independently verified (`BOMI-WORKSTREAM-B-FINAL-STATUS-AND-ACCEPTANCE-REPORT-001.md`).

---

## K. Evidence milestone — owner acceptance record (draft)

**Status:** **Awaiting owner acceptance** — evidence assembled; agent does **not** accept on owner's behalf.

| Milestone item | Verification | Result |
| -------------- | ------------ | ------ |
| R2 credentials on Render API | `/health/ready` `r2_credentials: ok` | **PASS** |
| R2 object write (SDK + presigned) | Round-trip script + live PUT | **PASS** (after write token + presign header fix) |
| Hosted evidence grants | SQL 1b/2 + `hosted-evidence-grants-assurance.mjs`; post-flight `evidence.capture` / `evidence.read` active | **PASS** (owner-executed) |
| Presigned upload/download | API + browser | **PASS** |
| R2 CORS + preflight | `OPTIONS` **204** with Vercel origin | **PASS** (owner-configured) |
| Production operator auth | HS256 assurance path on `bomi-murex.vercel.app` | **PASS** |
| Browser `/evidence` upload | Playwright (Chrome) + toast + metadata list | **PASS** |
| Postgres metadata registration | `POST /api/v1/evidence/objects` **201** `{ ok, id }` | **PASS** |
| Byte integrity | Presigned GET vs upload checksum | **PASS** |

**Historical failures retained:** §B.1 PutObject AccessDenied; §B.2 upload-intent **403**; §J.3 CORS **403**; self-grant SQL **42501**; `SET ROLE bomi_app` SQL editor block — all resolved per §J.6–§J.7 and grant runbook.

**Companion:** `BOMI-EVIDENCE-MILESTONE-OWNER-ACCEPTANCE-RECORD-001.md`.

---

*Closure pass 8 December 2026: documentation and registers updated locally. No push, deploy, hosted SQL, or credential rotation in this pass.*