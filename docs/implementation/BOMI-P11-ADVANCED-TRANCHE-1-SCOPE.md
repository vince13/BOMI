# BOMI — P11 F&B advanced operations tranche 1

**Status:** **PROPOSED — AWAITING OWNER PRIORITISATION** (9 December 2026)

Core ops PWA (`P11-FB-OPS-UI`) is delivered. Advanced controls remain in `deferred-scope-register.md` §1.C.

## Proposed tranche 1 (smallest revenue-impacting gap)

| Slice | Capability | Notes |
| ----- | ---------- | ----- |
| **P11-ADV-1a** | Menu product **display prices** + service order line price hints | Requires migration if prices not on `fb_menu_products`; service order amount stays manual until POS slice |
| **P11-ADV-1b** | Dispatch + return HTTP/PWA | DB + permissions exist; routes omitted in IMPL-015/016 |
| **P11-ADV-1c** | Inventory count POST/PWA | `inventory.count` exists; no HTTP yet |

## Deferred beyond tranche 1

- POS, discounts, refunds/voids (P11 §24), lot traceability, recipe versioning approvals, food safety checks, costing (§§24–26)

## Gate

Owner picks **1a**, **1b**, or **1c** as first slice; scope doc amended before migration or route work.