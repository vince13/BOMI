# BOMI — P09 hospitality extension tranche 2

**Status:** **PROPOSED — AWAITING OWNER PRIORITISATION** (9 December 2026)

Tranche 1 delivered IMPL-012 Release 1 HTTP/PWA (H1 flows). Tranche 2 addresses deferred **H2–H10** in dependency order.

## Proposed slice order

| Slice | Capability | Schema impact |
| ----- | ---------- | ------------- |
| **2a** | Rate plans + priced quotes (H2) | **New migration** — rate plans, seasonal rules; reservation quote remains fixed at booking per IMPL-012 |
| **2b** | Maintenance outages (`record_hospitality_outage`) HTTP/PWA | Uses existing DB functions; may need grants only |
| **2c** | F&B reservation service links | Cross-module UI; existing `bomi.current_actor_may_cross_module` |
| **2d** | Events/venues (H6), procurement (H7), channels (H10) | Separate migrations per slice |

## Out of scope for 2a–d unless owner expands

- Folio refunds outside ledger (H8) — finance reversal semantics  
- Full channel manager integrations (H10) — adapter package  

## Gate

Owner confirms tranche 2a before any `0012+` hospitality migration is written.