# BOMI-IMPL-017 WP03 — Operational PWA Onboarding Workspace

**Status: OWNER-ACCEPTED (7 December 2026).** Acceptance: `docs/implementation/BOMI-IMPL-017-WP03-OWNER-ACCEPTANCE-001.md`. Package `docs/implementation/BOMI-IMPL-017.md`. **Depends on WP01 ACCEPTED and WP02 OWNER-ACCEPTED.** WP04 implemented separately (`BOMI-IMPL-017-WP04.md`). No shared/live migration execution; no deployment; no Git operations recorded here.

## 1. Registered scope confirmation

WP03 is the next sequential work package under `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md` §10:

- Responsive accessible PWA inside existing `@AppShell`
- Routes for list, create, workspace, business identity, locations, review
- Save / resume via WP02 APIs through safe operational proxy
- Source and canonical reference capture
- Owner review UI (`workflow.approve`; not `access.manage_grants`)
- Loading / empty / unavailable / validation / conflict messaging via existing `ApiResult` + form feedback
- **No offline** sync

## 2. Files created or modified

**Created**

| Path | Purpose |
|------|---------|
| `apps/web/src/app/(app)/onboarding/page.tsx` | Session list + navigation |
| `apps/web/src/app/(app)/onboarding/new/page.tsx` | Create draft session |
| `apps/web/src/app/(app)/onboarding/[id]/page.tsx` | Workspace overview, save/submit, sources/references |
| `apps/web/src/app/(app)/onboarding/[id]/business/page.tsx` | Business identity draft section |
| `apps/web/src/app/(app)/onboarding/[id]/locations/page.tsx` | Proposed location draft + canonical read panel |
| `apps/web/src/app/(app)/onboarding/[id]/review/page.tsx` | Reviewer actions + audit read |
| `apps/web/src/components/OnboardingDraftSectionForm.tsx` | Client PATCH draft sections with optimistic revision |
| `apps/web/src/lib/onboarding-permissions.ts` | Exact-scope `workflow.submit` / `workflow.approve` checks |
| `apps/web/tests/onboarding-pwa.spec.ts` | Playwright WP03 browser matrix |
| `apps/web/playwright.onboarding.config.ts` | Dedicated E2E config (`BOMI_API_URL`, port 3102) |
| `docs/implementation/BOMI-IMPL-017-WP03.md` | This handback |

**Modified (implementation + verification pass)**

| Path | Change |
|------|--------|
| `apps/web/src/components/AppShell.tsx` | Navigation link to `/onboarding` |
| `apps/web/src/app/api/bomi/[...path]/route.ts` | Proxy root `onboarding`; allow PATCH for onboarding draft edits |
| `apps/web/playwright.config.ts` | Exclude `onboarding-pwa.spec.ts` from default e2e (dedicated config) |
| `apps/web/package.json` | `test:e2e:onboarding` script |
| `docs/implementation/BOMI-IMPL-017.md` | WP02 accepted; WP03 implemented-not-accepted |

---

## 8. Final verification (7 December 2026)

### 8.1 Local environment and test setup

| Component | Configuration |
|-----------|----------------|
| PWA | `next dev` on **127.0.0.1:3102** via `playwright.onboarding.config.ts` |
| Mock WP02 API | In-process **Node HTTP** on **127.0.0.1:4498** (stateful sessions, permissions profiles, captures request bodies) |
| Env | `BOMI_API_URL=http://127.0.0.1:4498` on webServer start (SSR + proxy use same backend) |
| Browser | **PLAYWRIGHT_CHROME=chrome** (required on this host: `playwright install chromium` unsupported on mac13) |
| Command | `cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm test:e2e:onboarding` |
| Auth | Real PWA login flow → `/api/session` cookies → operational proxy (no D Sams data) |

**Not in scope for this pass:** live Nest + disposable Postgres browser drive (WP02 API/database enforcement already owner-accepted separately via `BOMI-IMPL-017-WP02-FINAL-INDEPENDENT-VERIFICATION-001.md`).

### 8.2 Browser test execution results

| Metric | Result |
|--------|--------|
| Spec | `apps/web/tests/onboarding-pwa.spec.ts` |
| Config | `apps/web/playwright.onboarding.config.ts` |
| Executed | **Yes** — 7 December 2026 |
| Tests | **15 passed**, **0 failed**, **0 skipped** |
| Duration | ~1.8 minutes |

### 8.3 Scenario-by-scenario results

