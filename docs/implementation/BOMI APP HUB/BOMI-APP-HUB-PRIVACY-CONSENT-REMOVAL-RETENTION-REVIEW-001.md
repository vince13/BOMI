# BOMI App Hub & Moments — Privacy, Consent, Removal and Retention Wording Review 001

**Date:** 2 January 2027 (UTC)
**Status:** **PRESENTED FOR OWNER/LEGAL REVIEW — NOT LEGAL COMPLIANCE**
**Notice version in deployed code:** `2027-01-02.v1`
**Scope:** Final wording implemented in BOMI Moments guest upload, public gallery, restricted sharing, removal-request and retention workflows, together with the factual data-flow and retention summary needed for owner/legal review. This document does not declare legal compliance and must not be published as legal advice.

---

## 1. Guest consent notice (shown before upload confirmation)

**Title:** Before you share your photo

**Exact wording (`MOMENTS_GUEST_CONSENT_TEXT`):**

> I have read the privacy notice and agree to share this photo with the event organiser through BOMI Moments. I understand the organiser reviews photos before publication; approved photos may appear in a public gallery, a restricted gallery shared with the celebrant, or be downloaded by authorised recipients. I understand the organiser manages this event, photos are retained according to the event retention setting, and I can ask for a photo to be removed through the privacy and removal request page. I confirm I am comfortable sharing this image and understand that I do not control the privacy rights of other people who appear in it.

**Control behaviour:**
- Guest selects one or more photos (gallery multi-select or camera capture), reviews the consent notice and explicitly ticks the consent checkbox the first time before **Share photo(s)** is enabled. Acceptance is remembered on that device for the same event + notice version, so the checkbox is not shown repeatedly; each uploaded photo still records its own consent record/session version and audit event.
- Upload intent records `consentAccepted: true` and the exact `consentNoticeVersion`; a missing tick or mismatched notice version is rejected.
- Consent records (version, timestamp, event/installation/grant/session/media linkage) and audit events are retained as append-only evidence; a consent record remains after the temporary upload session is purged (tenant id retained; session link cleared).
- The upload page states photos are stored privately and reviewed by the organiser before appearing in any gallery.

---

## 2. Public privacy notice and removal-request page wording

**Page:** `/moments/remove` — **Privacy and photo removal requests — BOMI Moments**
**Notice label:** `BOMI Moments privacy notice · 2027-01-02.v1`
**Heading:** Photos, consent and removal requests

**Exact current wording:**

> Photos submitted through a BOMI Moments guest upload link are shared with the organiser of that event and stored privately by BOMI on the organiser's behalf. The event organiser manages the event, decides whether uploads are open, reviews every photo before it can appear anywhere, and controls whether a gallery is private, restricted via a private share link, or public.
>
> Approved photos may be visible in a public gallery, in a restricted gallery shared with the celebrant or authorised recipients, or downloaded by authorised recipients when the organiser allows downloads. Photos are not public merely because someone knows an event slug or photo reference; public, restricted and private access are enforced separately.
>
> Uploading a photo does not give the uploader control over the privacy rights of other people who appear in it. Please share photos only with appropriate consent. If you appear in a photo, or submitted one and want it removed, use the request form. The organiser can remove, hide or reject the photo, and removal takes effect immediately even though restricted or public links may continue to exist.
>
> Retention: each BOMI Moments installation is configured with a retention period (default 90 days for new uploads, configurable by the organiser within the platform limits). Media may be removed sooner if the organiser removes it or a retention hold is not in place. An authorised retention process deletes originals and thumbnails from private storage after retention or removal; consent records and audit metadata may be retained as evidence.
>
> Submitting this form creates a review request; it does not automatically delete a photo. The organiser can record a decision in BOMI Moments, and a removal decision makes the photo unavailable in galleries and downloads immediately. This notice explains the BOMI Moments workflow and is not a substitute for legal advice or a completed jurisdiction specific compliance review.

**Removal request form controls / labels:**
- Event slug or event link name (required)
- Photo reference (optional; format `MOM-XXXXXXXXXX`)
- Reason (privacy concern; I do not consent to this photo; incorrect or misleading context; other)
- What should the organiser know? (required, 5–2000 characters)
- Your name (optional); Contact (optional)
- Help text: leave photo reference blank for an event-level concern; the organiser sees submitted details to review the request; do not include sensitive identity documents or unnecessary personal information.
- Submission receipt: “Your request reference is … The event organiser can review it in BOMI Moments. Please keep this reference if you need to follow up. Submitting a request does not automatically remove a photo; the organiser will review it and record a decision.”

