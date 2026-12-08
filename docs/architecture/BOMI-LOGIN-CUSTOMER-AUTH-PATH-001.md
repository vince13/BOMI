# BOMI — Customer Login Path vs Operator Assurance 001

**Date:** 8 December 2026.

---

## Current state (preserved)

| Audience | Mechanism | UI |
| -------- | --------- | -- |
| **Operator assurance** | HS256 bearer + tenant UUID → httpOnly cookies | `/login` runbook-oriented form |
| **Future customers** | Supabase Auth (email/password, verify) | Same visual system; no UUID fields |

## Customer path (when owner enables staging Auth)

1. Email/password sign-in via Supabase-hosted or embedded Auth UI (Workstream B/C gate).
2. Session established through **existing** `POST /api/session` contract using Supabase-issued JWT — no second cookie mechanism.
3. Tenant selection from **authorised tenant list** returned by API (named orgs), not pasted UUIDs.
4. Operator mint script remains for CI/assurance only — not shown to ordinary users.

## UX-002 / BL-03–04

- Remove tenant UUID and bearer fields from customer `/login` when Auth is wired.
- Keep operator runbook flow documented separately (internal doc link in operator-only build flag optional).

## Registration boundary

`/register` stays disabled at API until `BOMI_REGISTRATION_ENABLED` and Auth config approved.

---

**No hosted Auth changes in this execution slice.**