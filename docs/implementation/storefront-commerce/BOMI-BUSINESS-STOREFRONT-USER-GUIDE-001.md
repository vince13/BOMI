# BOMI Storefront — business owner and representative user guide 001

**Date:** 15 December 2026
**Audience:** Business owners and authorised representatives using BOMI to set up and run a storefront.
**What this is:** A plain-English guide to the current BOMI Storefront workspace. It only describes screens and actions that exist in the application today.

> **Before you start:** Your BOMI account must be given the right permissions for your business by a BOMI/tenant administrator. If you cannot see **Commerce → Storefront** or **Commerce → Orders**, or a button says you do not have access, ask your administrator — the application deliberately hides or blocks actions you are not authorised to perform. Ordinary business representatives never get access to BOMI's platform-wide cloud settings, encryption keys or other businesses.

---

## 1. What BOMI Storefront can do today — and what it does not do yet

**Available now**
- Create and edit a storefront for your business, with a branch/location if applicable.
- Add categories, products, a second product option, prices, availability, prep time, service periods and product photographs.
- Configure delivery areas, fees, minimum orders, free-delivery thresholds, delivery slots and collection points using the approved Nigerian geography loaded in BOMI.
- Add privacy/terms/marketing/returns policy versions and collect customer consent.
- Review your storefront in a built-in **Preview** screen on desktop or mobile.
- Publish or withdraw your storefront when your setup checklist is complete.
- View orders, read customer details and item snapshots, move an order through its allowed statuses, add an action note and assign an internal team member.
- Customers check out as **guests** by default. Guest checkout is the supported path.
- Customer order confirmation/tracking shows a safe, minimal view (reference, status, items, totals and status history).

**Important boundaries**
- **Payments are not active in BOMI.** You will see a payment status such as “not required”, but there is no card payment, transfer checkout, refund or payment reconciliation screen in this version. Do not collect card details through BOMI.
- **Notifications are not sent by BOMI yet.** BOMI does not send customer emails or text messages. Any customer follow-up or tracking link sharing is a manual/operational process for now.
- **Registered customer accounts are not enabled.** Guest checkout is the default; customer self-registration/sign-in is a separate future decision.
- **Preview is not a live public shop.** `/store/demo` is a sample design preview. The **Preview** tab inside your workspace renders your real setup data with simulated checkout. A public address `/store/<your-slug>` only works after BOMI platform staff configure hosting, credentials and template settings. In staging those platform settings are still pending.
- **Staging status:** the approved geography is loaded in staging (37 states, 774 LGAs and 7,449 Ebonyi communities). Product photo uploads use a private quarantine flow in the current codebase and require platform-owner R2 configuration/deployment before uploads work on hosted staging; a public HTTPS image link works as an alternative and also starts **pending approval**. No production launch, payments, notifications or real customer orders have been enabled.
- **D Sams** remains a separate application and is not managed in this workspace.

---

## 2. Who can do what in the workspace?

BOMI uses fine-grained permissions. You may have all, some or none of these depending on what your administrator granted for your business. Ask your administrator if an action is blocked or a menu item is missing.

| Task | Permission your account needs (at your business) |
| --- | --- |
| See the Storefront workspace | One of `commerce.storefront.write`, `commerce.catalogue.read`, `commerce.delivery.write`, `commerce.order.read` (individual pages and actions still need their own permissions below) |
| Create/edit storefront details, appearance, policies; publish/withdraw/pause storefront | `commerce.storefront.write` |
| Add categories, products, options and service periods | `commerce.catalogue.write` |
| Set prices / price lists | `commerce.price.write` |
| Set availability and prep time | `commerce.availability.write` |
| Upload/add, preview, approve, reject or withdraw product photographs | `commerce.media.write` |
| Publish or withdraw a product on the storefront | `commerce.catalogue.publish` |
| Configure zones, delivery areas, slots and collection points | `commerce.delivery.write` |
| See the Orders workspace and read orders | `commerce.order.read` |
| Change order status and assign an order to a staff member | `commerce.order.manage` |
| Invite/manage staff and grant permissions | Tenant-wide `access.manage_grants` and related admin permissions — usually a BOMI/tenant administrator, not a regular business representative |

