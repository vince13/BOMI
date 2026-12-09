# BOMI — Workstream C-PKG-02 implementation report 001

**Date:** 9 December 2026 (UTC).  
**Package:** **C-PKG-02** — C-UX-2 entity picker completion (BL-05 / BL-09 residual).  
**Authority:** `BOMI-WORKSTREAM-C-EXECUTION-PLAN-001.md` §6 (**C-UX-2**), §9 sequencing after C-PKG-01.  
**Depends on:** C-PKG-01 **CLOSED**; accepted IMPL-003 organisation HTTP; IMPL-017 onboarding PWA.

---

## 1. Scope and acceptance criteria

### In scope

- Remove **operator-facing UUID text entry** from remaining onboarding and finance journal fallbacks.
- Use **`EntityPicker`** + organisation list APIs for catalogue references.
- Honest **empty / permission** states when no records are visible (no UUID paste fallback).
- Unit test for new label helper; regression of mock customer-auth Playwright.

### Out of scope

- New list APIs or `?q=` search endpoints (BL-05 server expansion).
- Hosted grants SQL (G-C4), finance write E2E on production (C-UX-4).
- Customer Auth changes (C-PKG-01 closed).

### Acceptance criteria

| # | Criterion | Result |
| - | --------- | ------ |
| 1 | No `type: "uuid"` fields on onboarding create/reference operator forms | **PASS** |
| 2 | Journal forms never show “Debit account UUID” inputs | **PASS** |
| 3 | Build + typecheck | **PASS** |
| 4 | Unit test for `legalEntitiesToOptions` | **PASS** |
| 5 | Customer-auth mock regression (3 tests) | **PASS** |
| 6 | Tenant isolation / hosted production | **Not run** (no hosted mutation authorised) |

---

## 2. Implementation delivered

| Component | Change |
| --------- | ------ |
| `legalEntitiesToOptions` | `apps/web/src/lib/entity-options.ts` |
| `OnboardingReferenceForm` | Client form: type → catalogue `EntityPicker`; tenant uses session id |
| `onboarding/new` | Optional legal entity picker via `/api/v1/organisation/legal-entities` |
| `onboarding/[id]` | Reference form replaces UUID `ApiForm` block |
| `JournalForm` | Empty-state copy; submit disabled without picker options |
| Tests | `tests/web/entity-options.spec.ts` |

**Architecture:** Server components load catalogue rows via existing `apiGet` proxy; client forms POST to existing `/api/bomi/onboarding/*` routes. No new Nest endpoints. Permissions unchanged (`workflow.submit`, organisation read grants).

---

## 3. User journeys

| Journey | Behaviour |
| ------- | ----------- |
| Create onboarding draft | Optional legal entity chosen by name; tenant-wide when empty |
| Append onboarding reference | Pick reference type → search catalogue record, or mark unresolved with narrative |
| Post journal (finance / F&B) | Debit/credit via account picker when accounts exist; otherwise guided empty state |
| Ordered F&B journal | Service order picker or empty state (no UUID field) |

---

## 4. Security and tenant isolation

- All catalogue fetches use session-authenticated `/api/bomi/*` proxy → Nest `AuthGuard` + tenant session.
- No client-supplied tenant id on reference form except read-only current tenant option.
- UUID `ApiForm` input type retained for rare internal use only — **no remaining operator forms use it** in onboarding/journal paths.

---

## 5. Tests

| Command | Result |
| ------- | ------ |
| `pnpm --filter @bomi/web typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** |
| `pnpm test -- tests/web/entity-options.spec.ts` | **1/1 PASS** |
| `cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm test:e2e:customer-auth` | **3/3 PASS** |

---

## 6. Deployment status

| Environment | Status |
| ----------- | ------ |
| Local / git | Implemented on working tree; **commit** with C-PKG-01 closure artefacts |
| Vercel / Render production | **Not deployed** in this cycle (no deploy authorisation) |

**Commit SHA:** Recorded at commit time on `main` (see `git log -1` after push).

---

## 7. Known limitations

- Entity pickers are **client-side filter** over full lists — large catalogues may need future `?q=` APIs (BL-05 backlog).
- `organisation` reference type uses **legal entity catalogue** as surrogate (no separate organisations list API).
- Playwright **production** entity-picker journey not added; relies on unit + mock customer regression.

---

## 8. Registers

| Register | Update |
| -------- | ------ |
| `implementation-register.md` | Points to this report as C-PKG-02 delivery |
| `deferred-scope-register.md` | BL-05 partial server search still open |

---

## 9. Acceptance recommendation

**Status (9 December 2026):** **Provisionally accepted** — locally implemented per evidence in §5–§6. **Production deployment pending** (no push/deploy in closure cycle).

**Recommend OWNER ACCEPTANCE** of C-PKG-02 for **local / disposable** verification. **Not** production-complete until owner authorises push + Vercel deploy.

**Owner actions (optional, consolidated):** Authorise git **push** + Vercel deploy when ready to expose picker UX in production; G-C4 grants SQL when finance write E2E is prioritised.

---

*Programme residuals unchanged: R9, RES-1–8, Workstream B open items.*