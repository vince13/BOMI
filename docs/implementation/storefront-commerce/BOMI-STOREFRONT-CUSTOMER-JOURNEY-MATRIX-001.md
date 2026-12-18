# Storefront customer journey capability matrix (WP04)

Status key: **BV** browser-verified (mock API or staging doc) · **IC** implemented in code, not browser-verified this tranche · **P** partial · **NI** not implemented · **BL** blocked (config/credentials/owner decision)

| Step | Status | Notes |
|------|--------|-------|
| Store identity / branding | **IC** | `StorefrontExperience`, appearance + content forms |
| Product catalogue list | **IC** / **BV** (mock checkout Playwright config exists) | |
| Product detail | **IC** | Template routing |
| Prices displayed | **IC** | From commerce API / preview payload |
| Availability / lead time | **IC** | Separate from IMPL-008 inventory ledger (**by design**) |
| Cart | **IC** | Local storage keyed by `storefrontId` |
| Checkout entry | **IC** | |
| Order creation | **IC** | Server commerce order APIs |
| Order status (customer) | **P** | Depends on storefront publication + notifications |
| Payment intent / redirect | **IC** code · **BL** activation | SC-PAY **CONTROLLED DEFERRAL** |
| COD / POS methods | **IC** policy model · **BL** hosted verification | |
| Empty / error states (public) | **IC** | `not configured`, `not found`, unavailable |
| Mobile layout | **IC** | Responsive template nav |
| Catalogue stock vs inventory ledger | **NI** bridge | Design-only INV-OPS WP06 |
| Storefront disabled | **IC** | Publication state + API refuse |

Commerce catalogue stock is **independent** of Universal Core inventory (INV-OPS boundary design doc).