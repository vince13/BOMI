# BOMI — R2 Staging Requirements 001

**Date:** 8 December 2026.  
**Companion:** `BOMI-R2-LIFECYCLE-RUNBOOK-001.md`, `scripts/r2/disposable-r2-roundtrip.mjs`.

---

## Bucket (owner)

| Setting | Requirement |
| ------- | ----------- |
| Visibility | **Private** — block all public access |
| Versioning | Enabled for recovery alignment (ADR-013) |
| Lifecycle | Expire incomplete multipart uploads; retention per owner RPO |
| Key layout | `{tenant_uuid}/…` enforced in application code |

## CORS (browser upload phase — later PWA)

Allowed origins: staging web origin only (e.g. `https://<staging-host>`).  
Methods: `PUT` for presigned upload only.  
Headers: `content-type`, `x-amz-*` as required by checksum contract.  
**Do not** expose bucket via wildcard `*` in production.

## Environment (API service only)

`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` — never in Next.js public env.

## Round-trip test (owner)

1. Run `scripts/r2/disposable-r2-roundtrip.mjs` on staging API host with credentials set.
2. Expect: presign PUT → upload bytes → metadata confirm → presign GET → checksum match.

---

**Provisioning remains owner-controlled; adapter code is local/staging-ready only.**