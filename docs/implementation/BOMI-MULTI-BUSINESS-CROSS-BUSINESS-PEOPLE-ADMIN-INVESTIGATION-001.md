# Cross-business People & Administration visibility — investigation report 001

**Date:** 31 December 2026  
**Environment:** BOMI staging (read-only probes)  
**Businesses:** D Sams Oven & Table (`4f7342ef-3379-48dc-94df-ec7c6329c752`) and Acme Building And Construction Nig Ltd (`283da677-d491-4140-895e-de6eee730f46`)  
**Tenant:** `b98b020f-3696-4309-bf8d-30870d0890fa` (Model A group)  
**Mode:** Investigation only — **no code, grant, migration, or deploy changes**

---

## 1. Executive conclusion

| Question | Answer |
|----------|--------|
| Is reported behaviour **legitimate** under pre–Multi-Business tenant HR patterns? | **Partially** — tenant-wide administration and grant catalogue visibility are intentional in places. |
| Is it **legitimate** under **accepted MB operating-context** (ADR-001, WP04 matrix)? | **No** for operational HR/recruitment lists when a business operating context is active. |
| Primary cause | **F — Mixed**: **(D) missing operating-business enforcement** on recruitment and most workforce structure paths; **(A) legitimate tenant-wide** access on `/management/access` for holders of tenant-scoped `access.manage_grants`. |
| Frontend/cache | **Not the primary cause** — management routes are `force-dynamic`, use `apiGet` with `cache: "no-store"`, and the switcher calls `router.refresh()` after cookie update. |
| Privacy impact | **Yes** — sibling-business **applicant PII** and **workforce/assignment** data can appear under the wrong active business label when the actor holds grants at the other business (or structure lists ignore GUC). |

**Verdict:** **Defective** relative to the accepted operating-business model for recruitment and partially for People/Management workforce surfaces. **Not** a single permission mis-assignment alone; enforcement gaps allow authorised cross-business reads that contradict active-business UX and ADR intent.

---

## 2. Intended tenant-versus-business authority (WP01)

From [ADR-001](../architecture/BOMI-MULTI-BUSINESS-ENABLEMENT-ADR-001.md) and [WP04 matrix](./BOMI-MULTI-BUSINESS-WP04-MODULE-MATRIX-001.md):

| Authority class | Intended capability | Must **not** imply |
|-----------------|---------------------|---------------------|
| **Tenant / group** | `shared.view_group_reporting` aggregates; tenant-scoped **grant administration**; directory/membership catalogue; provisioning (`shared.initiate_business_activation`, tenant `access.manage_grants`) | Operational drill-down into each business’s HR/applicant records without business grants + context |
| **Operating business** | Day-to-day lists and mutations for workforce, recruitment, inventory, forms, finance operational reads when GUC `bomi.operating_business_id` is set | Visibility of sibling businesses’ operational rows while another business is selected |
| **Business-scoped grant** | Exact-scope (or descendant, where implemented) permission at `business` `scope_id` | Automatic narrowing of **unfiltered list APIs** unless query uses operating context or explicit `businessId` |

**Product expectation (post MB):** The business switcher selects **operational context**. Management modules that carry `business_id` / business `scope_id` on rows should default to **active-business scoped lists**, except routes explicitly designed as tenant-wide (access grant registry, onboarding).

**Documented implementation status:** Tranche 3 Gate D covers **`GET /workforce/members` and `GET /workforce/employments` only**. Recruitment and workforce structure lists were **not** closed in WP04.

---

## 3. Staging data evidence (WP05 — read-only)

| Dataset | D Sams (`4f7342ef…`) | Acme (`283da677…`) |
|---------|----------------------|---------------------|
| `recruitment_applications` | **8** | **0** |
| `recruitment_openings` | **10** | **0** |
| `workforce_members` (business scope) | **4** | **0** |

So Acme showing D Sams applicants is **not** Acme-owned data — it is **cross-business visibility** while Acme is selected.

**Grant patterns (tenant `b98b020f…`, samples):**

- **Recruitment:** All `recruitment.read` / `recruitment.manage` rows are **`scope_type = business`, `scope_id = D Sams`** (actors include `652180de…`, `1b887c1c…`). No recruitment grants at Acme.
- **Workforce:** Mix of D Sams and Acme business scopes; several actors hold **both** (e.g. `cfa8e1f3…` Acme owner on Acme + D Sams for structure/employment).
- **`access.manage_grants`:** Both **tenant** (`scope_id` null) and **per-business** rows; multiple actors hold **tenant-wide** grant admin (e.g. D Sams owner `62caf84d…`, operators `652180de…`, `cfa8e1f3…`).

---

## 4. Permission resolution (WP02)

### 4.1 Route permissions (UI + API)

