# MB-WP10 — Business activity classification, module eligibility & permission alignment

**Programme:** BOMI Multi-Business Enablement  
**Workstream:** Business activity and module governance  
**Date (UTC):** 2026-12-31  
**Mode:** Read-only investigation (no application, migration, or hosted data changes)  
**Baseline:** `main` after MB-WP09 merge (`6a9c898` application payload; doc tip `581fbc9`)  
**Author:** Engineering investigation (agent)

---

## 1. Executive summary

The owner concern observed on **`/management/access`** — module or permission choices that do not match the active construction business — is **architecturally expected given the current implementation**, not a one-off UI bug.

BOMI’s accepted organisation model (**IMPL-003**, **ADR-001**) deliberately separates:

1. **What industry modules are turned on for a node** — rows in `industry_module_activations` (exact node; no inheritance).
2. **Who may do what** — permission grants in module-specific `*_permission_grants` tables, scoped to tenant or hierarchy nodes.
3. **Cross-module data routes** — `module_access_grants` (source module → target module, read/write).

There is **no first-class “business activity” or “industry classification” field** on `businesses`. “Activity” in product language maps to **one or more activated industry modules** (`food_and_beverage`, `hospitality`, `construction`), optionally at business scope.

**Eligibility vs authorization (critical distinction):**

| Concept | Meaning today | Enforced where |
|--------|----------------|----------------|
| **Module eligibility** | Module is *on* for a node (`industry_module_activations.status = 'active'`) | Operational writes on industry tables via `bomi.module_is_active`; **module-access grant create** via API + `module_is_active` |
| **Permission authorization** | Actor holds an active grant row for a permission code at a scope | RLS + `requirePermission` / grant-administration triggers |

**Gaps relative to principles A–E:**

- **UI:** “Grant module access” lists all three industry modules from a **static constant**, ignoring activations loaded for the page (`INDUSTRY_MODULE_OPTIONS` in `apps/web/src/lib/access-admin.server.ts`; form in `apps/web/src/app/(app)/management/access/page.tsx`).
- **UI:** “Grant permissions” (`AccessGrantForm` + `PermissionPicker`) shows the **full grantable catalogue** at business scope with **no filter** by `duty_scope` or active modules (`apps/web/src/components/PermissionPicker.tsx`).
- **API:** `POST .../permission-grants` (`grantCustomPermissions`) does **not** call `module_is_active`; hospitality/F&B/construction **permission rows can be inserted** for a business without that module active (triggers enforce `access.manage_grants`, not module eligibility).
- **Onboarding:** If `draft.activation.industryModules` is empty, activation **defaults to `food_and_beverage` only** (`resolveIndustryModules` in `onboarding-activation.ts`). PWA activation draft does not set `industryModules` (verified: no references under `apps/web/src`).

**Verdict:** The observed dropdown behaviour is primarily an **incomplete implementation / contract–product gap**, not a regression from MB-WP09. MB-WP09 correctly tightened **operating-business list filters** for grants and directory; it did **not** introduce activity-based module eligibility. ADR-001 and IMPL-003 already describe activations; they do **not** require UI filtering by activation, nor a separate activity taxonomy.

**Recommendation (summary):** Adopt **“registered industry modules = business activities”** as the v1 activity model (no new taxonomy table required initially). Add an explicit **activity-to-permission eligibility layer** (catalogue metadata + API + optional DB guard) distinct from grant authorization. Filter access-admin UI by **active modules at selected business**; separate **tenant-wide** administration from **business-scoped** grant UX. Plan **hosted backfill / owner confirmation** for businesses that received wrong default activations.

---

## 2. Observed problem and reproduction path

### 2.1 Owner report

While operating in a **construction** business context on **People & Administration → Access** (`/management/access`), the **Grant module access** block exposes industry module choices (e.g. Hospitality) that appear unrelated to that business.

Staging deployments cited by owner: Render `581fbc9` (live), prior `6a9c898`; Vercel on matching `main`.

### 2.2 Verified UI path (repository evidence)

