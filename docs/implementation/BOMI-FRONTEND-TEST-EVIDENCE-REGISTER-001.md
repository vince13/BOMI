# BOMI frontend test evidence register

**Programme:** Frontend Quality (WP06)  
**Pilot baseline (preserved, do not weaken):** G1 11/11, pilot HTTP 7/7, hosted UAT 9/9 + 5/5, Jest 444 — see `BOMI-PILOT-OWNER-FINAL-ACCEPTANCE-RECORD-001.md`

---

## Programme verification (19 Dec 2026)

| Check | Result | Notes |
|-------|--------|-------|
| `pnpm --filter @bomi/web typecheck` | PASS | After dashboard + `PageHeader` change |
| Dashboard visual | Pending | Owner/agent desktop + mobile capture next pass |
| Playwright regression | Not rerun | Scheduled after shell pass |

---

## Prior visual baselines (reference)

| Set | Path |
|-----|------|
| Workstream C tranche-2 | `docs/implementation/frontend-screenshots/tranche-2/` |
| INV-OPS pilot | `docs/implementation/frontend-screenshots/inv-ops-01/` |
| Hosted pilot UAT | `docs/implementation/frontend-screenshots/hosted-pilot-uat/` |
| Storefront studio | `apps/web/scripts/capture-storefront-screenshots.mjs` |

**End of register.**