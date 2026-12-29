# BOMI — Forms & Documents capability spec 001

**Date:** 12 December 2026. **Status:** Slices 1–3 implemented. `0024` + `024` **applied to hosted 12 Dec 2026** after a direct `pg_dump` backup. Tenant-scope grants are supported as a real scope (not a wildcard).
**Decisions recorded:** D1 BOMI root + public fill links · D2 in-place reset of test transactions · D3 Phase 1 forms · D4 no-login WhatsApp links with expiring tokens · D5 reuse `workflow.approve`.

## 1. Principle

BOMI is the root. Forms are a **capability (node)** of the same platform, not a separate app and not D Sams-specific screens. The public fill page is a surface of BOMI, not a second front end.

## 2. Surfaces

| Surface             | Purpose                                                             |
| ------------------- | ------------------------------------------------------------------- |
| `/forms`            | List/filter instances by status, scope, template, supplier, date    |
| `/forms/new`        | Pick a template and start an instance (internal)                    |
| `/forms/[id]`       | View, submit, approve/reject/clarify, print, share, link records    |
| `/forms/[id]/print` | A4 print view (browser print → PDF)                                 |
| `/forms/templates`  | Admin: template versions, activation (reuse `access.manage_grants`) |
| `/f/[token]`        | Public mobile form; no login; expiring token; WhatsApp share target |

## 3. Lifecycle

`draft → submitted → under_review → approved | rejected | clarification_required → void`

- Drafts are editable and never count in reporting or balances.
- Submitted instances are locked; resubmission creates a new revision (append-only).
- Only **approved** instances count, create canonical records, or post money.
- Rejected/clarification keep reason and history.
- Approved instances are immutable; corrections use a new instance or `void` (never delete).
- No-self approval; exact scope; existing `workflow.approve` authority.

## 4. Data model (additive)

| Table              | Key fields                                                                                                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `form_templates`   | id, tenant_id nullable (platform pack), industry, code, version, title, schema jsonb, print_layout, status, created_by                                                                                                                                 |
| `form_instances`   | id, tenant_id, template_id, template_version, scope_type/id, status, revision, data jsonb, subtotal/tax/total numeric, currency, submitter_name/phone, submitted_by/at, approved_by/at, public_token_hash, token_expires_at, channel, workflow_task_id |
| `form_attachments` | tenant_id, instance_id, evidence_object_id, kind (scan/photo/pdf)                                                                                                                                                                                      |
| `document_links`   | tenant_id, instance_id, entity_type, entity_id, relation                                                                                                                                                                                               |

Reuse `evidence_objects`, `workflow_tasks/decisions`, `audit_events`. No new ledger, permission, tenant, organisation or audit store.

## 5. Financial integration

Approved forms are the **source document**; existing services remain the only writers of canonical records:

| Form                                | Canonical action (after approval)             |
| ----------------------------------- | --------------------------------------------- |
| Purchase Order                      | create procurement order (existing service)   |
| Goods Received Note                 | `recordGoodsReceipt`                          |
| Supplier Invoice / Payment Control  | `recordFinanceInvoice` + invoice match        |
| Payment Voucher                     | `recordFinancePayment` / `postFinanceJournal` |
| Petty Cash Requisition & Retirement | expense posting + retirement evidence         |

Rules: only approved totals are used; drafts never; one instance → one canonical record (idempotent); the form id is stored in `document_links`; no duplicate rows on retry.

## 6. Public link security

- 256-bit random token; only a hash stored; tenant-scoped; revocable.
- Default 7-day expiry; single-use on submit; rate-limited.
- No listing; no other tenant data; no internal IDs exposed.
- Upload limits; file type checks; evidence metadata until R2 round-trip.
- Submitter name/phone captured for provenance; optional OTP later.
- Every view/submit audited.

## 7. Templates and renderers

- JSON schema: sections → fields (`text`, `number`, `date`, `select`, `entity`, `line_items`, `checklist`, `signature`).
- Renderers: generic form, line-item table, checklist grid, signature block.
- Versions immutable; instances pin the version they were created with.
- Industry packs share core financial forms and add industry-specific ones.

## 8. Phase 1 forms (confirmed)