**Nobody in an ordinary business account can change BOMI's Render, Cloudflare R2 or Vercel settings, storefront encryption keys, or signing credentials for the public website.** Those are platform-owner tasks.

---

## 3. Step-by-step workflow

### Step 1 — Sign in to BOMI

1. Open the BOMI website address your administrator gave you (staging web address at last check: `https://bomi-murex.vercel.app`).
2. Go to the sign-in page (`/login`, heading **“Sign in to BOMI”**).
3. Use the sign-in method your administrator provided for your organisation (for example email/password or an invitation link). If the page says email sign-in is not enabled on this host, contact your BOMI administrator; do not use the “Operator assurance” tab unless you are an engineering/operator user — it is not for everyday business or customer use.
4. If you belong to more than one organisation, choose the correct organisation when prompted.
5. After sign-in you land on the BOMI dashboard. The left-hand navigation shows **Commerce** with **Storefront** and **Orders** if your account has the relevant permissions.

> **Tip:** If you see “Your session is no longer valid…” sign in again. If your access ended, ask your administrator to check your membership/permissions.

### Step 2 — Open the assigned storefront workspace

1. In the left menu, under **Commerce**, select **Storefront**. The page heading is **“Your storefront, beautifully ready.”**
2. You see summary counts (**Storefronts**, **Published**, **In setup**) and cards for the storefronts you can access.
3. Each card shows the business name, storefront name, tagline, status pills (`active` / `In setup` or `Published`) and buttons:
   - **Continue setup** — opens the storefront workspace overview;
   - **Catalogue** — opens products and media;
   - **Preview** — opens the customer preview.
4. Select **Continue setup** (or the storefront name) to open the workspace. The header shows your business name, storefront name, status, publication state and `/store/<slug>`, plus tabs: **Overview**, **Catalogue**, **Delivery**, **Appearance**, **Preview**.

![Storefront list and create screen](screenshots/workspace-storefront-list-desktop.png)

*Actual BOMI Storefront page with synthetic acceptance data. The image is a synthetic placeholder in this documentation capture.*

If you have no storefront yet, use the **Create a storefront** form on the same page (Step 3). If the Business dropdown says no business is available, ask your administrator for access to the correct business.

### Step 3 — Complete business and storefront information

#### 3a. If you are creating a new storefront

On **Commerce → Storefront**, under **New storefront → Give it a home.** fill in:

1. **Business** — choose the correct business. This decides which business owns the storefront; choose carefully because the business cannot be changed later in this screen.
2. **Branch / location (optional)** — choose your branch/location or leave **Whole business**.
3. **Storefront name** — the customer-facing name (for example, your kitchen or shop name).
4. **Web address** — the last part of `/store/<slug>`. It is generated from the name in lowercase with dashes; you can edit it. Use letters, numbers and dashes.
5. **Tagline** (optional) — a short line customers see first.
6. **Contact email** (optional) — customer contact address.

Select **Create storefront**. You will see “Storefront created. Let’s make it yours.” and be taken to the new storefront. It is saved as a **draft**; nothing is visible to customers until you publish.

#### 3b. Fill in the storefront basics

On **Overview**, in the **Customers see → The essentials.** card, complete:

- **Store name**
- **Tagline**
- **Short introduction** — what customers should know before browsing
- **Contact email**
- **Contact phone**
- **Address** — where customers can find or collect from you

Select **Save details**. A “Business details saved.” message confirms it.

On the left, the **completion ring** tracks six setup steps: **Business details**, **Appearance**, **Catalogue**, **Delivery & collection**, **Policies**, **Publish**. Tick marks show what is done; the **Next step** card tells you what to do next.

### Step 4 — Add categories and products

Open the **Catalogue** tab.

#### 4a. Add a category

1. Find **Categories → Give the menu shape.**
2. Type a category name in the box (for example, “Mains”, “Grill”, “Drinks”).
3. Select **Add category**. The category pill appears above the box.

#### 4b. Add a product

In **Add a product → Something new on the menu.**:

