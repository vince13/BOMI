# BOMI APP HUB & BOMI MOMENTS
## End-to-End Engineering Implementation Mandate

**Programme:** BOMI App Hub and BOMI Moments  
**Parent platform:** BOMI — Business Operations and Management Infrastructure  
**Initial business:** D Sams Oven & Table  
**Initial customer-facing channel:** D Sams website  
**Delivery objective:** Implement a reusable application ecosystem in BOMI, deliver BOMI Moments as its first application, integrate it into D Sams, and complete all production-readiness requirements.

---

# 1. Programme objective

Develop a reusable **BOMI App Hub** that allows an authorized business to discover, install, configure, manage and publish applications on its customer-facing website.

The first application will be **BOMI Moments**, an event photography and gallery application.

BOMI Moments must allow a business to:

1. Create and manage events.
2. Generate a unique QR code for each event.
3. Let guests scan the QR code and open an event-specific mobile upload page.
4. Allow guests to take photographs using their phone camera or upload existing photographs.
5. Store uploaded photographs securely against the correct business and event.
6. Review, moderate and manage uploaded photographs.
7. Publish an event gallery when authorized.
8. Share the gallery with the celebrant, organizer and permitted guests.
9. Allow permitted users to view and download photographs.
10. Control access, privacy, retention and deletion.

The solution must not be a D Sams-specific feature disguised as a reusable platform capability.

D Sams is the first integration and validation business. The architecture must allow another business to install BOMI Moments independently without inheriting D Sams configuration, events, media, permissions or website settings.

# 2. Core implementation principles

The engineer must follow these principles throughout the programme.

### 2.1 Preserve the existing architecture

- Inspect the existing BOMI and D Sams repositories before implementation.
- Extend existing architecture and established patterns wherever possible.
- Do not create a new platform, unnecessary service, parallel database or alternative authentication system.
- Do not merge the independent D Sams Next.js application into BOMI's `apps/web`.
- Preserve the existing D Sams website design, routes and customer experience except where changes are necessary for the agreed integration.
- Use the existing BOMI API, Supabase/Postgres, authentication, permissions, audit and Cloudflare R2 infrastructure.
- Do not introduce AWS or another storage provider as a default.
- Do not expose database service-role credentials, operator secrets or privileged BOMI credentials to browsers.

### 2.2 Keep the implementation simple

Use five understandable concepts:

1. **App catalogue:** What applications BOMI makes available.
2. **Installation:** Which applications a business has installed.
3. **Configuration:** How an installed application is configured for that business.
4. **Placement:** Where the application appears on the business's website.
5. **Application data:** The records belonging to that installed application.

For BOMI Moments, the relationship should be:

`Business → App Installation → Event → Media`

Website placement is managed separately:

`Business → Website Channel → App Placement → Published Experience`

Do not introduce a general-purpose plugin runtime, arbitrary JavaScript injection, unrestricted third-party execution or a complicated microservice architecture for this programme.

### 2.3 Enforce business isolation

Every business-owned record must have an enforceable business scope.

The implementation must prevent:

- One business accessing another business's installations.
- One business reading another business's configuration.
- One business accessing another business's events.
- One business viewing, modifying or downloading another business's media.
- One business changing another business's website placements.
- Guests using one event's upload access to upload into another event.

Use the existing BOMI authorization model and strict database-level access controls. Do not solve access problems by bypassing RLS.

### 2.4 Respect existing operating constraints

- No production database changes without explicit approval.
- No hosted migrations without explicit approval.
- No production deployment without explicit approval.
- No live credentials, provider integrations, payments or paid services without explicit approval.
- No destructive changes to existing business data.
- Do not publish the D Sams storefront or other unpublished website content as part of this programme.
- Keep changes within the agreed repositories and exclude `DSams Oven & Table/` and `zList/` from pushes unless explicitly authorized.

# 3. Target architecture

