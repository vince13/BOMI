# BOMI — R2 Evidence Lifecycle Runbook 001

**Date:** 8 December 2026.  
**References:** ADR-007, `apps/server/src/infrastructure/storage/*`, deferred register `PLAT-R2-LIFECYCLE`.

---

## 1. Principles

- Objects are **private**; no public ACL or anonymous read.
- Keys **must** start with `{tenant_uuid}/` after authorisation has bound the tenant.
- Presign TTL **≤ 900 s**; URLs must not appear in logs (`monitoring.md`).
- Metadata row in Postgres is authoritative; bytes in R2 must match checksum on confirm.

## 2. Environment (owner-provisioned)

| Variable | Purpose |
| -------- | ------- |
| `R2_ACCOUNT_ID` | Cloudflare account |
| `R2_ACCESS_KEY_ID` | S3-compatible access key |
| `R2_SECRET_ACCESS_KEY` | Secret (server only) |
| `R2_BUCKET` | Private bucket name |

`readR2Configuration()` fails closed when any value is missing.

## 3. Upload flow (implemented adapter)

1. API authorises tenant + evidence intent (existing evidence controllers).
2. Server calls `R2ObjectStorage.createUploadIntent` → presigned **PUT**.
3. Client uploads bytes directly to R2 with declared `Content-Type` and checksum.
4. Client calls confirm endpoint (domain controller) to verify size/hash and activate metadata.

Code: `buildR2PutParameters`, `createR2ObjectStorageFromEnv`, unit tests in `r2-object-storage.spec.ts`.

## 4. Download flow (adapter extension)

1. API authorises read on evidence metadata for tenant.
2. Server calls `createDownloadIntent` → presigned **GET** (no ACL).
3. Client fetches bytes before URL expiry; audit access per policy.

## 5. Staging verification (owner)

1. Set env on staging API only.
2. Upload test PDF under synthetic tenant prefix.
3. Confirm metadata row and byte checksum match.
4. Attempt GET with wrong tenant prefix → must fail at key guard before presign.

## 6. Frontend boundary

Until PWA upload UI ships, optional `evidenceObjectId` UUID fields remain; do not expose presigned URLs in the browser console or client bundles.

---

**Hosted bucket creation and credential rotation remain owner-controlled operations.**