1. **Name** — required (for example, “Smoked Jollof Rice”).
2. **URL slug** — generated automatically from the name; you can change it.
3. **Description** — optional short description.
4. **Category** — optional; choose a category or leave **Uncategorised**.
5. **Price (₦)** — required, in Naira (for example, `8500`).
6. **Second option (optional)** — for example, “With grilled chicken”. If you enter this, also enter **Option price (₦)**.
7. **Availability** — choose **In stock**, **Made to order**, **Pre-order**, or **Out of stock**.
8. **Prep time (minutes)** — estimated preparation time (default shows 25).
9. **Image URL (optional)** — paste a public `https://` image address if you want a photo with the product. It is attached as **pending** media and is not shown to customers until you approve it in the Media library (Step 5).
10. Select **Add & publish**.

The screen adds the product, saves its price and availability, attaches the image if provided, and publishes it to this storefront. You should see the product appear in the **Products → What is on the menu.** list with an **On storefront** pill and a **Withdraw** button.

**Please note:**
- **Add & publish needs several permissions together** (product, price, availability, photo and publish). If your administrator gave you only part of these, you may see an error after part of the product was created. The product may appear in the list as not published. Ask your administrator for the missing permission or for an authorised operator to finish/withdraw it.
- **Current screen limitation:** the catalogue screen lets you add new products, publish/withdraw them, and add categories, but it does **not** provide an edit screen for an existing product's name, description, options, price or availability. If you need to correct an existing product, ask your BOMI administrator/operator.

#### 4c. Import several products at once (optional)

1. Open **Bulk import → Bring your menu in one go.** and select **Open CSV importer**.
2. Choose a `.csv` file or paste rows into the box. The required columns are `name` and `price`; optional columns are `category`, `description`, `image` and `slug`. **Load example format** shows the layout.
3. Select **Import & publish**. The screen reports how many products were imported and listed rows need attention. Imported image URLs start as **pending** media and need approval in the Media library before customers see them. Note that the importer splits on commas; avoid commas inside field values.

![Catalogue workspace](screenshots/workspace-storefront-catalogue-desktop.png)

*Actual BOMI Catalogue workspace with synthetic data. The image tile is a synthetic placeholder in this capture.*

### Step 5 — Add and approve product photographs

Open the **Catalogue** tab and scroll to **Media library → Photography that sells the plate.**

**Every new photograph starts as `pending`.** Customers never see pending, private or withdrawn images. You need the `commerce.media.write` permission to add, preview, approve, reject or withdraw photographs.

**Option A — Add an image by URL**

> External URLs are stored as references only: BOMI does not download or copy them. Use a public `https://` image address on a normal public hostname with a JPEG/PNG/WebP/GIF/AVIF image; URLs with credentials, IP addresses, localhost/private hostnames, unusual ports or SVG are rejected. Check that the image loads and that you have rights to use it — if the remote site later removes the image, the storefront shows a fallback.

1. In **Add an image by URL**, paste a **public `https://` image address**.
2. Add **Alt text** (a short description for accessibility, e.g. “Smoked jollof rice”) and **Rights note** (e.g. “Owned / licensed”).
3. Select **Add image**. The image appears in the library with a **pending** badge.
4. Select **Preview** if you want to check it, then select **Approve** when you are happy for customers to see it. After approval the card shows **approved** and the image can appear on the storefront when linked to a published product.

**Option B — Upload a file to BOMI storage**

1. In **Upload to private quarantine**, select **Choose an image** (supported image types; up to 25 MiB), add **Alt text** and **Rights note** if needed, then select **Upload to quarantine**.
2. Your file is uploaded to a **private quarantine area**, not directly to the public shop. If product-media storage has not yet been configured by the platform owner, the screen shows an error explaining this; in that case use **Option A** with a public HTTPS link or ask your BOMI platform administrator. Do not try to use the private evidence storage.
3. The image is saved as **pending**. Select **Preview** to view it using a short-lived private preview link. When ready, select **Approve**. Approval copies the image to the separate public product-media location and makes it eligible to appear on the storefront.
4. If approval fails, the card stays **pending** and you can retry **Approve**. If you do not want the image, select **Reject** to remove it from quarantine; the card becomes **withdrawn**.
5. To remove an already approved image from public display, select **Withdraw** (where available). For images added by external URL, BOMI can hide the image from the shop but cannot delete the original file on the other website.