Use the following logical architecture, adapting names and locations to existing repository conventions.

| Layer | Responsibility |
|---|---|
| BOMI App Hub | Catalogue, installations, configuration, lifecycle and app management |
| BOMI application framework | Shared application contracts, permissions, versioning and integration rules |
| BOMI Moments | Events, QR access, uploads, galleries and moderation |
| BOMI API | Authenticated business operations, authorization and application APIs |
| Supabase/Postgres | Structured application and business metadata |
| Cloudflare R2 | Private original images and generated media |
| D Sams BFF | Secure server-side integration between D Sams and BOMI |
| D Sams frontend | Public events pages, event pages, upload experience and galleries |

The D Sams BFF must communicate with BOMI through the existing approved server-to-server integration pattern.

Guest uploads must use narrowly scoped, event-specific authorization. A guest must not need a BOMI account.

BOMI remains the authority for application installations, event records, media metadata, permissions and publication state. D Sams is responsible for presenting the customer-facing experience.

# 4. Programme execution approach

Deliver the five work packages in order:

1. WP01 — Integration ecosystem foundation.
2. WP02 — Deployment and placement framework.
3. WP03 — BOMI Moments application.
4. WP04 — D Sams customer-facing integration.
5. WP05 — Sharing, governance and operational readiness.

Work packages may be investigated and prepared in parallel where dependencies permit. However, each acceptance gate must be passed before dependent implementation is treated as accepted.

For every work package:

- Inspect the existing implementation first.
- Record what already exists and what is missing.
- Implement the agreed scope.
- Add or update automated tests.
- Run the relevant verification.
- Document the implementation and evidence.
- Produce a clear acceptance report.
- Identify unresolved blockers.
- Do not silently expand scope.

The engineer must not create unnecessary preliminary phases or ask for approval for routine local development. Approval is required at the explicit protected-operation gates described in this mandate.

---

# 5. WP01 — Integration ecosystem foundation

## Objective

Establish the reusable BOMI application management foundation.

## Implementation

### A. Application catalogue and registry

Create the application registry using existing BOMI database and API conventions.

Each application should have:

- Unique application identifier.
- Application name.
- Description.
- Icon or display asset.
- Publisher or owner.
- Application category.
- Current supported version.
- Availability status.
- Installation eligibility.
- Supported website channels.
- Supported placement types.
- Required permissions.
- Configuration schema/version.
- Lifecycle status.

Register BOMI Moments as the first BOMI-native application.

The registry must support future applications without requiring a new database architecture for every application.

### B. Application installation records

Allow an authorized business to install an available application.

An installation must record:

- Business association.
- Application association.
- Installed version.
- Installation status.
- Installation timestamp.
- Installing actor.
- Configuration reference.
- Relevant lifecycle history.

The same application must be independently installable by multiple businesses.

One business's installation must not create or modify another business's installation.

### C. Business-scoped configuration

Provide a structured configuration record for each installation.

Configuration must:

- Be validated against the application's declared schema.
- Be versioned.
- Be isolated by business and installation.
- Support safe updates.
- Preserve relevant change history.
- Reject invalid configuration.
- Avoid storing secrets in ordinary application configuration.

Do not allow one business to change another business's application settings.

### D. Versioning and lifecycle management

Support the following installation states where appropriate:

- Available.
- Installed.
- Configured.
- Active.
- Suspended.
- Update available.
- Uninstalled.

Define safe behaviour for upgrades, suspension and uninstallation.

Uninstalling an application must not silently destroy historical business data. Data retention and deletion must follow the applicable application policy and authorized business action.

### E. Permission model and audit events

Integrate with existing BOMI permission and audit patterns.

Proposed permission capabilities, to be mapped to existing conventions:

- `apps.catalogue.read`
- `apps.install`
- `apps.manage`
- `apps.configure`
- `apps.placements.manage`
- `apps.publish`
- `apps.uninstall`

