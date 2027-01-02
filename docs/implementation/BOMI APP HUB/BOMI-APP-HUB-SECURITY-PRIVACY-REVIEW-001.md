# BOMI App Hub & BOMI Moments — Consolidated Security and Privacy Review 001 (WP05)

**Date:** 2 January 2027
**Scope:** WP01–WP05 local implementation (BOMI App Hub / Moments API, database/RLS, web UI, guest uploads, sharing, downloads, consent/removal, retention/deletion, signed D Sams storefront integration).
**Boundary:** Local/disposable verification only. No hosted penetration test, hosted RLS/pooler inspection, live R2/CORS test, legal compliance assessment, or production deployment was performed.

## 1. Review checklist and findings

| Area | Review result | Disposition |
|---|---|---|
| Guest upload credentials | Random 32-byte base64url token; SHA-256 hash-only storage; expiry/revocation; token/session IDs redacted from HTTP logs; rate limits; event/upload-status gates; no direct guest table grants | Controls verified in WP03/WP05 suites; no open local critical/high finding |
| Sharing credentials | Random token hash-only; purpose-scoped (`gallery_view` vs `gallery_download`); expiry/revocation; only active + restricted + published + active event + active installation/app/version; plaintext returned once; share token path redacted from HTTP logs | Verified WP05 suite + log sanitizer/redaction specs; no open local critical/high finding |
| Public vs restricted vs private | Public routes require `gallery_visibility=public`; share routes require `restricted`; private requires neither route. Restricted media never exposed via slug/public/storefront route or guessed ID/reference | Verified WP03/WP04/WP05; no alternate endpoint bypass found |
| Media delivery/downloads | All private delivery through server/BFF; no public bucket or permanent public object URL; no-store + nosniff + allowlisted MIME types; operator download requires `moments.media.download` and approved/ready media; share download requires `gallery_download` purpose and approved/ready media; public download requires public visibility + approved/ready | Verified WP05 suite; view-only share download 403; pending/hidden/removed 404/409 |
| Download audit | Append-only `moments_download_events` with context/kind/outcome/actor/share/event/media/count/bytes | **Defect found and fixed:** denied download rows were rolled back on thrown exceptions in request-runner transactions. Fixed with API outcome union committed before controller throws; tests confirm denied rows persist |
| Consent | Versioned notice `2027-01-02.v1`; explicit opt-in required; stale/missing rejected; append-only records with timestamp/event/session/media link; audit written once; UI checkbox gates confirm button | Verified WP05 HTTP + browser checks; legal wording review still required |
| Removal requests | Public submission only through definer function; no direct media mutation; rate-limited; explicit non-automatic-deletion explanation; operator resolution requires `moments.media.moderate`; remove/hide/reject updates moderation immediately and is audited; removed terminal; closed requests terminal; public response exposes only REM reference | Verified WP05 suite; no open local critical/high finding |
| Retention/deletion | Holds require reason + exact permissions; maintenance functions owned by BYPASSRLS NOLOGIN owner, execute only to NOINHERIT maintenance group with no table privileges; app/login cannot execute; objects deleted before DB finalisation in per-candidate transaction; partial failure rolls back and retries; audit written; deleted media inaccessible | Verified actual local file deletion/partial-retry/privilege checks; hosted R2 deletion and hosted worker scheduling remain open release verification |
| RLS and privileges | New tables FORCE RLS; no DELETE grants; consent/download events append-only; removal requests no INSERT for app; purge functions execute revoked from app/login/PUBLIC/table access; no schema CREATE for owner | Verified catalog/privilege assertions and direct `bomi_app` DML denials |
| Tenant/business/event isolation | Composite FKs, session tenant/membership checks, exact business permission grants, RLS, public token functions scoped to stored grant/event; cross-business HTTP/RLS tests | Passed WP01–WP05; no cross-tenant exposure found |
| Signed storefront ingress / D Sams BFF | Existing HMAC credential stays server-only; strict exact-key validation; fail-closed on malformed/auth/network/5xx; private no-store media proxy; QR SVG validated inert and rendered as data URI; CSP unchanged | WP04 integration 11/11 + D Sams regression rerun; no new WP05 D Sams code |
| Rate limits/abuse | Guest context/intent/complete; share context/media/download/bulk; public gallery download/bulk; removal request per IP/event; storefront runner limits | Verified helper/endpoint tests and code review; hosted abuse thresholds need operational monitoring tuning |
| HTTP logs/error responses | Tokens/session IDs/share tokens redacted; structured log sanitizer drops token/session id/object/bucket/secret/auth/password/url/path/email/contact/credential keys; error messages generic/no internal paths | Unit tests added; **defect found and fixed** share token path redaction; sanitizer narrowed to keep aggregate session counts without exposing IDs |
| Admin permissions | Sharing requires gallery.manage; removal resolution/media holds require media.moderate; event holds/events require events.manage; operator downloads require media.download; no new permission bypass | HTTP 403 tests for separation of duties |
| QR/share-link leakage | QR encodes stable BOMI `/moments/upload/<token>`; share link `/moments/share/<token>`; noindex; no-store; private-link notices; revocation; no internal IDs/paths in QR/page responses | Local browser/share tests pass; bearer URLs remain inherently forwardable — revocation/expiry controls and docs provided |

