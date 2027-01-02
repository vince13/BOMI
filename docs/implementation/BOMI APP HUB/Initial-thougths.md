# **BOMI Integration Ecosystem — Architecture Review and Recommendation**

I think this is a significant opportunity for BOMI, and I would approach it as a new core platform capability rather than a feature built specifically for D Sams Oven & Table.

Your idea is bigger than QR-code photography.

What you are describing is an **extensible business application ecosystem**, where businesses operating on BOMI can discover, activate, configure and deploy additional capabilities into their business operations and customer-facing digital channels.

The QR-code event photography application is simply the first application in that ecosystem.

My recommendation is to build the foundation around that larger vision from the beginning, while implementing the first application as a controlled, practical pilot.

There are several architectural decisions I would make differently from the initial concept to ensure that this becomes scalable.

## **1. First, establish the right product concept**

I would separate three concepts:

1. **BOMI Integration Ecosystem:** The platform capability that allows businesses to discover, activate, configure and manage additional applications.
2. **BOMI Apps:** Individual applications that provide specific functionality.
3. **Business Integrations:** The installed and configured instances of those applications belonging to a particular business.

For example:

# **BOMI**

Business Operations and Management Infrastructure

**Integration Ecosystem**

Discover · Install · Configure · Manage · Publish

**Event Moments**

First application

QR event photography and galleries

**Reservations**

Bookings and reservations

**Customer Engagement**

Customer interaction tools

**Feedback**

Customer feedback and surveys

**Business-specific installations**

Each business activates and configures its own applications.

D Sams

Other businesses

**Business-facing websites and customer channels**

Applications appear where the business chooses to publish them.

This distinction is important.

An application should not be permanently tied to D Sams, a particular website, or a particular business category.

A business should be able to install the same application and configure its own independent instance.

## **2. What should we call the ecosystem and the first application?**

I would avoid calling the ecosystem simply an integration shop. That sounds like a directory of third-party connections rather than a platform for extending business capabilities.

My naming recommendation:

| Component                        | Recommended name |
| -------------------------------- | ---------------- |
| Overall platform capability      | **BOMI App Hub** |
| Individual applications          | BOMI Apps        |
| Business-installed application   | App Installation |
| Website deployment configuration | App Placement    |
| First application                | **BOMI Moments** |

For the first application, I prefer **BOMI Moments**.

Why?

Because it describes the experience rather than restricting the application to its first technical implementation.

Today, BOMI Moments can capture photographs at birthdays and other events through QR codes.

Tomorrow, it could support:

- Wedding memories.
- Corporate event photography.
- Restaurant celebrations.
- Conference and seminar galleries.
- Customer-submitted photographs.
- Event albums and media sharing.

The name remains relevant as functionality expands.

The first application could be presented as:

**BOMI Moments — Capture the moment. Share the memories.**

## **3. The most important architectural decision: separate installation from placement**

This is where I would make a significant distinction.

Installing an application and deciding where it appears on a business website should be two separate operations.

A business might install BOMI Moments but not immediately publish it on its website. It might initially use it for private events, generate QR codes and share galleries directly.

Another business might install it and publish an events section on its website.

These should be independent capabilities.

I propose the following lifecycle:

1. **Discover an application**

   The business opens BOMI App Hub and explores available applications.
2. **Install the application**

   The authorised business administrator activates the application for the relevant business.
3. **Configure the application**

   The administrator configures its settings, permissions, business identity and operational preferences.
4. **Choose deployment destination**

   The administrator selects an eligible customer-facing website or other supported channel.
5. **Configure placement**

   The administrator chooses where the application should appear, its public URL, visibility and presentation.
6. **Publish and activate**

   BOMI makes the application available through the selected customer-facing channel.
7. **Manage and monitor**

   The administrator manages application settings, content, permissions, activity and publication status from BOMI.

This architecture means that a business can install multiple applications and deploy each one to different locations.

### **Example: D Sams Oven & Table**

Imagine D Sams has installed four applications:

| Application        | Website placement |
| ------------------ | ----------------- |
| BOMI Moments       | `/events`         |
| Reservations       | `/reservations`   |
| Customer Feedback  | `/feedback`       |
| Customer Enquiries | `/contact`        |

The administrator can manage all four from BOMI.

D Sams' website simply presents the applications through its supported integration interface.

Importantly, installing an application should not automatically publish it. Publication must be an explicit, authorised action.