Application-specific permissions will be added for BOMI Moments in WP03.

Record relevant events, including:

- Application installation.
- Configuration changes.
- Version changes.
- Activation and suspension.
- Uninstallation.
- Permission-related actions.

Audit events must identify the business, actor, application, installation and action where applicable.

## WP01 tests

Verify:

1. The catalogue can register and display BOMI Moments.
2. An authorized business can install an application.
3. An unauthorized actor cannot install it.
4. Two businesses can install the same application independently.
5. Configuration remains business-scoped.
6. Invalid configuration is rejected.
7. Lifecycle changes are recorded.
8. Uninstallation does not silently erase retained application data.
9. Permission enforcement works through the existing BOMI authorization architecture.
10. Cross-business access attempts are denied.

## WP01 foundation acceptance gate

**Accept WP01 only when:**

- The application registry works.
- Business-scoped installations work.
- Configuration is validated and isolated.
- Versioning and lifecycle management work.
- Permissions and audit events work.
- Automated tests demonstrate business isolation.
- Documentation explains how a future application can be registered and installed.

Do not proceed to treat WP02 as accepted until this gate passes.

---

# 6. WP02 — Deployment and placement framework

## Objective

Allow an installed BOMI application to appear in approved locations on a business's customer-facing website.

Installation and website publication must remain separate operations.

A business may install and configure an application without publishing it.

## Implementation

### A. Registered customer-facing channels

Create a channel registry for supported business-facing websites.

A channel should identify:

- Business.
- Channel name.
- Channel type.
- Website domain or approved identifier.
- Integration adapter.
- Supported application capabilities.
- Channel status.

Register D Sams as the first customer-facing channel.

Design the registry so another business website can be registered later without changing the fundamental application installation model.

### B. Placement registry

Create a business-scoped placement record connecting:

- Business.
- Application installation.
- Website channel.
- Placement type.
- Placement configuration.
- Publication status.
- Placement version.
- Relevant timestamps and actor.

### C. Placement types and capability declarations

Support a small, practical initial set of placement types:

1. Dedicated website page.
2. Website page section.
3. Navigation item.
4. Embedded component or widget.
5. Contextual action or entry point.

Each application must declare which placement types it supports.

A channel adapter must declare which placement types it can render.

The system must reject unsupported combinations.

Do not implement every possible placement behaviour in this first release. Implement the types required by BOMI Moments and the initial D Sams website integration, while preserving the extensible registry.

### D. Publication lifecycle

Support:

- Draft.
- Configured.
- Ready for publication.
- Published.
- Suspended.
- Unpublished.

Publishing must be an explicit authorized operation.

A placement must not become publicly visible merely because the application was installed.

The system must allow a placement to be unpublished without uninstalling the application or deleting its data.

### E. Versioned deployment API

Expose a documented, versioned API for retrieving the approved application placement configuration for a registered channel.

The API must:

- Verify the requesting channel.
- Verify the associated business.
- Return only approved placements.
- Respect publication status.
- Return the supported application version and configuration.
- Avoid exposing privileged configuration or secrets.
- Support controlled compatibility changes.

### F. D Sams deployment adapter

Implement a D Sams adapter that allows the independent D Sams Next.js website to render approved BOMI application placements.

Use the existing D Sams server-side BFF architecture.

Do not introduce arbitrary client-side execution of remote application code.

The adapter should render the application experience using approved frontend components and versioned integration contracts.

## WP02 tests

Verify:

1. A business can register a supported website channel.
2. An application declares supported placements.
3. A channel declares supported capabilities.
4. Unsupported placements are rejected.
5. Installing an app does not publish it.
6. Draft placements are not publicly visible.
7. Authorized publication makes the placement available.
8. Unpublishing removes the public placement without uninstalling the app.
9. The API returns only placements belonging to the authorized business and channel.
10. The D Sams adapter renders the approved placement.
11. Another channel can use the same application contract without inheriting D Sams-specific configuration.