| Step | Behaviour |
|------|-----------|
| Open `/management/access` | Requires tenant-scoped `access.manage_grants` (`nav-access.ts` marks `/management/access` with `tenantScope: true`). Page still respects **operating business** for lists and some selectors (MB-WP09). |
| Section **“Grant module access”** | `ApiForm` with `sourceModule` / `targetModule` selects built from `INDUSTRY_MODULE_OPTIONS.map((m) => m.id)` — always three values. Defaults: `food_and_beverage` → `hospitality`. |
| Same page loads `GET /api/v1/organisation/module-activations` | Builds `activeModulesAtBusiness` — used only in a **summary sentence**, not to filter selects. |
| Section **“Grant permissions”** (`AccessGrantForm`) | `GET /api/v1/organisation/permissions` returns full catalogue; `PermissionPicker` filters only tenant vs business rules for commerce — **not** by module activation. |

### 2.3 What “Source module” / “Target module” mean (verified)

Per IMPL-003 and page copy: these name **cross-module access routes**, not “the business’s industry” nor “permission namespaces” in general.

- **Source module:** module whose records are shared **from**.
- **Target module:** module that may read/write **into** the source (per `module_access_grants.action`).
- Both must be **active at the same business node** for `POST module-access-grants` (`bomi.module_is_active` in `organisation.controller.ts`).
- Activating modules does **not** create grants; grants are separate (`packages/permissions/src/module-access.ts` documents this).

**Common confusion:** Operators may interpret dropdown labels as “assign Hospitality permissions.” That is the **other** form (`Grant permissions` → `permission-grants`), which uses permission **codes** (`hospitality.read`, etc.), not module pair codes.

### 2.4 Hosted activation state (unresolved)

Repository analysis does not query staging Postgres. **Unresolved without read-only hosted inspection:**

- Whether Acme (`283da677-d491-4140-895e-de6eee730f46`) has only `construction` active vs accidental `food_and_beverage` default from onboarding.
- Whether D Sams (`4f7342ef-3379-48dc-94df-ec7c6329c752`) has expected F&B activation only.

Evidence script (not run in this investigation): `scripts/hosted/mb-wp09-staging-acceptance.mjs` + SQL on `industry_module_activations`.

---

## 3. Existing contract requirements

### 3.1 IMPL-003 (accepted organisation package)

`docs/implementation/BOMI-IMPL-003.md`:

- Business has **no industry column**; modules recorded in `industry_module_activations`.
- A node may have **one, two, or all three** modules; absence = off.
- One business may run **more than one industry**; model must **not** store a single industry as the only classification.
- Cross-module access is a **separate audited grant**; activation alone does not imply cross-module rights.

### 3.2 ADR-001 (Multi-Business Enablement)

`docs/architecture/BOMI-MULTI-BUSINESS-ENABLEMENT-ADR-001.md`:

- Model A/B representation, operating context, activation via extended onboarding draft.
- Does **not** define activity taxonomy beyond module activations.
- **Non-goals:** second permission engine; new generic business-party tables.

### 3.3 Domain register

`docs/domains/industry-modules.md`:

- Three approved industry packages (F&B P11, Hospitality P12, Construction P13).
- **Product examples** of multi-module businesses (hotel + bakery; construction + accommodation).
- Does not define enforcement rules for access UI.

### 3.4 Multi-Business programme (WP04 matrix)

`docs/implementation/BOMI-MULTI-BUSINESS-WP04-MODULE-MATRIX-001.md` documents **operating-context isolation** per route class (V-B vs V-G), **not** module eligibility for grant administration.

### 3.5 MB-WP07 / 08 / 09 (implementation trajectory)

| Release | Relevance to WP10 |
|---------|-------------------|
| **WP07** | Operating context + migrations 0092–0094; activation APIs |
| **WP08** | Recruitment/structure lists scoped; access admin still tenant-wide grant visibility |
| **WP09** | Directory, grant lists, module grant forms scoped to operating business; **tenant-wide grants preserved** |

**Cross-cutting investigation** (`BOMI-MULTI-BUSINESS-CROSS-BUSINESS-PEOPLE-ADMIN-INVESTIGATION-001.md`) classified access admin under **legitimate tenant-wide (A)** vs missing operating filters **(D)**. WP09 narrowed **(D)** for lists; **eligibility** was out of scope.

### 3.6 Deferred / future direction

- `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-CONFIGURATION-REVIEW-001.md`: optional **industry profiles**; “no industry on business.”
- Programme Gate E (WP05): construction templates + multi-module activation hook — **in progress**, not eligibility enforcement.
- Functional spec (future): AI may **suggest** activations; human approval required — **not implemented**.

### 3.7 Contract vs owner principles A–E

