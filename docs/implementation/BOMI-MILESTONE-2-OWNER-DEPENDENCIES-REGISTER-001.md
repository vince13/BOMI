# Milestone 2 — Owner dependencies register (deferred)

**Updated:** 10 December 2026 (Milestone 2 **owner-accepted** — residuals below remain for Gate F / go-live)  
**Rule:** Engineering does **not** invent values below. Programme steps closed per `BOMI-MVP-MILESTONE-2-OWNER-ACCEPTANCE-001.md`.

| ID | Owner must supply | Blocks step | Status |
|----|-------------------|-------------|--------|
| **O-01** | Gate B workbook **VALIDATED** (not draft) | 2.01, WP3 execute | 🟡 **PROVISIONAL** — [intake 001](./BOMI-MILESTONE-2-PROVISIONAL-GATE-B-OWNER-INTAKE-001.md); full workbook before Gate F |
| **O-02** | Legal / operating business name (Gate B Business Identity) | 2.02, 2.03 | ✅ **D Sams Oven & Table** (10 Dec 2026) |
| **O-03** | Dedicated tenant UUID (or authorise auto-generate at execute) | 2.02 | ✅ `b98b020f-3696-4309-bf8d-30870d0890fa` |
| **O-04** | Initial administrator Supabase user / invite target | 2.03, 2.06 | 🟡 **okposidigital@gmail.com** linked — accept invite / login verify pending |
| **O-05** | Operator + submitter JWT subjects for onboarding (or bootstrap accounts) | 2.03 | 📋 **DEFERRED** → `HOSTED_DSAMS_*_SUBJECT` |
| **O-06** | `d-sams-production.local.json` populated from Gate B | 2.04–2.05 | 🟡 **PROVISIONAL** catalogue — owner to refine |
| **O-07** | Staff roster + emails + role assignments | 2.06 | 🟡 Admin + **Ndidi** (workforce); Ndidi login deferred |
| **O-08** | Opening physical stock count + reconciled quantities | 2.07 | 🟡 **Zero/provisional** per owner |
| **O-09** | Opening finance balances + account chart source | 2.07 | 🟡 **Zero/provisional** per owner |
| **O-10** | Gate B validation flag for automation | WP3 | ✅ used at execute (provisional intake) |
| **O-11** | Explicit provision execute approval | WP3 | ✅ executed 10 Dec 2026 |
| **O-12** | Daily ops walkthrough witness / sign-off | 2.09 | 📋 **DEFERRED** |
| **O-13** | Gate A amendment if dispatch/return required | 2.10 | 📋 **DEFERRED** (default: **prohibited**) |
| **O-14** | Gate F pilot go-live authorisation | Programme | 📋 **DEFERRED** |

**Check command:** `pnpm m2:owner-dependencies` (read-only, exit 0).