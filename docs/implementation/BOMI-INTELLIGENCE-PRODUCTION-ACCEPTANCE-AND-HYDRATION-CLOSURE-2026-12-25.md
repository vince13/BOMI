# Intelligence production acceptance and hydration replay closure

**Date:** 25 December 2026  
**Scope:** Final acceptance closure for the human-entered `/intelligence` workflow in hosted production, disclosure of retained synthetic records, and a separately scoped fix for intermittent React hydration `#418` warnings.  
**Boundary:** No production writes were made by the hydration fix. No migrations, grants, roles, credentials, provider integrations, payments, or source/business records were changed for the fix. `DSams Oven & Table/` and `zList` remain untouched and untracked. The hydration fix has not been pushed or deployed.

## 1. Executive closure

- **Production write acceptance passed.** The deployed web app (`https://bomi-murex.vercel.app`) and API (`https://bomi-gtxf.onrender.com`) passed **33/33 API checks** and **14/14 UI checks** (`ok: true`) for the synthetic prefix `INTELLIGENCE-ACCEPTANCE-20261224`. This proved creation, exact success feedback, fresh-session retrieval, readable labels, source citation, and source-record preservation in production.
- **Three synthetic AI records, one citation, and four audit events remain in production by design.** AI records are immutable through supported application and database paths; no delete/archive endpoint, UI control, RLS policy, grant, or function exists, and `bomi.enforce_ai_write()` rejects `DELETE` and `UPDATE`. Cleanup was **not** performed and access controls were **not** bypassed. All retained IDs are disclosed in §2.2.
- **Database integrity was verified.** Across **202 tables**, changes were limited to the expected AI/citation/audit tables plus four unrelated storefront runtime-bookkeeping tables driven by ambient storefront traffic from `::1`. There were **zero unexpected changes**, and AI schema/triggers were unchanged.
- **Hydration `#418` root cause was reproduced and isolated.** Hosted production showed intermittent `#418` failures on fresh `/intelligence` loads (8/30 in the recorded baseline), also reproduced on `/inventory` during triage (3/20). Next `15.5.29` bundles a React DOM canary missing an upstream hydration replay reset. Upstream React commit `c18662405cc436646411647f8a8965c1c0594c3c` fixes the HostComponent replay path in all bundled builds.
- **A narrow fix is committed separately.** The change pins `next@15.5.29`, registers a pnpm patch (`patches/next@15.5.29.patch`) for all four bundled React DOM client/profiling files, and adds a focused regression/guard test. The test passes on the patched install (3/3) and fails on the unpatched install (3/3), including a reproducible hydration failure in jsdom.

## 2. Hosted production acceptance

### 2.1 Verification result

Evidence: `.local/evidence/intelligence-production-2026-12-24/production-acceptance.json` (finalized, `ok: true`).

| Check                   | Result                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Acceptance window       | 24 December 2026, `20:20:08.219Z`–`20:24:53.856Z`                                                                                |
| Tenant / business       | `b98b020f-3696-4309-bf8d-30870d0890fa` / `4f7342ef-3379-48dc-94df-ec7c6329c752`                                                  |
| API checks              | **33/33 passed**                                                                                                                 |
| UI checks               | **14/14 passed**                                                                                                                 |
| Model label creation    | Passed; exact registration banner and persisted row verified                                                                     |
| Prompt version creation | Passed; exact scope/model/prompt banner and persisted row verified                                                               |
| Human-entered analysis  | Passed; citation to synthetic source picker record, assumptions/uncertainty/interpretation, and success banner verified          |
| Fresh-session retrieval | Passed; records and citation visible in a fresh browser session                                                                  |
| Source preservation     | Passed; cited product record `deb10334-466b-4d78-858d-9baf7bf1fe4b` remained `BRD-LOAF — House bread loaf` with unchanged detail |
| Delete/archive controls | None found in the Intelligence UI; no supported backend mechanism exists                                                         |

The Vercel proxy returned HTTP `200` for proxied create responses even though the Nest controller declares `HttpCode(201)`. Creation was proven by the returned IDs, persisted rows, success feedback, and fresh-session reads rather than by the proxy status code.

Two harness retries occurred while asserting duplicate desktop/mobile copies of a label through Playwright selectors; they were read-only selector issues, not duplicate writes. The initial model creation had already succeeded and its exact synthetic row was reused. Details are recorded in `harnessIssues` in the acceptance JSON.

### 2.2 Retained synthetic records and cleanup

The acceptance run used only `INTELLIGENCE-ACCEPTANCE-20261224`-prefixed synthetic content. The following records could not be removed through any supported path and are explicitly retained:

| Kind              | ID                                     | Identifier / reason retained                                                                                 |
| ----------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Model label       | `4840ae57-b378-4b99-8a1f-bc5ad0a96b86` | `INTELLIGENCE-ACCEPTANCE-20261224 PROVIDER — INTELLIGENCE-ACCEPTANCE-20261224 MODEL-V1`; immutable AI record |
| Prompt version    | `aaf50b51-381d-4876-a612-b5bb9d7b71e5` | `INTELLIGENCE-ACCEPTANCE-20261224 PROMPT V1`; immutable AI record                                            |
| Analysis          | `df5eb18e-1bc3-48f7-bb00-2b0a4f32c8e5` | `INTELLIGENCE-ACCEPTANCE-20261224 INTERPRETATION`; immutable AI record                                       |
| Analysis citation | `88ba663a-75ad-4857-80ca-c2e4e9a0b80b` | Cites unchanged product `deb10334-466b-4d78-858d-9baf7bf1fe4b`; immutable AI record                          |
| Audit event       | `434a648e-b98a-4664-ac39-59f78b12cc02` | `insert ai_model_versions`; append-only trigger audit                                                        |
| Audit event       | `05c850ed-b24c-4e58-a2d2-5c80af2f2108` | `insert ai_prompt_versions`; append-only trigger audit                                                       |
| Audit event       | `bc15216b-f159-4989-b65c-aedb53d6e729` | `insert ai_analyses`; append-only trigger audit                                                              |
| Audit event       | `da8b12d9-79b7-4f09-bd5c-a2f15a399039` | `insert ai_analysis_sources`; append-only trigger audit                                                      |

`bomi.enforce_ai_write()` rejects `DELETE` and `UPDATE`, RLS on the AI tables is SELECT-only with no `DELETE` policy/grant, and no application delete/archive route or UI exists. Cleanup is recorded as `performed: false`; no direct database deletion was attempted.

### 2.3 Database integrity and ambient traffic

The final evidence compared before/after snapshots of **202 tables**:

- **Expected changes only:** `ai_model_versions` (+1), `ai_prompt_versions` (+1), `ai_analyses` (+1), `ai_analysis_sources` (+1), and `audit_events` (+4, matching the four linked audit IDs above).
- **Unexpected changes:** none (`unexpectedChanges: []`).
- **Schema/trigger integrity:** `schemaUnchangedAfterWrites: true`; the 11 AI tables, triggers, and enforcement functions remained as observed before writes.
- **Ambient storefront traffic:** `commerce_rate_limit_counters`, `commerce_storefront_auth_events`, `commerce_storefront_credentials`, and `commerce_storefront_request_nonces` also changed because unrelated live storefront traffic from `::1` continued hitting `/api/v1/storefront/*` during the snapshot window. These bookkeeping deltas are not acceptance writes and were not caused by the acceptance harness.
- **Baseline AI records:** all AI record tables started at zero except pre-existing `ai_permission_grants` (17); the acceptance created exactly the four synthetic rows and four trigger audit events listed above.

## 3. Hydration `#418` investigation

### 3.1 Observed production behaviour

- The acceptance run itself recorded a fresh-browser `#418` page error on `https://bomi-murex.vercel.app/intelligence` in `observations`, while functional checks still passed.
- A dedicated production baseline (`hydration-debug-production.json`, 30 fresh browser contexts on `/intelligence`) reproduced **8 failures**, each reporting `Minified React error #418`.
- `hydration-element-diagnosis.json` (20 attempts, 3 errors) captured the failing SSR HTML and fiber. The failing shell included the outer layout `<main>` wrapping a lazy/RSC payload; inspection showed the hydrated HostComponent `<main>` with `hasStateNode: false` and the hydration cursor offset at a comment node.
- During triage, `/inventory` also reproduced the same intermittent warning (3/20 fresh loads). Repeated local production builds did not trigger it consistently because the failure depends on timing between hydration and the suspended boundary resolving.

### 3.2 Root cause

Next `15.5.29` bundles `react-dom@19.2.0-canary-0bdb9206-20250818` in:

- `dist/compiled/react-dom/cjs/react-dom-client.development.js`
- `dist/compiled/react-dom/cjs/react-dom-client.production.js`
- `dist/compiled/react-dom/cjs/react-dom-profiling.development.js`
- `dist/compiled/react-dom/cjs/react-dom-profiling.profiling.js`

In the `HostComponent` (`case 5`) path of `replayBeginWork` / `replaySuspendedUnitOfWork`, the bundled React canary calls `resetHooksOnUnwind(...)` but omits the upstream hydration-cursor restoration. When a host component suspends and replays during hydration, the cursor can remain offset, producing a hydration mismatch (`#418`) even though the rendered content is valid.

Upstream React commit `c18662405cc436646411647f8a8965c1c0594c3c` (`[Fiber] Correctly handle replaying when hydrating (#35494)`, fixing `#35210`; included in React `19.3.1`) adds the missing case-5 reset:

```js
var fiber = unitOfWork; // or next in the production replay function
fiber === hydrationParentFiber &&
  (isHydrating
    ? (popToNextHostParent(fiber),
      5 === fiber.tag && null != fiber.stateNode && (nextHydratableInstance = fiber.stateNode))
    : (popToNextHostParent(fiber), (isHydrating = !0)));
```