## WP02 cross-frontend integration gate

**Accept WP02 only when:**

- Channel registration works.
- Placement registration and capability validation work.
- Publication lifecycle works independently of installation.
- The versioned deployment API works.
- The D Sams adapter works through the approved BFF.
- The integration contract is documented.
- Business and channel isolation tests pass.

The architecture must support another approved frontend adapter without rebuilding the application management foundation.

---

# 7. WP03 — BOMI Moments application

## Objective

Develop BOMI Moments as a complete, reusable event photography application.

## Implementation

### A. Event creation and administration

Provide an authorized business-facing interface to:

- Create events.
- View events.
- Edit event details.
- Activate or suspend events.
- Open or close guest uploads.
- Manage galleries.
- Publish or unpublish galleries.
- Review event activity.

An event must belong to a specific BOMI Moments installation and business.

### B. Event categories and metadata

Support configurable event categories, rather than hardcoding the application to birthdays.

Examples:

- Birthday.
- Wedding.
- Anniversary.
- Corporate event.
- Graduation.
- Celebration.
- Other.

Each event should support:

- Event name.
- Celebrant or organizer.
- Event category.
- Event date.
- Optional event time.
- Business association.
- Event description, where needed.
- Unique event identifier.
- Unique public slug.
- Upload status.
- Gallery status.
- Access settings.
- Creation and modification history.

### C. Event-specific upload credentials

Create a secure guest-upload authorization mechanism.

Requirements:

- Each event has a distinct upload authorization context.
- Credentials are scoped to the event and permitted operation.
- Credentials can expire or be revoked.
- Credentials cannot access BOMI administration.
- Credentials cannot access another event.
- Upload access can be closed independently of gallery access.
- Upload authorization must be validated server-side.

Do not expose BOMI operator credentials or long-lived administrative tokens in QR codes.

### D. QR code generation

Generate a unique QR code for each event.

The QR code must open the event-specific guest upload experience.

The QR code should remain usable only while the event's upload access is enabled and its authorization remains valid.

Support regeneration or revocation where required.

### E. Mobile camera and photo upload experience

Build a simple mobile-first guest experience.

Guest flow:

1. Scan the event QR code.
2. Open the event upload page.
3. See the event name and relevant instructions.
4. Select **Capture a Moment** or **Upload a Photo**.
5. If capturing, request browser camera permission and open the supported camera interface following a user action.
6. Preview the photograph.
7. Confirm or cancel.
8. Upload the selected photograph.
9. Receive a clear success or failure message.

Do not assume that scanning a QR code automatically grants camera access.

Support existing photo uploads as an alternative to taking a new photograph.

Handle unsupported browsers, permission denial, interrupted uploads and network failures clearly.

### F. Private R2 media storage

Store image binaries in private Cloudflare R2 storage.

Store metadata and relationships in Postgres.

Media metadata should include:

- Business.
- Application installation.
- Event.
- Media identifier.
- Storage object reference.
- Original filename where appropriate.
- MIME type.
- File size.
- Upload timestamp.
- Uploader reference where available.
- Moderation status.
- Processing status.
- Relevant retention and deletion information.

Implement:

- File type validation.
- File size limits.
- Upload authorization.
- Safe object naming.
- Image processing and thumbnails.
- Private media delivery.
- Controlled access to originals.
- Upload rate limits.
- Appropriate content safety checks.

Do not store image binaries in Postgres.

Do not expose unrestricted public R2 object paths.

Use authorized delivery or short-lived signed access according to the existing platform's security patterns.

### G. Gallery management and moderation

Provide event managers with a way to:

- View submitted images.
- Approve images.
- Reject images.
- Hide previously approved images.
- View processing failures.
- Close submissions.
- Publish or unpublish a gallery.

Only approved media may appear in a public or shared gallery.

Gallery visibility must be separate from upload availability.

