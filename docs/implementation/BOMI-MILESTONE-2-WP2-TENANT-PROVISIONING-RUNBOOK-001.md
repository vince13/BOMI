# Milestone 2 — WP2 Tenant provisioning runbook (D Sams)

**Status:** Preparation only — **do not execute** until Gate B complete and owner authorises tenant creation.  
**Preserves:** Assurance tenant `aaaaaaaa-…aaaa`, IMPL-018 pilot `a0190180-…0001`.

---

## Phase 0 — Preconditions

- [ ] Milestone 1 owner-accepted  
- [ ] Gate B workbook validated  
- [ ] Pre-tenant `pg_dump` (`npm run db:hosted-free-backup`, `BACKUP_LABEL=pre-d-sams-tenant`)  
- [ ] `HOSTED_EXECUTION_APPROVED=1` only for documented DDL (no new migrations expected for M2)  
- [ ] Confirm `d-sams-production.local.json` uses **new** `tenantId` / `scope.scopeId` — script guard below

---

## Phase 1 — Dedicated tenant row

**Goal:** New `tenants` row; legal name from Gate B.

**Options (pick one per owner policy):**

1. **Admin SQL** (migration role): `INSERT INTO tenants (id, legal_name, status) VALUES (<new-uuid>, '<owner legal name>', 'active')` — use generated UUID v4, document in consolidated report.  
2. **Future API** if tenant-create HTTP is added — not required for M2 if admin insert is owner-approved.

**Forbidden UUIDs:** assurance tenant, pilot tenant, placeholder template zeros.

---

## Phase 2 — Onboarding → activation (IMPL-018)

Use hosted Nest API (`BOMI_API_URL`) with operator/submitter JWTs (minted HS256 — same pattern as `hosted-impl-018-activation-smoke.mjs`).

1. `POST /api/v1/onboarding` — `scopeType: tenant`, `draftContent` with Gate B legal/operating names, `activation.bootstrapAdminUserAccountId` = future admin `user_accounts.id`.  
2. `POST …/submit` → `POST …/approve` (workflow.approve holder, different subject).  
3. `POST …/activate` — records `onboarding_activation_outcomes`, creates legal entity, business, brand, branch, location, bootstrap grants.  
4. **Idempotent re-activate** must return same `businessId`.  
5. Store returned **`businessId`** in `d-sams-production.local.json` → `scope.scopeId`.

No use of assurance onboarding sessions.

---

## Phase 3 — Initial administrator

1. Create Supabase Auth user (owner-controlled) or use invite flow.  
2. `POST /api/v1/organisation/directory/tenant-invites` (requires `access.manage_grants` or workforce employment manager at tenant).  
3. Or link existing account: `PATCH` workforce member `user_account_id`.  
4. Confirm `tenant_memberships` active for admin.

---

## Phase 4 — Organisation structure (Gate B)

Via PWA or API under **D Sams tenant header**:

- Departments: bakery, restaurant, support (exact names from workbook).  
- `industry_module_activations` for `food_and_beverage` at **business** scope.  
- Inventory locations per Gate B (bakery store, restaurant kitchen, …).  
- Workforce members (no invented names — Gate B list).

---

## Phase 5 — Access (PWA only)

At tenant and business scope:

- Bootstrap admin: `access.manage_grants`, `workforce.manage_employment`, workflow codes per governance matrix.  
- Role templates: `tenant_bootstrap_admin`, `business_fb_kitchen_operator`, etc. — apply via `/management/access`.  
- Effective permissions preview before staff go-live.

No `hosted-operational-grants-*.mjs` SQL shortcuts on D Sams unless owner explicitly approves a one-off assurance-style script — **default is PWA/API grants**.

---

## Phase 6 — Master data (WP3)

When Gate B JSON ready:

```bash
pnpm m2:gate-b-preflight   # strict; requires GATE_B_VALIDATED=1 and populated local JSON
GATE_B_VALIDATED=1 HOSTED_DSAMS_TENANT_PROVISION_APPROVED=1 \
  node scripts/hosted/hosted-d-sams-provision-orchestrator.mjs --execute
```

Dry-run gap report (no execute):

```bash
pnpm m2:orchestrator-dry-run
```

`apply-d-sams-configuration.mjs` refuses assurance/pilot IDs when `DSAMS_PRODUCTION_MODE=1`.

---

## Phase 7 — Verification hooks

| Check | Command |
|-------|---------|
| Isolation | Adapt `hosted-impl-018-tenant-isolation.mjs` with D Sams tenant + business ids |
| Config inventory | `d-sams-verify-configuration.mjs` |
| Engineering prerequisites | `d-sams-readiness-check.mjs` (assurance grants only — rerun industry grants on D Sams after WP3 if needed) |

---

## Rollback note

Restore from pre-tenant dump only with owner approval. Pilot and assurance tenants must remain intact.