## 4. Scoped hydration fix

The hydration fix is intentionally separate from the Intelligence feature delivery and avoids a broad Next major upgrade.

- `apps/web/package.json` pins `next` to exact `15.5.29` (instead of `^15.5.6`) so an update cannot silently drop the patch.
- Root `package.json` registers `pnpm.patchedDependencies["next@15.5.29"] = "patches/next@15.5.29.patch"`.
- `pnpm-lock.yaml` records the patch metadata, hash `3bf1e37cdd85d3c7e3e1445aa34811f3a276844921fd86a5e37ca2236217c99a`, and patched Next snapshot.
- `patches/next@15.5.29.patch` applies the exact case-5 reset to all four bundled React DOM client/profiling builds above. No application runtime code, database object, permission, grant, credential, or provider was changed.
- `tests/web/next-hydration-replay.spec.ts` guards the pinned version, pnpm patch registration, and presence of the reset in all four installed files. It also runs a deterministic jsdom regression where lazy content initialized inside a transition resolves in a microtask during hydration.

**Upgrade follow-up:** remove the patch once Next is upgraded to a release that bundles fixed React (for example, Next `16.5.3` bundles `react-dom@19.3.0-canary-89d7b2b4-20261123`). The static guard test will fail if the pin or patch is lost before the bundled React is fixed.

## 5. Hydration fix validation

| Check                                            | Result                                                                                                                                                                                                               |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Focused regression test on patched main install  | **3/3 passed**                                                                                                                                                                                                       |
| Same test on unpatched isolated baseline install | **3/3 failed** — version/registration mismatch, missing reset pattern, and actual jsdom hydration failure (`Hydration failed because the server rendered HTML didn't match the client`)                              |
| Earlier malformed-lazy harness comparison        | Unpatched Next production exposed recoverable `#418`; patched Next production did not emit `#418` (residual test-harness `#424` was only from the intentionally malformed lazy/Suspense fixture)                     |
| Clean isolated frozen install                    | `pnpm install --frozen-lockfile --offline` in a fresh worktree exited `0`; `apps/web/node_modules/next` resolved to `next@15.5.29_patch_hash=3bf1e...`; all four files contained the fix; regression test 3/3 passed |
| Local production smoke, patched                  | `/intelligence` **30/30**, `/inventory` **30/30**, zero failures                                                                                                                                                     |
| Local production smoke, unpatched baseline       | `/intelligence` **30/30**, `/inventory` **30/30**, zero failures                                                                                                                                                     |
| Workspace typecheck                              | `pnpm typecheck` passed                                                                                                                                                                                              |
| Full build                                       | `pnpm build` passed (server + Next web build)                                                                                                                                                                        |
| Full Jest                                        | `pnpm test` passed: **123 suites passed, 21 skipped; 518 tests passed, 104 skipped, 0 failed**                                                                                                                       |
| Focused lint/format                              | ESLint passed; Prettier check passed for touched JSON/TS files; `git diff --check` clean                                                                                                                             |

**Validation limitation:** local production runs did not reproduce the intermittent production `#418` race even without the patch, so the local 30/30 runs demonstrate no regression rather than a measurable reduction in production failure rate. The causal proof rests on production reproduction, the exact upstream diff, deterministic jsdom before/after behaviour, and the installation guard covering all four bundled builds.

Evidence files are under `.local/evidence/intelligence-production-2026-12-24/`:

- `production-acceptance.json` — finalized production acceptance (`ok: true`), retained records, source integrity, audit links, database comparison, ambient traffic, harness notes.
- `hydration-debug-production.json` — production `/intelligence` baseline (8/30 failures).
- `hydration-element-diagnosis.json` — production element/fiber diagnosis and SSR HTML capture.
- `hydration-local-prod-patched.json`, `hydration-local-prod-patched-inventory.json` — patched local production smoke (30/30 each).
- `hydration-local-prod-baseline-intelligence.json`, `hydration-local-prod-baseline-inventory.json` — unpatched local production baseline (30/30 each).

## 6. Release status and follow-up

- **Production acceptance is closed** for the deployed `/intelligence` feature, with the retained synthetic records disclosed above.
- **Hydration fix:** committed locally only in this separate change. It has **not** been pushed to `origin/main` or deployed to Vercel; production will continue running unpatched Next `15.5.29` until normal release authorization is given.
- **When authorized to deploy:** push the commit, confirm the Vercel build uses the patched dependency, and re-run fresh-context `/intelligence` (and `/inventory`) checks to verify `#418` no longer occurs. Do not combine this commit with `DSams Oven & Table/` or `zList`.
- **When upgrading Next:** first confirm the target Next bundles a React DOM version containing upstream commit `c18662405cc436646411647f8a8965c1c0594c3c`; then remove the pnpm patch and update the guard/test expectations in the same change.