A private event must be able to accept guest uploads without making the gallery publicly accessible.

## WP03 tests

Verify:

1. Events are created and managed by authorized actors.
2. Event categories are configurable.
3. Event records are associated with the correct installation and business.
4. Each event receives a unique QR code.
5. Guest authorization is event-specific.
6. Expired or revoked authorization is rejected.
7. Guests can upload without a BOMI account.
8. Guests cannot upload into another event.
9. Camera and existing-photo upload paths work on supported mobile browsers.
10. Invalid file types and oversized files are rejected.
11. Images are stored privately in R2.
12. Metadata remains correctly associated with the event.
13. Unauthorized media access is rejected.
14. Moderation determines which images appear in galleries.
15. Closing uploads does not automatically destroy gallery access.

## WP03 application acceptance gate

**Accept WP03 only when:**

- Event administration works.
- QR generation works.
- Guest upload authorization is secure.
- Mobile camera and file upload experiences work.
- Private R2 storage and controlled delivery work.
- Gallery moderation works.
- Event and media business isolation is demonstrated.
- Application-level tests pass.
- The application can operate independently of the D Sams frontend.

---

# 8. WP04 — D Sams customer-facing integration

## Objective

Integrate BOMI Moments into the existing D Sams website through the registered channel and deployment adapter.

Preserve the existing website's design and independent Next.js architecture.

## Implementation

### A. Events page

Create a customer-facing events page that displays events approved for public listing.

It must not expose unpublished, suspended or private event information.

Use the approved placement configuration supplied by BOMI.

### B. Individual event pages

Create individual event pages using the event's approved public information.

Each page must:

- Display appropriate event information.
- Respect the gallery publication status.
- Display approved photographs only.
- Provide the appropriate upload entry point when uploads are open.
- Respect private/public access settings.

### C. QR upload experience

Connect each event's QR code to the correct guest upload route.

The guest experience must work on supported mobile devices without requiring an account or installing an application.

Use the secure upload authorization mechanism developed in WP03.

### D. Gallery presentation

Provide a responsive gallery that:

- Displays approved media.
- Supports image viewing.
- Provides permitted downloads.
- Respects access and publication settings.
- Handles empty galleries.
- Handles unavailable or deleted images.
- Does not expose private storage paths.

### E. Responsive mobile experience

Verify the experience on practical mobile viewport sizes, including:

- 360px.
- 390px.
- 430px.

Also verify desktop and tablet layouts.

The experience must have clear loading, empty, success and error states.

### F. Secure BFF integration

The D Sams BFF must:

- Authenticate its server-to-server requests to BOMI.
- Validate the event and business context.
- Enforce the approved guest-upload flow.
- Avoid exposing privileged credentials to the browser.
- Handle API errors and timeouts.
- Avoid trusting client-supplied business identifiers or authorization claims.
- Use the versioned API contracts from WP02 and WP03.

Do not bypass BOMI authorization through direct database access from the D Sams frontend.

## WP04 tests

Verify:

1. Approved events appear on the D Sams events page.
2. Private and unpublished events do not appear publicly.
3. Individual event pages display the correct event.
4. Event QR codes open the correct upload experience.
5. Guest uploads reach the correct BOMI event.
6. Approved photographs appear in the correct gallery.
7. Unapproved photographs remain hidden.
8. Gallery access rules are enforced.
9. Downloads respect authorization.
10. The D Sams BFF does not expose privileged credentials.
11. Mobile and desktop layouts work.
12. Existing D Sams pages and commerce functionality remain intact.

## WP04 end-to-end integration gate

**Accept WP04 only when:**

- The complete D Sams customer-facing journey works.
- Guest upload reaches BOMI securely.
- Media appears in the correct event gallery after approval.
- Public and private event rules are respected.
- Mobile and desktop verification passes.
- Existing D Sams functionality is not regressed.
- Automated end-to-end tests pass.

---

