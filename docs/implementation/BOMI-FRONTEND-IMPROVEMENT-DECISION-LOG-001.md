# BOMI frontend improvement decision log

| Date | Route / area | Decision | Rationale |
|------|----------------|----------|-----------|
| 2026-12-19 | `/` Dashboard | Add `/storefront` and `/orders` to permission-filtered quick links | Commerce is P0 post-pilot; operators had no dashboard entry |
| 2026-12-19 | `/` Dashboard | `PageHeader` eyebrow = "Home"; refine description | Distinguish from generic "operational workspace" |
| 2026-12-19 | `/` Dashboard | Remove page-level `<main>` | App shell already provides landmark main (a11y) |
| 2026-12-19 | `PageHeader` | Optional `eyebrow` prop (default unchanged) | Allows module-specific headers without forked component |
| 2026-12-19 | Programme | Do not merge `bs-*` storefront styles in pass 1 | Risk of wide regression; schedule under commerce group |

**End of log.**