1. **Purchase Order** — supplier, contact/address, order/required dates, delivery location, payment terms, line items (item/spec, qty, unit, unit cost, line total), subtotal/delivery/tax/total, instructions, requested/approved/supplier acceptance.
2. **Goods Received Note** — PO reference, supplier, delivery note/invoice no, received at/by, lines (ordered/received/condition/accepted), discrepancies, signatures.
3. **Supplier Invoice / Payment Control** — supplier, invoice no/date, PO no, GRN no, amount, checked against delivery, discrepancy, due date, payment status, checked/approved/payment reference.
4. **Payment Voucher** — voucher no/date, payee, department, purpose, amount figures/words, method, reference, supporting documents, prepared/checked/approved/received.
5. **Petty Cash Requisition & Retirement** — request no/date, requester/department, amount, purpose, approval; retirement lines (date, description, receipt no, amount), total spent, balance returned, amount due, signatures.

## 9. Employment agreement

Generated from the employment record (name, position, department, salary, start date, reporting officer), versioned template, typed signature + timestamp (OTP optional), stored as evidence, linked to the employment. Sensitive: no public link; one-time employee link only.

## 10. Permissions

- Submit/approve: reuse `workflow.submit` / `workflow.approve` at the form scope.
- Financial posting: existing finance/procurement permission codes.
- Template administration: `access.manage_grants` at tenant initially; no new permission codes in Phase 1.
- Public fill: token only; no membership.

## 11. API (proposed)

`GET/POST /api/v1/forms`, `GET/PATCH /api/v1/forms/:id`, `POST /api/v1/forms/:id/submit|approve|reject|request-clarification|void|share`, `GET /api/v1/forms/:id/print`, `GET/POST /api/v1/forms/public/:token`, `GET/POST /api/v1/forms/templates`.

## 12. Integrity

One transaction per transition; optimistic `revision`; stale → 409; idempotent submit/approve; approved immutable; RLS + exact scope; audit on every transition; no partial writes.

## 13. Acceptance tests

Public link expiry/revocation; cross-tenant denial; no-self approval; duplicate submit/approve; approved-only totals; canonical record created once; evidence retained; print view; audit trail; mobile layout.

## 13a. Slice 1 artefacts (12 Dec 2026)

- `database/migrations/0024_forms_foundation.sql` — `form_templates` (5 Phase 1 templates), `form_instances`, `form_attachments`, `document_links`, transition/immutability trigger.
- `database/policies/024_forms_rls.sql` — tenant/scope RLS, no DELETE, platform templates readable.
- `database/prisma/schema.prisma` — mirror models.
- `scripts/database/forms-foundation-disposable-test.mjs` — 18/18 disposable checks (draft revision, submit, immutability, approve by different actor, no-self, review reason, invalid transition, isolation, no delete, public get/submit, used and expired tokens).
- `apps/server/test/forms-validation.spec.ts` — 8 request-schema unit tests.
- Not applied to hosted; requires release authorisation.

## 13b. Slice 2 artefacts (12 Dec 2026)

- `apps/server/src/modules/forms/application/forms.ts` — list/create/get/update draft/submit/review/void/share, public get/submit, `workflow.submit`/`workflow.approve` checks, no-self review, revision conflicts, hashed tokens.
- `apps/server/src/api/forms.controller.ts` — `/api/v1/forms` (+templates, :id, submit, review, approve, reject, request-clarification, void, share).
- `apps/server/src/api/forms-public.controller.ts` — unauthenticated `/api/v1/forms/public/:token` (GET/POST).
- `apps/server/src/infrastructure/database/public-request-runner.ts` — public session: `bomi_app` role, no actor/tenant GUC; token functions are `SECURITY DEFINER`.
- `packages/validation/src/forms.ts` — request schemas (scope, totals, reason required, share 1–30 days, public submit).
- `apps/web/src/app/api/public/forms/[token]/route.ts` + `requestBackendPublic` — same-origin, request marker, 256 KB cap, token format check.
- `apps/web/src/middleware.ts` — `/f` is public.
- Public submission clears `reviewed_by/reviewed_at/review_reason` and the token; resubmission after clarification starts a clean review.

