# BOMI — Post-R2 operational status report 001

**Date:** 8 December 2026 (updated ~15:15 UTC).  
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
| Presigned PUT client headers (R2 quirk) | **FIX LOCAL** | Sending `x-amz-meta-*` or `x-amz-checksum-sha256` on presigned PUT → **403** on R2 even when those fields are in the sign command. Upload intent now returns **Content-Type only** in `intent.headers` (`r2-object-storage.ts`); **not deployed** until next API push/deploy |
| R2 only on API (not Vercel) | **PASS** | No `R2_*` on Vercel production env list |
| OTEL | **NOT CONFIGURED** | `otel_exporter: not_configured` |

**Owner Cloudflare action (no credential rotation by agent):** In R2 → **Manage API tokens**, create or replace a token with **Object Read & Write** (or “Admin Read & Write”) scoped to bucket **`bomi-evidence-staging`** only. Update **`R2_ACCESS_KEY_ID`** and **`R2_SECRET_ACCESS_KEY`** on Render (and local gitignored env if used for scripts). **`R2_ACCOUNT_ID`** and **`R2_BUCKET`** are already consistent with a reachable bucket. Redeploy or restart API after secret change.

### B.2 Upload intent and presign (API)

| Check | Status | Notes |
| ----- | ------ | ----- |
| Create upload intent (hosted seed admin subject `66666666-…`) | **FAIL** | HTTP **403** `permission_denied` — no `evidence.capture` at tested business scope |
| Create upload intent (hosted submitter subject `33333333-…`) | **FAIL** | HTTP **403** `permission_denied` |
| Presigned PUT URL issued by API | **NOT RUN** | Blocked upstream by permission gate (never reached presign) |
| File type / size validation | **NOT RUN** | No intent created |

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

| Step | Status |
| ---- | ------ |
| Bucket CORS for Vercel origin | **NOT VERIFIED** |
| `/evidence` upload UI | **NOT RUN** |
| Metadata registration after PUT | **NOT RUN** |
| In-app download + byte compare | **NOT RUN** |
| Expired presigned URL | **NOT RUN** |

**Not reported as successful** — blocked by §B.2 and §B.3.

### B.6 R2 conclusion

**Configuration / reachability:** **PASS**.  
**Object write + full evidence workflow:** **FAIL** — fix **token write permission** (§B.1), then owner SQL for **evidence.capture/read** (§E), then CORS + browser pass (§B.5).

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
| `0017_hosted_evidence_grants_assurance.sql` | **PREPARED / NOT RUN** | Owner SQL ready; upload-intent **403** until executed |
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

**CORS policy (owner):** allow `PUT`, `GET`, `HEAD` from `https://bomi-murex.vercel.app` on bucket `bomi-evidence-staging`.

---

*Agent did not push, deploy, execute hosted SQL, or rotate credentials. Report and `0017_hosted_evidence_grants_assurance.sql` remain local.*