# 9. WP05 — Sharing, governance and operational readiness

## Objective

Complete the application so it is safe, supportable, maintainable and ready for production.

WP05 is not merely a documentation phase. It must implement and verify all remaining production-critical functionality.

### A. Celebrant gallery sharing

Implement a controlled gallery-sharing experience.

Authorized event managers must be able to:

- Generate a gallery-sharing link.
- Share the gallery with the celebrant or organizer.
- Control whether the gallery is public or restricted.
- Revoke or disable sharing.
- Change access settings.
- View the current sharing status.

Where restricted sharing is required, use secure, revocable access rather than assuming that an unguessable URL alone provides sufficient protection.

The sharing experience must not grant event administration or upload permissions.

### B. Download functionality

Implement:

- Individual photograph downloads.
- Authorized gallery downloads where practical.
- Appropriate download access checks.
- Safe, controlled media delivery.
- Clear handling of unavailable or deleted media.

Do not expose permanent public storage URLs for private media.

If bulk downloads require background processing, implement a simple controlled process with clear status and expiry. Do not introduce unnecessary infrastructure if the expected first-release volume can be handled safely through existing capabilities.

### C. Consent and privacy controls

Implement appropriate privacy notices and consent controls for guest uploads.

The experience must clearly explain:

- That photographs are being uploaded to the relevant event gallery.
- Who manages the event.
- Whether photographs may appear in a shared or public gallery.
- How photographs may be accessed and downloaded.
- How users can raise a privacy or removal request.
- Relevant retention arrangements.

The application must not imply that the uploader owns the privacy rights of every person appearing in a photograph.

Provide a mechanism for reporting an image or requesting its removal.

The business must have controls for moderating and removing content.

### D. Retention and deletion

Implement an explicit media and event retention policy.

Support:

- Event upload closure.
- Gallery unpublishing.
- Media deletion.
- Event deletion or archival according to policy.
- Authorized deletion requests.
- R2 object deletion.
- Removal or invalidation of derived thumbnails and processed media.
- Appropriate metadata and audit retention.

Deleting a media record must not leave an accessible orphaned R2 object.

Deleting an event must not bypass required authorization or retention controls.

Where a deletion operation is asynchronous, track its progress and report failures for operational resolution.

### E. Monitoring and auditability

Provide sufficient monitoring to operate the feature reliably.

Track relevant events and failures, including:

- Event creation and changes.
- QR and upload authorization failures.
- Upload success and failure.
- Image processing failures.
- Moderation decisions.
- Gallery publication changes.
- Sharing creation and revocation.
- Download authorization failures.
- Deletion and retention operations.
- BFF-to-BOMI integration failures.

Provide useful operational diagnostics without logging passwords, tokens, signed URLs or sensitive image contents.

Audit records must identify the relevant business, event, actor and operation where applicable.

### F. Failure handling

Implement and verify sensible handling for:

- Invalid or expired QR/upload authorization.
- Closed event uploads.
- Camera permission denial.
- Unsupported browser camera functionality.
- Oversized or invalid files.
- Interrupted uploads.
- Duplicate submissions.
- R2 storage failures.
- Image processing failures.
- Gallery loading failures.
- Expired sharing access.
- Revoked download access.
- BOMI API timeouts.
- D Sams BFF failures.
- Incomplete deletion operations.

Errors must be understandable to guests and actionable for administrators.

Provide retry behaviour where safe. Avoid duplicate media records when an upload is retried.

### G. Security and privacy review

Conduct a focused review of:

- Authentication and authorization.
- Business isolation.
- Event-level guest access.
- Upload authorization.
- R2 access controls.
- Signed URL expiry.
- Gallery sharing.
- Download access.
- File validation.
- Rate limiting.
- Input validation.
- Audit logging.
- Secrets management.
- RLS policies.
- Data deletion and retention.

Attempted cross-business, cross-event and unauthorized access must be denied.

