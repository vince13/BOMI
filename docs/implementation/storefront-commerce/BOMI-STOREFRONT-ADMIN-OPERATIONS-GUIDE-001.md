# BOMI Storefront Commerce — administrator operations guide 001

**Date:** 15 December 2026
**Audience:** Authorised BOMI tenant/platform administrators and delegated business administrators who configure BOMI Storefront Commerce.
**Status:** Operational guide for the current accepted/local implementation and hosted staging surfaces. It does **not** claim the complete hosted public customer journey is verified.
**Related guides:** `BOMI-STOREFRONT-COMMERCE-STAGING-INFRASTRUCTURE-SETUP-001.md` (Render/R2/Vercel owner runbook) and `BOMI-BUSINESS-STOREFRONT-USER-GUIDE-001.md` (plain-English business representative guide).

---

## 1. Scope, inspection basis and important boundaries

This guide describes only controls that exist in the current BOMI application and current permission model.

**Inspection evidence (15 December 2026):**
- Current routes/components inspected: `/storefront`, `/storefront/[id]`, `/storefront/[id]/catalogue`, `/storefront/[id]/delivery`, `/storefront/[id]/appearance`, `/storefront/[id]/preview`, `/orders`, `/orders/[reference]`, `/management`, `/management/access`, `/management/people`, `/storefront-studio`, `/store/demo`, `/store/[slug]`, `/login`.
- Current API/controller/permission/RLS definitions inspected: `apps/server/src/api/commerce.controller.ts`, `apps/server/src/modules/commerce/application/storefronts.ts`, `catalogue.ts`, `orders.ts`, `delivery.ts`, `customers.ts`, `apps/web/src/lib/nav-access.ts`, `apps/web/src/lib/storefront-workspace.server.ts`, `packages/contracts/src/storefront-commerce.ts`, and `database/migrations/0030_storefront_commerce_foundation.sql` + policies.
- Hosted staging endpoints rechecked: API health/readiness, OpenAPI path list, authenticated synthetic-tenant geography (`1` country / `37` states / `774` LGAs / `7,449` localities), web `/store/demo`, `/storefront-studio`, `/store/[synthetic-slug]` not-configured state, `/orders` redirect to login.
- Actual workspace screenshots captured with synthetic acceptance data through the running application and `apps/web/tests/storefront-workspace-docs.spec.ts` (2/2 passing): `screenshots/workspace-storefront-list-desktop.png`, `workspace-storefront-overview-desktop.png`, `workspace-storefront-overview-mobile.png`, `workspace-storefront-catalogue-desktop.png`, `workspace-storefront-delivery-desktop.png`, `workspace-storefront-appearance-desktop.png`, `workspace-storefront-preview-desktop.png`, `workspace-storefront-policy-desktop.png`. Images in those captures use an abstract synthetic placeholder; they are not real customer data. Existing orders screenshots and sample template/studio screenshots are also in `screenshots/`.

### Platform administration vs individual business administration

| Role | Environment / system | What they can do | What they must not be assumed to do |
| --- | --- | --- | --- |
| **BOMI platform owner / platform operator** | Render, Cloudflare R2, Vercel, database operations, owner-approved operator API tooling | Configure server secrets/encryption keys, create R2 buckets, configure Vercel template env, apply migrations, issue platform-level credentials via operator API when authorised | Cannot bypass tenant/business permission checks or make ordinary business users see platform settings |
| **Tenant administrator** | BOMI app, tenant with tenant-wide `access.manage_grants` (and relevant workforce/access permissions) | Invite/manage staff, grant/revoke permissions, apply role templates, suspend/reactivate memberships, view effective permissions/audit if granted | Does not automatically get Render/Vercel/R2 dashboard access; business-scoped roles cannot grant tenant-wide admin |
| **Business administrator** | BOMI app, assigned business with business-scoped commerce permissions | Manage the assigned business's storefront(s), catalogue, media, delivery, policies and orders according to granted permissions | Cannot see or change platform infrastructure/encryption keys, other businesses/tenants, or tenant-wide access administration unless separately granted tenant-wide `access.manage_grants` |
| **Business representative / staff user** | BOMI app, assigned business with permitted commerce tasks | Create/edit content, manage orders, update status/assignment where granted; use only visible workspace actions | Cannot access platform-wide settings, Render/Vercel/R2, other businesses/tenants or unrestricted admin menus |
| **Customer / guest** | Published storefront template | Browse published catalogue, build bag, request server quote, guest checkout, see safe order confirmation/tracking | No operator login, no admin workspace, no other customer's order; registered accounts are optional/currently disabled |

**Never expose platform settings to ordinary business representatives:** Render/Vercel/R2 variables, credential encryption keys, template signing secrets, database URLs and platform API tokens are not shown in the BOMI web UI and must never be shared with business users or placed in browser code. The in-app storefront workspace only exposes business setup and order operations.

### Current staging/feature boundaries

- **Guest checkout is the default and only active customer checkout path.** Registered customer accounts are optional by architecture and currently disabled (`registered_accounts` capability cannot be enabled; API returns `409 capability_not_enabled`). Customer self-registration/auth is separately gated.
- **Payments are not active.** Order screens show a payment status (currently `not_required`); there is no payment provider, card charge, refund or payment webhook UI. SC-PAY remains separately governed.
- **Notifications are not active.** BOMI does not send customer emails/SMS from these screens. SC-NOT remains separately governed.
- **Preview is not publication.** `/store/demo` is a sample/design preview; `/storefront/[id]/preview` is an authenticated local preview rendered from real setup data with simulated checkout. Published public access `/store/[slug]` additionally requires server-side template configuration and a storefront credential; in staging that configuration is still pending owner action (see infrastructure runbook).
- **Staging-only state:** hosted staging has approved geography imported (37 states, 774 LGAs, 7,449 Ebonyi communities). Credential issuance returns `503 storefront_auth_not_configured` until Render env is set; media upload intent returns `503 public_media_not_configured` until a separate public R2 bucket is configured; Vercel `/store/[slug]` shows not-connected until template env is set. External HTTPS image URLs work without a public bucket.
- **No production launch** is authorised by this guide. Do not create real customer orders, payments or notifications during administration or testing.

