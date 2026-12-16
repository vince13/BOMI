# BOMI Storefront Commerce — staging infrastructure setup runbook 001

**Date:** 15 December 2026
**Status:** **DOCUMENTATION / EXECUTION RUNBOOK ONLY — THIS DOCUMENT DOES NOT CONFIGURE INFRASTRUCTURE**
**Audience:** BOMI owner, platform operator and delegated engineer working under owner supervision.
**Scope:** Existing BOMI staging infrastructure only: Render API service, Cloudflare R2 public product-media bucket and Vercel web project.

> **Important:** Documentation is not configuration. At the time of writing the staging service still fails closed with `503 storefront_auth_not_configured` for credential issuance and `503 public_media_not_configured` for product-media uploads, and the Vercel template is not configured. This guide tells the owner and agent exactly what to do; it does not claim those actions are complete.

---

## 0. Ground rules and safety

- Never paste real secrets into ordinary chat messages, source control, documentation, screenshots, logs or reports.
- Do not commit `.env`, `.env.local`, keys, tokens, credential secrets or R2 credentials. `.env.local` is gitignored but still must not be shared.
- Do not expose any signing secret or credential key through a `NEXT_PUBLIC_*` variable or browser-delivered code.
- Never make the private evidence bucket public and never point public product-media settings at the private evidence bucket (`R2_BUCKET`). The two buckets must remain separate.
- Do not create a paid subscription, billing commitment, paid CDN plan, domain purchase or provider agreement without separate owner approval. The authorised arrangement is existing infrastructure with zero-licence-fee/available no-cost arrangements where possible.
- No production changes: this runbook applies to staging only. D Sams Oven & Table remains untouched and independent.
- If the agent does not hold Render, Vercel or Cloudflare account access, complete every available non-account action and report the exact missing access/owner action. Do not fabricate completion or attempt to bypass account controls.
- No real customer orders, payments or notifications may be created during verification. Use synthetic staging data/storefronts only.

### Safe placeholder conventions used in this guide

| Placeholder | Meaning |
| --- | --- |
| `<STOREFRONT_ID>` | UUID of the staging synthetic storefront (`82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3` for `staging-smoke-mxnoso8g` at the last check, or the chosen storefront UUID) |
| `<TENANT_UUID>` | Synthetic staging tenant UUID (never D Sams) |
| `<OPERATOR_JWT>` | A short-lived authorised operator token supplied through the approved operator process; never a session secret stored in docs/repo |
| `<PUBLIC_MEDIA_BUCKET>` | Name of the separate public product-media R2 bucket created in Cloudflare |
| `<PUBLIC_MEDIA_BASE_URL>` | Public HTTPS base URL that serves that bucket, for example `https://media-staging.example.test` or the R2 public bucket URL without a trailing slash |
| `<PREFIX_FROM_ISSUANCE>` | The `credential.keyPrefix` value returned by credential issuance, shape `sf_` followed by 16 lowercase hex characters |
| `<SECRET_FROM_ISSUANCE>` | The one-time `secret` value returned by credential issuance; never displayed in docs/chat |

---

## 1. Render — API service configuration

### 1.1 Locate the existing service

1. Sign in to the Render dashboard with the owner account.
2. Open **Dashboard → Services (or Blueprints)** and select the existing staging API service:
   - blueprint service name: `bomi-api-staging` (see repository `render.yaml`);
   - existing public URL: `https://bomi-gtxf.onrender.com`.
3. Do **not** create a new service or use the production/D Sams environment.
4. Open **Environment** (Environment Variables) for that service. Use server-side secret values only.

### 1.2 Generate and store the encryption key safely

The storefront credential signing secrets are encrypted at rest. The encryption key must be 32 bytes, expressed as either:

- base64 of 32 random bytes, or
- 64 hexadecimal characters.

Generate one locally on a trusted machine:

```bash
openssl rand -base64 32
```

or hex:

```bash
openssl rand -hex 32
```

Safety rules:

- Copy the value directly into the Render secret field and into the owner's password manager/secret vault or encrypted offline backup.
- Do not paste it into chat, email, tickets, screenshots, documentation, shell history visible to others, Git, or CI logs.
- Do not store it in `.env.local` as a permanent record if that file could be synced or shared; use the vault as the canonical backup.
- Record only key version/date metadata in the runbook log; never record the key itself.
- Back up all configured key versions before rotation or key removal. Losing a key version makes credentials encrypted with it unrecoverable.

### 1.3 Configure Render environment variables

In **Render → bomi-api-staging → Environment → Environment Variables**, add or update:

| Variable | Safe example format | Notes |
| --- | --- | --- |
| `STOREFRONT_CREDENTIAL_KEYS` | `{"1":"<base64-32-byte-key>"}` | JSON object mapping version to key. For multiple versions: `{"1":"<key-1>","2":"<key-2>"}`. Keep all versions still used by stored credentials. |
| `STOREFRONT_CREDENTIAL_KEY_VERSION` | `1` | Active version used for newly encrypted credentials. Must exist in `STOREFRONT_CREDENTIAL_KEYS`. |
| `COMMERCE_PUBLIC_MEDIA_BUCKET` | `<PUBLIC_MEDIA_BUCKET>` | **Only after §2 creates the separate public bucket.** Must not equal `R2_BUCKET`. |
| `COMMERCE_PUBLIC_MEDIA_BASE_URL` | `<PUBLIC_MEDIA_BASE_URL>` | Public HTTPS base URL serving the public bucket. No trailing slash required (the app normalises trailing slashes). |
| `COMMERCE_MEDIA_QUARANTINE_BUCKET` | Optional; dedicated private quarantine bucket | Defaults to `R2_BUCKET` under a `tenant/commerce-quarantine/` prefix when unset. Must be distinct from `COMMERCE_PUBLIC_MEDIA_BUCKET`; never make it public. |
| `COMMERCE_MEDIA_QUARANTINE_TTL_HOURS` | Optional; default `24` | Pending managed uploads older than this (1–720 hours) are eligible for quarantine cleanup. |
| `STOREFRONT_TRUSTED_PROXY_CIDRS` | Optional; exact Render proxy CIDRs only | If omitted, forwarded headers are ignored and the socket peer is used. Never use a wildcard. |
| `STOREFRONT_TRUST_PROXY_HOPS` | Optional; default `1` | Only meaningful with trusted proxy CIDRs. |

Optional maintenance database identity for scheduled media-quarantine cleanup (separate from request traffic):

- Apply the revised proposed migration `0035_storefront_media_quarantine_cleanup.sql` using an owner/admin database role capable of creating the dedicated NOLOGIN BYPASSRLS owner role and assigning function ownership. Create a separate login role (suggested `bomi_media_maintenance_login`) with its own strong password, grant only `bomi_media_maintenance`, and set Render `DATABASE_URL_MAINTENANCE` to that role's connection string. Never grant `bomi_media_maintenance` to `bomi_app`/`bomi_login` and never expose maintenance credentials to Vercel/browser. If the variable is absent, scheduled media cleanup skips safely; core storefront/media requests do not use it. If Supabase pooler mode does not accept the custom login role, use the owner's direct/session-mode connection string for `DATABASE_URL_MAINTENANCE`. See `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md`.

Existing variables that must remain intact:

- `DATABASE_URL_APP`, Supabase server settings, `BOMI_PUBLIC_APP_URL=https://bomi-murex.vercel.app` and `BOMI_OPERATOR_LOGIN_ENABLED=false` (as declared in `render.yaml`);
- private evidence R2 settings: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` — do not overwrite or make this bucket public;
- optional retention defaults: `STOREFRONT_NONCE_RETENTION_HOURS=24`, `STOREFRONT_RATE_LIMIT_RETENTION_HOURS=48`, `STOREFRONT_AUTH_EVENT_RETENTION_DAYS=30`, `STOREFRONT_SECURITY_CLEANUP_INTERVAL_MINUTES=60`.

Save the environment changes. Render normally requires a **save and deploy/restart** for new environment values to take effect. Wait for the API service to become healthy.

### 1.4 Restart/redeploy and verify Render

Manual action: in Render select **Manual Deploy → Deploy latest commit** (or save/restart as the dashboard offers), wait for the deploy to finish, then verify from a safe machine:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://bomi-gtxf.onrender.com/health
# Expected: 200

curl -sS https://bomi-gtxf.onrender.com/health/ready
# Expected JSON includes "status":"ok" and "database_url":"ok", "r2_credentials":"ok"
# (otel_exporter may remain "not_configured")
```

Verify API route surfaces are still guarded and exposed:

```bash
curl -sS https://bomi-gtxf.onrender.com/docs-json | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{const j=JSON.parse(s);console.log(Object.keys(j.paths||{}).length, Boolean(j.paths["/api/v1/commerce/storefronts/{id}/credentials"]), Boolean(j.paths["/api/v1/commerce/order-operators"]))})'
# Expected: path count present, true, true
```

### 1.5 Verify credential issuance

There is currently **no dedicated in-app screen for issuing storefront credentials**; issue through the authorised operator API/OpenAPI or ask the platform operator/agent to do it. Use an authorised operator token for the synthetic staging tenant and the synthetic storefront UUID.

Safe example format only (replace placeholders; never put a real secret in chat/docs):

```bash
curl -sS -X POST \
  "https://bomi-gtxf.onrender.com/api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials" \
  -H "Authorization: Bearer <OPERATOR_JWT>" \
  -H "x-tenant-id: <TENANT_UUID>" \
  -H "Content-Type: application/json" \
  -d '{"name":"staging-smoke"}'
```

Expected:

- HTTP `201` with a JSON body containing:
  - `credential.id`, `credential.keyPrefix` (shape `sf_` + 16 hex), `credential.status: "active"` and timestamps;
  - `secret` — **returned once only**; copy it directly into the Vercel server-side environment or vault, never into chat/repo/logs;
  - `algorithm: "HMAC-SHA256"`, `canonicalRequest`, `usage`.
- HTTP `503` with `code: "storefront_auth_not_configured"` means the Render key/version is missing, invalid, not active, or the service has not restarted. Fix Render configuration before continuing.
- Listing metadata (`GET /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials` with the same auth headers) returns credential metadata and **never** the secret.
- Revocation is `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials/<CREDENTIAL_ID>/revoke` (requires `commerce.storefront.write`). Rotating the signing credential is `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials/rotate` with body `{"name":"staging-smoke-rotated"}`; it revokes active credentials and issues a replacement secret. Update the server-side BFF/template with the new prefix/secret after rotation.
- Credential metadata is returned to authorised operators only; public clients cannot list credentials.

