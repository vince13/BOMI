# BOMI — Parallel Execution Integrated Status 001

**Date:** 8 December 2026 (post screenshot verification).

---

## Tracks

| Track | Status |
| ----- | ------ |
| **Frontend tranche 1–2** | Implemented locally; **14 screenshots** on disk; visual review complete with noted defects (+ fixes after capture) |
| **Workstream B** | Adapter + runbooks + health split + disposable tests; **not** production-operational |

**Git:** `origin/main` = `db0643f` only. All UX/B commits local.

---

## Screenshot / auth blocker (resolved)

Initial capture failed with **401** on `POST /api/session` because:

1. API pooler SSL (`SELF_SIGNED_CERT_IN_CHAIN`) without TLS workaround, and/or
2. Stale JWT in creds file.

**Resolution:** Fresh minted JWT + `NODE_TLS_REJECT_UNAUTHORIZED=0` for local API + running Nest on `:4000` and Next on `:3100`.

---

## Dependencies

| Link | State |
| ---- | ----- |
| Entity/evidence pickers → read APIs | OK |
| File upload UX → R2 presign HTTP | Open |
| Customer login → Supabase Auth | Owner gate |
| Worker notifications → pgmq | Design only |

---

## Owner decisions only

1. Approve **UX push** after reviewing PNGs under `frontend-screenshots/tranche-2/`.
2. Provision **R2** and approve presign HTTP wiring.
3. **Auth** staging + registration flag (when ready).
4. **Worker host** + pgmq SQL.
5. Re-capture **onboarding review** screenshot after session stack stable.

---

## Report index

- `BOMI-FRONTEND-TRANCHE-2-DELIVERY-REPORT-001.md`
- `BOMI-WORKSTREAM-B-DELIVERY-REPORT-001.md`