**What happens to abandoned uploads?** Pending uploads that are never approved are cleaned up automatically after the platform's quarantine retention window (default 24 hours) when the platform owner has enabled scheduled cleanup, or by an administrator running cleanup. You can also reject them yourself.

**Photography rules**
- Only use photographs you own or have permission/licence to use.
- Do not use the private BOMI evidence storage for product photos. BOMI rejects that.
- On the product creation form, the **Image URL** field creates and attaches external media as **pending**; you must approve it in the Media library before customers can see it. The media library currently still has **no screen control to link an existing library image to an existing product**. If you need to change a product's photo later, ask your BOMI administrator/operator.

### Step 6 — Configure product options, prices and availability

You set the main product price, optional second option and its price, availability status and prep time in the **Add a product** form described in Step 4. In short:

- **Price (₦)** is the base price for the standard item.
- To offer a second choice (for example a larger portion or a protein addition), fill **Second option** and **Option price (₦)**. It appears as a second option for the customer.
- **Availability** controls whether customers can see/select it: **In stock**, **Made to order**, **Pre-order** or **Out of stock**. Out-of-stock options are shown disabled and cannot be added to the bag.
- **Prep time (minutes)** is shown as the estimated preparation time where applicable.
- Availability and prep time in this form apply to the standard/base option; if you add an optional second option it gets its own price and is created active (no separate availability field for that option in this form). Ask an operator if the second option needs a different availability.

**Current limit:** changing a price, option or availability of an already-created product is not available in the current screen. Ask your BOMI administrator/operator to update it through the authorised operator tools, or withdraw the product if it should no longer be sold. **Withdraw** / **Publish** buttons on each product row control whether it appears on this storefront.

### Step 7 — Configure delivery areas and collection

Open the **Delivery** tab. At the top you see active **zone(s)**, **area(s)** and **slot(s)** counts, and the line `Geography source: N state(s), N LGA(s), N locality(ies) loaded`. On staging the approved Nigerian geography is loaded (37 states, 774 LGAs and 7,449 Ebonyi communities); if another environment says geography is pending, ask your BOMI administrator.

#### 7a. Create a delivery zone

Under **New delivery zone → Where do you deliver?** fill:

1. **Zone name** — e.g. “Abakaliki central”.
2. **Delivery fee (₦)** — the default delivery charge.
3. **Minimum order (₦)** — the smallest order allowed for delivery.
4. **Free delivery from (₦)** — optional spend threshold for free delivery.
5. **Lead time (minutes)** — estimated delivery time.
6. **Capacity per slot** — maximum orders per slot (leave a sensible number, or blank for unlimited).
7. Tick **Delivery** and/or **Collection** depending on how customers can get orders.
8. Select **Create zone**.

> **Important:** ticking Delivery on a zone is not enough by itself. Customers only see delivery as available when the storefront-level **delivery capability** is enabled and the zone has at least one **coverage area** and at least one **active delivery slot**. If no coverage or no active slot exists, checkout explains that delivery is unavailable instead of promising delivery.

![Delivery workspace](screenshots/workspace-storefront-delivery-desktop.png)

#### 7b. Add coverage areas

In **Zones and slots**, make sure your new zone is selected in **Select delivery zone**, then in **Coverage**:

1. Choose **Level**: **State**, **LGA**, or **Town / area**.
2. Choose **State** (for staging Ebonyi is available), then **LGA** (for example Abakaliki) and, for **Town / area**, choose one of the loaded communities.
3. Select **Add coverage area**. Added areas appear as chips.

> **Geography note:** Towns/communities from the approved GRID3 list are loaded for Ebonyi. Areas/neighbourhoods are not loaded yet (the owner-approved local list is still needed); a small number of duplicate settlement names in the same LGA were held back pending disambiguation. The sample names on `/store/demo` are illustrative and are not live coverage.

#### 7c. Add delivery slots

In **Delivery slots** choose **Day**, **Capacity**, **Start**, **End**, **Cut-off (minutes before)** and select **Add slot**. Existing slots are listed below the heading. At least one active slot is required before customers can use delivery; available slot times are shown at checkout.

**Coverage rules:** choosing State covers the whole state; choosing LGA covers that LGA; choosing Town / area (locality) covers only that locality. Customers only see covered places in the checkout selector, and an address outside the configured coverage is refused with a clear delivery-unavailable message.