| Route | Nav / page gate (`nav-access.ts`) | API enforcement |
|-------|-----------------------------------|-----------------|
| `/management` | Any of `workforce.read`, `access.manage_grants`, `recruitment.read`, `recruitment.manage` at **any scope** | Per-endpoint; lists often **no** `businessId` |
| `/management/people` | `workforce.read` \| `workforce.manage_employment` \| `access.manage_grants` | Same workforce endpoints |
| `/management/recruitment/*` | `recruitment.read` \| `recruitment.manage` \| `recruitment.hire` | `listApplications` / `listOpenings` / `overview` — optional `?businessId=` **not sent by PWA** |
| `/management/access` | `access.manage_grants` with **`tenantScope: true`** | `listAccessGrants` — full tenant; page redirects unless `hasManageGrantsAtTenant()` |

### 4.2 Operating context interaction

- **Header:** `apiGet` sends `x-operating-business-id` from session cookie (`api.server.ts`).
- **API session:** Sets `bomi.operating_business_id` after `actor_may_operate_business()` (`authorised-session.ts`).
- **List filter helper:** `operatingBusinessListSql()` applies `bomi.scope_within_operating_business(scope_type, scope_id)` when GUC set (`0093` migration).
- **Recruitment lists:** **Do not** call `operatingBusinessListSql` or `requireRecruitment` when `businessId` is omitted — SQL uses `($1::uuid IS NULL OR business_id = $1)` with `$1 = NULL` → all tenant rows **that RLS allows** (`recruitment.ts`).
- **RLS:** `current_actor_holds_recruitment_permission` checks **exact** grant scope on each row — **ignores operating GUC**.

### 4.3 Example trace (user with D Sams `recruitment.read` only, Acme selected)

1. Cookie / header: operating business = Acme.  
2. `GET /api/v1/recruitment/applications` — no `businessId`.  
3. No app-layer permission pre-check.  
4. Query returns applications where `tenant_id` matches and RLS passes.  
5. RLS: user has `recruitment.read` at **D Sams** scope → **8 D Sams applications returned**.  
6. PWA renders them under Acme active business (labelling mismatch + disclosure).

This is **authorised at RLS** but **not** operating-context scoped per ADR/WP04.

---

## 5. Request path trace (WP03)

### Frontend

| Check | Finding |
|-------|---------|
| Operating business source | Session cookie via `readLocalSession()` / `loadAppFrameContext()` |
| Passed on SSR GET | **Yes** — `apiGet` → `x-operating-business-id` |
| `force-dynamic` on management pages | **Yes** — fresh server render per navigation |
| After switch | `BusinessContextSwitcher` → POST `/api/session/operating-context` → **`router.refresh()`** |
| Client mutation proxy | `/api/bomi/[...path]` **omits** operating header (relevant to **writes**, not SSR list reads) |

### API → DB (summary)

| Endpoint | Operating filter | RLS / permission |
|----------|------------------|------------------|
| `GET /workforce/members` | **Yes** (`operatingBusinessListSql`) | Row scope |
| `GET /workforce/employments` | **Yes** | Row scope |
| `GET /workforce/departments`, `teams`, `positions`, `assignments` | **No** | Permission at row scope |
| `GET /recruitment/applications`, `openings`, `overview` | **No** (unless `?businessId=`) | Recruitment module grants |
| `GET /organisation/access-grants` | **No** (tenant catalogue) | Membership + grant admin |

### Tables

- Recruitment: `business_id` on `recruitment_openings`, `recruitment_applications`.  
- Workforce: `scope_type` / `scope_id` on members, employments, departments, etc.  
- Grants: module-specific `*_permission_grants` + `access_permission_grants`.

---

## 6. Route matrix (WP04)

| Route | Data returned | Permission checked | Scope enforced (API/DB) | Expected scope (MB) | Finding |
|-------|---------------|--------------------|-------------------------|----------------------|---------|
| **Management hub** | Org directory (tenant), workflow tasks, **all** dept/team/position/assignment lists, **filtered** members/employments | Mixed per write; lists mostly open + RLS | **Partial** — only members/employments use GUC | Active business for operational workforce views | **F — D** on structure/assignments; hub also shows **tenant-wide** directory by design |
| **People & team** | Roster built from members, employments, **unfiltered** assignments/positions/dept/teams, directory | `canAny` workforce + grants at any node | Members/employments **GUC**; rest **RLS only** | Active business for team roster | **D** — assignments/structure leak sibling data when grants exist; empty Acme members but D Sams structure can still appear |
| **Recruitment** | All D Sams openings/applicants (staging counts) | RLS per row; **no** list-level `requireRecruitment` if `businessId` omitted | **Tenant ∪ RLS** — **no GUC** | Active business lists only | **D** — **primary reporter issue**; not intentional Acme visibility |
| **Access & permissions** | All tenant grants, module activations, directory | **Tenant** `access.manage_grants` required for page | **Tenant-wide** lists | **Tenant-wide** (by design) | **A** — legitimate; may **display** D Sams grant rows while Acme selected **intentionally** |

**Recruitment sub-question:** D Sams vacancies/applicants are **not** intentionally visible to Acme operating context. They appear because list APIs are tenant-wide subject to **business-scoped grants**, not because Acme has recruitment data.

---

## 7. Classification by route (WP06)