## 2. Defects identified during WP05 and disposition

1. **Denied download audit lost on error (fixed, high).** Public/auth runners rolled back when download functions threw after recording a denial. Replaced with outcome unions; controller throws after transaction commit; denied/download events now persist. Verified in WP05 suite.
2. **Share token in HTTP access log path (fixed, high).** Extended `safeHttpLogPath` to redact `/api/v1/moments/public/shares/:token` similar to upload tokens/sessions. Unit test added.
3. **Over-broad log sanitizer key filter (fixed, medium).** Session-count metrics were initially dropped because `session` matched all keys; narrowed to session ID patterns so aggregate counts log while IDs/tokens remain suppressed.
4. **Public removal request ambiguous SQL column (fixed, medium).** Qualified `RETURNING` columns before test execution.
5. **Denied/expired download behavior for view-only share (hardened).** Explicit `403 download_not_allowed`, denied event recorded, no content bytes returned.
6. **Operator download moderation gate (hardened).** Only approved/ready media downloadable; pending/rejected/hidden/removed including terminal removed denied and audited.

No critical or high-severity defect introduced by the programme remains open in the local implementation.

## 3. Privacy assessment and limits

- Guest upload UI clearly states photos are shared with the organiser, reviewed before publication, may be public/restricted/downloadable, and how to request removal; it does not claim uploader ownership of other people's privacy rights.
- Consent notice version and text are versioned; changes to notice text should bump version so stale clients cannot submit under old wording.
- Removal requests expose only a public reference; operator view includes requester-provided name/contact, and audit payloads exclude contact details.
- This review is technical, not legal. Owner/legal review is required for privacy notice wording, lawful basis, retention periods, cross-border/hosting disclosures and subject-rights handling in each operating jurisdiction. No legal compliance claim is made.
- No paid content-safety provider or automated face/person detection is used; manual moderation remains the publication gate.

## 4. Residual security/privacy risks

- URL bearer tokens (guest upload/share) can be copied/forwarded; mitigated by expiry, revocation, purpose scope, noindex/no-store, rate limits and private-link copy, but cannot be made non-forwardable without recipient accounts.
- Hosted R2 credentials, bucket policy/CORS and deletion behavior are unverified in hosted environment; local simulation is not proof of hosted controls.
- R9 bounded platform residual and monitoring exporter/hosted worker verification remain platform/release gates.
- Rate limits are DB-backed but not tuned against production traffic; monitor via operations summary/structured logs.
- Share/public download ZIP generation is synchronous and bounded (100 items/100 MB); larger batches require future async design.
- D Sams and BOMI hosted combined live test not run; signed BFF/contract tested separately.

## 5. Required owner decisions

- Accept local WP05 implementation and security/privacy dispositions.
- Commission legal review of notice/consent/removal/retention wording.
- Authorise hosted staging verification (migrations, RLS, R2 CORS/presign/delete, combined live integration, worker scheduling, monitoring exporter) before production GO.