#### 7d. Add a collection point

Under **Collection → A place to pick up.** enter **Collection point name** and **Address**, then select **Add collection point**. **Collection is only shown to customers when a BOMI administrator/platform operator has also enabled the storefront-level collection capability and at least one active collection point exists.** Ticking Collection on a zone alone does not enable it. New storefronts start with collection disabled; ask your BOMI administrator to enable the collection capability after your active point exists. Until then, collection is hidden and checkout explains that collection is not enabled.

**Please note:** current screens let you create zones, coverage areas, slots and collection points, but there is no edit/delete screen for them. Ask your BOMI administrator/operator if you need to change or remove existing delivery setup. The setup checklist counts delivery as complete when you have an active zone with at least one coverage area and delivery or collection enabled.

### Step 8 — Review storefront appearance

Open the **Appearance** tab. You see the reusable **Editorial Warm.** template details and a **Live look** panel on the right. In **Your storefront identity → Set the mood.** you can change:

- **Tagline**
- **Accent colour** — use the colour picker or type a hex colour such as `#b95b35`
- **Hero heading** and **Hero description**
- **Hero image URL** — a public `https://` image address
- **Story heading**, **Story body** and **Story image URL**
- **Delivery note** and **Collection note** — short customer-facing notes (e.g. “Delivery across Abakaliki · 35–50 minutes”)
- **Instagram** handle

Select **Save appearance**. The preview on the right updates after saving. The template layout is fixed and consistent across businesses; there is no page builder.

![Appearance workspace](screenshots/workspace-storefront-appearance-desktop.png)

### Step 9 — Preview the customer experience

Open the **Preview** tab. This shows your storefront as customers will see it, built from your real setup data (not a mock screen), inside a browser frame.

- Use the **Desktop** and **Mobile** buttons at the top right to check both layouts.
- The banner across the top says **“Storefront preview — not yet published”** and the frame is labelled **Customer preview**.
- You can browse the menu, open a product, add to bag and try the checkout flow. In preview, **checkout is simulated**: it shows a confirmation journey only and states that **no real order or payment is created**. It never creates a real quote/order or sends notifications.
- The separate **Open template demo** button / `/store/demo` shows sample content labelled **“Sample storefront — design preview only”**; it is for looking at the template style, not your actual data.

![Storefront preview](screenshots/workspace-storefront-preview-desktop.png)

![Sample template home (design preview only)](screenshots/template-home-desktop.png)

*The `/store/demo` sample template uses sample content and is clearly labelled design preview only.*

### Step 10 — Publish when authorised

On **Overview**, look at the left checklist and the **Publication** card.

1. Complete the six checklist steps: **Business details** (name, slug, contact email and address), **Appearance** (tagline and hero image URL), **Catalogue** (at least one active published product), **Delivery & collection** (active zone with an area and delivery or collection enabled), **Policies** (active privacy policy version), and **Publish**.
2. If any step is missing, the card lists what is missing and **Publish storefront** stays disabled. You can still preview at any time.
3. When everything is complete, select **Publish storefront**. A message “Storefront published.” appears and the card changes to **“Your storefront is live.”** The status pills show active/Published.
4. After publishing you can select **Withdraw from customers** (removes it from customer view) or **Pause storefront** (suspends it). Publishing/withdrawing needs the `commerce.storefront.write` permission.

**Important — published vs public website address:** pressing **Publish storefront** makes the storefront active/published in BOMI, but the shared public web address `/store/<your-slug>` also depends on BOMI platform configuration (hosting, storefront credential/signing secret and template settings). In staging those platform settings are still being completed by the owner. If opening `/store/<your-slug>` shows **“This storefront is not connected yet.”**, that is a platform setup issue, not something a business user can fix — contact your BOMI platform administrator. If it says **“Storefront not found.”**, check that you opened the exact address configured for the template. Publishing does not send customer notifications or activate payments.

### Step 11 — Receive and manage orders

