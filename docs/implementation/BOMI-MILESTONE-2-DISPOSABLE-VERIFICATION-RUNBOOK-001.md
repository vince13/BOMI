# Milestone 2 — Disposable verification runbook (Playwright + hosted API)

**Purpose:** Finish **engineering / WP4 isolation + PWA** checks without Gate B owner data.  
**Does not:** Mark Milestone 2 programme **COMPLETE**, pass **M1** decisive test, or create the real D Sams production tenant.

---

## How it works

| Step | Mechanism |
|------|-----------|
| Tenant + users | `hosted-d-sams-tenant-bootstrap.mjs` — SQL inserts + `bootstrap_grant_administrator` + workflow grants |
| Activate business | `hosted-d-sams-activation.mjs` — onboarding → **activate** (same as production path) |
| Extra grants / staff | `/management/access` in PWA, or grant HTTP APIs, or `bomi.bootstrap_grant_administrator` — **you choose codes; nothing invented in scripts** |
| Master data | Copied shape from assurance `d-sams-configuration.local.json` into `.local/d-sams-disposable-verification.json` |
| Playwright | Operator login (`/login?mode=operator`) + minted HS256 JWT — same pattern as IMPL-018 hosted tests |
| Cleanup | `hosted-m2-disposable-teardown.mjs` — deletes rows by `tenant_id` (name must contain `M2 Disposable Verification` or `(delete me)`) |

Synthetic legal name default: **`M2 Disposable Verification (delete me)`** — not D Sams Oven & Table.

---

## Commands

**Prerequisites:** `DATABASE_ADMIN_URL`, `BOMI_API_URL`, Supabase JWT env in `.env.local` (for Playwright).

```bash
# Provision + API verification (hosted)
HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED=1 pnpm m2:disposable-verify

# Add Playwright (local Next → live API)
HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED=1 \\
  node scripts/hosted/hosted-m2-disposable-verification.mjs --playwright

# Remove tenant when done
HOSTED_M2_DISPOSABLE_TEARDOWN_APPROVED=1 pnpm m2:disposable-teardown

# All-in-one with auto teardown
HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED=1 \
HOSTED_M2_DISPOSABLE_TEARDOWN_APPROVED=1 \
  node scripts/hosted/hosted-m2-disposable-verification.mjs --playwright --teardown
```

Playwright only (after provision):

```bash
cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm run test:e2e:m2-hosted
```

---

## Programme vs engineering

| | Disposable lane | Real M2 (Gate B) |
|---|-----------------|------------------|
| Legal name | Synthetic marker | Owner workbook |
| `GATE_B_VALIDATED` | Not required | Required |
| M1 decisive test | Still **deferred** | Required at 2.09 |
| Milestone 2 complete | **NO** | When O-* satisfied |

**Living tracker:** `BOMI-MVP-LAUNCH-TRACKER-001.md` §M2.