No production-readiness claim may rely on a security bypass, unrestricted public storage or privileged browser credentials.

### H. Operational documentation

Produce concise, usable documentation covering:

1. App Hub application registration.
2. Business application installation.
3. Application configuration.
4. Website channel registration.
5. Placement management and publication.
6. BOMI Moments event creation.
7. QR code generation and guest uploads.
8. Gallery moderation and sharing.
9. Download and deletion operations.
10. Permissions and access management.
11. Monitoring and common failure resolution.
12. Backup, retention and recovery considerations.
13. Deployment and rollback procedures.
14. Known limitations and outstanding risks.

Include a short operational runbook for the business administrator and a technical runbook for the platform engineer.

### I. Production-readiness verification

Run a consolidated verification across the entire programme.

The verification must include:

- Unit tests.
- API tests.
- Database and RLS tests.
- Permission tests.
- Application lifecycle tests.
- Placement and publication tests.
- Guest upload tests.
- Media storage and delivery tests.
- Gallery moderation tests.
- Sharing and download tests.
- Retention and deletion tests.
- Security tests.
- D Sams BFF integration tests.
- End-to-end tests.
- Mobile and desktop responsive checks.
- Regression tests for existing D Sams and BOMI functionality.

Where possible, use isolated test data and disposable environments. Preserve test evidence and cleanup results.

Do not represent a local or disposable-environment test as proof that the hosted production environment has passed.

## WP05 production-readiness gate

**Accept WP05 only when all of the following are true:**

1. Celebrant and organizer sharing works with appropriate access controls.
2. Individual downloads work securely.
3. Gallery download functionality is implemented or its first-release limitation is explicitly documented and accepted.
4. Consent and privacy notices are implemented.
5. Privacy and removal requests can be handled.
6. Retention and deletion processes work, including R2 objects and derived media.
7. Monitoring and audit records cover critical operations.
8. Operational failure handling is tested.
9. Security and business-isolation tests pass.
10. D Sams customer-facing integration passes end-to-end verification.
11. Existing BOMI and D Sams functionality passes regression verification.
12. Technical and business-operational documentation is complete.
13. Deployment, rollback and recovery procedures are documented and verified to the extent possible in the approved environment.
14. All critical and high-severity defects are resolved.
15. Remaining lower-severity issues are documented with their impact and disposition.
16. Production configuration requirements are identified and verified without exposing secrets.
17. The final production-readiness report contains reproducible evidence.

WP05 acceptance means the complete programme is technically production-ready. It does not automatically authorize production deployment, public publication or live operation.

---

# 10. Cross-programme acceptance requirements

The engineer must demonstrate the following scenarios across the complete solution.

### Scenario 1 — Independent business installation

Business A installs BOMI Moments and configures it.

Business B independently installs BOMI Moments and configures it differently.

Neither business can access or modify the other's installation or configuration.

### Scenario 2 — Independent website placement

Business A installs BOMI Moments without publishing it.

It subsequently creates and publishes a placement on its registered website.

It can unpublish the placement without uninstalling the application.

### Scenario 3 — Guest event upload

An event manager creates an event.

BOMI generates its QR code.

A guest scans the QR code, opens the mobile upload page, captures or selects a photograph, and submits it without creating a BOMI account.

The photograph is securely stored against the correct event.

### Scenario 4 — Moderation and gallery publication

An authorized event manager reviews the submitted photograph.

The manager approves it.

The photograph appears in the permitted gallery.

Rejected or unreviewed images remain hidden.

### Scenario 5 — Celebrant sharing

The event manager creates a permitted sharing link.

The celebrant can view and download authorized photographs.

The event manager can revoke access.

Revocation prevents further access through that sharing mechanism.

### Scenario 6 — Cross-business security

A guest or business user attempts to access another business's event, upload endpoint, gallery, media or configuration.

The request is denied.

### Scenario 7 — Independent frontend reuse