1. In the left menu, under **Commerce**, select **Orders**. The page heading is **“Orders, calmly handled.”**
2. Summary cards show **Visible orders**, **New**, **In progress** and **Completed**. Orders appear as cards with the reference, status badge, Delivery/Collection badge, customer name, storefront/branch, date, item preview, total, assigned staff member (or “Unassigned”) and **Open order**.
3. Use the filter form to find orders:
   - **Search** by reference, customer name, phone or email;
   - **Status** (New, Accepted, Preparing, Ready, Out for delivery, Completed, Cancelled, Rejected);
   - **Fulfilment** (Delivery or Collection);
   - **Storefront**, **Branch**, **From** and **To** dates.
   Select **Apply filters**; select **Clear filters** to reset.
4. If there are no orders yet the page says “No orders yet.” If filters find nothing it says “No orders match these filters.” — this is not an error.
5. Select **Open order** to see full details: items with quantities/options/prices, totals, guest customer details, delivery address or collection point, requested time, event timeline and operations.
6. **Read-only access:** if your account has `commerce.order.read` but not `commerce.order.manage`, the page shows a read-only notice. You can view orders but cannot change status or assign staff. Ask your administrator if you need to act on orders.

![Orders list](screenshots/orders-list-desktop.png)

### Step 12 — Assign staff and update order status

On the order detail page, in the right-hand **Operations → Move the order forward.** card (requires `commerce.order.manage`):

1. Optionally type an **Action note** (for example, “Customer called to confirm” or “Kitchen confirmed by phone”). It is recorded on the order timeline.
2. Select one of the permitted action buttons shown for the current status:
   - **New** → **Accept order**, **Cancel order**, or **Reject order**
   - **Accepted** → **Start preparing** or **Cancel order**
   - **Preparing** → **Mark ready** or **Cancel order**
   - **Ready** (delivery) → **Send out for delivery** or **Cancel order**
   - **Ready** (collection) → **Mark collected** or **Cancel order**
   - **Out for delivery** → **Mark delivered** or **Cancel order**
   - **Completed**, **Cancelled** or **Rejected** are final — no further action buttons appear.
3. To assign an internal staff member, use the **Assigned operator** dropdown and choose a team member (or **Unassigned** to clear). The assignment is internal and is not shown on customer tracking.
4. The **Timeline → Event history.** on the right shows what happened and when, including your action note. The customer's tracking view updates the status for the fields customers are allowed to see.

Only valid transitions are shown; if an order changed in the meantime, a message explains the action is not allowed — refresh the page and use the new buttons. **No payment is captured/refunded and no email/SMS is sent by these actions.**

![Order detail](screenshots/orders-detail-desktop.png)

![Order detail on mobile](screenshots/orders-detail-mobile.png)

### Step 13 — Handle customer tracking and operational issues

- **How customers order:** Customers browse the published storefront, add items to the bag, and check out as **guests** by entering their name, phone (and optional email), delivery/collection details and accepting the privacy notice. There is no customer account setup required.
- **What customers see after ordering:** BOMI returns a confirmation and a safe order tracking view showing the order reference, current status, items, totals and customer-safe status events. Internal details (internal IDs, contact email/phone, delivery address, staff assignment, internal notes/events) are deliberately not exposed in public tracking.
- **Tracking access:** Tracking uses a secure guest token/cookie associated with the confirmation; the order reference alone does not reveal an order. Ask the customer to use the tracking link from their confirmation. If the token is lost or expired, BOMI currently has no customer-facing “resend tracking” or notification facility — escalate to your BOMI operator/administrator for manual assistance and never disclose another customer's order.
- **Status updates:** Updating an order status in **Orders** is the way to keep the customer's tracking status current. Invalid or stale changes are rejected; if the kitchen needs to cancel or reject, use the reason/action note so the timeline explains why.
- **No payments/notifications yet:** If a customer asks about online payment, refunds or automatic SMS/email updates, explain that these are not enabled in the current BOMI storefront; follow your business's existing offline process unless your BOMI administrator tells you a separately approved service is active. Do not collect card details inside BOMI.
- **Preview vs live:** If a customer says they cannot see your storefront online, confirm whether you are looking at the **Preview** tab (authenticated workspace preview, marked “not yet published”) or the public `/store/<slug>` address. If the public address says “not connected yet”, escalate to the BOMI platform administrator — the storefront hosting/template credentials are not yet configured on staging.