| Principle | Contract support | Gap |
|-----------|------------------|-----|
| **A** Explicit activities | Modules as activations; multi-module allowed | No “core vs additional” metadata; no owner confirmation UX for extra modules |
| **B** Activities → modules | Implicit 1:1 module identity | No catalogue linking **shared** duties (workforce, finance) to activities |
| **C** Permissions independent | Yes — grants separate | Eligibility not tied to grants |
| **D** Tenant admin meaningful | Tenant-wide `access.manage_grants` | No consolidated “activities per business” admin view |
| **E** Business admin constrained | Partial — `module_is_active` on industry **data** writes | Not on permission grant inserts; UI unconstrained |

**Classification of observed issue:** **Design inconsistency + incomplete implementation** relative to owner principles; **not** a stated regression against ADR/IMPL-003 (which never promised filtered grant UI).

---

## 4. Existing implementation and authoritative data sources

### 4.1 Schema authority

| Entity | Table / object | Authority |
|--------|----------------|-----------|
| Tenant | `tenants` | IMPL-001/002 |
| Business | `businesses` | No activity column (`0002_organisation_hierarchy.sql` comment L76–77) |
| Module on node | `industry_module_activations` | `module_code` ∈ {`food_and_beverage`,`hospitality`,`construction`}; scope = hierarchy node |
| Permission catalogue | `permissions` | `duty_scope` ∈ {`shared`, module codes}; not writable by `bomi_app` |
| Access admin grant | `access_permission_grants` | `access.manage_grants` only via access-grants endpoint |
| Module permission grant | `*_permission_grants` (per prefix) | Via `permission-grants` API |
| Cross-module grant | `module_access_grants` | Source/target module + action + scope |
| Operating context | GUC `bomi.operating_business_id` | 0092/0093 |
| Business addition | `business_activation_requests` + onboarding | 0093; arrangement in draft |

Prisma mirrors: `database/prisma/schema.prisma` (`Business`, `IndustryModuleActivation`).

### 4.2 Application sources

| Concern | Location |
|---------|----------|
| Activation on onboarding | `apps/server/src/modules/onboarding/application/onboarding-activation.ts` |
| Role templates | `apps/server/src/modules/organisation/application/role-templates.ts` |
| Custom grants | `apps/server/src/modules/organisation/application/custom-grants.ts` |
| Grant table routing | `apps/server/src/modules/organisation/application/permission-grant-table.ts` |
| Organisation API | `apps/server/src/api/organisation.controller.ts` |
| Access PWA | `apps/web/src/app/(app)/management/access/page.tsx` |
| Module labels | `apps/web/src/lib/access-admin.server.ts` |
| Nav visibility | `apps/web/src/lib/nav-access.ts` (permission-based, **not** activation-based) |
| Shared types | `packages/contracts`, `packages/permissions/src/module-access.ts`, `packages/validation/src/core-api.ts` |

### 4.3 Database enforcement highlights

- `bomi.module_is_active(module_code, scope_type, scope_id)` — `0002_organisation_hierarchy.sql`.
- Industry operational tables: triggers call `module_is_active` on write (e.g. `0012_hospitality.sql`, `0013_construction.sql`, `0009_food_and_beverage.sql`).
- Grant administration: `bomi.enforce_grant_administration()` — `0006_grant_administration.sql`; checks delegator holds `access.manage_grants` at scope; **does not check module activation** for module permission grant tables.
- RLS: per-table policies (e.g. `006_grant_administration_rls.sql`, `012_hospitality_rls.sql`).

---

## 5. Current activity and module catalogue

### 5.1 Industry modules (only activity register today)

| `module_code` | Product label | Primary permission namespace | Bootstrap role template (onboarding) |
|---------------|---------------|------------------------------|--------------------------------------|
| `food_and_beverage` | Food & beverage | `food_and_beverage.*`, `fb_permission_grants` | `business_fb_operations_admin` (+ pilot templates) |
| `hospitality` | Hospitality | `hospitality.*`, `hospitality_permission_grants` | `business_hospitality_read` |
| `construction` | Construction | `construction.*`, `construction_permission_grants` | `business_construction_operations_admin` |

Allowed set is duplicated in SQL CHECK, contracts, validation, and `INDUSTRY_MODULE_OPTIONS`.

### 5.2 “Shared” operational areas (not industry modules)

Permissions use `duty_scope = 'shared'` or module-specific grant tables for:

- `access.*`, `workforce.*`, `workflow.*`, `evidence.*`, `audit.read`
- `finance.*`, `procurement.*`, `inventory.*`, `asset.*`, `reporting.*`
- `commerce.*`, `recruitment.*`, `ai.*`

These power **Universal Core** capabilities used across industry packages (per IMPL-003 and domain docs).

### 5.3 Activation API

- `GET /api/v1/organisation/module-activations` — list (RLS).
- `POST /api/v1/organisation/module-activations` — requires **tenant**-scoped `access.manage_grants` (`organisation.controller.ts`); inserts active row.
- **No documented withdraw** endpoint in controller (withdrawal would be `status = 'withdrawn'` at DB level — **product gap**).

### 5.4 Navigation vs activation

`nav-access.ts` explicitly states module visibility is **permission any-of**, not activation. A user with `hospitality.read` at D Sams may see hospitality nav even when another business is selected — API/RLS still scope data; nav can mislead.

---

## 6. Activity-to-module mapping matrix (evidence-based proposal)

Legend: **C** = core/shared (typically available when business is active); **I** = industry module must be active; **O** = optional / tenant-level admin.

| Operational area | Permission prefix / grant table | Eligibility rule (proposed) | Evidence today |
|------------------|--------------------------------|-----------------------------|----------------|
| Organisation hierarchy | `shared.manage_organisation` | C — tenant or authorised scope | `permissions.duty_scope = shared` |
| Access administration | `access.manage_grants` | O — tenant-wide and/or business-scoped grants exist | IMPL-018, WP09 |
| Workforce | `workforce.*` | C — any active business | Used across industries |
| Recruitment | `recruitment.*` | C — business-scoped; WP08 operating filter | Not gated by industry module |
| Workflow / forms | `workflow.*` | C | |
| Finance / procurement / inventory | respective `*` | C — heavily used in F&B bootstrap | Construction bootstrap includes subset |
| Reporting / evidence | `reporting.*`, `evidence.*`, `audit.read` | C | |
| Commerce / storefront | `commerce.*` | C — WP04 notes tenant/storefront coupling | |
| Intelligence | `ai.*` | C — tenant/business scoped per task | |
| Food & beverage ops | `food_and_beverage.*` | **I** — `food_and_beverage` active at node | FB triggers use `module_is_active` |
| Hospitality ops | `hospitality.*` | **I** — `hospitality` active | Hospitality triggers |
| Construction ops | `construction.*` | **I** — `construction` active | Construction triggers |
| Cross-module routes | `module_access_grants` | **I** — both modules active at same node | API enforces |
| Grant module access duty | `shared.grant_module_access` | Catalogue only; not same as UI block | `permissions` seed |

**Proposed v1 rule:** Treat each **active `industry_module_activations` row at business scope** as a registered **activity**. Eligible permission codes for business-scoped grants = **C** ∪ permissions whose **duty_scope** matches an active module ∪ prefixes mapped in `grantTableForPermissionCode` (e.g. `hospitality.` iff `hospitality` active).

**Unresolved:** Whether `recruitment`, `commerce`, or `ai` should ever be **excluded** for construction-only businesses — product decision; today they are core.

---

## 7. Current permission and role-template architecture

### 7.1 Grant paths

```mermaid
flowchart TD
  subgraph ui [PWA /management/access]
    A[AccessGrantForm permission-grants]
    B[ApiForm module-access-grants]
  end
  subgraph api [Organisation API]
    PG[POST permission-grants]
    MG[POST module-access-grants]
    AG[POST access-grants]
  end
  subgraph db [Postgres]
    MPT[module permission tables]
    MAG[module_access_grants]
    APG[access_permission_grants]
  end
  A --> PG --> MPT
  B --> MG --> MAG
  AG --> APG
```

### 7.2 Role templates (`role-templates.ts`)

- **Tenant:** `tenant_bootstrap_admin` — access admin + workflow + workforce + audit read.
- **Business F&B:** large operational bundle + business-scoped `access.manage_grants`.
- **Business construction:** construction C1–C3 codes; **no** `access.manage_grants` in template.
- **Business hospitality:** read-focused.

Templates are applied at activation/onboarding; **not re-filtered** when displaying template list for a business without corresponding module.

### 7.3 Effective permissions

`GET .../directory/effective-permissions` (MB-WP09) asserts operating scope; returns grants **without** eligibility filtering by module activation.

---

