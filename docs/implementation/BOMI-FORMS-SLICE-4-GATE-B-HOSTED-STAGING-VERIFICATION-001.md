# BOMI Forms Slice 4 — Gate B hosted staging verification

**Date:** 2026-12-29  
**Prerequisite:** Hosted Postgres has migrations **0080–0086** applied and verified (`BOMI-FORMS-SLICE-4-HOSTED-MIGRATION-APPLY-REPORT-001.md`). Gate A passed locally (`pnpm test:gate-a-local` → `gate_a_local_ok`).  
**Separate approvals:** (1) git push of documentation/tooling commits; (2) deploy application containing **`2b64910`** (or later tip that includes it) to **hosted staging** only.

**Gate B is not satisfied by HTTP 200 on list endpoints alone.** It must prove the operational chain, safety properties, and linkage to source forms.

**Execution (2026-12-29):** `HOSTED_EXECUTION_APPROVED=1 pnpm test:gate-b-hosted` → `gate_b_hosted_ok`. Evidence: `BOMI-FORMS-SLICE-4-GATE-B-VERIFICATION-RESULTS.json`. Render live at `c47d5a8` (includes `2b64910`). Full HTTP chain on hosted Postgres passed via `forms-canonical-posting-http-database.spec.ts`; remote list APIs 200 without/with tenant scope. **Follow-up:** optional PWA `/procurement` walkthrough; investigate harness `purchaseOrderId` filtered query (400).

---

## 1. Deploy gate

| Step | Owner | Evidence |
|------|--------|----------|
| Confirm deploy target (Render API / Vercel web) is **staging**, not production | Operator | Service name / branch / env group |
| Deploy revision **≥ `2b64910`** (`fix(procurement): correct PO panel errors and supplier UX`) | Operator | Git SHA on running service / deploy log |
| Confirm `DATABASE_URL_APP` on API points at **same** Supabase project where **0085/0086** were applied | Operator | Redacted host/project ref match |
| Confirm web `BOMI_API_URL` targets deployed API | Operator | Browser network tab / env |

---

## 2. Operational chain (required)

Execute on staging with real JWTs and tenant scope (not disposable test UUIDs unless seeded on staging).

| # | Step | Pass criteria |
|---|------|----------------|
| 1 | Create **multi-line Purchase Order** form (draft) | 201; supplier + inventory pickers resolve scoped entities |
| 2 | **Submit** → **Approve** (distinct actors) | Status transitions; self-approval denied |
| 3 | **Canonical posting** to Procurement | `procurement_purchase_orders` + lines; `form_instances.status` → `posted`; document link present |
| 4 | **PO documents / lines APIs** | 200; lines work **with** and **without** `purchaseOrderId`; tenant-scoped counts match DB |
| 5 | **Goods Received Note** against posted PO | Posting creates receipts / inventory effect per design |
| 6 | **Supplier invoice** form | Posts to finance boundary; idempotent retry on repost |
| 7 | **Procurement UI** (`/procurement`) | Panels load without `database_schema_not_provisioned`; PO table shows `form_path` / source linkage where applicable |

Reference disposable evidence: `apps/server/test/forms-canonical-posting-http-database.spec.ts` (behavioural model; staging uses real identities).

---

## 3. Safety and isolation (required)

| Property | How to verify on staging |
|----------|---------------------------|
| **Permission separation** | Poster lacks `procurement.order` → posting fails until grant; read without `procurement.read` → denied |
| **Retry safety** | Duplicate `post-canonical` returns 200 idempotent `posted` or 409; no duplicate PO headers per `source_form_instance_id` |
| **Partial failure recovery** | Bad line reference → `posting_failed` + message; fix grants/data → retry succeeds once |
| **Tenant isolation** | Cross-tenant token + tenant header → 404/hidden on form GET and operational lists |
| **Revision conflict** | `post-canonical` with stale `expectedRevision` → rejected |
| **Source-document links** | `GET .../forms/{id}/document-links` includes `procurement_purchase_order` after PO post |

Optional automated cross-check after deploy: extend hosted smoke script (no production credentials in repo).

---

## 4. Explicit non-goals (this release)

- **No** synchronisation between `procurement_suppliers` and `expense_vendors` (separate registers; future business-party decision).
- **Not** production launch or production DB migration.
- **Not** acceptance from migration verify alone or two list-endpoint 200s.

---

## 5. Evidence to record

- Deploy commit SHA and timestamp  
- Operator identities used (submitter / approver / poster)  
- Form instance IDs and resulting `procurement_purchase_orders.id`  
- Screenshots or HAR for `/procurement` and one full chain  
- Any defects filed with repro and staging SHA  

---

## 6. Repository note (push scope)

Commits ahead of `origin/main` at last check (2026-12-29): **`43d3fbe`…`70afc0b`** (4 commits: migration apply report + `0086` script, verification JSON, Gate A harness, this Gate B checklist). **`2b64910`** already on remote. Exclude unstaged screenshot churn and untracked `DSams Oven & Table/`, `zList/` from push unless explicitly added.