## **4. How I would design the technical architecture**

I would introduce an application registry, an installation and configuration layer, and a deployment/placement layer.

These are distinct responsibilities.

## **Proposed BOMI architecture**

**BOMI App Hub**

Application discovery, catalogue and metadata

**Application Management Layer**

Installation registry

Configuration management

Permissions and grants

Lifecycle management

**Application Runtime and Deployment**

API contracts

Website placements

Public access

Event delivery

**D Sams website**

Customer-facing experience

**Other business websites**

Independent customer-facing experiences

### **A. Application registry**

BOMI needs a central catalogue describing applications available to businesses.

Each application should have:

- Unique application identifier.
- Name and description.
- Version.
- Category.
- Supported business types.
- Supported deployment channels.
- Required permissions.
- Configuration schema.
- Available placement types.
- Pricing model, if applicable.
- Publisher and ownership information.
- Lifecycle status: draft, published, suspended or retired.

For example:

`bomi.moments`

This identifier should remain stable even if the application is renamed or its presentation changes.

### **B. Business application installations**

When D Sams activates BOMI Moments, BOMI creates an installation record associated with the appropriate business.

Conceptually:

```plaintext
Application:
  bomi.moments

Installation:
  Business: D Sams Oven & Table
  Status: Active
  Version: 1.0.0
  Installed by: Authorised administrator
  Configuration: Business-specific
```

Another business installing the same application gets a different installation record, different configuration and completely isolated data.

Never use a single global application configuration to store individual businesses' settings.

### **C. Application configuration**

Each application should own its configuration structure, while BOMI manages the configuration lifecycle.

For BOMI Moments, configuration might include:

- Default gallery presentation.
- Image upload limits.
- Allowed image formats.
- Event publication settings.
- Guest upload permissions.
- Gallery access policy.
- Media retention settings.
- Branding.
- QR code preferences.

BOMI should validate configuration against a versioned schema rather than accepting arbitrary configuration fields.

### **D. Website placement registry**

This is particularly important to your idea.

A placement tells BOMI where an installed application is intended to appear.

For example:

```plaintext
Business: D Sams Oven & Table

Application: BOMI Moments

Channel: D Sams Website

Placement:
  Type: Website section
  Path: /events
  Status: Published
```

The application installation and placement must have independent statuses.

An application could be active while its website placement is unpublished.

This gives you flexibility without having to reinstall applications whenever a business changes its website layout.

## **5. How BOMI Moments should work**

Now let's examine the actual application.

I would design BOMI Moments around an important distinction:

**An application installation belongs to a business. An event belongs to that installation. Photographs belong to an event.**

This gives us a reusable structure.

Business installation

**D Sams Oven & Table**

BOMI Moments installed and activated

**Event 001**

Published

## **Vincent's Birthday Celebration**

3 January 2027 · Birthday · 20–25 guests

Unique event QR code