Status codes stay inside the existing contract (400/401/403/409/503); an invalid or expired link is `403 form_link_invalid`.

## 13c. Slice 3 artefacts (12 Dec 2026)

| Surface                   | File                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| Register `/forms`         | `apps/web/src/app/(app)/forms/page.tsx` — status filters, template/scope/total, links to detail       |
| Detail `/forms/[id]`      | `apps/web/src/app/(app)/forms/[id]/page.tsx` — status, revision, provenance, document view, workbench |
| Print `/forms/[id]/print` | `apps/web/src/app/forms/[id]/print/page.tsx` — A4 document, print/save PDF                            |
| Public fill `/f/[token]`  | `apps/web/src/app/f/[token]/page.tsx` + `PublicForm` — mobile-first, no login                         |
| Renderer                  | `FormFields` (editor; line items become cards on phones), `FormDocument` (read-only)                  |
| Actions                   | `FormWorkbench` — save draft, submit, approve/reject/clarify, void, share link + WhatsApp/copy        |
| Schema helpers            | `apps/web/src/lib/forms-schema.ts` — defensive parse, line totals, totals derivation, status labels   |
| Create                    | `FormCreate` — template + exact scope                                                                 |
| Navigation                | `Forms & documents` under Operations                                                                  |

Verification (12 Dec 2026, local only):

- 143 Jest tests (6 new schema tests) + disposable SQL 22/22 + internal HTTP 11/11.
- SSR render checks with a minted local session: register, draft editor, review actions, print.
- Public page screenshot on a phone-width viewport; no console errors.
- Public submission through the Next proxy returned 200 and the link then showed “not available”.
- Approval through the Next proxy returned 200 with `approved_by` set to the second actor.
- Fixture tooling: `scripts/database/forms-demo-seed.mjs` (local container; prints local tokens; stop with `docker rm -f bomi-forms-demo`).

## 13d. Hosted application (12 Dec 2026)

- Backup: `.local/backups/bomi-staging-pre-forms-0024-direct-20261212.dump` (1.8 MB, 171 table-data entries; direct connection because the pooler connection hung).
- Applied `0024_forms_foundation.sql` + `024_forms_rls.sql` in one transaction via `scripts/database/apply-forms-0024.mjs`.
- Verified: 4 tables, RLS + FORCE, 5 active platform templates, 2 public functions, policies (3/3/2/2), triggers (`form_instances_enforce`, `form_instances_audit`).
- Hosted public route now returns `403 form_link_invalid` for an unknown token (schema present, API deployed).
- Re-verify read-only with `FORMS_VERIFY_ONLY=1 HOSTED_EXECUTION_APPROVED=1 node scripts/database/apply-forms-0024.mjs`.

### Tenant scope (fix after first hosted view)

Existing operational grants are tenant-wide (`workflow.submit` / `workflow.approve`, `scope_id = NULL`). The first Forms page hid "Start a form" because it only checked node scopes. Fixed:

- `canTenant()` recognises tenant-wide grants; the register offers **Tenant · whole business** when held.
- `createForm` now also requires `workflow.submit` at the requested scope (API and UI agree).
- Detail-page checks already compared exact scope, so tenant-scope forms show the right actions.

## 14. Build slices

1. Migration + RLS + template seed (PO, GRN, supplier invoice, payment voucher, petty cash).
2. Service + API + public token route.
3. PWA: list, detail, fill, print, share.
4. Canonical linkage (procurement/finance) after approval — **completion tranche (0085–0086, local)** — entity-resolution PO/GRN UX, procurement document reads, posting savepoints + `posting_in_progress`, disposable/E2E verification package (`BOMI-FORMS-SLICE-4-COMPLETION-RECORD-001.md`); payment voucher & petty cash still deferred.
5. Employment agreement template.
6. Tests + hosted preflight.

## 15. Test-data reset (recorded)

D Sams test transactions purged 12 Dec 2026: 17 invoices, 18 payments, 9 stock counts, 16 exceptions, 16 reviews (76 rows). Backup `.local/backups/bomi-staging-pre-test-finance-reset-20261212.dump`. Master data, users, grants, onboarding history and audit preserved. Script: `scripts/database/purge-tenant-test-transactions.mjs`.