The application is registered and usable through the application framework independently of D Sams-specific logic.

The integration contract and adapter model must support another approved customer-facing frontend without rebuilding BOMI Moments.

---

# 11. Engineering deliverables

Maintain a clear implementation record.

For each WP, deliver:

1. Implementation summary.
2. Repository and file areas changed.
3. Database changes and migration files, if any.
4. API and frontend changes.
5. Permission and RLS changes.
6. Automated tests added or updated.
7. Commands executed and their results.
8. Test evidence.
9. Security and regression findings.
10. Documentation created or updated.
11. Outstanding defects and limitations.
12. Acceptance decision: ACCEPTED or NOT ACCEPTED.

Maintain one consolidated programme implementation report and one acceptance matrix.

Use the existing BOMI documentation structure and naming conventions. Do not create duplicate documentation systems.

Keep implementation changes separated by logical work package where practical. Avoid a single unreviewable implementation commit.

# 12. Protected-operation and approval gates

The engineer is authorized to investigate, design, implement locally, write tests, run local builds, use isolated test environments and prepare deployment artefacts within the approved scope.

The following operations require explicit owner authorization before execution:

| Operation | Authorization |
|---|---|
| Local implementation and tests | Permitted |
| Local migrations and schema validation | Permitted in isolated/local environments |
| Disposable database tests | Permitted where isolated and safe |
| Hosted database migrations | Explicit approval required |
| Production data modification or deletion | Explicit approval required |
| Production secrets or credentials changes | Explicit approval required |
| New paid services or subscriptions | Explicit approval required |
| External provider integrations with live effects | Explicit approval required |
| Production deployment | Explicit approval required |
| Public website publication | Explicit approval required |
| Enabling live customer-facing uploads | Explicit approval required |

Do not infer deployment authorization from technical acceptance.

Do not run a production migration simply because a migration file has been created or local tests have passed.

Do not publish D Sams pages or the storefront as a side effect of deploying the application integration.

# 13. Final programme completion criteria

The programme is complete only when:

- WP01 foundation gate is accepted.
- WP02 cross-frontend integration gate is accepted.
- WP03 application gate is accepted.
- WP04 end-to-end integration gate is accepted.
- WP05 production-readiness gate is accepted.
- The cross-programme scenarios pass.
- Business isolation is demonstrated.
- Security and privacy controls are implemented.
- The implementation and operational documentation are complete.
- The final acceptance matrix has no unresolved critical or high-severity failures.
- Production deployment artefacts and rollback procedures are ready.
- The owner receives a clear production-readiness recommendation.

The final report must state one of:

**PRODUCTION READY — GO:** All required gates pass. The system is ready for an explicitly authorized production release.

**NOT PRODUCTION READY — NO-GO:** One or more required gates fail, critical evidence is missing, or a material risk remains unresolved.

A successful local build, a successful deployment or a functioning demonstration alone is not sufficient for production readiness.

---

# 14. First engineering instruction

Begin with a coordinated, read-only assessment of the existing BOMI and D Sams repositories.

Identify:

- Existing application registry or integration capabilities, if any.
- Existing business installation/configuration patterns.
- Existing permissions, audit and RLS conventions.
- Existing channel or website integration mechanisms.
- Existing BOMI API and D Sams BFF contracts.
- Existing Supabase and R2 storage patterns.
- Existing event, media or gallery functionality, if any.
- Existing tests and deployment arrangements.
- Any conflicts with the proposed architecture.

Produce a concise gap analysis mapping existing capabilities to WP01–WP05.

**Do not rebuild existing functionality. Do not start a parallel architecture.**

After the gap analysis, proceed with the five work packages using the agreed sequence and acceptance gates. Where existing functionality already satisfies a requirement, demonstrate it with evidence and record it rather than implementing it again.

The objective is one coherent, reusable BOMI application ecosystem, with BOMI Moments as its first working application and D Sams as its first customer-facing integration.