## 8. Root cause of observed dropdown behaviour

| Layer | Root cause | Severity |
|-------|------------|----------|
| **Grant module access UI** | Static `INDUSTRY_MODULE_OPTIONS`; ignores `module-activations` data | UX / product confusion |
| **Grant permissions UI** | Full catalogue in `PermissionPicker`; no `duty_scope` ∩ active modules | UX + policy gap |
| **API permission-grants** | No `module_is_active` / eligibility check | **Security/policy gap** for principle E |
| **API module-access-grants** | Correctly requires both modules active | Aligned |
| **Onboarding** | Default F&B if `industryModules` empty; PWA omits field | Wrong activations for construction businesses |
| **Contract** | Never required eligibility filtering | Explains absence, not excuse |

MB-WP09 **did not cause** static module lists; it improved operating-business scoping elsewhere.

---

## 9. Recommended target architecture

### 9.1 Conceptual model (v1 — minimal schema change)

1. **Business activity register** = set of **active industry module activations** at **business** scope (withdrawn rows excluded).
2. **Optional metadata (v1.1):** `primary_module_code` on activation batch or business metadata table — **owner decision**; not required if UX clearly lists “Registered activities.”
3. **Module eligibility service** (server):  
   `eligibleModules(businessId)` → module codes  
   `eligiblePermissionCodes(businessId)` → catalogue codes filtered by rules in §6.
4. **Grant authorization** unchanged: delegator must hold `access.manage_grants` at scope; subject membership; conflicts; RLS.

### 9.2 API additions (recommended)

| Endpoint / behaviour | Purpose |
|---------------------|---------|
| `GET .../businesses/:id/eligible-permissions` | Catalogue ∩ eligibility for admin UI + audits |
| Enforce eligibility in `grantCustomPermissions` | Reject ineligible codes with `module_not_active` or `permission_not_eligible` |
| Optional: enforce in `applyRoleTemplate` | Same filter |
| `POST/PATCH .../module-activations/:withdraw` | Owner-authorized activity add/remove with audit |

### 9.3 PWA

- Replace static module selects with **business-aware** component (depends on selected `scopeId`).
- **Grant permissions:** group by namespace; hide or disable ineligible codes with explanation.
- **Business settings** (new or extend organisation): view/add activities; link to IMPL onboarding / activation API.
- Tenant context: show **all businesses’ activities** read-only or editable per `shared.initiate_business_activation` / `access.manage_grants`.

### 9.4 Database (optional hardening)

- Trigger or `grant_write_allowed` extension: for `hospitality_permission_grants`, `fb_permission_grants`, `construction_permission_grants`, require `module_is_active` matching permission prefix at grant scope.
- **Compatibility:** migration period with warn-only mode — **owner gate**.

---

## 10. Tenant-wide versus business-level authority

| Action | Tenant-scoped admin | Business-scoped admin (operating context) |
|--------|---------------------|----------------------------------------|
| View all businesses’ activations | Yes (with grants) | Filtered list under WP09 |
| Add module activation | Yes (`POST module-activations`) | **Today:** same API requires tenant grant — business-only admin cannot |
| Grant permissions | Yes; anchor business for workforce | Yes at business scope; **should** filter by eligibility |
| Grant module access | Yes | Yes at business; **should** filter modules |
| View tenant-wide grant rows | Yes (WP09 keeps tenant rows visible) | Unchanged |
| Initiate Model A business | `shared.initiate_business_activation` | Distinct duty |

**Reconciliation:** Tenant-wide visibility **without** tenant-wide operational data access (ADR-001) remains valid. Eligibility filtering **per target business** when granting at business scope; tenant-wide grants remain for true tenant duties (`audit.read`, `access.manage_grants` at tenant).

---

## 11. Business activation and activity-change lifecycle

### 11.1 Current flows

| Flow | Module selection | Gap |
|------|------------------|-----|
| Initial onboarding activate | `resolveIndustryModules(draft)` | Default F&B; PWA missing input |
| Model A add business | Onboarding draft / activation extension | Arrangement param on PWA not wired (subagent code review — **unresolved in browser**) |
| Post-hoc activation | `POST module-activations` | No PWA; no withdraw |
| Role templates | `businessAdminTemplatesForModules` | Picks templates by activated codes only at activation time |

### 11.2 Recommended lifecycle