---

## 4. Quick troubleshooting for business users

| What you see | What it usually means | What to do |
| --- | --- | --- |
| No **Commerce** menu / “Restricted access” / “Order workspace is restricted” | Your account lacks the relevant permission for this business | Ask your BOMI/tenant administrator to grant the needed permission at your **business** (for example `commerce.order.read`, `commerce.order.manage`, `commerce.catalogue.read`). |
| “No business is available to your account.” when creating a storefront | Your account has no visible business or no `commerce.storefront.write` at that business | Ask your administrator for access to the right business and the storefront write permission. |
| **Publish storefront** is disabled | One or more setup checks are incomplete (details, appearance/hero image, a published product, an active delivery/collection zone with an area, active privacy policy) or you lack `commerce.storefront.write` | Read the missing-steps list on the Publication card and finish each item; preview at any time. Ask your administrator if the button still fails. |
| Adding a product shows an error, or product is “Not published” | You may lack one of the required permissions (product/price/availability/photo/publish), or a detail such as price/name/slug is invalid | Check the error message, ask your administrator for the needed permission or ask an operator to finish it. Existing products cannot be edited from the current screen. |
| Photo upload says product-media storage is not configured / unavailable | Platform quarantine/public photo storage has not been configured on the server yet | Use **Add an image by URL** with a public `https://` image address (then approve it), or ask your BOMI platform administrator. Do not try to use private evidence storage. |
| A photo stays **pending** after upload | Approval is required for every new image; approval may have failed, or your account lacks `commerce.media.write` | Select **Preview** then **Approve** on the photo card; retry if publication failed; ask admin if approval is denied. Pending/private photos do not show on the public menu. |
| Collection is hidden or checkout says collection is not enabled | Storefront collection capability is disabled or no active collection point exists; a zone's Collection checkbox alone is not enough | Ask your BOMI administrator/platform operator to confirm an active collection point exists and enable the storefront collection capability. |
| Delivery says no coverage / no slots / delivery unavailable | Delivery capability disabled, no active zone, no coverage area, no active slot, or address outside covered state/LGA/locality | Check **Delivery** tab: add coverage (Ebonyi → LGA/community), add at least one active delivery slot, and ensure delivery is enabled; ask admin if you cannot change existing setup. Checkout lists only covered places. |
| Checkout says privacy policy is missing / order button disabled | No active privacy policy version has been activated | Go to **Overview → Policies & consent**, add and activate a Privacy policy version with a public document URL and content reference. |
| Public `/store/<slug>` says “This storefront is not connected yet.” | BOMI platform template/credential settings are not configured yet (staging current state) | Inform your BOMI platform administrator/owner; business users cannot fix this from the workspace. |
| Public `/store/<slug>` says “Storefront not found.” | Wrong slug/address or the configured template is connected to a different slug | Double-check the exact address with your BOMI administrator; verify the storefront is published. |
| Order action button missing or fails “not allowed” | Your account is read-only or the order has already moved to another status/final state | Refresh the order; use the buttons currently shown. Ask admin for `commerce.order.manage` if you see the read-only notice. |
| Customer lost their tracking link | Tracking token/cookie is missing or expired; notifications are not active | Escalate to BOMI platform/operator support; never share another customer's order or ask for operator passwords. |
| Customer asks to pay online or receive an automatic confirmation text/email | Payments and notifications are not active in current BOMI staging | Use your approved offline process; explain that online payment and automatic notifications are not yet available. Do not collect card details in BOMI. |

---

## 5. What to ask your BOMI administrator for

Your BOMI/tenant administrator can help with:
- Access to the right **business** and any missing permissions from the table in §2;
- Correcting an existing product, price, availability, delivery zone or media link (since some edit controls are not yet in the workspace screens);
- Updating staff access or revoking a login;
- Platform issues: public `/store/<slug>` not connected, photo upload storage not configured, credential/domain changes, or geography data in a new environment.

Please do not ask business users for platform secrets or put passwords/tokens in ordinary messages. Your administrator will use the approved secure process.

---

*Screenshots in this guide are from the actual BOMI application rendered with synthetic acceptance data (workspace captures) or the clearly labelled sample template/studio preview; they contain no real customer or business data.*
