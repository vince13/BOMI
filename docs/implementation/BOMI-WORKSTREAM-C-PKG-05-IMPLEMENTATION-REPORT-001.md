# BOMI — Workstream C-PKG-05 implementation report 001 (C-UX-5)

**Date:** 9 December 2026 (UTC).  
**Package:** **C-PKG-05** / **C-UX-5** — Evidence download UI (in-app bytes via presigned GET).  
**Authority:** `BOMI-WORKSTREAM-C-EXECUTION-PLAN-001.md` §6 (**C-UX-5**).  
**Depends on:** IMPL-006 evidence + R2 adapter; Workstream B production bytes (§J–§K); C-PKG-02/03 **unchanged** (provisionally accepted).

---

## 1. Scope delivered

| # | Requirement | Result |
| - | ----------- | ------ |
| 1 | Evidence library in authorised business context | **PASS** — scope labels via org nodes; RLS-backed list |
| 2 | Download via `GET …/download-intent` + private R2 (no public ACL) | **PASS** |
| 3 | `evidence.read` enforcement | **PASS** — server `EvidenceR2Service.createDownloadIntent` + RLS on metadata |
| 4 | Expired / missing / storage / network / auth errors | **PASS** — client mapping + one automatic re-intent on presign 403 |
| 5 | Loading / empty / success / error UI | **PASS** |
| 6 | No presigned URL display; metadata-only in HTML | **PASS** |
| 7 | Sensible download filenames from `object_key` + content type | **PASS** |
| 8 | Browser tests | **PASS** (fixture corrected same-origin; see §5) |
| 9 | Backend / unit tests | **PASS** |
| 10 | Responsive list + detail layout | **PASS** |

**Out of scope:** Public R2 URLs; new storage provider; hosted SQL; deploy/push.

---

## 2. Architecture

```
Operator session (httpOnly cookies)
  → Next.js `/api/bomi/evidence/objects/:id/download-intent` proxy
  → Nest `EvidenceController.downloadIntent`
  → DB: evidence_objects row + `requirePermission(evidence.read)`
  → `EvidenceR2Service` presign GET (server-only R2_* env)
  → Browser fetch(presignedUrl) → Blob → `<a download>` (no URL in DOM)
```

**Listing/detail** use existing `GET /api/v1/evidence/objects` (+ `/:id`, annotations). No new migrations.

---

## 3. Files changed

| Path | Role |
| ---- | ---- |
| `apps/web/src/lib/evidence-display.ts` | File labels, scope enrichment |
| `apps/web/src/lib/evidence-download.client.ts` | Intent fetch, presign GET, errors, retry |
| `apps/web/src/components/EvidenceDownloadButton.tsx` | Download UX + test ids |
| `apps/web/src/components/EvidenceRecordList.tsx` | Library cards + download + detail link |
| `apps/web/src/app/(app)/evidence/page.tsx` | Library-first evidence workspace |
| `apps/web/src/app/(app)/evidence/[id]/page.tsx` | Detail + download + annotations table |
| `apps/web/src/app/api/test/evidence-download-fixture/route.ts` | E2E-only same-origin byte fixture (`BOMI_E2E_FIXTURES`) |
| `apps/web/playwright.evidence.config.ts` | Evidence E2E webServer |
| `apps/web/tests/evidence-download.spec.ts` | 5 browser journeys |
| `apps/web/package.json` | `test:e2e:evidence` |
| `tests/web/evidence-display.spec.ts` | Unit helpers |
| `apps/server/src/modules/evidence/application/evidence-r2.service.spec.ts` | Hidden row → 403 |
| `apps/server/test/core-api-http-database.spec.ts` | Download-intent 200/503 + cross-actor 403 |

**Removed from main evidence page:** UUID-gated `AnnotationViewer` (annotations on detail route only).

---

## 4. User journeys

| Journey | Steps |
| ------- | ----- |
| Browse library | `/evidence` → searchable list with scope, checksum, download |
| Download | **Download original** → intent → blob save as `pilot-receipt.pdf` (etc.) |
| Detail | **View details** → metadata panel + download + annotations |
| Denied | Metadata route may 404; download shows `evidence.read` message |
| Unauthenticated | Middleware → `/login` |

---

## 5. Tests and results

| Command | Result |
| ------- | ------ |
| `pnpm --filter @bomi/web typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** (includes `/evidence`, `/evidence/[id]`) |
| `pnpm test -- tests/web/evidence-display.spec.ts apps/server/.../evidence-r2.service.spec.ts` | **5/5 PASS** |
| `core-api-http-database.spec.ts` (download assertions) | Runs when `DATABASE_URL_APP` set |
| `cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm test:e2e:evidence` | **5/5 PASS** after same-origin fixture fix (initial cross-origin mock to `:4502` failed fetch; corrected in this package) |

---

## 6. Known residuals

- **PLAT-R2-LIFECYCLE:** Retention/restore drill still open; local UI does not prove lifecycle policy.
- **RES-2:** Not waived; production byte proof remains separate from this UI package.
- **Production PWA:** C-PKG-02/03/05 deploy still **pending** (G-C5).
- **Annotation UUID form:** Replaced on main page; detail uses server-loaded annotations only.

---

## 7. C-UX-4 local preparation (commenced, same branch)

Per owner directive to continue after C-UX-5 without hosted SQL:

| Deliverable | Path |
| ----------- | ---- |
| G-C4 hosted SQL **proposal** (owner-only) | `scripts/database/proposed/0018_hosted_operational_grants_finance_procurement.sql` |
| Finance/procurement PWA write E2E (mock API) | `apps/web/tests/domain-write-finance-procurement.spec.ts`, `playwright.domain-write.config.ts` |
| Journal form test hook | `JournalForm.tsx` `data-testid` |

**G-C4 owner request (single):** Execute hosted grant package **0018** (finance + procurement + inventory move grants at assurance business `…aaab`) using the same bootstrap pattern as **0017**, then verify `effective-permissions` for the assurance admin before production finance/procurement write verification.

---

## 8. Governance

No P22; no push/deploy; no hosted SQL execution by agent; C-PKG-02/03 records untouched.

---

## 9. Acceptance recommendation

**Status (9 December 2026):** **Provisionally accepted** per owner directive; baseline commit **`442d8d1`** and this report remain authoritative. Production cutover remains gated with C-PKG-02/03 (**G-C5**).

**Commit:** `663035e` on local `main` (not pushed).

---

## 10. Commit

See local `main` after commit message: `feat(C-PKG-05): evidence download UI and C-UX-4 local prep`.