1. **Create business:** Owner selects **core activity** (one module) + optional additional modules → writes `industryModules` → activation inserts rows → templates applied.
2. **Add activity:** Owner action → `POST module-activations` → audit → optional prompt to review grants/templates.
3. **Remove activity:** `withdrawn` status → **do not auto-revoke** grants (audit + owner review queue); block **new** ineligible grants; optional flag on effective permission preview.
4. **Permission review artifact:** Report of grants whose codes fall outside new eligibility set.

---

## 12. Security and API enforcement requirements

| Control | Current | Target |
|---------|---------|--------|
| Operating business scope | MB-WP09 ✅ | Maintain |
| `module_access_grants` create | `module_is_active` ✅ | Maintain |
| `permission-grants` create | No eligibility check ❌ | Eligibility + existing admin checks |
| Direct HTTP bypass | Same APIs | Server-side only |
| RLS on industry data | `module_is_active` on writes ✅ | Maintain |
| RLS on grant tables | Membership + grant visibility | Add eligibility trigger (optional) |
| Workers / outbox | Operating GUC MB-WP09 | No change for WP10 |

**Test:** Authenticated `POST permission-grants` with `hospitality.read` at construction-only business must return **4xx** after hardening.

---

## 13. Data migration and compatibility assessment

### 13.1 Known tenant businesses (documentation IDs)

| Business | UUID (investigation doc) | Expected modules (product intent) | Hosted activation rows |
|----------|--------------------------|-----------------------------------|-------------------------|
| D Sams Oven & Table | `4f7342ef-3379-48dc-94df-ec7c6329c752` | F&B (not hospitality storefront module) | **Unresolved** — likely `food_and_beverage` from M2 provisioning docs |
| Acme Building And Construction | `283da677-d491-4140-895e-de6eee730f46` | Construction | **Risk:** default F&B if onboarded without `industryModules` |

### 13.2 Compatibility risks

- Revoking accidental F&B activation on Acme may leave **valid** F&B permission grants if any were created.
- Construction businesses with F&B activation can pass **module_access-grant** API if both modules active — may be **intentional** for hybrid; otherwise withdraw module.
- Role templates already granted at activation — **idempotent**; eligibility change does not remove grants automatically.

### 13.3 Recommended migration approach (not executed)

1. **Read-only audit query** per business: activations vs permission grant namespaces.
2. **Owner confirmation** for corrections.
3. **Data fix:** insert/withdraw `industry_module_activations` + optional grant cleanup ticket.
4. **No schema migration required** for v1 eligibility if using existing activation table.

---

## 14. UX recommendations (WP08)

- **Business creation / onboarding:** Multi-select activities with plain-language labels; show resulting modules and **example** permissions (not auto-grant).
- **Business settings → Activities:** List active/withdrawn modules; “Add activity” calls activation API; explain cross-module grants need ≥2 modules.
- **Access (business context):** Subtitle: “Showing modules registered for {business name}.”
- **Unavailable module:** Tooltip: “Hospitality is not registered for this business. Add it in Business settings (tenant admin).”
- **Tenant admin:** Table of businesses × activities; drill-down to access admin with operating context preset.

---

## 15. Implementation roadmap (proposed engineering mandate)

| WP | Deliverable | Depends on | Risk |
|----|-------------|------------|------|
| **MB-WP10-01** | Eligibility functions + unit tests (`eligibleModules`, `eligiblePermissionCodes`) | — | Low |
| **MB-WP10-02** | API enforcement in `grantCustomPermissions` + role template apply | 01 | Medium (breaks grants if data dirty) |
| **MB-WP10-03** | PWA: dynamic module access form + permission picker filter | 01, GET catalogue or business endpoint | Low |
| **MB-WP10-04** | Onboarding PWA: `industryModules` capture; remove silent F&B default or gate behind explicit choice | Product copy | Medium |
| **MB-WP10-05** | Business activities admin UI + withdraw activation | API for withdraw | Medium |
| **MB-WP10-06** | Optional DB trigger hardening on `*_permission_grants` | Owner approval + backfill | High |
| **MB-WP10-07** | Hosted audit + backfill runbook (D Sams, Acme, construction pilot) | Owner | Operational |
| **MB-WP10-08** | Disposable + HTTP tests for scenarios §16 | 01–03 | — |

**Rollback:** Feature flag `BOMI_ENFORCE_MODULE_ELIGIBILITY=0` on API only; DB triggers disabled separately.

