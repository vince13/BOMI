# BOMI — Company identity, core business classification, onboarding and organisational lifecycle

**Mandate type:** Coordinated read-only investigation, architecture clarification and implementation planning  
**Date (UTC):** 2026-12-31  
**Mode:** Evidence from repository and accepted implementation docs only — **no code, migration, hosted DML, or deployment changes**  
**Related:** IMPL-003, ADR-001, MB-WP10 investigation, MB-WP11 implementation (`5f7b2dc3…`), MB-WP11 hosted acceptance (Acme F&B mis-registration documented; **not corrected** under this mandate)

---

## 1. Executive findings

| Area | Confirmed today | Gap / risk |
|------|-----------------|------------|
| **Registered operating activities** | `industry_module_activations` at hierarchy nodes (typically `scope_type = 'business'`); statuses `active` \| `withdrawn` | No product UI to manage after activation; **no API to withdraw**; Industries nav uses **permissions**, not activations |
| **Post-activation activity change** | `POST /api/v1/organisation/module-activations` only (tenant-scoped `access.manage_grants`); RLS allows UPDATE | **Business administrators cannot** change activities via API (tenant grant admin only); **no deactivate route** |
| **Onboarding activity selection** | Stored in `onboarding_sessions.draft_content.activation.industryModules`; Review UI + server gate (`industry_modules_required`) | Model A/B **business-activation** API not wired from PWA `?arrangement=` links; activate button still requires tenant `access.manage_grants` in PWA (stricter than server for Model A owner path) |
| **F&B default** | **Removed** in current `resolveIndustryModules` (MB-WP11) | **Hosted/staging legacy data** may still show wrong activations (Acme: F&B only, no construction) |
| **Tenant / legal entity / business** | IMPL-003 hierarchy + ADR-001 Model A/B; multi-business per tenant **supported** | `organisations` table legacy vs `legal_entities`; no unified “company profile” surface |
| **Business lifecycle** | `businesses.status`: `active` \| `archived` in schema; operating-context SQL filters `active` only | **No HTTP/API** to archive/suspend business; **no `suspended`** on businesses; storefront has separate `draft/active/suspended/archived` |
| **Naming / profile updates** | Onboarding draft + one-time activate; org **POST create** only | **No PATCH** for tenant/LE/business names; address/logo mainly **storefront** `publicConfig` |
| **MB-WP11 compatibility** | Operating-business commerce isolation + module eligibility at grant APIs | Activity management must preserve eligibility rules; nav may still show industries user can read but business has not activated |

**Bottom line:** BOMI already has the **data primitive** for multi-activity businesses (`industry_module_activations`) and a **corrected onboarding gate**, but lacks a **governed post-activation activity and identity management** experience. Owner-visible symptoms (Acme classified as F&B, Industries sidebar showing F&B only) are explained by **(a)** permission-based nav, **(b)** missing activity-admin UI, and **(c)** historical/wrong activation rows — not by a single “industry” column on `businesses`.

---

## 2. Current architecture and data relationships

### 2.1 Authority register: `industry_module_activations`

**Migration:** `database/migrations/0002_organisation_hierarchy.sql` (lines 125–142).

| Column | Role |
|--------|------|
| `module_code` | `food_and_beverage`, `hospitality`, `construction` |
| `scope_type` | `legal_entity`, `business`, `brand`, `branch`, `location` |
| `scope_id` | UUID of node |
| `status` | `active` or `withdrawn` |
| Partial unique index | One **active** row per `(tenant_id, module_code, scope_type, scope_id)` |

**Comment in migration:** absence of active row = module off; naming a module does not build product features.

**DB helpers:** `bomi.module_is_active(module_code, scope_type, scope_id)` (same migration).

**Audit:** trigger `industry_module_activations_audit` → `bomi.record_organisation_change()` → `audit_events` (`object_type = industry_module_activations`).

**RLS:** `database/policies/002_organisation_rls.sql` — SELECT/INSERT/UPDATE for active tenant members; **no DELETE**.

### 2.2 Concept separation (IMPL-003 / MB-WP10)