| Scenario | Result | Evidence |
|----------|--------|----------|
| Open onboarding workspace | **PASS** | Heading “Business onboarding”; `onboarding-sessions` panel |
| Empty onboarding list | **PASS** | `empty-state` text |
| Create onboarding session | **PASS** | `form-success`; mock session created; body lacks `tenantId` / `ownerUserAccountId` |
| Open existing draft | **PASS** | Workspace heading; revision shown |
| Navigate business section | **PASS** | Labels render |
| Edit and save business details | **PASS** | `draft-section-success`; reload retains “Persisted Legal Name”; mock `draft_content` updated |
| Navigate locations section | **PASS** | Canonical locations table cell visible |
| Edit and save location details | **PASS** | “Dockside” persists after reload |
| Navigate between sections | **PASS** | Operating name preserved; status revision on workspace |
| Submit onboarding | **PASS** | Submit `form-success`; mock status → `submitted` |
| Reopen submitted revision / immutability | **PASS** | Business section shows not-editable; save disabled (UI); mock PATCH returns validation when submitted |
| Review without `workflow.approve` | **PASS** | Message shown; no `onboarding-approve` form |
| Review with `workflow.approve` | **PASS** | Approve form visible; success; no `reviewerUserAccountId` in client body |
| API error / unavailable | **PASS** | List shows **Unavailable** (not empty-state) |
| Submit failure | **PASS** | Form `role=alert`; status remains `draft` |
| Refresh during draft work | **PASS** | Covered by business save + `page.reload()` |
| AppShell navigation | **PASS** | “Onboarding” link visible |
| Proxy PATCH allow-list | **PASS** | Onboarding PATCH **200**; organisation PATCH **403** |

### 8.4 API and permission verification

| Check | Result | Notes |
|-------|--------|-------|
| WP02 API contracts via proxy | **PASS** | Paths `/api/bomi/onboarding/...` map to `/api/v1/onboarding/...` |
| Server-derived tenant/actor | **PASS** | Create/review bodies inspected — no client tenant/owner/reviewer fields |
| Exact-scope `workflow.submit` / `workflow.approve` | **PASS** | UI hides submit when perms empty; review forms gated on `hasWorkflowOnScope` |
| No `onboarding.*` permission | **PASS** | Unchanged catalogue |
| No `access.manage_grants` for submit/review | **PASS** | Review copy + gating |
| No canonical silent create | **PASS** | Only draft PATCH + reference append forms; canonical panel read-only |
| Proxy method allow-list | **PASS** | Onboarding PATCH allowed; unrelated PATCH denied |
| Backend enforcement authority | **PASS (WP02)** | Database reviewer matrix remains authoritative for security; PWA mock proves UI/proxy contract only |

### 8.5 Defects found and corrected

| ID | Type | Issue | Fix |
|----|------|-------|-----|
| V-WP03-01 | Test harness | Default Playwright config ran onboarding spec without `BOMI_API_URL` | Dedicated `playwright.onboarding.config.ts` + exclude from default config |
| V-WP03-02 | Test harness | Bundled Chromium unsupported on mac13 | Document `PLAYWRIGHT_CHROME=chrome`; config respects channel |
| V-WP03-03 | Test | Strict-mode duplicate text on locations page | Assert `getByRole('cell', { name: 'Canonical site' })` |
| V-WP03-04 | Test coverage | Single smoke test insufficient | Expanded to 15-scenario matrix with stateful mock |
| V-WP03-05 | UX/testability | Draft save success hard to assert | `data-testid="draft-section-success"` on draft form |

No WP02 security weakening; no schema changes.

### 8.6 Regression results

| Check | Result |
|-------|--------|
| `PLAYWRIGHT_CHROME=chrome pnpm test:e2e:onboarding` | **15/15 PASS** |
| `pnpm typecheck` | **PASS** |
| `pnpm lint` | **PASS** |
| `pnpm test` (Jest) | **PASS** — 98 passed, 11 skipped (2 suites skipped) |
| `pnpm --filter @bomi/web build` | **PASS** |
| WP02 onboarding Jest (`onboarding.spec.ts` + validation) | **PASS** — 17/17 |
| `git diff --check` | **PASS** |
| Prettier — WP03 files only | **PASS** (after format of WP03 paths) |
| Repo-wide `pnpm format:check` | **FAIL** — **52 files** pre-existing drift (unchanged; not mass-formatted) |

### 8.7 Outstanding limitations and residuals

- Browser tests use a **local mock** of WP02 responses — validates PWA, proxy, and contracts; **not** a substitute for hosted assurance.
- Full stack browser test (Nest + disposable DB with `0015`/`0016`) not run in this pass (optional follow-on; WP02 DB matrix already accepted).
- `audit.read` required for audit panel on review page.
- **R9 OPEN**, **RES-1–8 OPEN**, **R2/RES-2**; `authority_limits.enforcement = not_enforced`.
- **WP04** implemented — not owner-accepted (`BOMI-IMPL-017-WP04.md`).

### 8.8 Recommendation

**`ACCEPTANCE-READY — WP03`**

All required WP03 browser scenarios executed and passed; API/proxy/permission checks satisfied within approved scope; regressions green subject to documented repo-wide Prettier drift.

---

## 3–7. (Prior handback sections — security, criteria, status)

Sections 3–7 above remain valid; §8 supersedes §4 local verification timing and Playwright status.

**Status: OWNER-ACCEPTED.** Record: `BOMI-IMPL-017-WP03-OWNER-ACCEPTANCE-001.md`.