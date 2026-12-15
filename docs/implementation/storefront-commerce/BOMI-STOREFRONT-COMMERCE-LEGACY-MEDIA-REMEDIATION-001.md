# BOMI Storefront Commerce — legacy public-media remediation runbook 001

**Date:** 15 December 2026
**Status:** **OWNER-CONTROLLED PROCEDURE — NOT EXECUTED IN THIS PACKAGE**
**Scope:** Existing legacy `commerce_media` records whose managed object currently sits in `COMMERCE_PUBLIC_MEDIA_BUCKET` (for example records created before SC-INT-PRE-01 quarantine-to-public workflow).
**Owner approval required:** This procedure uses public-bucket write/delete operations and admin database access. Do not run it against hosted staging without separate explicit owner authorization. Dry-run mode is read-only (DB SELECT + optional unauthenticated GET verification).

---

## 1. Why this is required

Approval status and database RLS hide pending/withdrawn/private records from the catalogue, but they do not make an object already written to a public R2 bucket unreachable by direct URL. The remediation must remove public copies of unpublished objects, preserve valid approved public media, and produce an auditable reconciliation report.

## 2. Policy / classification

The procedure inventories only records where `commerce_media.bucket = COMMERCE_PUBLIC_MEDIA_BUCKET`. Managed path validity requires:

- `public_path` matches `commerce/<uuid>.<ext>`
- `object_key` matches `<tenant_id>/<public_path>`
- tenant UUID and commerce prefix are valid

| Classification | Criteria | Dry-run outcome | Apply action |
| --- | --- | --- | --- |
| `preserve_approved_public` | `status='approved'`, `visibility='public'`, valid tenant/commerce paths | planned preserve | Untouched; no S3 or DB write |
| `move_pending_to_quarantine` | `status='pending'` (public or private visibility), valid paths | planned move + current anonymous GET status | HEAD/validate public object → copy to `<tenant>/commerce-quarantine/<uuid>.<ext>` → verify destination → delete public copy → update record `bucket/object_key` to quarantine → audit |
| `move_private_approved_to_quarantine` | `status='approved'`, `visibility='private'`, valid paths | planned move + current anonymous GET status | Same quarantine move; preserves approved/private status and metadata; object is no longer public |
| `remove_withdrawn_public` | `status='withdrawn'` (includes rejected), valid paths, no prior removal audit | planned remove + current anonymous GET status | Delete public object → verify anonymous GET no longer accessible → insert audit event; media record metadata/status preserved |
| `already_removed_public_copy` | withdrawn record with prior `removed_public_copy` audit | verify anonymous GET only | If anonymous GET is already inaccessible, no repeat delete/audit; if accessible again, repeats deletion/audit |
| `manual_review_invalid_path` / `manual_review_unknown_state` | mismatched/unsafe path, unknown status/state | manual review | Never touched automatically |

## 3. Storage/idempotency/failure semantics