| Concept | Storage / mechanism | Not interchangeable with |
|---------|-------------------|---------------------------|
| **Company / group boundary** | `tenants`, `tenant_memberships` | Business trading identity |
| **Legal registered person** | `legal_entities.name` | Business operating name |
| **Operating unit** | `businesses.name`, hierarchy under LE | Single “industry” enum on business |
| **Registered BOMI industry modules (activities)** | `industry_module_activations` | Permission grants |
| **User authorization** | `*_permission_grants`, `requirePermission` | Module activation |
| **Cross-module routes** | `module_access_grants` + `module_is_active` at grant time | Activity registration |
| **Customer-facing profile** | `commerce_storefronts.public_config`, media | Org hierarchy name fields |

There is **no** `businesses.industry` or `core_activity` column. Product “core business classification” maps to **one or more active activation rows at business scope** (IMPL-003 acceptance).

### 2.3 Organisation hierarchy (implemented)

```mermaid
flowchart TB
  T[tenants]
  TM[tenant_memberships]
  LE[legal_entities]
  B[businesses]
  BR[brands]
  BH[branches]
  L[locations]
  IMA[industry_module_activations]
  T --> TM
  T --> LE
  LE --> B
  B --> BR
  B --> BH
  BR --> BH
  BH --> L
  T --> IMA
  IMA -.->|scope_type + scope_id| B
```

**Ownership (no `business_ownership` table):** `owner_user_account_id` on hierarchy nodes (`businesses`, `legal_entities`, etc.) — ADR-001.

**Legacy:** `organisations` (`0001`) — onboarding may reference `onboarding_sessions.organisation_id`; canonical provisioning uses **`legal_entities`**.

---

## 3. UI routes, API endpoints, permissions, migrations

### 3.1 Business activities — API

| Method | Path | Permission | Behaviour |
|--------|------|------------|-----------|
| GET | `/api/v1/organisation/module-activations` | Session + RLS (active member) | Lists all activations in tenant |
| POST | `/api/v1/organisation/module-activations` | `access.manage_grants` @ **tenant** (`scopeId: null`) | Inserts `status = active` only |

**Implementation:** `apps/server/src/api/organisation.controller.ts` (`listModuleActivations`, `createModuleActivation`).

**Validation:** `packages/validation/src/core-api.ts` — `moduleActivationCreateSchema`.

**Missing:** PATCH/withdraw endpoint; business-scoped activity admin permission; eligibility impact preview.

**Onboarding activation insert:** `apps/server/src/modules/onboarding/application/onboarding-activation.ts` — `insertModuleActivation()` at `POST /api/v1/onboarding/:id/activate`.

**Module eligibility (MB-WP11):** `apps/server/src/modules/organisation/application/module-eligibility.ts` — `activeIndustryModulesAtBusiness`, `assertPermissionsEligibleAtScope`; used in `custom-grants.ts`, `apply-role-template.ts`; flag `BOMI_ENFORCE_MODULE_ELIGIBILITY` (default on).

### 3.2 Business activities — PWA

| Route / component | Role |
|-------------------|------|
| `/onboarding/[id]/review` + `OnboardingIndustryActivitiesForm` | **Only** dedicated UI to set `activation.industryModules` (PATCH onboarding draft) |
| `/management/access` | GET activations for grant **filtering** (MB-WP11); **no** add/withdraw UI |
| Dashboard `/` | Metric “active modules” from GET module-activations |
| **Industries sidebar** | `apps/web/src/components/app-frame/nav-config.ts` → static `/food-and-beverage`, `/hospitality`, `/construction` |
| Nav filter | `apps/web/src/lib/nav-access.ts` — visibility if user holds `food_and_beverage.read`, `hospitality.read`, or `construction.read` **anywhere** — **not** from activations |

**Consequence:** A user with F&B read grant sees **Food & Beverages** in the sidebar even when operating Acme with only construction activated (or wrong F&B activation + construction grants absent). WP11 filters **new grants**, not nav or existing grants.

### 3.3 Onboarding — API and tables

