# BOMI — P09-HOSP-EXT (Workstream D, Tranche 1) completion report

**Date:** 9 December 2026  
**Recommendation:** **ACCEPT** IMPL-012 Release 1 hospitality **HTTP + operational PWA tranche** — subject to owner deploy of Render + Vercel and assignment of `hospitality.*` grants on pilot scopes. **H2–H10** capabilities remain deferred.

---

## Scope delivered (Tranche 1)

| Capability | Detail |
| ---------- | ------ |
| **HTTP API** | `HospitalityController` — room categories, rooms, guests, reservations, cancellations, check-in/out, housekeeping observations, guest requests, stay settlement (`settleHospitalityStay`) |
| **Operational reads** | `api/v1/operational/hosp/*` (10 list routes) |
| **PWA** | `/hospitality` — Overview, Rooms, Reservations, Front desk, Housekeeping |
| **Permissions** | `hospitality_permission_grants` wired in `requirePermission` |

**Explicitly not in Tranche 1:** rate plans (H2), checklist inspections (H4), events/venues (H6), hotel procurement (H7), folio refunds outside ledger (H8), booking channels (H10), maintenance outages / `record_hospitality_outage`, F&B service links.

**No schema migrations.**

---

## Verification

| Command | Result |
| ------- | ------ |
| `pnpm typecheck` | Pass |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:hosp-ops` | **2/2** |
| `apps/server/test/hospitality-http-database.spec.ts` | Runs when `DATABASE_URL_APP` + `DATABASE_ADMIN_URL` set |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:workstream-c-production` (with `.env.local` sourced) | **25 passed**, 1 skipped (unprovisioned account) — 9 December 2026 |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:hosp-ops` | **2/2** |

---

## Deploy

Production verified on **Vercel** PWA + **Render** API after hospitality tranche deploy and UI contrast fix (`b40a9c1`). Grant `hospitality.read` plus operational codes via `scripts/database/hosted-operational-grants-industry.mjs` (owner-executed on hosted DB).

---

## Governance

- `deferred-scope-register.md` — `P09-HOSP-EXT` → **partially delivered** (Release 1 HTTP/PWA; H2–H10 deferred).
- `implementation-register.md` — Workstream D pointer updated.

---

## Acceptance recommendation

Recommend owner acceptance of **P09 Tranche 1** as the reusable hospitality operations shell aligned with accepted **IMPL-012** database rules, with deferred items unchanged.