**Acceptance gate:** No production deploy until hosted audit signed and staging browser scenarios pass.

---

## 16. Acceptance criteria and test scenarios

1. **Construction-only business** — Grant UI shows only construction + core; `hospitality.read` grant rejected at API.
2. **Hospitality-only business** — Symmetric.
3. **Dual activity business** — Both module sets eligible; module-access grant allowed when both active.
4. **Multi-business tenant** — Activities differ per business; operating context switches eligibility in UI.
5. **Single-business staff** — Grants only at assigned business; eligibility follows that business.
6. **Multi-business staff** — Same person; grants at two businesses with different eligible sets allowed.
7. **Add activity** — After activating hospitality on construction business, hospitality permissions become grantable; audit row exists.
8. **API bypass attempt** — `POST permission-grants` with ineligible code → 403/400.

Automated: extend `multi-business-tranche3` or new `module-eligibility-http-database.spec.ts`; PWA component tests for filtered options.

---

## 17. Outstanding product decisions (owner)

1. Is **v1 activity model** (= industry module activation) sufficient, or is a separate **activity taxonomy** required (e.g. “General contractor” under Construction)?
2. Should **recruitment**, **commerce**, **ai** be **universal core** or activity-gated?
3. On **activity removal**, auto-revoke grants or review-only workflow?
4. May **business-scoped** `access.manage_grants` holders add activities, or **tenant-only**?
5. **`primary` vs `additional` activity** — metadata needed for UX/reporting?
6. Hybrid **construction + hospitality** on Acme-like businesses — intentional default or data fix only?

---

## 18. Evidence index (files, routes, objects)

### Documentation

- `docs/implementation/BOMI-IMPL-003.md`
- `docs/architecture/BOMI-MULTI-BUSINESS-ENABLEMENT-ADR-001.md`
- `docs/domains/industry-modules.md`
- `docs/implementation/BOMI-MULTI-BUSINESS-WP04-MODULE-MATRIX-001.md`
- `docs/implementation/BOMI-MULTI-BUSINESS-MB-WP07-STAGING-RELEASE-REPORT-001.md`
- `docs/implementation/BOMI-MULTI-BUSINESS-MB-WP08-STAGING-RELEASE-REPORT-001.md`
- `docs/implementation/BOMI-MULTI-BUSINESS-MB-WP09-STAGING-RELEASE-REPORT-001.md`
- `docs/implementation/BOMI-MULTI-BUSINESS-CROSS-BUSINESS-PEOPLE-ADMIN-INVESTIGATION-001.md`

### Migrations / SQL

- `database/migrations/0002_organisation_hierarchy.sql` — businesses, permissions, activations, `module_is_active`
- `database/migrations/0006_grant_administration.sql` — `enforce_grant_administration`
- `database/migrations/0093_multi_business_scope_and_provisioning.sql`
- `database/migrations/0094_model_a_activation_grant_reconciliation.sql`
- `database/migrations/0012_hospitality.sql`, `0013_construction.sql`, `0009_food_and_beverage.sql`

### API routes (`/api/v1/organisation`)

- `GET|POST module-activations`
- `GET|POST|PATCH module-access-grants`
- `GET|POST permission-grants`, `GET|POST|PATCH access-grants`
- `GET permissions`
- `GET directory/effective-permissions`

### PWA

- `apps/web/src/app/(app)/management/access/page.tsx`
- `apps/web/src/lib/access-admin.server.ts`
- `apps/web/src/components/AccessGrantForm.tsx`
- `apps/web/src/components/PermissionPicker.tsx`

### Server modules

- `apps/server/src/modules/onboarding/application/onboarding-activation.ts`
- `apps/server/src/modules/organisation/application/custom-grants.ts`
- `apps/server/src/modules/organisation/application/role-templates.ts`

---

## Status classification

| Finding | Classification |
|---------|----------------|
| No `businesses.industry` column | **Verified existing** |
| Activations = module on/off | **Verified existing** |
| IMPL-003 multi-module per business | **Contractual requirement** |
| Static grant module dropdown | **Identified deficiency** |
| Permission grants without eligibility | **Identified deficiency** |
| F&B default in `resolveIndustryModules` | **Verified existing** |
| Eligibility service + UI filter | **Proposed design** |
| Hosted activation rows for Acme/D Sams | **Unresolved** |

---

**End of report.** Implementation requires a separate mandate after owner acceptance of §9–§11 and resolution of §17.