---

## 2. Commerce permission model

The ten commerce permissions are shared permissions granted at an exact organisational scope:

| Permission code | UI label | Practical authority |
| --- | --- | --- |
| `commerce.catalogue.read` | Read commerce catalogue | Read categories, products, variants, prices and availability for the authorised business; contributes to Commerce/Storefront navigation visibility |
| `commerce.catalogue.write` | Write commerce catalogue | Create/edit categories, products and variants; create/withdraw service periods |
| `commerce.catalogue.publish` | Publish commerce catalogue | Publish or withdraw a product to a storefront; does not by itself grant product edit rights |
| `commerce.price.write` | Write commerce prices | Create price lists and set variant prices |
| `commerce.availability.write` | Write commerce availability | Set customer-facing availability status and lead time |
| `commerce.media.write` | Write commerce media | Add/approve public product media metadata; request upload intents |
| `commerce.delivery.write` | Write commerce delivery | Create/edit delivery zones, fees, coverage areas, slots and collection points |
| `commerce.storefront.write` | Write storefront configuration | Create/update storefront details, publish/withdraw/pause storefront, add domains/capabilities, issue/revoke/rotate credentials, activate policy versions |
| `commerce.order.read` | Read commerce orders | View order list/detail/timeline; `Orders` navigation visible |
| `commerce.order.manage` | Manage commerce orders | Move orders through permitted statuses and assign/unassign operators; also opens eligible operator directory |

### Scope rules that matter

- Commerce backend helpers accept **tenant-wide** grants (`scope_type = tenant`, `scope_id = null`) or **exact business** grants (`scope_type = business`, `scope_id = <business UUID>`). The business grant applies to storefronts belonging to that business; it does **not** grant another business/tenant.
- **Do not rely on branch/location-scoped commerce grants.** Although BOMI's general Access UI supports other scopes for other modules, current commerce permission checks look for tenant or exact business grants. Grant commerce permissions at the **business** node for least privilege, or tenant-wide only when the person must administer all businesses.
- Permission sets are intentionally separate. For example, a catalogue writer cannot publish unless also granted `commerce.catalogue.publish`; a price editor needs `commerce.price.write`; an order reader cannot update statuses without `commerce.order.manage`.
- UI navigation visibility is any-of and is not authority by itself. The server/RLS enforces exact permissions and returns denial/validation errors. A user may see a menu item because of one permission while a specific action fails if the required permission is missing.

### Granting, changing and revoking staff access

**Prerequisite:** the **Access & permissions** page (`Management → Access & permissions` / `/management/access`) requires **tenant-wide `access.manage_grants`**. Without it, the menu shortcut is replaced by a notice and direct navigation redirects to `/management`. A business-only administrator should ask a tenant administrator to grant permissions.

1. Sign in to BOMI and open **Management**.
2. Use **People & team** (`/management/people`) for invitations/staff and account linking where permitted (`workforce.manage_employment` / tenant `access.manage_grants`), or open **Access & permissions** (`/management/access`) if you hold tenant-wide `access.manage_grants`.
3. On **Access & permissions**:
   - **Scopes** lists tenant and organisational nodes available to your grants.
   - **Access permission grants** lists permissions by user; expand a user row to view permission codes/scopes/status and use the revoke control inside for individual credentials/grants.
   - **Membership status** allows suspending/revoking a login's tenant access or reactivating it; backend/RLS enforce the status immediately.
   - **Effective permissions & audit** lets you preview a user's effective permissions at a selected business; recent grant audit events require tenant-scope `audit.read`.
4. Under **Grant actions → Grant permissions**:
   - choose **User account**;
   - choose **Level** = Business (recommended for commerce) and **Specific place** = the intended business (use Tenant-wide only when necessary and authorised);
   - select the required commerce permission codes in the permission picker (already-granted codes are disabled);
   - submit **Grant permissions**. The server rejects attempts to grant permissions you do not hold or at scopes you cannot administer.
5. **Apply role template** can batch-grant a pre-configured template at a business if one exists for the needed permissions; it skips already-active permissions and cannot be applied to your own account. If no commerce-specific template exists, grant individual permissions.
6. To remove access, use the revoke control in **Access permission grants** or suspend/revoke membership in **Membership status**; use **Effective permissions & preview** to verify the change.

**Recommended permission bundles (start least-privilege; adjust to duties):**

| Working role | Suggested business-scoped codes |
| --- | --- |
| Storefront manager | All ten commerce codes at the business (or selected subset excluding sensitive publish/order if not needed) |
| Catalogue/menu editor | `commerce.catalogue.read`, `catalogue.write`, `price.write`, `availability.write`, `media.write`, `catalogue.publish` (remove publish if approval is separate) |
| Catalogue approver/publisher only | `commerce.catalogue.read`, `commerce.catalogue.publish` |
| Delivery coordinator | `commerce.catalogue.read`, `commerce.delivery.write` |
| Order operator | `commerce.order.read`, `commerce.order.manage` (plus `commerce.storefront.write` only if they also manage storefront setup) |
| Read-only viewer | `commerce.catalogue.read`, `commerce.order.read` (UI may show storefront/orders; write actions are rejected) |

---

## 3. Create and configure a business storefront

### 3.1 Create the storefront

1. Sign in with an account holding `commerce.storefront.write` at the target business.
2. Open **Commerce → Storefront** in the left navigation. The page heading is **“Your storefront, beautifully ready.”** with storefront/published/in-setup counts, existing storefront cards and the **New storefront** create form.
3. Under **New storefront → Give it a home.**:
   - **Business**: choose the business this storefront belongs to (only businesses visible/authorised to your account are listed; no business available shows an instruction to ask an administrator).
   - **Branch / location (optional)**: choose a branch/location belonging to that business, or leave **Whole business**. If a branch is selected, the server validates it belongs to the same business.
   - **Storefront name**: customer-facing name (for example “Acceptance Atelier”).
   - **Web address**: slug under `/store/`, lowercase letters/digits/dashes; auto-generated from the name but editable.
   - **Tagline** (optional) and **Contact email** (optional).