### 1.6 Test public product-media configuration on Render (after §2)

After creating the separate public bucket and setting `COMMERCE_PUBLIC_MEDIA_BUCKET` + `COMMERCE_PUBLIC_MEDIA_BASE_URL` and restarting Render:

```bash
curl -sS -o /tmp/upload-intent.out -w '%{http_code}\n' -X POST \
  "https://bomi-gtxf.onrender.com/api/v1/commerce/media/upload-intent" \
  -H "Authorization: Bearer <OPERATOR_JWT>" \
  -H "x-tenant-id: <TENANT_UUID>" \
  -H "Content-Type: application/json" \
  -d '{"businessId":"<SYNTHETIC_BUSINESS_ID>","fileName":"test.jpg","contentType":"image/jpeg","byteSize":12345,"checksumSha256":"<64-hex-sha256-of-test-file>"}'
```

Expected:

- HTTP `200` with `upload.url`, `upload.method: "PUT"`, `upload.headers: {"content-type":"image/jpeg"}`, `upload.expiresInSeconds: 300`, `metadata.bucket` equal to the **private quarantine bucket** (default `R2_BUCKET`, or `COMMERCE_MEDIA_QUARANTINE_BUCKET`), tenant-prefixed `metadata.objectKey` under `<tenant>/commerce-quarantine/<uuid>.<ext>`, `metadata.publicPath` starting `commerce/`, and `metadata.quarantine: true` / `metadata.approvalRequired: true`.
- The presigned PUT URL must point at quarantine only, never at `COMMERCE_PUBLIC_MEDIA_BUCKET`.
- HTTP `503 public_media_not_configured` means the public/quarantine bucket configuration or R2 credentials/upload signing failed (or public bucket equals quarantine bucket).
- HTTP `400 media_bucket_not_allowed` means a public bucket direct upload, private evidence path, or invalid tenant/quarantine path was attempted.

### 1.7 Key backup, rotation and recovery precautions

**Backup:** Keep each key version backed up in a password manager/secret vault and encrypted offline backup controlled by the owner. Restrict access to the minimum people. Never commit keys; never include them in database dumps shared in reports (database rows contain ciphertext, not the encryption key).

**Rotation of the encryption key (does not change client signing secrets):**

1. Add a new key version to `STOREFRONT_CREDENTIAL_KEYS` **alongside** all old versions, e.g. `{"1":"<key-1>","2":"<key-2>"}`. Keep the active version unchanged at first.
2. Deploy/restart Render and confirm `/health/ready` is `200` and an existing credential still authenticates.
3. Change `STOREFRONT_CREDENTIAL_KEY_VERSION` to the new version (`2`) while retaining old key versions.
4. As a platform operator with `commerce.storefront.write` at each storefront business, call for each storefront:
   `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials/rotate-encryption` using operator auth.
   This re-encrypts active credentials to the active key version without changing client signing secrets.
5. Verify active credentials still sign correctly and the operator security posture endpoint reports healthy counts. Keep old key versions through the rollback/monitoring window.
6. Only after a backup and confirmation that no stored credential references an old version, remove the old key from Render. Removing a key still used by a credential breaks authentication for that credential.

**Recovery:**

- If a key version is lost or corrupted, encrypted signing secrets at that version cannot be recovered. Revoke the affected credentials and issue replacement credentials, then update the server-side BFF/Vercel template environment.
- Do not guess or reuse old keys. Do not delete credential rows or retry rotation blindly; check `/health/ready` and error codes.
- A signing-secret rotation (`/credentials/rotate`) is different from encryption-key rotation (`/credentials/rotate-encryption`). Use signing rotation when a credential secret may be exposed; use encryption rotation for key custody changes.
- Clock skew, wrong key version or missing key fail closed; restore the correct key version before revoking unless compromise is suspected.

---

## 2. Cloudflare R2 — separate public product-media storage

### 2.1 Locate Cloudflare R2 and protect the evidence bucket

1. Sign in to the Cloudflare dashboard with the owner account, select the owner's account, then open **R2 Object Storage**.
2. Identify the existing **private evidence bucket** used by BOMI (`R2_BUCKET` in Render). Do **not** change its public-access setting, make it public, rename it, or use it for storefront product images.
3. Confirm the Cloudflare account ID for the staging R2 account. The API uses `<R2_ACCOUNT_ID>.r2.cloudflarestorage.com` with the existing server-side `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` variables.

> **Warning:** The private evidence bucket contains internal business evidence. Making it public or exposing its credentials would be a security incident. Never point `COMMERCE_PUBLIC_MEDIA_BUCKET` at `R2_BUCKET` and never expose R2 secrets to browser code.

### 2.2 Create a separate public product-media bucket

