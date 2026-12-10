# Milestone 2 — D Sams production tenant provision evidence

**Date:** 10 December 2026  
**Owner intake:** [BOMI-MILESTONE-2-PROVISIONAL-GATE-B-OWNER-INTAKE-001.md](./BOMI-MILESTONE-2-PROVISIONAL-GATE-B-OWNER-INTAKE-001.md)

## Hosted identifiers (persist — do not teardown)

| Field | Value |
|-------|--------|
| Tenant ID | `b98b020f-3696-4309-bf8d-30870d0890fa` |
| Business ID | `4f7342ef-3379-48dc-94df-ec7c6329c752` |
| Legal name | D Sams Oven & Table |
| Location (activated) | Okposi, Ohaozara LGA, Ebonyi State |

State file (gitignored): `.local/d-sams-provision-state.json`  
Config (gitignored): `docs/pilot/d-sams-production.local.json`

## Execute summary

| Phase | Result |
|-------|--------|
| Pre backup | `.local/backups/bomi-staging-pre-d-sams-tenant.dump` |
| Bootstrap + activation | ✅ |
| Master data apply | ✅ `d_sams_apply_ok` |
| Configuration verify | ✅ all pilotMatch |
| Tenant isolation | ✅ 4/4 |
| WP4 engineering | ✅ 3 PASS |
| Owner staff | ✅ okposidigital@gmail.com linked (local Supabase invite fallback); workforce **Ndidi** created |
| Post backup | `.local/backups/bomi-staging-post-d-sams-production.dump` |
| Playwright `test:e2e:m2-hosted` | ✅ **3/3** |

## Follow-ups

1. Set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` on **Render** API so `staff-onboarding` / tenant-invites work without local fallback.
2. If `tenant_bootstrap_admin` template apply returned 503, re-apply from PWA **Access & permissions** for okposidigital@gmail.com user.
3. Opening stock/finance: **zero/provisional** — update in BOMI before Gate F.
4. Ndidi: add login/email later via People + invite when ready.

## Programme status

M2 steps **2.02–2.05**, **2.08**, WP4 on production IDs: ✅  
**2.06** partial (admin linked; Ndidi workforce only)  
**2.07** deferred (provisional zero)  
**2.09 / M1** — run customer login walkthrough when admin accepts Supabase invite  
**Milestone 2 complete:** pending **O-12** walkthrough sign-off + **M1** on this tenant