| Artifact | Migration / file |
|----------|------------------|
| `onboarding_sessions`, `draft_content` jsonb | `0015_onboarding_foundation.sql` |
| Submit/approve enforcement | `0016_onboarding_wp02_enforcement.sql` |
| `onboarding_activation_outcomes` | `0019_onboarding_activation.sql` |
| Controller | `apps/server/src/api/onboarding.controller.ts` — prefix `api/v1/onboarding` |
| Orchestration | `apps/server/src/modules/onboarding/application/onboarding.ts` |
| Activate | `onboarding-activation.ts` — `activateOnboardingSession` |

**Draft path for activities:** `draft_content.activation.industryModules` (string array).

**Persistence to canonical register:** Only on **activate** → rows in `industry_module_activations`.

**PWA routes:** `/onboarding`, `/onboarding/new`, `/onboarding/[id]/{business,locations,people,review}` — see `apps/web/src/app/(app)/onboarding/`.

**Readiness:** `apps/web/src/lib/onboarding-draft-readiness.ts` — requires ≥1 module before activate.

### 3.4 Model A / Model B — business activation

| Artifact | Path |
|----------|------|
| Table `business_activation_requests` | `database/migrations/0093_multi_business_scope_and_provisioning.sql` |
| Service | `apps/server/src/modules/organisation/application/business-activation.ts` |
| API | `apps/server/src/api/business-activation.controller.ts` — `api/v1/business-activations` |
| PWA entry | `/businesses/add` → links `/onboarding/new?arrangement=group|independent` |
| **Gap** | `onboarding/new/page.tsx` **does not** read `arrangement` or call `business-activations` |

**Model A completion:** `completeModelAActivationAfterOnboarding` after onboarding activate (starter grants).

**Model B provision:** `provision_independent_tenant_for_initiator` — creates **tenant + membership**; hierarchy expected via **separate onboarding in new tenant**.

### 3.5 Naming and profile — create vs update