1. In Cloudflare Dashboard → **R2 Object Storage** → **Create bucket**.
2. Use a clearly separate staging name, for example `<PUBLIC_MEDIA_BUCKET>` = `bomi-staging-public-media` (choose an available unique name; do not use the evidence bucket name).
3. Choose the default/automatic location; no paid plan or billing commitment is required or authorised. If Cloudflare asks for a paid subscription/plan/CDN upgrade, stop and obtain separate owner approval.
4. Open the new bucket → **Settings → Public access**. Enable public delivery using an appropriate available arrangement:
   - a Cloudflare **R2.dev public bucket URL** (`https://pub-<id>.r2.dev`) for staging verification, or
   - a **custom domain** already owned/configured by the owner (`https://media-staging.<owner-domain>`) with TLS and DNS.
   Do not purchase a domain, paid CDN plan or recurring service without separate approval. Do not enable public listing/directory browsing on the bucket; only object GET/HEAD is needed for reviewed public media.
5. Copy the resulting public HTTPS base URL into `<PUBLIC_MEDIA_BASE_URL>` (no trailing slash). The app forms public image URLs as `<COMMERCE_PUBLIC_MEDIA_BASE_URL>/<tenant-id>/<publicPath>` where `publicPath` is `commerce/<uuid>.<ext>` and the public object key is `<tenant-id>/<publicPath>`.

### 2.3 Create appropriately scoped server-side credentials