[HAPPY BIRTHDAY Yazılı Neon Led Işık | Kapınıza Teslim !!](https://images.openai.com/static-rsc-4/_TjV4P73t67YNZmdWR_HtNZK0b40DNkQAXbtnl9-TeGRzsJdO56XQcMbyh32YceRq15f-TY-5akKW-1Cp_aJs6xC96o-vnIoTWJYcBy7bu5D6hM5YxwHBp1-bEWsk0c94ivizHU2PMZYSqP-w9HMgvrJGXjCaIZc2sVi17gbWXw?purpose=inline)

[Free Birthday Invitations Online with RSVP · HeyVite](https://images.openai.com/static-rsc-4/Q3JgMhCsV3ewGnczecKs4cyE86KLJm6gut-hTVNApga2krgjEYIJdMx_n9G2wtcDGOEnsKGZmEm0txgaFq3Q4uu8srjgx2HR8eiwMJC3aDW6jNWiZTqPHSz1Clqt-VeiPxVfi3i86dedDrlJtNM1fx5Us0MJGzvE7dp8Fq0zAhw?purpose=inline)

[Celebration with colorful birthday cake.](https://images.openai.com/static-rsc-4/ZORtwi6ilx_dj4IVuwPr_owOB8Pu6rfdMdZEwpyGpwlbupQPpF4fWb9ybPHCkJTvVAhAQHy_RbzTAdpJDyMOY9GbRA--S-X00oV78STvOcAVW6IxUaw_Ciz529EO0LLhi5npOVi2r9l_9hfjfM_KXNNp_QIg_uvqCU98EYu9EdusSLj2ad1ruPMwozulXAXR?purpose=inline)

Illustrative gallery layout

**Event 002**

## **Corporate Dinner**

Another independent event and gallery

Every event should have its own:

- Event name.
- Celebrant or organiser name.
- Event category.
- Event date.
- Start and end time.
- Business association.
- Unique event identifier.
- Public URL or gallery access link.
- QR code.
- Media collection.
- Publication status.
- Access and sharing settings.

The application should support more than birthdays from the beginning. Event categories should be configurable rather than hardcoded.

### **The customer experience**

Here is the flow I recommend.

1. **The event is created in BOMI**

   D Sams Administrator creates the birthday event, enters the details and publishes it.
2. **BOMI generates an event QR code**

   The QR code resolves to a unique, event-specific upload page.
3. **Guests scan the QR code**

   Their phones open the event page on the D Sams website.
4. **Guests capture photographs**

   They tap a camera button, grant browser camera permission and take pictures, or select existing photographs from their phones.
5. **Photographs are uploaded**

   The images are securely uploaded to the event's media collection.
6. **The event gallery updates**

   Approved photographs become visible in the event gallery, subject to the event's publication and moderation settings.
7. **The celebrant receives the memories**

   The organiser receives a private gallery link or other approved sharing mechanism after the event.

### **Important technical detail about the camera**

I would not promise that scanning the QR code automatically opens the camera.

Modern mobile browsers require camera permission and a user interaction. The correct experience is:

1. Scan QR.
2. Event upload page opens.
3. Tap **Capture a Moment**.
4. Browser requests camera access.
5. Camera opens.
6. Take photograph.
7. Preview and confirm upload.

There should also be an alternative to upload an existing image.

This will work more reliably across iPhones and Android devices.

### **Suggested customer-facing interface**

## **D SAMS**

LIVE EVENT

[מקומות לחגיגת יום הולדת למבוגרים | רעיונות מושלמים - VIP PARTY](https://images.openai.com/static-rsc-4/gWyPGkDn8VHHk9kYbY5nPL91UeKlb2NKrD9znSQq9p8Iw8CThGeuoh-P2UdSzrc7HIl5879Dlui75jEEbbrM33ktinBXxUkd8kwAo4Imej_Sonwsn3F34v5zsu5Lwv2bGHt-ZRbwaL6u33YDC0lwdsZWHRc6pHbz_ogxoYQvt7E?purpose=inline)

[vparty.co.il](https://www.vparty.co.il/%D7%9E%D7%A7%D7%95%D7%9E%D7%95%D7%AA-%D7%9C%D7%97%D7%92%D7%99%D7%92%D7%AA-%D7%99%D7%95%D7%9D-%D7%94%D7%95%D7%9C%D7%93%D7%AA-%D7%9C%D7%9E%D7%91%D7%95%D7%92%D7%A8%D7%99%D7%9D/?utm_source=chatgpt.com)

# **Celebrate. Capture. Remember.**

Welcome to the birthday celebration. Share your favourite moments with everyone.

## **Capture a Moment**

Take a photograph or choose one from your gallery.

**Open Camera**

Powered by BOMI Moments

Conceptual customer-facing experience, not a live implementation.

## **6. How the QR code and event URLs should be structured**

I recommend two distinct public experiences.

**A. Event gallery**

For example:

`dsamsovenandtable.com/events/vincents-birthday-2027`

This is the public event page, subject to the organiser's access and publication settings.

**B. Event photo submission**

For example:

`dsamsovenandtable.com/events/vincents-birthday-2027/upload`

This is where guests capture or upload photographs.

The QR code should point to the upload experience, not directly to the administration interface.

I would also make the event slug configurable, with automatic uniqueness checks and the ability to regenerate it.

One security improvement: the QR code should contain an event-specific upload credential or access token with limited scope, not a business administrator credential or an unrestricted API key. The server should validate the event, upload permissions, expiration and rate limits.

For private events, the organiser should be able to restrict gallery access while keeping the guest upload experience available through the QR code.

## **7. Where photographs should actually be stored**

This is an important architectural decision.

I would not store the original photographs as database binary records in Supabase Postgres.

Instead:

| Component             | Responsibility                                                                |
| --------------------- | ----------------------------------------------------------------------------- |
| Supabase Postgres     | Event records, metadata, permissions, upload records and gallery associations |
| Private Cloudflare R2 | Original photographs and generated media                                      |
| BOMI API              | Upload authorisation, validation and access control                           |
| D Sams frontend       | Camera experience, upload interface and gallery                               |
| BOMI Moments          | Application-specific event and media management                               |

The photographs should be private by default.

The application can generate authorised access URLs for viewing or downloading photographs. Public galleries should use a controlled delivery mechanism rather than exposing unrestricted R2 object paths.

I would also implement:

- File-type and file-size validation.
- Image processing and thumbnail generation.
- Malware and content-safety checks appropriate to the upload channel.
- Upload rate limits and abuse protection.
- Duplicate detection where useful.
- Removal and moderation controls.
- Configurable retention and deletion policies.
- Consent and privacy notices before uploading.

**A particularly important point:** the person who uploads a photograph may not own the privacy rights of everyone appearing in it. The upload experience should explain how photographs will be used and displayed, and provide an appropriate reporting/removal mechanism.

The event organiser should have controls for gallery visibility, and the business should retain oversight.

## **8. How the celebrant receives the photographs**

I would not make this an afterthought.

The application should treat the gallery as an event deliverable.

After the event:

1. The organiser can review submitted photographs.
2. The organiser or authorised administrator can approve, reject or hide submissions.
3. The event can be closed to further uploads.
4. The application generates a shareable gallery link.
5. The organiser receives the link.
6. The organiser can share it with the celebrant and guests.
7. An authorised person can download individual photographs or the complete permitted collection.

Eventually, we could support downloadable ZIP archives, guest contributions, photo collections and event highlights.

For the first release, I would keep it simple: a secure gallery, moderation, individual downloads and a shareable link.

## **9. How D Sams should connect to BOMI**

I want to preserve an architectural boundary that has already been established in the BOMI and D Sams work.

D Sams is an independent Next.js frontend. It must not become part of `apps/web` simply to support this integration.

The existing integration model should remain:

```plaintext
Customer
   |
   v
D Sams Website
   |
   v
D Sams Server-side BFF
   |
   v
BOMI API
   |
   v
BOMI Moments Application
   |
   +---- Event records
   |
   +---- Upload authorisation
   |
   +---- Media metadata
   |
   +---- Gallery management
   |
   v
Private Cloudflare R2
```

The browser should never receive BOMI operator tokens, service-role keys, unrestricted application credentials or database credentials.

The D Sams BFF should request the relevant public application configuration and perform the necessary server-side communication with BOMI.

I would extend this with a versioned application API contract so that D Sams is not coupled to the internal implementation of BOMI Moments.

For example, the frontend should not need to know how BOMI stores event records or organises media internally. It should only need to understand the supported application API.

This is what will make the integration reusable by other businesses.

## **10. How businesses should control placements**

This deserves its own feature within BOMI.

I would introduce a section called **App Placements** under each installed application.

For example:

**BOMI Moments**

Installed

D Sams Oven & Table · Application management

**Installation**

Status

Active

Version\
**1.0.0**

**Website placements**

**D Sams Website**

Published

Placement type: Website page

`dsamsovenandtable.com/events`

Configured placement

**Add another placement**

**Application settings**

- Event management
- Upload policies
- Gallery visibility
- Media retention
- Permissions

This is a conceptual management interface.

### **The placement types should not all be the same**

Different applications will need different website positions.

I would support a placement model with several categories:

| Placement type       | Example                                      |
| -------------------- | -------------------------------------------- |
| Dedicated page       | `/events`                                    |
| Page section         | Events section on homepage                   |
| Navigation item      | Events in website navigation                 |
| Embedded component   | Gallery inside an existing page              |
| Contextual placement | Event gallery inside an event detail page    |
| Action/entry point   | QR upload button or event participation link |

Not every application needs every placement type.

Each app should declare the placement types it supports.

For example, BOMI Moments might support dedicated pages, navigation entries and embedded galleries.

A reservation application might support homepage sections, navigation entries and booking buttons.

This is much more scalable than giving every application an unrestricted ability to inject components anywhere.

### **One additional architectural feature: deployment adapters**

Different business websites will use different frontend technologies and structures.

I would therefore introduce a concept of **deployment adapters**.

An adapter defines how an application is presented on a particular customer-facing channel.

For example:

- D Sams Next.js adapter.
- BOMI-hosted storefront adapter.
- Future supported external website adapter.

The App Hub manages the installation and placement records. The adapter handles actual rendering and routing.

This means BOMI does not need to know the internal structure of every business website.

It only needs to know which channels are registered, what placement capabilities they support and how to communicate with them securely.

I would not start with arbitrary third-party JavaScript injection or a general-purpose plugin loader. Those create substantial security and compatibility risks. Start with controlled, versioned rendering contracts.

## **11. Permissions and business governance**

This cannot be an afterthought, particularly because BOMI supports multiple businesses.

I would establish permissions around these distinct operations:

| Permission               | Purpose                             |
| ------------------------ | ----------------------------------- |
| `apps.catalogue.read`    | Discover available applications     |
| `apps.install`           | Install an application              |
| `apps.manage`            | Manage installed applications       |
| `apps.configure`         | Change application settings         |
| `apps.placements.manage` | Configure website placements        |
| `apps.publish`           | Publish or unpublish applications   |
| `apps.uninstall`         | Uninstall an application            |
| `moments.events.manage`  | Create and manage events            |
| `moments.media.moderate` | Approve, hide or reject photographs |
| `moments.gallery.manage` | Manage event galleries              |
| `moments.media.download` | Download authorised media           |

These are proposed permission names, not assertions that these grants already exist.

The permissions must be tenant/business scoped and respect the existing BOMI access-control and RLS architecture.

For example, a D Sams event administrator should be able to manage D Sams events without automatically gaining access to another business's events.

I would also distinguish:

- Platform administrators who manage the application catalogue.
- Business owners who authorise application installations.
- Business administrators who manage installed applications.
- Event managers who manage individual events.
- Guests who only interact with the public upload experience.

A guest should never need a BOMI account just to upload a photograph.

## **12. The application marketplace should eventually support commercial models**

I would design the catalogue to support multiple distribution and pricing models, even if all the initial applications are free.

For example:

| Model                    | Description                                        |
| ------------------------ | -------------------------------------------------- |
| Free                     | Available without an additional application charge |
| Paid installation        | One-time application fee                           |
| Subscription             | Monthly or annual application fee                  |
| Usage-based              | Charges based on activity or consumption           |
| Business-tier restricted | Available only to qualifying BOMI plans            |
| Internal application     | Built and maintained by BOMI                       |

However, I would not implement billing for the App Hub in the first delivery.

The architecture should accommodate commercial entitlements without making payments a prerequisite for the first application.

## **13. How I would deliver this without overengineering it**

I would organise implementation into coordinated work packages, with explicit acceptance gates. The objective is to build the reusable foundation while delivering BOMI Moments as the first real application.

## **Proposed implementation programme**

1. **WP01 — Integration ecosystem foundation**
   - Application catalogue and registry.
   - Application installation records.
   - Business-scoped configuration.
   - Versioning and lifecycle management.
   - Permission model and audit events.

   Foundation acceptance gate
2. **WP02 — Deployment and placement framework**
   - Registered customer-facing channels.
   - Website placement registry.
   - Placement types and capability declarations.
   - Publication lifecycle.
   - Versioned deployment API.
   - D Sams deployment adapter.

   Cross-frontend integration gate
3. **WP03 — BOMI Moments application**
   - Event creation and administration.
   - Event categories and metadata.
   - Event-specific upload credentials.
   - QR code generation.
   - Mobile camera and photo upload experience.
   - Private R2 media storage.
   - Gallery management and moderation.

   Application acceptance gate
4. **WP04 — D Sams customer-facing integration**
   - Events page.
   - Individual event pages.
   - QR upload experience.
   - Gallery presentation.
   - Responsive mobile experience.
   - Secure BFF integration.

   End-to-end integration gate
5. **WP05 — Sharing, governance and operational readiness**
   - Celebrant gallery sharing.
   - Download functionality.
   - Consent and privacy controls.
   - Retention and deletion.
   - Monitoring and auditability.
   - Failure handling and operational documentation.

   Production readiness gate

### **Acceptance conditions I would insist on**

Before accepting this programme:

1. Two independent businesses must be able to install BOMI Moments without sharing configuration, events or media.
2. An application must be installable without being published on a website.
3. A business must be able to configure its website placement independently of installation.
4. The same application must be usable through more than one supported frontend adapter.
5. Guests must be able to upload photographs without having business-management accounts.
6. Upload credentials must be event-specific, restricted and revocable.
7. One business must never be able to retrieve another business's event photographs or metadata.
8. Application publication, suspension and uninstallation must be governed and auditable.
9. Media storage must remain private, with controlled delivery and retention.
10. Existing D Sams storefront functionality and the independent frontend architecture must remain intact.

## **14. What I would deliberately avoid**

There are some architectural traps I would prevent from the beginning.

**1. Do not build BOMI Moments directly into D Sams.**

D Sams should consume the application. It should not own the application logic. Otherwise, the next business will need another implementation.

**2. Do not make every application dependent on website placement.**

Some applications might operate entirely inside BOMI. Others might expose customer-facing experiences. Some might integrate with external services.

The platform must support all these possibilities.

**3. Do not give applications unrestricted access to BOMI.**

Every application should have explicitly declared capabilities and permissions. Application isolation must be enforced at the API and database levels.

**4. Do not create a marketplace that is merely a collection of links.**

The App Hub should manage actual installations, configuration, permissions, deployment, publication, versions and lifecycle.

**5. Do not allow arbitrary application code to run inside business websites.**

Use controlled frontend adapters and versioned application contracts. This will make future application development safer and more predictable.

**6. Do not make the first application dependent on a fully developed marketplace.**

Build the shared foundation properly, but don't delay the first practical application because every future marketplace feature is not yet available.

## **15. My recommended immediate approach for D Sams**

There is one practical consideration: the birthday event is scheduled for 3 January 2027, which is very close.

I would separate the immediate business opportunity from the full platform programme.

For the first event, the minimum useful release should provide:

- BOMI Moments installation for D Sams.
- Event creation and management.
- Unique QR code generation.
- Mobile photograph capture and upload.
- Private media storage.
- An event gallery on D Sams.
- Basic moderation and sharing.

The full App Hub, reusable placement framework and deployment adapters should be developed as the underlying platform programme, not improvised as a one-off D Sams feature.

If the complete secure flow cannot be tested before the birthday, don't make the event dependent on an unverified production deployment. The venue booking can proceed independently.

## **16. Final architectural decision**

Here is the architecture I would endorse for BOMI:

| Architectural component   | Decision                                                                      |
| ------------------------- | ----------------------------------------------------------------------------- |
| Ecosystem name            | BOMI App Hub                                                                  |
| Application model         | Independently registered BOMI Apps                                            |
| First application         | BOMI Moments                                                                  |
| Installation model        | Business-scoped application installations                                     |
| Configuration             | Versioned, application-owned schemas managed by BOMI                          |
| Deployment                | Independent deployment and placement records                                  |
| Website integration       | Registered channels and deployment adapters                                   |
| Application communication | Versioned BOMI APIs                                                           |
| Media storage             | Private R2, metadata in Postgres                                              |
| Customer access           | Public, restricted application experiences                                    |
| Security                  | Existing BOMI business isolation, RLS and granular permissions                |
| Management                | Centralised within BOMI                                                       |
| Frontend                  | Independent business websites consume applications through supported adapters |

### **One further strategic consideration**

I would make the App Hub capable of supporting three application origins:

1. **BOMI-native applications:** Built and maintained by the BOMI team.
2. **Approved third-party applications:** Built by external developers and integrated through controlled contracts.
3. **Business-specific applications:** Applications developed for an individual business but using the same integration infrastructure.

This is a useful distinction because it means BOMI can eventually become an extensible business platform without every application having to be developed internally.

Third-party applications should go through publisher verification, permission review, version approval and security assessment before becoming available to businesses.

### **My overall verdict**

Architecture direction recommended

I strongly support this direction.

In fact, I think the most valuable part of your idea is not the QR code or even the event photography. It is the introduction of a **standardised application installation and deployment system within BOMI**.

Today, D Sams needs event photography.

Tomorrow, a hotel might need guest engagement, a restaurant might need reservations, a retailer might need loyalty programmes, and a construction company might need a specialised customer portal.

They should not require separate bespoke integration projects every time.

BOMI should provide the common infrastructure through which these capabilities can be installed, configured, governed and exposed to the appropriate business users and customers.

And one principle should guide the whole implementation:

**BOMI owns the application infrastructure. The business owns its installation, configuration, operational data and publication decisions. The customer-facing website presents the application through a controlled integration contract.**

That preserves the separation between BOMI and D Sams while making the ecosystem reusable.

I would make this a formal BOMI core roadmap initiative, with the App Hub foundation and BOMI Moments as its first implementation—not a D Sams-specific feature request.