- Public object copy HEADs the source and validates allowed raster MIME type (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`), size (`1..25 MiB`) and metadata match.
- Copy public → quarantine is retried-safe: if the public object is gone but the quarantine destination exists (for example after a failed DB update), the next run recognises `already_quarantined` and proceeds to DB update/audit. Repeating a copy overwrites the same deterministic quarantine key.
- Public deletion is idempotent. A failure deleting the public object after copy leaves the public object present; the next run retries copy/delete.
- DB update + audit insert are in one transaction per moved row; if they fail, the object remains safely in quarantine and the row remains `pending`/public-key so a retry recognises `already_quarantined` and completes the record update + audit.
- For withdrawn rows, audit insert failure leaves record unchanged; retry repeats idempotent public delete and writes the audit event. Already-removed detection uses the audit event to prevent duplicate audit on retries.
- Anonymous verification uses an unauthenticated GET against `COMMERCE_PUBLIC_MEDIA_BASE_URL/<tenant-id>/<publicPath>` with manual redirect handling and 10s timeout. HTTP 2xx/3xx is treated as still accessible; 4xx (especially 403/404) is treated as not accessible; network errors are reported as unverified (`verificationError`). Apply mode **requires** this base URL and reports/returns non-zero on verification failure so CDN cache/bucket policy issues are not hidden.
- Tenant ownership: every storage call and DB update uses the record's `tenant_id`; moved keys stay under that tenant's uuid; audit events use the record's tenant id. Cross-tenant objects cannot be mixed.

## 4. Safety gates and commands

### 4.1 Prerequisites

- Build compiled server CLI: `pnpm --filter @bomi/server build`
- Server environment (server/owner machine only; never commit or print secrets):
  - `DATABASE_ADMIN_URL` — owner/admin database connection
  - `COMMERCE_PUBLIC_MEDIA_BUCKET` — public product-media bucket
  - `R2_BUCKET` (default private quarantine/evidence bucket) or dedicated `COMMERCE_MEDIA_QUARANTINE_BUCKET`
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (needed for apply; dry-run only needs bucket names + DB URL)
  - `COMMERCE_PUBLIC_MEDIA_BASE_URL` — public HTTPS base URL used for anonymous verification (recommended for dry-run, required for apply)
  - `SUPABASE_POOLER_SSL_NO_VERIFY=1` only if owner's environment requires that existing local convention
- Script wrapper `scripts/database/storefront-media-public-remediation.mjs` loads `.env.local` without overriding already-set environment variables.

### 4.2 Dry-run (default, read-only)

```bash
pnpm --filter @bomi/server build
node scripts/database/storefront-media-public-remediation.mjs \
  --dry-run --report /secure/owner-tmp/legacy-media-dry-run.json
```

- Default mode is dry-run even without `--dry-run`.
- Performs no S3 writes and no DB writes/audits. It may issue read-only anonymous GETs to the public media base URL for unpublished record URLs.
- Exits `0` normally; report includes counts and object-level outcomes, object keys/paths, anonymous GET status/accessibility, and any manual-review items.
- Owner must review every `manual_review` item and the planned moves/removals before applying. Optionally take an owner backup/snapshot and review Cloudflare audit/request logs.

### 4.3 Apply (destructive, explicit owner approval only)

```bash
HOSTED_EXECUTION_APPROVED=1 node scripts/database/storefront-media-public-remediation.mjs \
  --apply \
  --confirm-public-bucket "$COMMERCE_PUBLIC_MEDIA_BUCKET" \
  --report /secure/owner-tmp/legacy-media-apply.json
```

Additional apply guards refuse to run unless:

- `HOSTED_EXECUTION_APPROVED=1`
- `--confirm-public-bucket` exactly equals `COMMERCE_PUBLIC_MEDIA_BUCKET`
- `COMMERCE_PUBLIC_MEDIA_BASE_URL` is configured
- R2 media storage configuration (including credentials) is complete
- `DATABASE_ADMIN_URL` is configured

### 4.4 Post-apply verification

1. Review the apply report: `failed` must be `0`, `verificationFailed` must be `0`, and no unintended `manual_review` items.
2. Re-run dry-run. Moved pending/private objects should no longer appear in the public-bucket inventory; withdrawn objects may appear as `already_removed_public_copy` with `anonymousAccessible: false` and no planned destructive action.
3. Verify public catalogue: approved public media still appear; pending/withdrawn objects absent.
4. Verify storage: quarantine contains moved objects under their tenant prefix; public bucket no longer serves unpublished URLs (anonymous GET 403/404). If CDN cache still returns 200/3xx, purge/check CDN and bucket public access before declaring success.
5. Query audit events for `action='commerce.media_legacy_public_remediation'` and the run id/payload in the report.

### 4.5 Rollback/restore notes

- Approved public media are never modified.
- Moved pending/private objects remain recoverable in private quarantine and can later be approved through the normal `approve` workflow (copy to public) or rejected/withdrawn.
- Withdrawn public copies are deleted; restoring them requires the original/approved source and a fresh upload. Do not manually copy withdrawn objects back to the public bucket.
- Audit events are append-only; do not delete them. DB record metadata for withdrawn objects is preserved; moved records retain their original id/business/tenant/public_path/status/visibility and only storage bucket/object_key change.

### 4.6 Dry-run orphan-object inventory (read-only; no deletion)

Objects can exist under managed prefixes without a `commerce_media` record (upload intent issued then metadata creation failed/abandoned; publication copy succeeded then DB update/compensation failed; old/manual changes; record deletion/retention). Use the read-only orphan inventory mode:

```bash
node scripts/database/storefront-media-public-remediation.mjs \
  --orphan-inventory --report /secure/owner-tmp/media-orphan-inventory.json
```

- Requires `DATABASE_ADMIN_URL`, bucket names and R2 credentials with **list/read** permission (`ListObjectsV2`); does not require `HOSTED_EXECUTION_APPROVED` and refuses `--apply` with `--orphan-inventory`.
- Lists public bucket objects and private quarantine objects; when quarantine shares the private evidence bucket, listing is scoped per known tenant to `<tenant>/commerce-quarantine/` so evidence keys are not enumerated.
- Classifications: `linked_approved_media`, `linked_unpublished_media`, `orphaned_no_database_record`, `unknown_ownership_or_unsafe_path`; report includes counts, sizes/dates, tenant/media/status/visibility and product-link context.
- **Never automatically deletes orphan or unknown objects.** Owner must review the report; any future deletion needs a separate owner-approved procedure per object/tenant. No hosted enumeration was performed by the agent.

### 4.7 Scheduled cleanup maintenance identity

Migration 0035 now uses dedicated roles (`bomi_media_maintenance_owner`, `bomi_media_maintenance`) and a separate owner-created login role/`DATABASE_URL_MAINTENANCE`; custom GUC authorization was removed. See `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md` for role/privilege setup, pooler analysis and adversarial tests. This does not change the remediation command above.

## 5. Local tests

Covered by Jest tests (mocks only, no hosted/R2 network operations):
- `media-remediation.spec.ts`: classification, dry-run no-write inventory/report, apply move/preserve/remove policy, tenant-scoped calls, retry after DB update failure, retry after storage failure, verification failure reporting, already-removed protection, apply-mode safety requirements.
- `r2-media-storage.spec.ts`: legacy public→quarantine copy/verify/delete, already-quarantined re-entry, missing object and unsafe path failures.
- `media-remediation-cli.spec.ts`: dry-run default, explicit `--confirm-public-bucket` requirement for apply, conflicting/unknown flags and limit validation.
