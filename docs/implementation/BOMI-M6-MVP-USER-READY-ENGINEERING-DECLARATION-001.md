# BOMI — M6 MVP user-ready engineering declaration

**Date:** 10 December 2026  
**Scope:** D Sams Oven & Table controlled operational pilot (not GATE-PROD)  
**Tracker:** [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md)

## Engineering attestation

The undersigned engineering programme confirms that, for tenant `b98b020f-3696-4309-bf8d-30870d0890fa` and business `4f7342ef-3379-48dc-94df-ec7c6329c752`:

1. **Product (6.01–6.04):** Premium PWA UX and M6 write APIs (payment, stock count, invoice match, exception + review) are implemented and typechecked.
2. **Grants (6.05):** Role templates and D Sams grant delta applied (`pnpm m6:grant-delta`).
3. **Hosted API (6.06, 6.10):** `pnpm m6:deploy-preflight` strict PASS; `pnpm m6:hosted-suite` PASS (Dec 2026).
4. **Invites (6.08):** Render `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`; Postgres **0022**; `pnpm m6:invite-posture` PASS.
5. **Verification (6.19–6.22):** `pnpm m6:wp6c-spine` + `pnpm m6:dsams-write-smoke` PASS including two-actor exception review and tenant isolation.
6. **Evidence (6.09):** Metadata + capabilities path live; R2 bytes per `pnpm m6:r2-posture` (pilot may accept metadata-only).
7. **Web (6.07):** Production routes reachable (`pnpm m6:pwa-probe`); M6 forms verified via `pnpm m6:pwa-forms` when customer test credentials configured, else owner MR.

## Not covered by this declaration

- Owner Gate B / opening balances / training / parallel run / Gate F (**6.11–6.18**) — see [owner programme](./BOMI-M6-OWNER-PROGRAMME-001.md).
- Final owner sign-off on [MVP launch template](./BOMI-MILESTONE-3-MVP-LAUNCH-DECLARATION-TEMPLATE-001.md) (**6.25** owner signature).

## Evidence commands

```bash
pnpm m6:hosted-suite
pnpm m6:r2-posture
pnpm m6:reconciliation-smoke
pnpm m6:engineering-closeout-report
pnpm m6:pwa-forms   # optional; requires BOMI_CUSTOMER_TEST_* in .env.local
```

**Engineering sign-off:** _________________________ **Role:** Programme engineering **Date:** 10 Dec 2026