---

## 3. Implemented data-flow and retention facts for review

| Area | Implemented behaviour |
|---|---|
| Photo storage | Originals and derived thumbnails are stored in the private R2 bucket only; no public/permanent object URLs. Media reads/downloads are proxied by BOMI server routes. Unauthenticated direct object reads were denied in hosted verification. |
| Upload consent | Versioned consent record and audit event; upload requires photo + consent notice review + checkbox; no account required. |
| Moderation | Uploaded photos start pending and are hidden from public/restricted/D Sams galleries until approved by an authorised operator. Rejected/hidden/removed media are excluded; removal is terminal. |
| Visibility | Public gallery requires `galleryStatus=published` and `galleryVisibility=public`. Restricted gallery requires a purpose-scoped share link (`gallery_view` or `gallery_download`) that can be revoked/expired. Private gallery is not publicly accessible. |
| Downloads | Authorised operators and permitted galleries can download approved originals; bulk ZIPs are limited to 100 items and 100 MB. View-only shares cannot download; denied downloads are audited. |
| Removal requests | Public request yields `REM-XXXXXXXXXX` reference and does not itself delete; authorised organiser resolves (remove/hide/reject/decline/no action) with audit. Removal hides media from galleries/downloads immediately. |
| Upload/credential retention | Upload links and share links have expiry; failed/expired upload sessions are purged after session grace; expired/revoked grants and old rate-limit counters are purged per credential retention (default 30 days). |
| Media retention | Each installation configures `retentionDays` (default 90; range 1–3650); media `retentionUntil` recorded at upload. Retention worker purges expired media and removed media after removed grace (default 24 hours), subject to event/media retention holds. |
| Holds | Event and media retention holds require reason and a permission; holds block purge without changing visibility/download rights. |
| Purge | Private original + thumbnails are deleted from R2, then derivative/media/session metadata is removed and audit records (`moments.media_purged`, `moments.upload_session_purged`) retained. Failure leaves metadata/object for retry and logs `moments.retention_purge_failed` without tokens/object paths. |
| Retained records | Consent records and audit history are retained after media/session purge; removal requests and download audit records remain associated with the event. |
| Logging | Structured logs redact tokens, session ids, object keys/bucket paths, secrets, URLs, contact details and credentials. |

---

## 4. Owner/legal review questions (must be answered before live customer use)

1. **Controller/processor roles and notices:** Is D Sams the event organiser/controller for its events, with BOMI as processor, or are roles different? Is a separate D Sams privacy notice/consent link required before launch?
2. **Lawful basis and jurisdiction:** Confirm the lawful basis and jurisdiction-specific requirements (e.g. Nigeria Data Protection Act and any other operating jurisdictions), including whether explicit consent is sufficient and how consent withdrawal is handled.
3. **Notice approval:** Approve or supply revised final text for the guest consent notice and the `/moments/remove` privacy notice, including the version string and effective date.
4. **Retention schedule:** Confirm default `retentionDays=90`, removed-media grace 24 hours, session grace 24 hours, credential retention 30 days and whether holds/audit/consent retention periods need different values or deletion rules.
5. **Data-subject rights contact:** Supply the monitored privacy contact/address and response process for access, correction, objection and removal requests (currently the public page has a form but no dedicated published email address).
6. **Hosting and transfers:** Confirm disclosures for hosting/processors (Supabase PostgreSQL, Render API hosting, Vercel web hosting, Cloudflare R2 private storage) and any cross-border transfer mechanism/safeguards.
7. **Special category / third-party data:** Confirm wording/controls for photos containing children or other people who did not submit the photo, and whether additional safeguards or age restrictions are required.
8. **Backups and R2 recovery:** Confirm how deletion/retention interacts with database backups and R2 backup/versioning, and whether deletion from backups is required or backup retention must be disclosed.
9. **Retention-hold governance:** Confirm who may set holds, review cadence and how legal/operational holds are recorded outside the platform (if required).
10. **Legal review sign-off:** Record owner/legal approval of the final notice version, removal process, retention settings and any jurisdiction-specific additions. Until then, production classification remains **NOT PRODUCTION READY — NO-GO** and real customer uploads/events must not launch.

---

## 5. Sign-off record (pending)

- Owner approval of final wording/version: **PENDING**
- Legal review / jurisdiction assessment: **PENDING**
- Published monitored privacy contact: **PENDING**
- Authorisation to enable live customer uploads/events: **PENDING**
