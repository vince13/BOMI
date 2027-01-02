# BOMI Moments — Operational and Security Notes 001 (WP03, local)

**Date:** 2 January 2027
**Scope:** Local implementation notes for BOMI Moments (WP03). Not a hosted deployment runbook. Hosted/production operations remain separately authorised gates.

## Environment (server-only, never `NEXT_PUBLIC_`)

- `MOMENTS_R2_BUCKET` (optional): dedicated private bucket for Moments originals and thumbnails. If unset, uses the existing private `R2_BUCKET` under `${tenantId}/moments/...`. It must never be `public` or equal `COMMERCE_PUBLIC_MEDIA_BUCKET`; the server fails closed otherwise.
- Existing `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` are reused. No new storage provider is introduced.
- `MOMENTS_PUBLIC_BASE_URL` (or `BOMI_WEB_PUBLIC_URL`): public web origin used to build guest upload QR URLs. No secret.
- `BOMI_MOMENTS_LOCAL_OBJECT_DIR`: **disposable/local verification only**; simulates private storage on disk. The code ignores it when `NODE_ENV=production`. Never set in hosted staging/production.

## R2 and browser upload configuration

- Browser upload flow: BOMI authorises a token-scoped session, returns a short-lived presigned PUT URL for one private object key, browser PUTs the image, then BOMI verifies HEAD/size/content-type, bytes, checksum and image decode/thumbnail before creating media metadata.
- Production R2 bucket CORS must allow the approved BOMI public upload origin for PUT (and HEAD if required by the browser) with the `content-type` header. This CORS change is part of the separate hosting/deployment gate and has not been applied.
- Private media is served only through authorised BOMI endpoints/proxies with `cache-control: no-store`, `x-content-type-options: nosniff`; no permanent public URLs or bucket paths are returned.
- Thumbnails are generated with `sharp` bounded to 40 MP input and 480 px maximum dimension, single-frame JPEG/PNG/WebP only; animated images are rejected.
- QR SVG generation uses the OSS `qrcode` package; QR content is the stable token-addressed route `/moments/upload/<token>`.

## Guest upload lifecycle

- Upload link grants are event-scoped, expiring (1–720 h), revocable and stored as SHA-256 hashes only. The plaintext link/QR is shown once at issue; if lost, revoke and issue a new link.
- Closing event uploads, suspending or archiving an event blocks guest upload execution without deleting grants or media.
- Upload sessions expire after 15 minutes; pending-session limit is 3 per grant; event media cap is 500 non-removed photos; rate limits apply per token hash and client key.
- Idempotency keys make retries safe: repeated intent returns the same session/completed result, repeated completion returns duplicate without creating new media. Verification failure marks the session failed; interrupted upload can retry completion once the object arrives.
- Tokens and session IDs are redacted from BOMI HTTP access logs.

## Moderation and gallery

- Moderation states: pending → approved/rejected/hidden/removed; approved/rejected/hidden can transition to each other or removed; removed is terminal.
- Public gallery endpoint/page requires event active, gallery published, visibility public, installation active and media approved + processing ready. Private/restricted galleries return 404 publicly until WP05 sharing is implemented.
- Closing uploads does not unpublish or hide a published gallery. Unpublishing/suspending the gallery does not uninstall the app or delete media.
- No external content-safety provider is called; manual moderation is the publication gate.

## Audit and monitoring notes

- Audit actions: `moments.category_created/updated`, `moments.event_created/updated/suspended/reactivated/archived`, `moments.event_upload_access_changed`, `moments.upload_grant_issued/revoked`, `moments.media_uploaded` (guest, null actor), `moments.media_approved/rejected/hidden/removed`, `moments.gallery_published/suspended/unpublished/visibility_changed`.
- Never log plaintext upload tokens, signed URLs, image bytes or secrets. Existing OpenTelemetry exporter destination remains unconfigured from prior platform residuals.

## Known limitations / follow-up

- Hosted migrations `0099`/`0100`/`0101` not applied; no production uploads/public gallery publication.
- Retention/deletion purge job, sharing/restricted links, bulk download and formal consent/removal workflow are WP05 scope (`retention_until` metadata is stored now).
- D Sams presentation/upload pages are WP04; D Sams repository unchanged in WP03.


## WP05 additions that supersede/extend earlier local notes

- Restricted gallery sharing now uses hash-only expiring/revocable `gallery_view` or `gallery_download` grants with token-addressed `/moments/share/<token>` pages; public, restricted and private visibility are enforced distinctly. Downloads are server-delivered attachments/ZIP (max 100 items/100 MB) with `moments_download_events` audit; no permanent public R2 URLs.
- Guest upload context returns versioned consent notice `2027-01-02.v1`; upload intent requires explicit consent and version match; consent rows and audit are append-only. Public removal requests produce `REM-...`; operator resolution `remove/hide/reject` updates media immediately and is audited.
- Retention holds on events/media require reason and exact permissions. Authorised worker: `pnpm --filter @bomi/server moments:retention -- --once` using `DATABASE_URL_MAINTENANCE` + `bomi_media_maintenance` role and private R2 env; defaults batch 50, removed grace 24h, session grace 24h, credential retention 30d, interval 900s. Hosted scheduler/R2 deletion verification remain outstanding.
- New operator operational summary API `/api/v1/moments/operations/summary?businessId=`; safe structured logs sanitized; share token path redaction added. Full operational procedures and hosted-release checklist are in `BOMI-APP-HUB-OPERATIONAL-RUNBOOK-001.md` and `BOMI-APP-HUB-PRODUCTION-RELEASE-PLAN-001.md`.
