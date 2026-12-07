# BOMI-IMPL-017 — Supabase Free Tier Billing Verification 001

**Date:** 7 December 2026. **Project:** `wadhuazwjgyvdcfceunu` (BOMI). **Org:** `pditffeyvrnsanjtumvy`.

---

## 1. Requirement

Owner directive: **authoritative** confirmation of billing plan — **not** inference from “created without Pro” alone.

---

## 2. Automated checks attempted

| Source | Fields observed | Plan / subscription? |
| ------ | ----------------- | -------------------- |
| `supabase projects list -o json` | `status`, `region`, `database.version`, `linked` | **No** `plan`, `tier`, or `billing` field |
| `supabase orgs list -o json` | `id`, `name`, `slug` | **No** billing metadata |
| `supabase projects get` | Subcommand **not available** in CLI 3.5.0 | N/A |

**Finding:** Management API responses available via CLI **do not expose** subscription tier in this environment. **Dashboard verification is required.**

---

## 3. Authoritative verification procedure (owner / maintainer)

Perform in Supabase Dashboard (no screenshots with secrets in repo):

1. **Organization billing:** Organization **okposidigital's Org** → **Billing** (or **Settings → Billing**).
   - Confirm **no** active **Pro/Team/Enterprise** subscription charged to the org for BOMI staging work.
   - Confirm **no** payment method required for current usage (or that no charges are accruing).
2. **Project BOMI:** Project **BOMI** → **Settings** → **General** / **Add-ons**.
   - Confirm project is on **Free** plan (not Pro compute).
   - Confirm **PITR** and paid **compute add-ons** are **disabled**.
3. **Usage:** Review **Database**, **Auth MAU**, **Egress** within Free quotas ([pricing](https://supabase.com/pricing)).

**Record outcome** (non-secret) below when complete.

---

## 4. Owner attestation record

| Field | Value |
| ----- | ----- |
| Verified by | _pending_ |
| Date | _pending_ |
| Org billing plan | _pending_ |
| Project BOMI plan | _pending_ (expected: **Free**) |
| Paid add-ons / PITR | _pending_ (expected: **none**) |
| Notes | e.g. “Two free projects in org; BOMI is dedicated staging.” |

**Status:** **PENDING OWNER DASHBOARD CONFIRMATION** — until §4 is completed, treat Free tier as **provisional** in closure text (technical work remains valid; billing gate documented).

---

## 5. IMPL-017 impact

- Does **not** roll back hosted migrations.
- Blocks **final** “Free tier confirmed” wording in owner acceptance until §4 signed.
- **$0 boundary:** If dashboard shows Pro or pending charges, **stop** and escalate — do not upgrade without new approval.