4. Select **Create storefront**. A toast “Storefront created. Let’s make it yours.” appears and the browser opens `/storefront/<id>`.
5. **Draft/publication safety:** the form states “Saved as a draft. Nothing is visible to customers until you publish.” New storefronts start with default capabilities: catalogue, delivery, guest checkout, order tracking and consent enabled; collection initially disabled until you configure it; registered accounts and online payment remain disabled and cannot be enabled (`capability_not_enabled`).

![Storefront list and create form](screenshots/workspace-storefront-list-desktop.png)

*Actual BOMI Storefront workspace with synthetic acceptance data. The image block is a synthetic placeholder in the docs capture.*

### 3.2 Associate the correct business and branch

- The business is fixed when the storefront is created; **changing the owning business is not supported in the UI or normal API update**, so select the correct business first. Creating a storefront requires `commerce.storefront.write` at that exact business (server validates `businessId`).
- The branch is optional at creation and if supplied must belong to the selected business. The Overview UI does not expose a branch-change control; changing the branch is only available through the operator API `PATCH /api/v1/commerce/storefronts/<STOREFRONT_ID>` with `{"branchId":"<branch-uuid>"}` (or `null` for whole business), requiring `commerce.storefront.write`. Use this sparingly and keep business/branch association accurate for order/filtering context.

### 3.3 Overview: storefront details, guided checklist and publication

Open a storefront card with **Continue setup** to reach the workspace header (**Overview**, **Catalogue**, **Delivery**, **Appearance**, **Preview** tabs).

On **Overview**:
- Left card: setup completion ring (6 steps) and checklist:
  1. **Business details** — store name/slug/contact email/address;
  2. **Appearance** — tagline and hero image URL;
  3. **Catalogue** — at least one published active product;
  4. **Delivery & collection** — active zone with at least one coverage area and delivery or collection enabled;
  5. **Policies** — active privacy policy version;
  6. **Publish** — storefront active and published.
- **Next step** card points to the first incomplete step or says everything is ready/time to open doors.
- **Customers see → The essentials.** form: Store name, Tagline, Short introduction, Contact email, Contact phone, Address; **Save details** sends `PATCH /storefronts/<id>`. *(Requires `commerce.storefront.write`.)*
- **Publication** card: **Publish storefront** is disabled while any prerequisite step is incomplete and lists missing steps; it becomes available when the checklist is complete. Once published, shows **Withdraw from customers** and **Pause storefront**. The card states that customers with access to the storefront address and API credentials can see the published menu — publishing alone does not configure hosting or credentials.
- **Policies & consent** form is on this page too (see §7).

![Storefront overview and guided checklist](screenshots/workspace-storefront-overview-desktop.png)

![Storefront overview on mobile](screenshots/workspace-storefront-overview-mobile.png)

### 3.4 Publication, domains and capabilities

**Publish / withdraw / pause (UI: Overview → Publication):**
- Requires `commerce.storefront.write` at the storefront business (or tenant).
- **Publish storefront** sends `PATCH /api/v1/commerce/storefronts/<id>` with `{"status":"active","publicationState":"published"}`. A storefront must be active before it can be published; API returns `409 storefront_not_published` if inconsistent.
- **Withdraw from customers** sets `publicationState: "withdrawn"`; **Pause storefront** sets `status: "suspended"`.
- Published state controls what the public storefront API exposes for that storefront; it does not magically make the shared template host available. In staging, `/store/<slug>` still requires platform Render/Vercel/R2 configuration and a credential; otherwise it shows "This storefront is not connected yet." or "Storefront not found."

**Domains (currently API/operator-only — no dedicated UI screen exists):**
- Endpoint: `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/domains` with JSON body `{"hostname":"shop.example.test","isPrimary":true}`; requires `commerce.storefront.write` at the business. Server validates hostname format, ensures uniqueness and makes at most one primary domain. Returns the domain record (`id`, `hostname`, `isPrimary`, `status`).
- Adding a domain record does **not** configure DNS, TLS, Vercel domain mapping or deploy a site. Platform/owner must separately configure DNS/hosting, and no paid domain purchase or provider commitment is authorised without separate owner approval. Current UI displays the configured primary slug under the workspace header (`/store/<slug>`), not a domain-management screen.
- Storefront detail API includes `domains[]` and `capabilities[]`; there is no UI to edit capabilities. Capability API `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/capabilities` (`{"capability":"collection","enabled":true,"config":{}}`) exists for operator/API use; enabling `registered_accounts` or `online_payment` returns `409 capability_not_enabled`.

---

## 4. Catalogue, prices, availability, media and service periods

Open the **Catalogue** tab. The page shows summary pills (`products`, `published`, `images`) and sections: **Products → What is on the menu.**, **Add a product**, **Categories**, **Service periods**, **Bulk import** and **Media library**.

![Storefront catalogue workspace](screenshots/workspace-storefront-catalogue-desktop.png)

### 4.1 Categories

- **Categories → Give the menu shape.** lists existing category chips (e.g. “Mains”, “Grill”, “Drinks”). Enter a name in the input and select **Add category** (`POST /api/v1/commerce/categories`); slug is generated from the name, status active.
- Requires `commerce.catalogue.write`. Current UI supports creating categories only; no category rename/delete UI (operator API `PATCH /categories/:id` exists).

### 4.2 Products, options, prices and availability

The **Add a product → Something new on the menu.** form supports the current creation workflow:

| Field | Behaviour |
| --- | --- |
| Name | Required |
| URL slug | Auto-generated from name; editable; lowercase/digits/dashes |
| Description | Optional text |
| Category | Optional; choose active category or Uncategorised |
| Price (₦) | Required non-negative number; stored in minor units (NGN) |
| Second option (optional) | Optional variant name, e.g. “With grilled chicken” |
| Option price (₦) | Required to create the second variant price when the option name is filled |
| Availability | `in_stock` (In stock), `made_to_order`, `preorder`, `out_of_stock` (Out of stock) |
| Prep time (minutes) | Optional lead time stored on the base variant availability (default field value 25) |
| Image URL (optional) | Must be a public HTTPS URL; creates an external **pending** media record and links it to the new product. It is not visible to customers until approved in the Media library. |

- Selecting **Add & publish** performs a multi-step sequence: create product (active, `menu_item`, one or two variants), ensure a default NGN price list exists, set the base and optional second variant prices, set availability/lead time on the base variant, optionally create and link external media, then publish to this storefront. The button label is **Add & publish** and success toast says the product was added and published.
- **Permissions needed across that multi-step sequence:** `commerce.catalogue.write` (product), `commerce.price.write` (price list/prices), `commerce.availability.write` (availability), `commerce.media.write` (if image URL supplied), `commerce.catalogue.publish` (publish). If one permission is missing, an earlier step may already have created a product/variant; the UI shows the error and the product appears in the list but may not be published. Do not assume partial failure rolled everything back; an administrator/operator should inspect/finish or withdraw/publish accordingly.
- Product rows show image (if available), name, active status, On storefront / not published pill, category, variant count, first price and availability. Action button is **Withdraw** when published or **Publish** when not published; requires `commerce.catalogue.publish` (and an active product/price list; button tooltip explains disabled states).
- **Current UI limitation:** there are no edit controls for an existing product's name/description/category/variants/prices/availability. The operator API supports `PATCH /api/v1/commerce/products/<id>`, `POST /api/v1/commerce/price-lists/<price-list-id>/prices` and `POST /api/v1/commerce/availability` for authorised operators with corresponding permissions. Do not tell business users that existing products can be edited from the screen; record this as a UI gap.
- **Service periods → When the kitchen is serving.** add form: Name, Day, Start, End; **Add service period**. Active periods show with a **Withdraw** link; withdrawn periods show “Withdrawn”. Requires `commerce.catalogue.write`. No edit/reopen UI. Only active periods are included in the public catalogue/preview.

### 4.3 Bulk CSV import

- **Bulk import → Bring your menu in one go.** Select **Open CSV importer**. Choose a `.csv` file or paste/edit text; **Load example format** fills a sample header (`name,price,category,description,image`). Select **Import & publish**.
- Required columns: `name`, `price`; optional `category` (matched against active category slugs), `description`, `image` (public HTTPS URL), `slug`. Simple CSV parsing splits on commas; quote handling is basic, so avoid commas inside values or use the single-product form.
- Imported rows are created active, assigned a price on the default price list and published; any failed rows are listed by row number and reason. Imported image URLs are created as pending external media and need explicit approval in the Media library before customers see them. The same combined permissions as product creation apply. Check the result message and failed rows list before closing.

### 4.4 Product media library, quarantine and approval

**Media library → Photography that sells the plate.** has two input paths and an explicit review workflow:

1. **Add an image by URL:** Public image URL must be a public `https://` hostname (no credentials, no IP literals, no localhost/private/internal hostnames, default HTTPS port only) and content type must be a supported raster image (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`; SVG rejected). BOMI stores an **external reference only** — it never fetches, proxies, mirrors or server-side validates the remote image/redirects/size/availability. Optional Alt text and Rights note; **Add image** creates a **pending** external media record (`bucket: "external"`). It is not visible on the public storefront until explicitly approved; approval makes it visible by reference (no R2 copy). Reject/withdraw only change BOMI visibility and cannot delete the third-party object. If the remote image is unavailable, the storefront shows its image fallback. Verify the image and rights yourself before approval. Never use private evidence storage URLs.
2. **Upload to private quarantine** (requires platform R2 quarantine/public configuration): choose an image, fill Alt text/Rights note, select **Upload to quarantine**. The browser computes SHA-256, requests a short-lived upload intent (`POST /api/v1/commerce/media/upload-intent`), PUTs the file to the private quarantine location (`<tenant>/commerce-quarantine/<uuid>.<ext>`), then creates pending metadata (`POST /api/v1/commerce/media`) without sending any approval status. If storage is not configured, an error explains that product-media storage is not configured; use an external HTTPS URL instead or ask the platform owner to complete the infrastructure runbook.
- **Pending and approval state:** all new media starts `pending`. The media card shows a **Pending approval** / status pill and action buttons:
  - **Preview** (`POST /api/v1/commerce/media/<id>/preview`) — requires `commerce.media.write`; pending managed media uses a short-lived signed private preview URL. Approved external/public media previews from its public URL.
  - **Approve** (`POST /api/v1/commerce/media/<id>/approve`) — requires `commerce.media.write`; for uploaded quarantine media the server copies the object to the separate public product-media bucket, verifies the copy, records audit `commerce.media_approved`, and removes the private quarantine source. Failed publication leaves the record pending and retryable.
  - **Reject** (pending items; `POST /api/v1/commerce/media/<id>/reject`) — removes the quarantine object, marks the record `withdrawn` and records audit `commerce.media_rejected`; failed deletion leaves it pending.
  - **Withdraw** (approved items; `POST /api/v1/commerce/media/<id>/withdraw`) — removes an approved managed public object first, marks `withdrawn` and records audit `commerce.media_withdrawn`; failed deletion leaves it approved. External URL records are hidden but the third-party file is outside BOMI control.
- **Permissions:** `commerce.media.write` is required for upload intent, metadata creation, preview, approval, rejection, withdrawal and cleanup. There is no caller-submitted `status` field; the schema and service reject attempts to create approved media directly.
- **Abandoned uploads:** pending managed media older than `COMMERCE_MEDIA_QUARANTINE_TTL_HOURS` (default 24) is eligible for cleanup by the scheduled maintenance service (requires owner-applied SQL migration `0035_storefront_media_quarantine_cleanup.sql`, not applied by the application) or by the operator maintenance endpoint `POST /api/v1/commerce/media/cleanup-quarantine`; cleanup removes private quarantine objects then marks withdrawn; the operator endpoint records `commerce.media_quarantine_expired` audit and scheduled maintenance emits structured cleanup logs.
- **Catalogue visibility:** only approved public media linked to published products appears on the public storefront. Pending, private and withdrawn records are hidden by database queries/RLS. Evidence bucket/prefix is always rejected for product media (`media_bucket_not_allowed`).
- **Legacy public-bucket media:** records created before SC-INT-PRE-01 may still point to objects in the public bucket even when pending/private/withdrawn. Follow the owner runbook `BOMI-STOREFRONT-COMMERCE-LEGACY-MEDIA-REMEDIATION-001.md` (dry-run first; explicit owner authorization required). Do not manually copy withdrawn objects back to public storage.
- **Current limitations/gaps:**
  - There is still no UI control to link an already-uploaded media-library item to an existing product; the product creation form creates and links external media (pending), and the operator API `POST /api/v1/commerce/products/<id>/media` is session operator-only.
  - External URL media withdrawal hides the record from BOMI but cannot delete the third-party object.
  - Legacy pending managed records from before SC-INT-PRE-01 may already be in a public bucket; approve them only after review; rejection/cleanup can remove those public objects.

---

## 5. Delivery, collection and geography

Open the **Delivery** tab. Header shows active zone/area/slot counts and:
`Geography source: N state(s), N LGA(s), N locality(ies) loaded` or “authoritative dataset pending — no coverage is fabricated”.

**Hosted staging geography (15 December 2026):** owner-approved OCHA COD-AB Nigeria and GRID3 Settlement Names import is loaded: 37 states, 774 LGAs, 7,449 Ebonyi communities (`geo_sources` provenance stored). Areas/neighbourhoods = 0 because the owner-specific dataset has not been supplied; 272 duplicate-name GRID3 records across 125 groups are withheld pending disambiguation. Geography is shared reference data, not editable in the business workspace. No development/other environment should assume staging's imported geography until its own import is done.

![Storefront delivery and collection workspace](screenshots/workspace-storefront-delivery-desktop.png)

### 5.1 Create a delivery zone

Under **New delivery zone → Where do you deliver?**:

| Field | Notes |
| --- | --- |
| Zone name | Required, e.g. “Abakaliki central” |
| Delivery fee (₦) | Non-negative; converted to minor units |
| Minimum order (₦) | Non-negative |
| Free delivery from (₦) | Optional threshold; empty means no free-delivery threshold |
| Lead time (minutes) | Default estimate |
| Capacity per slot | Optional integer; blank means unlimited |
| Delivery checkbox | Enable delivery for the zone |
| Collection checkbox | Enable collection for the zone |

Select **Create zone** (`POST /api/v1/commerce/delivery-zones`). Requires `commerce.delivery.write`. The new zone becomes selected in **Zones and slots** (`Select delivery zone` dropdown).

### 5.2 Configure coverage, slots and collection

- **Coverage**: choose Level = **State**, **LGA**, or **Town / area** (locality). Pick State, then LGA if applicable, then Town / area if applicable; select **Add coverage area** (`POST /delivery-zones/<zone-id>/areas`). Added areas appear as chips; empty zone shows “No areas yet. Add at least one state, LGA or locality.”
- If `geography.states.length === 0`, the UI shows an explicit pending-dataset notice and does not invent coverage. On staging, select **Ebonyi** → one of the 13 LGAs or a loaded community; areas/neighbourhoods are not yet available.
- **Delivery slots**: Day (Sunday–Saturday), Capacity, Start, End, Cut-off (minutes before); **Add slot** (`POST /delivery-zones/<zone-id>/slots`). Existing slots show day/time/capacity or “Unlimited”. Customers see delivery as available only when the storefront delivery capability is enabled and a delivery zone has **both** at least one coverage area and at least one active slot; no active slots means delivery is unavailable (`409 slot_unavailable` at quote time).
- **Coverage matching is level-aware:** a state coverage row covers the whole state; an LGA row covers that LGA; a locality row covers only that locality (parent ids on a locality row do not implicitly cover its LGA/state). Out-of-coverage addresses are refused with `409 delivery_unavailable`. Customer checkout lists only covered states/LGAs/localities and explains coverage requirements; it does not promise service merely because a place appears in the full geography dataset.
- **Collection → A place to pick up.**: Collection point name and Address; **Add collection point** (`POST /api/v1/commerce/collection-points`). Collection is customer-facing **only when the storefront-level collection capability is enabled and at least one active collection point exists**; a zone's collection checkbox alone is not enough. The collection capability is normally disabled on new storefronts and has no workspace UI control — a BOMI administrator/platform operator enables it through `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/capabilities` with `{"capability":"collection","enabled":true,"config":{}}` after the active point exists. If capability is disabled or no active point exists, collection fields/points are hidden from customers and collection quotes are refused `409 collection_unavailable`.
- **Current UI limitations:** there are no edit/delete controls for zones, coverage areas, slots or collection points; use operator API/DB/admin support for changes beyond creation. The checklist requires an active zone with at least one coverage area and delivery or collection enabled; check Overview completion ring. The workspace preview does not load collection points, so collection may remain hidden in preview until public storefront options are checked.

### 5.3 Synthetic staging fixture (owner-controlled)

- The hosted staging synthetic fixture is not active until the owner applies reviewed SQL. See `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-SYNTHETIC-FIXTURE-PROPOSAL-001.sql` for full SQL, validation queries and reversal.
- Proposed fixture references storefront `staging-smoke-mxnoso8g` / Smoke zone: locality coverage Ebonyi → Abakaliki → Achara Nkaleke; 7 active daily slots 09:00–17:00 WAT with 15-minute cut-off and capacity 5; delivery fee ₦500, lead time 30 min, no minimum, no free-delivery threshold. Collection remains disabled unless an owner-approved optional section adds a synthetic collection point and enables the capability.
- **Before fixture:** delivery options unavailable (`no_coverage`), collection hidden (`capability_disabled`); checkout explains unavailable delivery/collection before order submit. **After fixture:** delivery available with visible coverage and slot windows; checkout filters to covered localities and permits delivery quote/order for the test address; out-of-coverage addresses refused.
- This is synthetic staging data only; never use real customer/business data or execute fixture SQL without owner authorization.

---

## 6. Appearance and preview

### 6.1 Appearance

Open **Appearance**. The page shows **Template → Editorial Warm.** and **Your storefront identity → Set the mood.** along with a **Live look** card and **Open full preview →**.

Available fields (saved together by **Save appearance**, `PATCH /storefronts/<id>`; requires `commerce.storefront.write`):

- Tagline
- Accent colour (colour picker or hex)
- Hero heading, Hero description, Hero image URL (public HTTPS recommended)
- Story heading, Story image URL, Story body
- Delivery note, Collection note
- Instagram

The template layout is fixed/structured; this is not a page builder. There is no UI for footer note or logo mark (brand fallback is generated from the store name).

![Storefront appearance workspace](screenshots/workspace-storefront-appearance-desktop.png)

### 6.2 Preview

- **Preview tab** (`/storefront/<id>/preview`) renders the **actual setup data** in a browser frame with Desktop/Mobile toggle. It is clearly labelled **“Storefront preview — not yet published”** and checkout inside preview is simulated locally: **no real quote, order, payment or notification is created**.
- **Open template demo** / `/store/demo` is a local sample storefront labelled **“Sample storefront — design preview only”**; its sample checkout also never calls live commerce APIs (`/api/store/demo/quote` and `/order` return `409 demo_mode`).
- **Public `/store/<slug>`** is the customer-facing template route. It requires server-side `STOREFRONT_TEMPLATE_SLUG`, `STOREFRONT_TEMPLATE_KEY_PREFIX` and `STOREFRONT_TEMPLATE_SIGNING_SECRET` and an active signed storefront credential. Without configuration it shows **“This storefront is not connected yet.”** Do not confuse preview/published state with a live public URL.

![Storefront preview workspace](screenshots/workspace-storefront-preview-desktop.png)

---

## 7. Customer policies and consent

On **Overview → Policies & consent → The fine print, clearly versioned.**:

- Existing policy chips show `policyType vVersion · status`.
- If none exist, a notice says to activate a privacy version before publishing so checkout can record consent evidence.
- **Activate policy version** form (`POST /api/v1/commerce/policy-versions`; requires `commerce.storefront.write` at the business):
  - Policy type: Privacy, Terms, Marketing, Returns;
  - Version (required);
  - Effective date (required);
  - Content hash / reference (required, min 8 characters);
  - Public document URL (required, min 8 characters);
  - Submit **Activate policy version**.
- **Privacy policy is mandatory for publishing and checkout:** an active privacy version is required for the setup checklist and customer checkout (without it the checkout shows “The business has not published a privacy policy version yet. Orders are disabled until one is active.”). Terms consent is shown/recorded when active and accepted; marketing consent is separate and optional. Policy wording, privacy notice, retention and legal content remain owner/legal decisions (OD-17), not something the application invents.
- **Current UI limitation:** no edit/deactivate/archive policy control in the UI; API creates versions with status active. Plan version changes as new versions.

![Storefront policies form](screenshots/workspace-storefront-policy-desktop.png)

---

## 8. Orders operations

Open **Commerce → Orders** (`/orders`). Requires `commerce.order.read` or `commerce.order.manage`; otherwise the page shows **Restricted access** with the exact required permission explanation. `/orders` is also visible in navigation only to users with one of those permissions. The page currently shows 100 orders maximum per query (filter to narrow).

### 8.1 Order list, search and filters

- Summary cards: **Visible orders**, **New** (pending), **In progress** (confirmed/preparing/ready/out_for_delivery), **Completed**.
- Filter form: **Search** (reference, customer name, phone or email), **Status** (All + New/Accepted/Preparing/Ready/Out for delivery/Completed/Cancelled/Rejected), **Fulfilment** (Delivery & collection/Delivery/Collection), **Storefront**, **Branch**, **From**, **To**; **Apply filters**, **Clear filters**.
- Empty states distinguish “No orders yet.” from “No orders match these filters.”; loading state shows “Loading…”; API failure shows an explicit unavailability card with returned message/code rather than pretending empty.
- Without `commerce.order.manage`, a notice states **“Read-only access: order status actions need `commerce.order.manage`.”**

![Orders list workspace](screenshots/orders-list-desktop.png)

### 8.2 Order detail, status actions and assignment

Open **Open order** or the reference to reach `/orders/<reference>`. The page shows:
- storefront name, public order reference, status badge, fulfilment method, placed date, branch (if set), total, payment status (`not_required` currently), assigned operator;
- **Items → What the customer ordered.**: quantity, product name, variant, option values, SKU, line total, unit price;
- totals (subtotal, delivery, optional discount/tax, total);
- **Customer → Guest details.**: name, phone, email (guest checkout separate from operator accounts);
- **Fulfilment**: delivery zone/address or collection point, requested-for time;
- **Operations → Move the order forward.**: optional action note (max 1000 chars) and only permitted transition buttons; **Assigned operator** dropdown; **Timeline → Event history.** with event labels, timestamps, actor type and reason.

Status action labels and permitted transitions (enforced server-side; invalid or stale transitions return `409 order_status_not_allowed`):

| Current status | Delivery order buttons | Collection order buttons |
| --- | --- | --- |
| New (`pending`) | Accept order, Cancel order, Reject order | Same |
| Accepted (`confirmed`) | Start preparing, Cancel order | Same |
| Preparing (`preparing`) | Mark ready, Cancel order | Same |
| Ready (`ready`) | Send out for delivery, Cancel order | Mark collected, Cancel order |
| Out for delivery (`out_for_delivery`) | Mark delivered, Cancel order | Not reachable for collection |
| Completed / Cancelled / Rejected | Terminal — no further buttons | Terminal |

- Requires `commerce.order.manage` to act; read-only users see the read-only notice instead of action buttons. `commerce.order.manage` also enables assignment.
- **Assigned operator** lists active tenant members holding an order read/manage grant for the business (display label from active workforce member name or “Team member”); choose **Unassigned** to clear. Assignment is internal/audited and never returned in customer-safe tracking. Duplicate assignment does not add duplicate events.
- Optimistic/concurrent actions are serialised; if another operator changed the order, refresh and use the currently allowed action. No payment capture/refund or customer notification is triggered by status changes.

![Order detail workspace](screenshots/orders-detail-desktop.png)

![Order detail mobile](screenshots/orders-detail-mobile.png)

---

## 9. Storefront credentials, rotation and revocation

### 9.1 Where to do it

There is currently **no in-app credential or domain management screen**. Credential operations are exposed through the authorised operator API/OpenAPI (`/api/v1/commerce/storefronts/...`) and require `commerce.storefront.write` at the storefront's business (or tenant-wide), plus a valid operator session/JWT and `x-tenant-id`. Platform owners should delegate credential operations only to authorised platform operators/engineers; business users must not receive operator tokens or signing secrets.

### 9.2 Operations and safe request formats

| Operation | Endpoint | Request body / result |
| --- | --- | --- |
| List metadata | `GET /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials` | Returns credential IDs/names/keyPrefix/status/expiry/last-used timestamps; **never** returns secret |
| Issue | `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials` | `{"name":"staging-smoke"}` optionally `"expiresAt":"2027-01-31T00:00:00Z"`; `201` returns `credential` metadata + one-time `secret` + algorithm `HMAC-SHA256`; fails `503 storefront_auth_not_configured` if Render encryption key/version missing |
| Rotate signing secret | `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials/rotate` | `{"name":"replacement-name"}` revokes active credential(s) for the storefront and issues a replacement; capture new prefix/secret once and update server-side BFF/Vercel template env |
| Revoke | `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials/<CREDENTIAL_ID>/revoke` | Marks active credential revoked immediately; returns `{"revoked":true}`; cannot be reactivated |
| Rotate encryption key | `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials/rotate-encryption` | Re-encrypts active credential ciphertext to active Render key version; signing secret does not change; coordinated with Render key rotation procedure in infrastructure guide |

Safe example (placeholders only; never paste real tokens/secrets into chat/docs):

```bash
curl -sS -X POST "https://bomi-gtxf.onrender.com/api/v1/commerce/storefronts/<STOREFRONT_ID>/credentials" \
  -H "Authorization: Bearer <OPERATOR_JWT>" \
  -H "x-tenant-id: <TENANT_UUID>" \
  -H "Content-Type: application/json" \
  -d '{"name":"staging-smoke"}'
```

- Expected success: `201`, credential `keyPrefix` shape `sf_` + 16 hex, `status: "active"`. Copy `credential.keyPrefix` and `secret` directly into the consuming server's secret environment (for shared template: Vercel `STOREFRONT_TEMPLATE_KEY_PREFIX` and `STOREFRONT_TEMPLATE_SIGNING_SECRET`). Never commit or log the secret.
- Credential use is HMAC-signed server-to-server only; operator JWTs/service-role keys are not accepted as storefront credentials.
- **Encryption key custody is a platform-owner duty:** Render `STOREFRONT_CREDENTIAL_KEYS`/`STOREFRONT_CREDENTIAL_KEY_VERSION` and key backup/rotation are covered in `BOMI-STOREFRONT-COMMERCE-STAGING-INFRASTRUCTURE-SETUP-001.md`. Do not attempt to place the encryption key in this app UI or Vercel.
- Current staging status: credential issuance still returns `503 storefront_auth_not_configured` until owner sets Render env; no credential currently exists in staging (`credentials: 0` at last check). Do not claim issuance verified until it returns `201` and signed requests succeed.

### 9.3 Credential lifecycle/security policy

- Credentials are stored hashed/encrypted; plaintext signing secret is returned once only. If lost, revoke/rotate and update BFF; do not ask for secrets in ordinary messages.
- Use short expiry for staging synthetic credentials where practical; revoke temporary test credentials after evidence capture while keeping the template credential required for the hosted smoke (if authorised) until verification completes.
- Never put credential keyPrefix/secret in browser JavaScript, `NEXT_PUBLIC_*` env, screenshots, logs or reports. Public bundle scans must show no secret markers.
- Monitor `GET /api/v1/commerce/security/posture?windowMinutes=60` (tenant-root `commerce.storefront.write`) for active/revoked/expiring counts and auth-event outcomes (`ok`, `signature_invalid`, `nonce_replay`, `credential_expired`, etc.). Alert definitions are in `BOMI-STOREFRONT-COMMERCE-SC-REG-OPERATIONS-001.md`.

---

## 10. Troubleshooting common configuration errors

| Symptom / message | Likely cause | Resolution |
| --- | --- | --- |
| Commerce/Storefront/Orders menu missing or “Order workspace is restricted.” / “Restricted access” | Missing exact commerce permission at business/tenant; or grant made at wrong scope | Ask tenant admin to grant the minimum required code(s) at the **business** node (not branch/location) or tenant-wide if intended. Verify with Effective permissions preview. |
| Storefront page says “No business is available to your account.” / create disabled | No visible business or missing `commerce.storefront.write` at business | Ask admin for business access and `commerce.storefront.write` at that business. |
| **Publish storefront** disabled or missing-steps list appears | One or more checklist steps incomplete (details, appearance hero image, published product, active zone with area, active privacy policy) or missing `commerce.storefront.write` | Complete missing steps; ensure at least one active published product and active delivery/collection zone area; activate privacy policy; retry. |
| Add product fails part-way or product shows Not published | Missing one of `catalogue.write`, `price.write`, `availability.write`, `media.write` (if image URL), `catalogue.publish`; duplicate slug; invalid price/category | Ask admin for missing permissions; check product list; an operator may complete price/availability/publication via API or withdraw; see UI limitation that existing products cannot be edited. |
| Media upload fails “Product-media quarantine and public publication storage are not configured” / API `503 public_media_not_configured` | Public/quarantine bucket config or R2 credentials missing/equal on Render | Use **Add an image by URL** with a public HTTPS image meanwhile; platform owner follows infrastructure setup guide; keep quarantine private and distinct from public bucket. |
| Upload/approval fails or item stuck `pending` | R2 CORS/token/bucket config wrong, upload-intent expired, copy failed, or approval lacked `commerce.media.write`; optional cleanup migration not applied | Check CORS (PUT on private quarantine only) and operator permissions; retry **Approve** (safe/idempotent); use **Preview** to inspect private pending media; ask platform owner to apply migration 0035 for scheduled abandoned cleanup. |
| Media rejected `media_bucket_not_allowed` / `validation_failed` | Tried direct public-bucket creation, caller-supplied `status`, private `evidence/` path, or mismatched/outside-tenant quarantine path | Create media with no status through upload-intent quarantine flow or external HTTPS; never send approval status from client; never make evidence bucket public. |
| Media preview/withdraw/reject fails `media_not_available`, `media_cleanup_failed`, `media_publication_failed` | Wrong/withdrawn state, R2 cleanup/copy failure or unconfigured storage | Keep record in prior safe state and retry; check R2 config/credentials and operator `commerce.media.write`; do not manually mark approved |
| Geography shows pending/0 states or no coverage choices | Environment has not had owner-approved geography imported; or source empty | On staging, geography is imported (37/774/7,449); if another environment, platform admin runs approved import (`0034`/`030` + import script). Do not use `/store/demo` sample data as real coverage. Areas/neighbourhoods remain 0 until owner dataset supplied. |
| Delivery unavailable / checklist delivery incomplete | Storefront delivery capability disabled, no active delivery zone, no coverage area, no active slot, or customer address outside level-matched coverage | Create/activate zone with coverage (Ebonyi → LGA/community) and active slot, confirm delivery capability true; note no edit/delete UI for existing zone data; customers see reason (`no_coverage`, `no_slots`, etc.). |
| Collection hidden / refused although a collection point exists | Storefront-level collection capability is false, or point is withdrawn/not in tenant/storefront scope, or zone collection flag false for zone-bound requests | Ensure active collection point exists, then platform admin enables capability via `POST /storefronts/<id>/capabilities` (`collection: true`); also keep zone Collection enabled if using zone-bound collection; note UI has no capability toggle. |
| Checkout disabled / privacy notice missing | No active privacy policy version; or active policy missing document URL/content hash | Overview → Policies & consent: activate a privacy policy version with public URL and content reference; publishing requires it too. |
| Storefront preview works but public `/store/<slug>` says “This storefront is not connected yet.” | Vercel template env (`STOREFRONT_TEMPLATE_SLUG`, `KEY_PREFIX`, `SIGNING_SECRET`) not configured/deployed | Platform owner follows infrastructure setup guide §3; then redeploy Vercel. Ordinary business users cannot fix this. |
| Public `/store/<slug>` says “Storefront not found.” | Template configured for a different slug, or slug wrong | Set `STOREFRONT_TEMPLATE_SLUG` to the exact published synthetic storefront slug or use the configured slug; verify storefront is active/published. |
| Credential issuance returns `503 storefront_auth_not_configured` | Render `STOREFRONT_CREDENTIAL_KEYS` / `STOREFRONT_CREDENTIAL_KEY_VERSION` missing/invalid/not restarted | Platform owner follows Render section of infrastructure guide; do not invent key or retry public flow until fixed. |
| Signed public request fails `storefront_unauthorized` / signature/stale/nonce errors | Wrong keyPrefix/secret in Vercel, revoked/expired credential, clock skew, wrong API URL | Re-check issuance response values (rotate/reissue if secret lost), redeploy Vercel, verify system clock and `BOMI_STOREFRONT_API_URL`. |
| Order action fails `409 order_status_not_allowed` or button missing | Order status changed concurrently or action invalid for current status/fulfilment; terminal order; missing `commerce.order.manage` | Refresh order; use only current allowed buttons; check permission if read-only notice shown. |
| Orders page “Orders unavailable” / API error | Session/permission/API connection problem; server message/code displayed | Do not assume no orders; check session, tenant selection, API health; retry after platform check. |
| Customer cannot track order after confirmation | Tracking relies on guest token/cookie from confirmation; wrong/expired token returns `404 order_not_found`; no customer notification/resend capability currently | Ask customer to use the confirmation/tracking link/token; do not disclose order by reference alone; escalate to platform/operator for manual support; do not promise email/SMS. |
| No payment/refund controls | SC-PAY is deferred; payment status remains `not_required`; no notification provider active | Do not collect card details in BOMI; keep payment/refund process external and out of scope until separately authorised. |

---

## 11. Known implementation/UI gaps to report honestly

1. No in-app screens for credential issue/rotate/revoke, domains, capabilities; these are operator API/platform actions only.
2. No UI to edit/delete existing products, categories, prices/availability, zones, areas, slots, collection points, service periods or policies; creation/withdraw controls exist as described.
3. No UI to link existing library media to an existing product or withdraw/unlink media.
4. Media uses private quarantine-to-public approval flow with preview/reject/withdraw controls; external URL media cannot be deleted by BOMI, approved managed media public-object withdrawal is supported, and legacy pre-remediation pending public-bucket records still need review/approval or cleanup. Scheduled abandoned cleanup requires owner-applied SQL migration `0035`; operator cleanup endpoint exists meanwhile.
5. Customer notifications, payments, registered customer accounts, self-service order cancellation/history and customer tracking token resend are not implemented.
6. Render encryption env, separate public R2 bucket, Vercel template env and full hosted two-storefront public journey remain pending owner account/configuration actions; hosted public journey is **not verified**.