The API uses the same account-level R2 environment variables for both private evidence and public product media:

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`

Create/rotate an R2 API token with least privilege:

1. Cloudflare Dashboard → **R2 Object Storage → Manage R2 API Tokens** (or **API Tokens** under the account profile).
2. Create a token scoped to **Object Read & Write** for only the required buckets: the existing private evidence bucket **and** the new public product-media bucket (or verify the existing token already includes only those two buckets). Do not use an account-wide Administrator token.
3. Set an expiry/rotation reminder appropriate to staging.
4. Copy the Access Key ID and Secret Access Key directly into Render secret fields. Do not place them in Vercel browser env, Git, docs, logs, screenshots or chat.
5. If replacing existing Render R2 credentials, verify evidence storage still works after restart (`/health/ready` `r2_credentials: ok` and an existing evidence capability check) before declaring success.

### 2.4 Configure CORS for browser uploads and previews

The browser now uploads to the **private quarantine bucket** (default `R2_BUCKET`, under `<tenant>/commerce-quarantine/`), not the public bucket. Configure CORS on the quarantine bucket with PUT allowed for the exact trusted origins while keeping public access/delivery **disabled** on that private bucket:

```json
[
  {
    "AllowedOrigins": ["https://bomi-murex.vercel.app"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

- For local development checks only, temporarily add the exact local origin (for example `http://127.0.0.1:3100`); remove unneeded origins afterwards.
- Do not enable public bucket delivery, public listing or `"AllowedOrigins": ["*"]` on the private quarantine/evidence bucket.
- The public product-media bucket is read-only from the browser's perspective for `<img>`/preview GETs; it does not need PUT CORS. Keep public listing disabled.
- The upload intent expires after 300 seconds (5 minutes); uploads larger than 25 MiB or non-image content types are rejected by BOMI. Supported image types map to `.jpg`, `.png`, `.webp`, `.gif`, `.avif`.
- Never use the private evidence bucket for arbitrary evidence object exposure. Quarantine objects live only under `<tenant>/commerce-quarantine/`; direct object keys are fetched through short-lived signed GET previews by authorised operators.

### 2.5 Upload, quarantine preview, approval, publication and withdrawal verification

Current application behaviour (SC-INT-PRE-01 was committed/deployed to hosted staging at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06` and verified there; see `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`; retained limitations including unconfigured maintenance login/`DATABASE_URL_MAINTENANCE` and inactive scheduled cleanup remain):

1. **Upload intent:** an authorised operator with `commerce.media.write` calls `POST /api/v1/commerce/media/upload-intent` (Media library UI). The API requires distinct configured quarantine and public buckets and R2 credentials; it returns a 5-minute presigned PUT URL for the **private quarantine** key `<tenant-id>/commerce-quarantine/<uuid>.<ext>` plus planned `publicPath` `commerce/<uuid>.<ext>`. It never presigns a PUT to the public bucket.
2. **Upload:** the browser PUTs the image with the returned `Content-Type` to the private quarantine location. Objects in quarantine are not anonymously retrievable (keep bucket public access off; signed GET is required). Keep CORS restricted to trusted origins.
3. **Metadata creation:** the UI posts metadata to `POST /api/v1/commerce/media` without any `status` field. The schema rejects caller-supplied `status` (strict validation) and the service also rejects it/forces server-controlled `pending`; managed media must use the quarantine bucket and matching quarantine/public paths. External HTTPS image URLs also start as `pending`.
4. **Preview:** the Media library Preview button calls `POST /api/v1/commerce/media/<media-id>/preview` (requires `commerce.media.write`). Pending managed media returns a short-lived (300 s) signed quarantine GET URL; evidence keys and other tenants are rejected. Approved public media returns the public URL (requires `COMMERCE_PUBLIC_MEDIA_BASE_URL`); external media returns its HTTPS URL.
5. **Approval:** a **dedicated** explicit Approve action calls `POST /api/v1/commerce/media/<media-id>/approve` (`commerce.media.write`). For managed quarantine media the server validates image type/size, copies the object to `<PUBLIC_MEDIA_BUCKET>/<tenant>/commerce/<uuid>.<ext>`, verifies the copy, updates the record to `approved` with public bucket/key/public path, writes `commerce.media_approved` audit, and best-effort deletes the private quarantine source. Copy failure leaves `pending` and unaudited; database/audit failure after copy attempts compensating public-object deletion so a partial operation never appears approved. Retrying approval is idempotent/safe.
6. **Rejection / withdrawal:** Reject (`POST .../reject`) removes a pending quarantine object before marking `withdrawn` and auditing `commerce.media_rejected`; failure leaves pending. Withdraw (`POST .../withdraw`) removes an approved managed public object before marking `withdrawn` and auditing `commerce.media_withdrawn`; failure leaves approved. External URL records can be withdrawn from catalogue visibility, but BOMI cannot delete a third-party object.
7. **Link and publication:** product creation can create external media as **pending** and link it; pending/private media is hidden from the public catalogue. Public catalogue responses include only **approved, public** media linked to published products; operators may link existing library media via `POST /api/v1/commerce/products/<product-id>/media`. Product Withdraw still removes the product from the public catalogue.
8. **Abandoned cleanup:** pending managed media older than `COMMERCE_MEDIA_QUARANTINE_TTL_HOURS` (default 24) is cleaned by the authenticated endpoint `POST /api/v1/commerce/media/cleanup-quarantine` (operator context, per-business `commerce.media.write` checks) and by the scheduled maintenance service once proposed migration `0035_storefront_media_quarantine_cleanup.sql` is applied by the owner. The per-operator endpoint deletes the private object first, then marks withdrawn and records `commerce.media_quarantine_expired` audit; scheduled maintenance deletes the private object first, then marks withdrawn and emits a structured cleanup log. The scheduled helper SQL is **proposed and has not been applied to hosted staging**; owner review/apply is required.
9. **Evidence bucket isolation:** `commerce_media` rejects public-bucket direct creation, the private evidence prefix `evidence/`, and non-tenant quarantine/commerce paths. Quarantine uses the private bucket under a dedicated `commerce-quarantine/` prefix (or optional dedicated private quarantine bucket); public publication always goes to the separate `COMMERCE_PUBLIC_MEDIA_BUCKET`. Never make the private bucket public and never reuse it as the public media bucket.

> **Residual limit:** legacy pending managed records created before SC-INT-PRE-01 may already be in the public bucket; use the owner-controlled remediation procedure in `BOMI-STOREFRONT-COMMERCE-LEGACY-MEDIA-REMEDIATION-001.md` (dry-run first; public-bucket inventory/move/delete with explicit owner approval) to remove public copies of unpublished objects and move pending/private-approved objects into private quarantine while preserving approved public media. Approval also handles legacy pending records defensively. If a rare database commit failure occurs after a successful copy + database update/audit, compensation inside the service cannot run; retry/operator cleanup by planned public path handles it. External URL media are reference-only (no server fetch/proxy), restricted to public HTTPS raster image hosts; approval does not copy to R2, and withdrawn external files remain outside BOMI control. If the remote resource becomes unavailable, the storefront image fallback is shown.
>
> **External URL constraints:** validation rejects non-HTTPS schemes, credentials, IP literals, localhost/private/internal hostnames, non-default ports, and unsupported/SVG content types at creation and again at approval. Because BOMI does not fetch remote URLs, MIME type/size/redirect/availability of the remote file is not server-validated; admins must verify before approval and record rights notes. See SC-INT-PRE-01 owner follow-up report for decision/trade-offs.

### 2.6 Expected verification results

- Upload intent via authorised operator API: `200` (not `503 public_media_not_configured`); `metadata.bucket` equals the private quarantine bucket; `metadata.objectKey` begins `<tenant>/commerce-quarantine/`; `metadata.publicPath` begins `commerce/`; upload URL never references the public bucket.
- Quarantine object direct anonymous GET must fail while the private bucket remains private; authorised operator Preview returns a short-lived signed URL and records no public exposure.
- Public catalogue before approval (or for a private/pending media record): image/URL absent; pending media direct public path must not be publicly served before approval. After approval + link + product publish: image URL present under the public base URL and quarantine source is removed (or logged for cleanup if removal failed).
- Reject/withdraw: rejected/withdrawn media disappear from public catalogue; managed objects are deleted from private quarantine/public storage respectively; failures keep prior safe status and are retryable.
- Product **Withdraw**: public catalogue no longer lists the product; **Publish** restores it when checklist/publication allows.
- Any `503 public_media_not_configured` → check Render `COMMERCE_PUBLIC_MEDIA_BUCKET`/`COMMERCE_PUBLIC_MEDIA_BASE_URL`/quarantine bucket and `R2_*`; any `400 media_bucket_not_allowed` → check bucket separation/path; `503 media_publication_failed` leaves media pending and retryable.
- Never log or report the presigned upload URL query/signature, R2 secret or private bucket contents in docs.

---

## 3. Vercel — storefront template configuration

### 3.1 Locate the existing web project

1. Sign in to Vercel dashboard with the owner account/team (`team_moOAsW6KmTQOUzVZLDUOZbCn` per `.vercel/project.json`; project name `bomi`).
2. Open **Project `bomi`**; confirm the deployment used for staging serves `https://bomi-murex.vercel.app`.
3. Open **Settings → Environment Variables**. Configure variables for the environment used by staging (normally **Production** for this existing staging deployment; confirm the project's domain assignment). Select the sensitive/encrypted option where available for the two signing values.

### 3.2 Obtain the credential prefix and signing secret

The values come from the **one-time credential issuance response** in §1.5, not from the database or a later GET:

- `STOREFRONT_TEMPLATE_KEY_PREFIX` ← `credential.keyPrefix` from the issuance response (shape `sf_` + 16 hex; safe format example `sf_00000000000000aa`).
- `STOREFRONT_TEMPLATE_SIGNING_SECRET` ← `secret` from the issuance response (copy directly from the response/vault to Vercel; it is shown once only).
- Do not use `credential.id` as the key prefix. Do not try to retrieve the plaintext secret later; if lost, revoke/rotate and update Vercel.

If the credential was issued before Vercel configuration, the secret may only exist in the operator's secure session/vault. If it is unavailable, issue a replacement via `/credentials/rotate` (revokes old active credentials and returns a new secret once) and use the new values. Never ask for secrets in ordinary chat.

### 3.3 Configure server-side storefront template variables

Set on Vercel project `bomi` (server-side; **never** before `NEXT_PUBLIC_`):

| Variable | Safe example / source | Notes |
| --- | --- | --- |
| `STOREFRONT_TEMPLATE_SLUG` | `staging-smoke-mxnoso8g` (or chosen published synthetic storefront slug) | Must match the published storefront slug in the API; `/store/<slug>` renders only this configured slug. |
| `STOREFRONT_TEMPLATE_KEY_PREFIX` | `<PREFIX_FROM_ISSUANCE>` (e.g. `sf_00000000000000aa` format) | From `credential.keyPrefix`, not the credential ID. |
| `STOREFRONT_TEMPLATE_SIGNING_SECRET` | `<SECRET_FROM_ISSUANCE>` | Server-only secret; never `NEXT_PUBLIC_*`; never sent to browser. |
| `BOMI_STOREFRONT_API_URL` | `https://bomi-gtxf.onrender.com` | Recommended explicit staging API base. If omitted, code falls back to `BOMI_API_URL` or `http://127.0.0.1:4000`. |
| `COMMERCE_PUBLIC_MEDIA_BASE_URL` | `<PUBLIC_MEDIA_BASE_URL>` | Non-secret public media base URL on the **web** server so BOMI workspace catalogue/preview can render uploaded media paths. Must match Render. |
| `STOREFRONT_TEMPLATE_API_TIMEOUT_MS` | Optional; default `45000` | Per-attempt signed API GET/POST timeout in ms. Accepts positive integer `1..2147483647`; missing/invalid values fall back to default. Deployment-specific: raise it only when the hosting function budget permits. |
| `STOREFRONT_TEMPLATE_API_RETRY_COUNT` | Optional; default `1` | Bounded retry count for idempotent signed GET requests on timeout or HTTP 502/503/504 only. Accepts integer `0..10`; invalid values fall back to `1`. Each retry re-signs with a fresh timestamp/nonce/signature. |
| `BOMI_STOREFRONT_DEMO_MODE` | Leave unset for normal staging; `1` only if the owner wants `/store/<sample-slug>` alias | `/store/demo` is always the local sample; do not use demo mode to fake a live storefront. |

Explicitly prohibited on Vercel:

- `NEXT_PUBLIC_STOREFRONT_TEMPLATE_SIGNING_SECRET` or any `NEXT_PUBLIC_*` signing secret/key prefix/credential key;
- R2 secret keys or database admin credentials in any Vercel browser/public variable;
- hardcoding the signing secret in frontend code, source files or `NEXT_PUBLIC_*` variables.

### 3.4 Redeploy and verify Vercel

1. Vercel project `bomi` → **Deployments → latest deployment → Redeploy** (environment changes require a new deployment; trigger a fresh deploy after saving).
2. Wait for **Ready**, then verify from a safe machine:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://bomi-murex.vercel.app/store/demo
# Expected: 200 (sample template; labelled Sample storefront / design preview)

curl -sS -o /dev/null -w '%{http_code}\n' https://bomi-murex.vercel.app/store/staging-smoke-mxnoso8g
# Expected: 200 and real configured storefront content once Render/Vercel env are correct
# If env is missing: page says "This storefront is not connected yet." (not-configured state)
# If template env is set but slug differs: "Storefront not found."

curl -sS -o /dev/null -w '%{http_code}\n' https://bomi-murex.vercel.app/storefront-studio
# Expected: 200 (sample setup studio, clearly labelled sample)

curl -sS -o /dev/null -w '%{http_code}\n' -X POST https://bomi-murex.vercel.app/api/store/demo/quote \
  -H 'Content-Type: application/json' -d '{"items":[],"fulfilment":{"method":"delivery","address":{"recipientName":"x"}}}'
# Expected: 409 (demo_mode; never creates live quote/order)
```

- Check the delivered HTML/JS assets do not contain the signing secret, R2 secret, database admin URL or credential encryption key. Do not print secrets during the check; scan for variable names/known prefix markers only.
- If `/store/<slug>` still says not connected: confirm `STOREFRONT_TEMPLATE_SLUG`, `STOREFRONT_TEMPLATE_KEY_PREFIX`, `STOREFRONT_TEMPLATE_SIGNING_SECRET` are set in the deployment's environment (not only Preview/Development when Production serves the URL), redeploy, and check Render credential is active.
- If API calls fail with `storefront_unauthorized` / signature error: confirm the Vercel prefix/secret exactly match the issued credential, clock is synced, API URL points at `https://bomi-gtxf.onrender.com`, and credential is active/not revoked/expired.
- No production launch is authorised by this guide.

### 3.5 Execution budget guidance (hosting-specific observations, not hard-coded in app)

Observed for existing Vercel project `bomi` on 15 December 2026 via Vercel project/deployment metadata (no values changed):

- Project: framework `nextjs`, root directory `apps/web`, region `iad1`, Node `26.x`; team billing plan `hobby`.
- Latest Production deployment config: `functionTimeout: 300` seconds, `functionType: "fluid"`, `functionMemoryType: "standard"`, `isUsingActiveCPU: true`.
- No `vercel.json`, no route segment `maxDuration`, and no Next.js function-duration override exists in the repository; the deployment config above is the applicable route execution limit. These hosting-plan details are external facts and must not be treated as permanent application rules.

Application timeout/retry behaviour is configuration-driven:

- `STOREFRONT_TEMPLATE_API_TIMEOUT_MS` default **45000 ms** per attempt; valid positive integer up to Node's timer maximum (`2147483647` ms); invalid values fall back to default.
- `STOREFRONT_TEMPLATE_API_RETRY_COUNT` default **1** bounded retry for GETs on timeout or 502/503/504; valid integer `0..10`; invalid values fall back to default. POSTs never retry. Each attempt uses a fresh timestamp/nonce/signature.
- Current route renders `generateMetadata` and the page; each calls the storefront data loader, and each loader executes four GETs in parallel. With defaults, worst-case sequential loader wall time is `2 × (1 + 1) × 45s = 180s`, leaving ~120s margin inside the observed 300s function limit. The app does **not** hard-code 300s or any plan limit.
- When hosting execution limits or plan change, calculate `2 × (1 + retryCount) × timeoutMs` against the new function limit and set the two environment variables accordingly. For example, on a higher function-duration plan the timeout may be raised; on a smaller execution budget lower the timeout or set retry count `0`. Keep the variables server-side; no `NEXT_PUBLIC_*` exposure.

**HTTP not-found streaming note:** the existing root `apps/web/src/app/loading.tsx` creates a streaming Suspense shell. Under that boundary, `notFound()` delivers the route-specific genuine not-found UI while the already-streamed response retains HTTP `200`. Local experiments confirmed removing the root loading boundary yields HTTP `404`, but removes the existing immediate loading shell for storefront requests; removing it is therefore a separate UX/architecture decision, not part of this safe timeout change. Preserve the route-specific not-found experience unless the owner explicitly approves changing the root streaming boundary. Detailed alternatives and recommended route-group loading relocation are recorded in `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-IMPLEMENTATION-001.md`.

**Synthetic delivery fixture note:** the hosted synthetic delivery fixture remains owner-controlled SQL and is not applied by this runbook. Review `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-SYNTHETIC-FIXTURE-PROPOSAL-001.sql` and its validation/reversal queries before any hosted transactional test.

---

## 4. Owner-guided configuration checklist (ordered)

Perform in this order. Request secrets only through the owner's secure dashboard/vault entry, never in ordinary chat.

| Order | Step | Owner action | Agent/support action | Expected result / stop point |
| --- | --- | --- | --- | --- |
| 1 | **Render encryption configuration** | In Render `bomi-api-staging → Environment`, generate 32-byte key (`openssl rand -base64 32`), store in vault, set `STOREFRONT_CREDENTIAL_KEYS={"1":"<key>"}` and `STOREFRONT_CREDENTIAL_KEY_VERSION=1`, save/deploy. | After owner confirms done, verify `/health/ready` `200` and issue a synthetic test credential (or observe owner doing so via approved operator path); never display secrets. | `POST .../credentials` returns `201` not `503 storefront_auth_not_configured`; credential metadata `keyPrefix`/status active; secret stored server-side/vault only. |
| 2 | **Separate public R2 product-media provisioning** | In Cloudflare R2 create separate bucket `<PUBLIC_MEDIA_BUCKET>`; keep evidence bucket private; enable public delivery URL/custom domain no-cost arrangement; create/verify least-privilege token scoped to evidence + public buckets; configure CORS for `https://bomi-murex.vercel.app`. | Advise/verify names, CORS JSON and secret handling; do not ask for credentials in chat. | Bucket distinct from `R2_BUCKET`; public base URL works for a harmless test object; no public listing; evidence bucket unchanged/private; no paid plan/domain purchased. |
| 3 | **Render media configuration and verification** | In Render set `COMMERCE_PUBLIC_MEDIA_BUCKET` and `COMMERCE_PUBLIC_MEDIA_BASE_URL` (and ensure R2 account/access/secret vars include the private quarantine/evidence bucket and public bucket; optional `COMMERCE_MEDIA_QUARANTINE_BUCKET` must stay distinct/private); apply proposed owner SQL migration `0035` only after review if scheduled cleanup is desired; configure CORS for PUT on quarantine bucket only, save/deploy. | Verify `/health/ready`, operator `POST /media/upload-intent` `200` targeting quarantine, synthetic upload → pending metadata (no caller status) → preview signed URL → approve copies to public bucket → link/publish product; test pending/private absent from public catalogue and product Withdraw; test reject/withdraw cleanup. | Upload intent no longer `503 public_media_not_configured` and never targets public bucket; upload/preview/approve/reject/withdraw works; evidence bucket remains private with no public delivery; no direct pre-approval public exposure; cleanup maintenance migration status recorded. |
| 4 | **Synthetic storefront credential issuance** | Authorise/issue a credential for synthetic storefront `staging-smoke-mxnoso8g` (or chosen published synthetic storefront) through the authorised operator API/OpenAPI; capture `credential.keyPrefix` and one-time `secret` directly into secure storage/Vercel setup. | If owner delegates, mint/use approved operator token only in a secure session; never print secret; verify `/credentials` list shows active prefix and no secret. | Active credential exists for synthetic storefront; key prefix format valid; secret available only to server-side configuration; no real customer or D Sams data. |
| 5 | **Vercel environment configuration and redeployment** | In Vercel project `bomi → Settings → Environment Variables` set `STOREFRONT_TEMPLATE_SLUG`, `STOREFRONT_TEMPLATE_KEY_PREFIX`, `STOREFRONT_TEMPLATE_SIGNING_SECRET`, `BOMI_STOREFRONT_API_URL=https://bomi-gtxf.onrender.com` and `COMMERCE_PUBLIC_MEDIA_BASE_URL` for the staging deployment environment; mark secrets sensitive; redeploy. | Verify `/store/demo` `200`, `/store/staging-smoke-mxnoso8g` `200` real configured surface (not not-configured), `/storefront-studio` `200`, `/api/store/demo/quote` `409`, bundle has no signing/R2 secret markers. | Configured storefront renders real synthetic catalogue from signed API calls; no credential in `NEXT_PUBLIC_*`/browser; no production launch. |
| 6 | **Hosted signed public customer journey verification** | Owner reviews evidence; no real customer orders/payments/notifications. | Run the full hosted synthetic journey with at least two independent synthetic storefronts: configuration, signed credential access, category/product publication, media, options/prices/availability, delivery/collection + Ebonyi geography, policies, browse/basket, server quote, guest checkout, idempotent order, confirmation/tracking, operator `/orders`, assignment/lifecycle/status, customer-visible updates, cross-storefront/tenant isolation, failure/security paths. Capture redacted evidence/screenshots and record commit/verification. | All checks pass on hosted staging; only then record hosted public journey as verified. If any check fails or account access is unavailable, record exact blocker; **do not claim hosted-complete**. |

---

## 5. Verification commands and expected results summary

| Check | Command/action | Expected |
| --- | --- | --- |
| Render health | `curl -sS -o /dev/null -w '%{http_code}' https://bomi-gtxf.onrender.com/health` | `200` |
| Render readiness | `curl -sS https://bomi-gtxf.onrender.com/health/ready` | `200`, JSON `database_url: ok`, `r2_credentials: ok` |
| Credential issue | authorised operator `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials` with `{"name":"staging-smoke"}` | `201` with prefix/secret once; **not** `503 storefront_auth_not_configured` |
| Credential metadata no secret | `GET .../credentials` same auth | `200` metadata only; no `secret` field |
| Media upload intent | authorised operator `POST /api/v1/commerce/media/upload-intent` | `200` with PUT URL/headers/metadata targeting private quarantine; **not** `503 public_media_not_configured`; quarantine ≠ public bucket; public bucket never in PUT URL |
| Public website sample | `curl -sS -o /dev/null -w '%{http_code}' https://bomi-murex.vercel.app/store/demo` | `200` sample preview |
| Public configured storefront | `curl -sS -o /dev/null -w '%{http_code}' https://bomi-murex.vercel.app/store/<slug>` | `200` real storefront; missing template env shows explicit not-connected state |
| Demo BFF refusal | `POST /api/store/demo/quote` and `/order` | `409 demo_mode` |
| Hosted DB postflight (operator/agent) | `pnpm db:verify-storefront-commerce`, `pnpm db:verify-sc-ord`, `pnpm db:verify-geography-provenance` | all `ok:true` |
| Secret hygiene | inspect Vercel env names and delivered HTML/JS for secret variable markers (no secret values printed) | zero signing/R2/database secret markers in browser assets |

---

## 6. Current documentation/execution status

This runbook was written on 15 December 2026 after inspecting the current repository, deployed staging endpoints, permission model and application UI. It does **not** claim infrastructure is configured. At the time of writing:

- Render credential env remains unset (`503 storefront_auth_not_configured`);
- separate public product-media R2 bucket/config remains unprovisioned (`503 public_media_not_configured`) and R2 account credentials are not available locally;
- Vercel template env remains unset (`/store/[slug]` shows not-configured);
- no Render, Vercel or Cloudflare account access/token/dashboard session was available to the agent;
- therefore the complete hosted signed public customer journey is **not verified**.

Owner/agent execution should update `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md` and this document's status only with actual recorded evidence. Related guides: `BOMI-STOREFRONT-ADMIN-OPERATIONS-GUIDE-001.md` and `BOMI-BUSINESS-STOREFRONT-USER-GUIDE-001.md`.
