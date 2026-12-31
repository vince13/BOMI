# MB-WP08 — People & Administration operating-business isolation

**Date (UTC):** 2026-12-31  
**Baseline:** MB-WP07 (`a8fd599` / `fbcf299` docs)  
**Investigation:** [BOMI-MULTI-BUSINESS-CROSS-BUSINESS-PEOPLE-ADMIN-INVESTIGATION-001.md](./BOMI-MULTI-BUSINESS-CROSS-BUSINESS-PEOPLE-ADMIN-INVESTIGATION-001.md)  
**Database migration:** **None** (application-layer enforcement only)

---

## Root cause → fix

| Finding | Fix |
|---------|-----|
| Recruitment lists ignored operating GUC | `resolveRecruitmentBusinessFilter()` + SQL `business_id` filter + `requireRecruitment` at resolved business |
| Recruitment detail by ID bypassed context | `assertRecruitmentBusinessWithinOperatingContext()` on `loadApplication` / `getOpening` |
| Workforce structure lists unfiltered | `listScopedStructure()` on departments, teams, positions, assignments |
| PWA careers settings pinned to D Sams UUID | `recruitmentBusinessIdForSession()` prefers session operating business |
| Access admin tenant-wide | **Unchanged** — `listAccessGrants` not filtered |

---

## Changed artefacts

**API**

- `apps/server/src/modules/recruitment/application/recruitment-operating-context.ts` (new)
- `apps/server/src/modules/recruitment/application/recruitment.ts`
- `apps/server/src/api/workforce.controller.ts`

**PWA**

- `apps/web/src/lib/recruitment-business.server.ts`
- `apps/web/src/app/(app)/management/recruitment/openings/page.tsx`
- `apps/web/src/app/(app)/management/recruitment/openings/new/page.tsx`

**Tests / disposable schema**

- `apps/server/test/multi-business-tranche3-http-database.spec.ts` — WP08 scenarios (3 tests)
- `scripts/database/core-api-http-disposable-schema.mjs` — recruitment migrations for disposable MB suite

**Docs**

- `docs/implementation/BOMI-MULTI-BUSINESS-WP04-MODULE-MATRIX-001.md`
- Investigation report 001 (this programme)

---

## Verification

| Suite | Result |
|-------|--------|
| `pnpm test:multi-business-tranche3` | **43/43 pass** (incl. WP08 recruitment, structure, access grants) |
| `apps/server` / `apps/web` build | **pass** |

**Browser (WP07):** Re-run D Sams → Acme → D Sams on staging after deploy with owner session; API enforcement is authoritative.

---

## Deployment

| Surface | ID | SHA |
|---------|-----|-----|
| **Git** | `ffcfe582c3657dc9731cf7236924127d1dbf3e92` | `main` pushed |
| **Render API** | `dep-dcqq5qou01pc73er65hg` (live) | `ffcfe58…` via `/health/grant-routing` |
| **Vercel PWA** | Auto-deploy on `main` (project `bomi`) | Same commit window as API |

---

## Limitations

- **Tenant directory** (`/organisation/directory/user-accounts`) remains tenant-wide by design.
- **Mutation proxy** (`/api/bomi/*`) still omits operating header — separate hardening track.
- Users without `recruitment.read` on selected operating business receive **403** on recruitment APIs (not empty list).