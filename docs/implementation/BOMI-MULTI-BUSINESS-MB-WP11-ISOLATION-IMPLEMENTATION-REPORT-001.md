# MB-WP11 — Multi-business operational isolation, commerce ownership & onboarding integrity

**Programme:** BOMI Multi-Business Enablement  
**Date (UTC):** 2026-12-31  
**Baseline:** `main` including MB-WP10 investigation report (`8d8ed24` docs)  
**Mode:** Coordinated implementation (local only — no deploy, no hosted DML/DDL)

---

## 1. Executive summary

MB-WP11 addresses cross-business leakage when the **operating business** does not match commerce and access admin data, and implements MB-WP10 **module eligibility** enforcement on permission grants.

| Area | Root cause | Fix |
|------|------------|-----|
| **Storefront `/storefront`** | `listStorefronts` and `loadStorefrontRow` returned all tenant storefronts the actor could see via commerce RLS; no `bomi.operating_business_id` filter | Operating-business SQL filter on list; assert on load/mutations |
| **Orders** | `listOrders` / `getOrder` / mutations same pattern | Filter lists by operating `business_id`; assert on read/mutate |
| **Access admin** | Static industry module lists; full permission catalogue | UI filtered by `industry_module_activations`; API eligibility on `POST permission-grants` |
| **Onboarding** | Silent `food_and_beverage` default when `industryModules` empty | Require explicit activities; PWA form + readiness gate |

---

## 2. Root causes (evidence)

### 2.1 Commerce

- `commerce_storefronts` RLS allows SELECT for any business where the actor holds commerce grants (`database/policies/027_storefront_commerce_rls.sql`). That is correct for **authorisation** but not **operating context**.
- `apps/server/src/modules/commerce/application/storefronts.ts` listed all visible rows with no operating filter (pre-WP11).
- Orders (`orders.ts`) listed all visible `commerce_orders` with optional query filters only — not operating business.

### 2.2 People & activity eligibility

Per [BOMI-MULTI-BUSINESS-BUSINESS-ACTIVITY-MODULE-ELIGIBILITY-INVESTIGATION-001.md](./BOMI-MULTI-BUSINESS-BUSINESS-ACTIVITY-MODULE-ELIGIBILITY-INVESTIGATION-001.md): `grantCustomPermissions` did not call `module_is_active` or eligibility logic.

### 2.3 Onboarding

`resolveIndustryModules` in `onboarding-activation.ts` defaulted to `food_and_beverage` when the draft omitted `activation.industryModules`.

---

## 3. Implementation

### 3.1 Commerce operating context

**New:** `apps/server/src/modules/commerce/application/commerce-operating-context.ts`

- `operatingBusinessIdColumnFilterSql` — append `business_id = operating` when GUC set  
- `assertCommerceBusinessMatchesOperating` — 403 on cross-business direct access  

**Updated:**

- `storefronts.ts` — list filter; create assert; `loadStorefrontRow` assert  
- `orders.ts` — list filter; storefrontId vs operating check; `getOrder` / `updateOrderStatus` / `assignOrder` assert  

### 3.2 Module eligibility (MB-WP10)

**New:** `apps/server/src/modules/organisation/application/module-eligibility.ts`

- `permissionEligibleForActiveModules`, `assertPermissionsEligibleAtScope`  
- Enforced when `BOMI_ENFORCE_MODULE_ELIGIBILITY` is not `0` (default: enforced)  

**Updated:**

- `custom-grants.ts` — eligibility before insert  
- `apply-role-template.ts` — eligibility for business-scoped templates  

**PWA:**

- `apps/web/src/lib/module-eligibility.ts`  
- `AccessGrantForm` + `management/access/page.tsx` — filtered picker and module-access options  
- `OnboardingIndustryActivitiesForm` on onboarding review  

### 3.3 Onboarding

- `resolveIndustryModules` throws `industry_modules_required` if empty  
- `onboarding-draft-readiness.ts` — activation blocked until activities saved  
- Review page copy and activities form  

---

## 4. Tests

| Layer | Artifact | Result |
|-------|----------|--------|
| Unit | `apps/server/test/module-eligibility.spec.ts` | 3 passed (`pnpm test module-eligibility`) |
| HTTP+DB | `apps/server/test/multi-business-tranche3-http-database.spec.ts` — WP11 storefront, orders, permission grant | Requires `DATABASE_URL_APP` + `DATABASE_ADMIN_URL` (not run in agent env if unset) |

### WP11 disposable scenarios added

1. Storefront list under operating A excludes B; direct GET B under operating A → 403  
2. Orders list under operating B excludes A’s reference; direct GET A order under B → 403  
3. `hospitality.read` grant at construction-only business B → 400 `permission_not_eligible`  

---

## 5. Database / hosted implications

- **No migrations** in this mandate.  
- **Hosted backfill still required** (per MB-WP10): audit `industry_module_activations` for Acme/D Sams; owner confirmation before strict eligibility in production if data is wrong.  
- **Optional future:** DB triggers on `*_permission_grants` for eligibility (MB-WP10-06) — not implemented.  

---

## 6. Remaining limitations

- Commerce **RLS** still allows cross-business reads at the SQL layer if operating GUC is unset; WP11 enforces operating context in **application** layer for list/detail APIs used by the PWA.  
- **Tenant-wide** commerce grants + no operating business selected may still show all authorised storefronts (unchanged; use operating context in UI).  
- **Module-access grant** form options are driven by operating business activations; per-scope dynamic options when scope ≠ operating business are not client-dynamic (scope still validated server-side).  
- **Group / tenant reporting** order aggregation not changed — separate authorised paths only.  

---

## 7. Hosted acceptance (owner)

1. Acme operating → `/storefront` empty or Acme-only; no D Sams configuration.  
2. D Sams operating → D Sams storefront and orders restored.  
3. Switch operating business — lists refresh.  
4. Access → grant module/permissions reflect registered activities.  
5. New onboarding → must save activities on Review before Activate.  

---

## 8. Rollback

- Set `BOMI_ENFORCE_MODULE_ELIGIBILITY=0` on API to disable grant eligibility checks only.  
- Revert commerce operating asserts/filters if emergency (restores pre-WP11 tenant-wide commerce visibility).  

---

## 9. Release readiness

| Gate | Status |
|------|--------|
| A Architecture / ownership | Documented above |
| B Activity eligibility | API + PWA implemented |
| C Storefront isolation | API implemented |
| D Order isolation | API implemented |
| E Onboarding integrity | Draft + activation guard |
| F Security | Operating asserts + eligibility API |
| G Regression | Unit pass; disposable WP11 tests added |
| H Delivery | Local commit; **not pushed/deployed** |

---

## 10. Key file index

- `apps/server/src/modules/commerce/application/commerce-operating-context.ts`  
- `apps/server/src/modules/organisation/application/module-eligibility.ts`  
- `apps/server/src/modules/commerce/application/storefronts.ts`, `orders.ts`  
- `apps/server/src/modules/organisation/application/custom-grants.ts`  
- `apps/web/src/app/(app)/management/access/page.tsx`  
- `apps/web/src/components/AccessGrantForm.tsx`  
- `apps/web/src/components/onboarding/OnboardingIndustryActivitiesForm.tsx`  
- `apps/server/test/multi-business-tranche3-http-database.spec.ts` (WP11 cases)  

---

**Recommendation:** Run disposable `multi-business-tranche3` and manual staging checks (Gates C–E) before merge/deploy. Hosted activation audit remains a prerequisite for production eligibility strictness on real tenants.