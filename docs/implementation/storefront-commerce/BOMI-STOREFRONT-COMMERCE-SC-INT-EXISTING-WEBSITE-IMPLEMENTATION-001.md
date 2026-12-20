# SC-INT existing-website connection — implementation and acceptance record 001

**Date:** 20 December 2026  
**Package:** Existing website connection, D Sams pilot  
**Implementation status:** COMPLETE LOCALLY — transition safeguards implemented and tested  
**Owner acceptance:** NOT ACCEPTED  
**Hosted connection:** NOT STARTED  
**Production deployment:** NOT AUTHORISED

This record distinguishes implementation completion from owner acceptance. Local code, tests and documentation do not constitute owner acceptance, hosted activation, or permission to publish the D Sams catalogue.

## Authority and boundaries

Authorised in this pass:

- Repository investigation
- Local implementation in the existing D Sams website adapter
- Disposable/local tests
- Documentation and acceptance evidence

Not performed:

- Hosted D Sams storefront creation
- Hosted database changes
- Credential issue or rotation
- Render or Vercel environment changes
- Production deployment
- Catalogue or policy publication
- Payment, Moniepoint or COD activation
- Import of the 35 demonstration products as approved business products
- Deletion or replacement of existing D Sams images
- Changes to `zList/`

## What was reused

- Existing D Sams Next.js website, routes, cart storage keys, product photographs and `/products/[slug]` URLs
- Existing BOMI Storefront Commerce public APIs, signed credentials, catalogue, quotes and orders
- Existing server BFF routes under `/api/storefront/*`
- Existing CSP and same-origin media proxy pattern

BOMI server commerce code was not changed.

## What was implemented

- Website slug and identity mapping for existing product URLs
- Saved-cart migration from demonstration IDs to BOMI product and variant IDs
- Unresolved-cart retention and customer explanation
- Image priority: BOMI replacement, then existing D Sams photograph, then generic fallback
- Connected-mode catalogue integrity with no demonstration fallback
- Order revalidation against the live BOMI catalogue
- `/api/storefront/status` diagnostics without credential leakage
- Unit tests for URL mapping, cart migration, images, proxy allowlisting, catalogue integrity and status states

## Test evidence

Recorded 20 December 2026 in `DSams Oven & Table/`:

| Check | Result |
| --- | --- |
| `npm test` | 75/75 passed |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm run test:checkout` | 7/7 passed |
| `npm run build` | Passed; 63 static pages generated |
| Local demo `GET /api/storefront/status` | `not_configured` |
| Local `/products/party-jollof-rice` | Resolved; existing photograph shown |
| Production `next start` `/products/not-a-real-dish` | HTTP 404 with unavailable/not-found copy; no substitute product |
| Production `/products/party-jollof-rice` | HTTP 200 |
| Local cart add and reload | Quantity, options and price retained |
| Media proxy unauthorised origin | HTTP 404 |

Connected-mode behaviour against a live D Sams BOMI catalogue was not executed, because hosted storefront creation and credentials remain gated.

## Owner acceptance

Owner acceptance is outstanding. Implementation completion does not imply:

- approval to create the hosted D Sams storefront
- approval to issue credentials
- approval to publish catalogue, policies or fulfilment
- approval to deploy the website
- approval to activate payments

## Remaining limitations

See `BOMI-DSAMS-TRANSITION-AND-IMAGE-HANDLING-001.md` and `BOMI-EXISTING-WEBSITE-CONNECTION-GUIDE-001.md`.