| Route | Class | Rationale |
|-------|-------|-----------|
| `/management/access` | **A** | Tenant-scoped grant administration; nav requires `tenantScope: true`. |
| `/management/recruitment` (+ children) | **D** | Missing operating-business / default `businessId` wiring; WP04 never marked recruitment V-B. |
| `/management/people` | **D** (dominant) | Partial Gate D on members/employments; assignments/positions/departments unfiltered. Secondary **B** only if actor holds explicit grants on both businesses and UI shows both by RLS without GUC. |
| `/management` (hub) | **F — D** | Same as people + tenant directory/workflow cards. |

**Not primary:** **C** (permission broader than intended) — module grants are business-scoped in DB; **E** (frontend cache) — SSR refresh path is sound.

---

## 8. Security and privacy (WP08)

| Data class | Read exposure with Acme selected | Write exposure |
|------------|----------------------------------|----------------|
| Applicant PII (recruitment) | **High** — names, stages, reviewers via list/detail APIs if grant at D Sams | Mutations still check row scope; proxy may lack GUC on writes (separate hardening note) |
| Workforce members/employments | **Lower** when GUC set — lists filtered | Writes use `requirePermission` at body scope |
| Assignments / positions / org structure | **Medium** — sibling rows visible via RLS if grants exist | Scoped mutations |
| Access grants catalogue | **High tenant visibility** | **By design** for tenant grant admins |

Menu visibility is **not** a control — APIs must align with operating context where ADR requires it.

---

## 9. Root cause

1. **Product/architecture gap:** MB programme closed operating-context filters for **inventory/forms/workforce members/employments** but **not recruitment** or **workforce structure/assignment** lists (WP04 matrix).  
2. **Application pattern:** Recruitment copied pre-MB tenant list pattern (`businessId` optional → entire tenant slice allowed by RLS).  
3. **RLS model:** Row-level module grants **correctly** authorise cross-business reads for holders of sibling-business grants; they **do not** intersect `bomi.operating_business_id`.  
4. **UX:** Switcher implies “active business” for the shell without recruitment/structure following it.

---

## 10. Recommended correction (no implementation — mandate boundary)

**Smallest complete fix** (preserving legitimate tenant-wide access page):

1. **Recruitment:** Default list/overview/openings to **operating business** when GUC set — pass `businessId` from session in PWA **or** apply `operatingBusinessListSql` / equivalent on `business_id` in `listApplications`, `listOpenings`, `recruitmentOverview`; assert `requireRecruitment` at operating business for list entry.  
2. **Workforce structure:** Extend Gate D pattern to `departments`, `teams`, `positions`, `assignments` list endpoints (or document explicit tenant-wide “group HR” permission if product chooses tenant lists).  
3. **Access:** **No change** to grant catalogue scope; optional UI label “Tenant-wide administration” when showing all grants.  
4. **Product decision record:** Whether any role receives **intentional** cross-business recruitment read under group owner — if yes, require **`shared.view_group_reporting`-class** duty or explicit tenant recruitment role, not silent RLS bleed.

---

## 11. Regression tests (recommended)

| Test | Assertion |
|------|-----------|
| HTTP disposable MB | Acme GUC → `GET /recruitment/applications` returns **0** rows; D Sams GUC → **≥1** when seeded |
| HTTP disposable MB | Acme GUC → `GET /workforce/assignments` excludes D Sams `scope_id` rows |
| Playwright staging/smoke | Switch Acme → recruitment applications page shows empty or Acme-only; switch D Sams → D Sams applicants |
| Negative | User with D Sams grant only cannot query Acme `businessId` via `?businessId=` tamper (403) |

---

## 12. Acceptance criteria for correction

1. With **only** business-scoped grants at business B, operating context **A** yields **no** recruitment applicants/openings belonging to B (and vice versa).  
2. With **tenant-scoped** `access.manage_grants`, `/management/access` still lists **all** grants (unchanged).  
3. Members/employments lists remain Gate D compliant.  
4. Assignment/structure lists match documented policy (scoped or explicit tenant-wide permission).  
5. No reliance on menu hiding; verified via API response diff Acme vs D Sams headers on staging.

---

## 13. Boundaries observed

- No source, SQL, grant, or deploy changes.  
- Staging DB: **SELECT-only** aggregates and grant samples.  
- No browser session capture (operator can repeat WP05 with staging login for screenshot evidence).  
- `DSams Oven & Table/` and `zList/` not touched.

---

## 14. References

- `apps/web/src/app/(app)/management/recruitment/applications/page.tsx` — lists without `businessId`  
- `apps/server/src/modules/recruitment/application/recruitment.ts` — `listApplications` null `businessId` branch  
- `apps/server/src/api/workforce.controller.ts` — `listMembers` vs `listAssignments`  
- `apps/web/src/lib/nav-access.ts` — `tenantScope` on access route  
- `database/migrations/0093_multi_business_scope_and_provisioning.sql` — `scope_within_operating_business`  
- `./BOMI-MULTI-BUSINESS-WP04-MODULE-MATRIX-001.md` — workforce V-B only on member lists