| Entity | Create API | Update API | Primary PWA |
|--------|------------|------------|-------------|
| Tenant `legal_name` | Model B provision only | **None** | Read-only in session |
| Legal entity `name` | POST `/organisation/legal-entities` | **None** | Onboarding draft → activate |
| Business `name` | POST `/organisation/businesses`; activate | **None** | Onboarding `business` page |
| Brand / branch / location | POST organisation/* | **None** | Onboarding locations |
| Storefront address/logo | PATCH `/commerce/storefronts/:id` | Same | `/storefront` setup |
| Person legal name | PATCH workforce member | Workforce, not company |

**PWA proxy:** organisation PATCH limited; hierarchy name PATCH **not** exposed — `apps/web/src/app/api/bomi/[...path]/route.ts`.

### 3.6 Lifecycle status fields (distinct lifecycles)

| Entity | Status values | API transition |
|--------|---------------|----------------|
| `businesses` | `active`, `archived` | Insert always `active`; **no update API** |
| `tenants` | `active`, `suspended` | **No update API** |
| `tenant_memberships` | `active`, `suspended`, `revoked` | PATCH `organisation/directory/memberships/:id` |
| `business_activation_requests` | incl. `suspended`, `failed`, … | Business activation flow only |
| `onboarding_sessions` | many workflow states + `activated` | Onboarding transitions |
| `commerce_storefronts` | `draft`, `active`, `suspended`, `archived` | PATCH storefront |
| `industry_module_activations` | `active`, `withdrawn` | UPDATE via RLS; **no app withdraw route** |

**Operating context:** `bomi.authorised_operating_contexts()` / `actor_may_operate_business` require `businesses.status = 'active'` and `tenants.status = 'active'` — `0092`, `0093`.

**Commerce WP11:** Filters by operating business id — **not** by `businesses.status`.

---

## 4. Tenant / legal entity / business — precise meanings (current implementation)

### A. Tenant

- **Represents:** A BOMI **security and administration boundary** — one Postgres RLS partition (`bomi.current_tenant_id()`), shared `tenant_memberships`, shared permission catalogue instance.
- **Label:** `tenants.legal_name` (group legal name); not automatically renamed when a business rebrands.
- **Can contain:** Multiple `legal_entities` and multiple `businesses` (Model A).
- **“Owner”:** No `tenants.owner_id`; control via **memberships + grants** (`access.manage_grants`, `shared.initiate_business_activation`, etc.).

### B. Legal entity

- **Represents:** Registered legal person **within a tenant** (`legal_entities` scoped by `tenant_id`).
- **Relationships:** One tenant → many legal entities; each business references **one** `legal_entity_id`.
- **Multiple businesses under one LE:** **Supported** (multiple `businesses` rows same `legal_entity_id`).
- **Administration:** Node `owner_user_account_id`; grants at LE scope possible; no separate LE-admin permission code beyond hierarchy grants.

### C. Business

- **Represents:** **Operating unit** under tenant (and LE): trading operations, modules, storefront, orders, workforce scoping, operating context.
- **Name:** `businesses.name` — set from onboarding `operatingName` or POST body; can differ from `legal_entities.name`.
- **Per-business:** Industry activations (at business scope in practice), grants, storefront, commerce, module data — **when operating context is set** (MB-WP09–11).
- **Multiple businesses, different names and activities:** **Supported** (e.g. D Sams F&B + Acme intended construction under same tenant).

### D. Ownership and access

| Question | Answer (evidence) |
|----------|-------------------|
| Who owns a tenant? | Collective control via memberships + tenant-scoped duties; no single owner column |
| Who owns a business? | `businesses.owner_user_account_id` (node owner) |
| Tenant admin vs business admin | `access.manage_grants` may be tenant-wide or scoped; grant admin at tenant can manage all businesses |
| Same user, multiple businesses | Yes — `GET /api/v1/auth/operating-contexts`, PWA `BusinessContextSwitcher` |
| Tenant isolation | Session tenant id + RLS; operating business header validated server-side |

---

## 5. Four organisational scenarios

```mermaid
flowchart LR
  subgraph S1[Scenario 1 - Independent company]
    T1[New tenant]
    LE1[Legal entity]
    B1[Business]
    T1 --> LE1 --> B1
  end
```

| Scenario | Supported? | How today | Gaps |
|----------|------------|-----------|------|
| **1 — Independent company** | **Yes** | Model B: `business-activations` provision tenant → onboarding in new tenant → activate creates LE/business/modules | PWA Model B not fully wired from `/businesses/add` |
| **2 — Multiple businesses, one tenant** | **Yes** | Model A: extra onboarding activate in host tenant; `business_activation_requests` | Activity/profile edit post-hoc missing |
| **3 — Multiple activities, one business** | **Yes** (data model) | Multiple `industry_module_activations` rows per `business` id | UI to add/withdraw after activation missing |
| **4 — Multiple legal entities, one tenant** | **Yes** | Multiple `legal_entities`; businesses FK to LE | No UI to manage LE portfolio; onboarding optional `organisationId` on new draft |

---

## 6. Onboarding draft/session lifecycle (summary)

**Statuses:** `draft` … `approved` → `activated` (`0015`).

**Editable draft (server):** `draft`, `in_progress`, `saved`, `clarification_required` (`onboarding.ts`).

**Review page:** Also allows editing activities when `approved` (before activate) — `review/page.tsx`.

**Entity creation order on activate** (`onboarding-activation.ts`):

1. `legal_entities` ← `draft.business.legalName`  
2. `businesses` ← `operatingName`  
3. `brands`, `branches`, `locations`  
4. `industry_module_activations` per selected module  
5. Role templates / bootstrap grants  
6. Session → `activated`, scope → business  
7. Optional Model A request → `active` + starter grants  

**Idempotency:** `onboarding_activation_outcomes`.

---

## 7. WP01 answers — post-activation activity management (current)

| # | Question | Finding |
|---|----------|---------|
| 1 | Where stored? | `industry_module_activations`; draft copy in `onboarding_sessions.draft_content` until activate |
| 2 | Authoritative register? | **Yes** for “module on for node”; IMPL-003 acceptance |
| 3 | Industries sidebar source? | **Permission codes** in `nav-access.ts`, not activations |
| 4 | Existing API/UI for add/edit/deactivate? | POST add (tenant grant admin); **no withdraw API**; **no post-activation UI** |
| 5 | Business admin change activities? | **No** — POST requires tenant-scoped `access.manage_grants` |
| 6 | Tenant owner across businesses? | User with tenant `access.manage_grants` can POST activation for any `scope_id` in tenant |
| 7 | Business admin restricted to own business? | **Not applicable** — no business-scoped activity API |
| 8 | Audited? | **Yes** DB audit on INSERT/UPDATE; not in grant-audit PWA filter (`access-admin.server.ts`) |
| 9 | Effect on eligibility, grants, nav? | WP11: new grants/templates checked against activations; **existing grants not auto-withdrawn**; nav unchanged |
|10 | Suspend/reactivate activity? | Schema `withdrawn`; **no product operation** |

**Conclusion:** Onboarding Review is **not** post-activation management. **Authorized tenant grant administrators** can add modules via API only; **cannot** deactivate via API; **business administrators** cannot manage activities through supported product paths.

---

## 8. WP02 — Recommended activity-management capability (proposal)

**Placement:** **`/management/business` or `/settings/business`** (new) — “Business profile” with subsection **Registered activities** (operating context = selected business). Tenant-wide administration links from `/management` for users with tenant `access.manage_grants`.

**Capabilities:**

| Action | Proposal |
|--------|----------|
| List activities | Read activations at **business** scope for operating business |
| Add activity | POST → extend API with business-scoped permission e.g. `shared.manage_business_activities` **or** delegate tenant admin; owner confirmation step for net-new module |
| Deactivate (withdraw) | PATCH `module-activations/:id` → `status = withdrawn` — **never** DELETE |
| Impact preview | Count active grants whose permission codes fail `permissionEligibleForActiveModules` after proposed set; list affected nav modules |
| History | Surface `audit_events` where `object_type = industry_module_activations` and payload scope matches business |
| Grants on deactivate | **Do not delete**; mark **ineligible for new operations** under WP11; optional policy to auto-**withdraw** grants (owner decision — separate ticket) |
| Reactivate | New INSERT or UPDATE to `active` if unique index allows |

**Distinguish in UX copy:**

- Legal / trading description (text profile).  
- **Registered activities** (activation rows).  
- **Enabled modules** (same rows — BOMI industry modules).  
- **User permissions** (grants).

**Change types for implementation planning:**

| Item | UI | API | DB | Permissions | RLS | Hosted remediation |
|------|----|-----|-----|-------------|-----|-------------------|
| Activity list/withdraw/add UI | New | Extend | Maybe new duty | Yes | Policy review | Acme Track A separate |
| Impact preview | New | New read-only endpoint | No | Yes | No | No |
| Nav sync to activations | New filter | Optional | No | No | No | No |

---

## 9. WP03 / WP04 — Onboarding investigation and design

### WP03 — Precise answers

| # | Question | Answer |
|---|----------|--------|
| 1 | Stored in draft? | **Yes** — `draft_content.activation.industryModules` |
| 2 | In session row? | **Yes** — inside `draft_content` on `onboarding_sessions` |
| 3 | Only Review tab? | **Editable on Review**; can PATCH from Review component; not on `business` page |
| 4 | Persistent activity record | On **`POST .../activate`** only |
| 5 | Multiple activities? | **Yes** — array; server dedupes |
| 6 | Survives save/refresh? | **Yes** — part of draft revision |
| 7 | Change before activation? | **Yes** while draft editable (+ Review when `approved`) |
| 8 | Wrong activity at activate? | Creates **wrong** activation rows; fix requires post-activation capability or hosted remediation |
| 9 | Model A vs B? | Same draft/activate path; differs in `business_activation_requests` + provisioning |
|10 | F&B default? | **No** in current code — empty → `400 industry_modules_required` |

**PWA vs API:** Review form PATCH aligns with server activation requirements post-WP11.

### WP04 — Recommended onboarding UX

**Session is the correct place** for **new business** activity selection (already partially implemented).

**Suggested sequence (align to existing screens):**

1. Scope / legal entity reference — `/onboarding/new`  
2. Business identity — `/onboarding/[id]/business` (legal + operating name)  
3. **Activities** — **new step or prominent section** before Review (not only Review footer) — multi-select checkboxes  
4. Locations / people / bootstrap admin — existing  
5. Review — confirm structure + activities  
6. Approve → Activate  

**Three operations (must not conflate in copy):**

| Operation | Entry | Outcome |
|-----------|-------|---------|
| New tenant (Model B) | `/businesses/add` → provision + onboarding in new tenant | New tenant |
| New business (Model A) | `/businesses/add` → activation request + host onboarding | New `businesses` row |
| New activity on existing business | **Future** business settings | New activation row only |

**Wire Model A/B:** PWA should call `POST /api/v1/business-activations` and link session per `0093` before activate.

---

## 10. WP06 / WP07 — Business lifecycle

### WP06 — Current support

| Desired state | In schema? | Enforced? |
|---------------|------------|-----------|
| Draft / pending | Onboarding + `business_activation_requests` | Yes |
| Active | `businesses.active` | Operating context |
| Suspended | **Not on businesses** | N/A |
| Deactivated/archived | `businesses.archived` | Would drop from operating contexts **if set** |
| Archived records | Partial | RLS still member-based |

**Effects today if `businesses` archived manually in DB:**

- Hidden from switcher (`authorised_operating_contexts`).  
- Operating header rejected.  
- Storefront may still be **active** (separate status).  
- Orders/commerce operator APIs use operating context — inconsistent until coordinated.

### WP07 — Recommended lifecycle model (minimal)

| State | Meaning | New ops? |
|-------|---------|----------|
| `active` | Normal operations | — |
| `suspended` | **Add** to businesses OR reuse storefront suspend + new business flag | Block new transactions; optional read-only |
| `archived` | Permanent closure | No new ops; history retained |

**Requirements mapping:**

- API: `POST /organisation/businesses/:id/lifecycle` with `access.manage_grants` or new `shared.manage_business_lifecycle` + **tenant owner** for archive.  
- Coordinated: auto-suspend storefronts, pause workers scoped to business, show banner in switcher.  
- **Tenant suspend:** separate `PATCH` tenant status — cascades login/labels, not “deactivate all businesses one by one”.  
- Audit: extend `record_organisation_change` on `businesses` UPDATE (already triggered).

---

## 11. WP08 / WP09 — Naming and profile

**Current:** Names set at onboarding activate or organisation POST; storefront holds customer-facing fields.

**Recommended surfaces:**

| Information | Location |
|-------------|----------|
| Tenant legal name | **Tenant settings** (new) — tenant-scoped admin |
| Legal entity registered name | **Legal entity management** under group admin |
| Business trading name | **Business profile** (operating context) |
| Display / brand | **Brands** + storefront template |
| Address / contact | Locations label + storefront `publicConfig` |
| Logo | Storefront media (today) |

**Rules:** PATCH with audit; stable UUIDs; slug change **explicit** (storefront); receipts keep historical names via transaction snapshots where they exist.

---

## 12. WP10 — Security and governance

| Topic | Requirement |
|-------|-------------|
| Permissions | New duties: `shared.manage_business_activities`, `shared.manage_business_lifecycle`, `shared.manage_tenant_profile` — seed in migrations |
| Tenant vs business admin | Tenant owner / `access.manage_grants` @ tenant for cross-business; business-scoped variants for profile + **read-only** activity list |
| API | All mutations `requirePermission` + operating-business assert where business-scoped |
| RLS | Existing member checks; add policy tests for new UPDATE paths |
| Audit | Reuse `audit_events`; include activity and lifecycle in Evidence UI filters |
| MB-WP11 | Activity withdraw must interact with eligibility; commerce isolation unchanged |
| Hybrid deployment | Independent BFFs unchanged; shared PWA uses same organisation APIs |

---

## 13. Gaps and root causes

1. **No post-activation activity UI** — activations only at onboarding + obscure POST.  
2. **Industries nav decoupled from activations** — permission any-of rule.  
3. **Historical F&B default + onboarding gaps** — wrong rows on staging (Acme).  
4. **Model A/B PWA incomplete** — `arrangement` query ignored.  
5. **No org name/lifecycle PATCH APIs** — IMPL-003 create-only HTTP surface.  
6. **Business `archived` vs storefront `suspended`** — dual lifecycles unsynchronized.  
7. **Grant audit UI omits activation audits** — operators cannot see activity history in Access page.

---

## 14. Proposed implementation work packages (coordinated, minimal count)

| ID | Package | Scope | Depends on |
|----|---------|-------|------------|
| **CI-01** | **Hierarchy & identity clarity** | In-app glossary, ADR cross-links, operating-context labels (legal vs trading) | None |
| **CI-02** | **Onboarding completion** | Wire Model A/B to `business-activations`; dedicated Activities step; align PWA activate gate with Model A owner path | CI-01 |
| **CI-03** | **Post-activation activity management** | Withdraw/add API, business settings UI, impact preview, audit in Evidence; optional nav filter by activation | WP11 live; **Track A remediation separate** |
| **CI-04** | **Organisational profile PATCH** | Tenant/LE/business name updates with audit; permission matrix | CI-01 |
| **CI-05** | **Business lifecycle** | `suspended`/`archived` transitions, storefront coordination, switcher messaging | CI-04 |
| **CI-06** | **Tenant lifecycle** | Tenant suspend API + UI; distinct from business suspend | CI-05 |
| **CI-07** | **Hosted data reconciliation** | Owner-signed scripts for Acme activations/grants; not bundled with feature deploy | Owner mandate only |

**Suggested order:** CI-01 → CI-02 → CI-03 → CI-04 → CI-05 → CI-06; CI-07 in parallel with CI-03 when owner ready.

---

## 15. Migration, compatibility, and acceptance gates

| Package | Migrations? | Back-compat risk |
|---------|-------------|------------------|
| CI-03 | Optional new permission codes | Withdraw changes eligibility immediately when enforcement on |
| CI-05 | May add `suspended` to businesses CHECK | Needs deploy + API before UI |
| CI-07 | **Hosted DML only** | Wrong order breaks eligibility demos |

**Staging/production gates (each package):**

- Disposable HTTP + RLS tests for new endpoints.  
- Staging read-only audit SQL before/after hosted remediation.  
- No production promotion without owner acceptance on lifecycle + activity withdraw behaviour.

**Test criteria (examples):**

- Activate with multiple modules → N activation rows.  
- Withdraw module → new grant rejected with `permission_not_eligible`; existing grants documented.  
- Archive business → not in operating contexts; storefront suspended when policy on.  
- Rename business → IDs stable; historical order references unchanged.

---

## 16. Dependencies and explicit owner decisions

| Decision | Options |
|----------|---------|
| Acme remediation | Withdraw F&B, activate construction, grant review — **Track A** |
| Deactivate activity: grant policy | Leave grants vs auto-withdraw vs ineligible-only |
| Who may add activity? | Tenant admin only vs business owner duty |
| Nav visibility | Permissions only vs intersection with activations |
| Business `suspended` vs storefront `suspended` | Single action vs coordinated pair |
| Legal entity edits | Who may change registered name post-incorporation |

---

## 17. Functionality classification

| Capability | Status |
|------------|--------|
| Multi-business per tenant | **Confirmed** |
| Multi-module per business (schema) | **Confirmed** |
| Onboarding activity selection + server gate | **Confirmed** (WP11) |
| POST module activation (tenant + business-scoped grant admin) | **Implemented locally (CI-03; staging deployment pending)** |
| Withdraw / reactivate API + impact preview + audit history + PWA (`/management/access`) | **Implemented locally (CI-03; staging deployment pending)** — see `BOMI-CI-03-IMPLEMENTATION-AND-LOCAL-ACCEPTANCE-001.md` |
| Industries nav reflects activities | **Deferred (CI-03.1)** (currently permission-based) |
| Model A/B end-to-end PWA | **Partial** (API yes, UI wiring no) |
| Business archive/suspend API | **Proposed** (schema partial) |
| Org rename after creation | **Proposed** |
| MB-WP11 eligibility + CI-03 P-1/P-2 enforcement (`0095`) | **Confirmed (MB-WP11 staging) / Implemented locally (CI-03 `0095`; staging deployment pending)** |

---

## 18. Final decision summary (direct answers)

1. **Can an authorized user change core activities after activation?**  
   **Yes (implemented locally under CI-03; staging/production release pending separate approval):** both **tenant-scoped** and **business-scoped** holders of `access.manage_grants` can **register** (`POST /api/v1/organisation/module-activations`), **preview withdrawal impact** (`GET /api/v1/organisation/module-activations/impact-preview`), **withdraw and reactivate** (`PATCH /api/v1/organisation/module-activations/:id`), and inspect **activity audit history** (`GET /api/v1/organisation/module-activations/history`) via API and `/management/access` (`RegisteredActivitiesPanel`), with P-1 grant preservation + immediate ineligibility enforcement (`0095`) and P-2 explicit audited revocation. Hosted staging still runs the pre-CI-03 build until `0095` and the CI-03 release are separately approved.

2. **Where should this live?**  
   **Business profile / business settings** → **Registered activities**, plus tenant admin oversight for cross-business governance.

3. **Activity selection in onboarding?**  
   **Yes** — in the **onboarding session draft**, best as a **dedicated step before Review**; persists on activate to `industry_module_activations`.

4. **What is a Tenant?**  
   An **independently administered security boundary** (RLS, memberships, catalogue) that may contain **multiple legal entities and businesses**.

5. **What is a Legal Entity?**  
   A **registered legal person record within a tenant**; parent of one or more businesses.

6. **What is a Business?**  
   An **operating unit** (trading name, modules, storefront, operations) under a tenant and legal entity; **operating context** target for WP09–11.

7. **Multiple named businesses, different activities, one tenant?**  
   **Yes** — supported (Model A).

8. **Deactivate and reactivate a business?**  
   **Not via product APIs.** Schema allows `archived`; operating context excludes non-`active`. **No** suspend/reactivate workflow.

9. **Where change names today?**  
   **Before activation:** onboarding draft pages. **After activation:** **no** supported org rename APIs; **storefront** config for public-facing fields only.

10. **Target experience?**  
    Clear hierarchy labels; onboarding with explicit multi-activity choice; **business settings** for activities and profile; **governed lifecycle** (suspend/archive); tenant settings for group; audits visible in Evidence; nav aligned with registered activities.

11. **Reconcile before implementation?**  
    **Hosted activations/grants (Acme)** via owner Track A; **wire Model A/B PWA**; decide grant policy on activity withdraw; clarify nav vs permissions.

12. **Smallest work packages?**  
    **CI-01 … CI-07** in §14 — six engineering packages plus **separate hosted reconciliation**.

---

## 19. Evidence index (primary)

| Area | Files |
|------|-------|
| Activations schema | `database/migrations/0002_organisation_hierarchy.sql` |
| RLS | `database/policies/002_organisation_rls.sql` |
| Organisation API | `apps/server/src/api/organisation.controller.ts` |
| Onboarding activate | `apps/server/src/modules/onboarding/application/onboarding-activation.ts` |
| Module eligibility | `apps/server/src/modules/organisation/application/module-eligibility.ts` |
| Multi-business | `database/migrations/0092_*.sql`, `0093_*.sql`, ADR-001 |
| PWA nav | `apps/web/src/lib/nav-access.ts`, `nav-config.ts` |
| Onboarding UI | `OnboardingIndustryActivitiesForm.tsx`, `onboarding-draft-readiness.ts` |
| MB-WP10/11 | `BOMI-MULTI-BUSINESS-BUSINESS-ACTIVITY-MODULE-ELIGIBILITY-INVESTIGATION-001.md`, WP11 reports |
| IMPL contract | `docs/implementation/BOMI-IMPL-003.md` |

---

*End of investigation. Implementation, migrations, hosted corrections, and deployment require separate owner mandates.*