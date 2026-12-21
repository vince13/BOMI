# D Sams customer policies — owner review pack

Mandate: **63844**  
Date: 21 December 2026  
Status: **drafts prepared for owner review. No policy was published or marked owner-approved.**

## Verdict

The owner can now review four complete customer policy drafts. Each draft is saved in BOMI as owner-review wording, remains unpublished, and is shown on the matching website page with a clear draft banner. Publication still requires a separate owner action.

This mandate did **not** publish any policy, activate checkout consent versions, enable payments, or change payment-provider configuration.

## 1. Four proposed policy documents

The full proposed wording is in:

- [Privacy notice](./dsams-policies-63844/privacy.md)
- [Terms of use](./dsams-policies-63844/terms.md)
- [Refunds and cancellations](./dsams-policies-63844/refunds.md)
- [Allergens and dietary guidance](./dsams-policies-63844/allergens.md)

Version for all four drafts: `draft-owner-review-63844-2026-12-21`.

## 2. Drafts saved in BOMI

All four drafts are saved on storefront `127c440f-a853-4794-a00b-53dacaed8564` under `websitePolicyReviews`:

| Policy | Status | Owner approval | Publication |
| --- | --- | --- | --- |
| Privacy | review | required | unpublished |
| Terms | review | required | unpublished |
| Refunds | review | required | unpublished |
| Allergens | review | required | unpublished |

`websitePolicies` remains empty. Checkout policy versions remain `website-draft` / `draft`. No active privacy, terms or returns version was created.

Storefront → Delivery now shows policy name, full text, draft/review status, version, last updated date, owner approval status and publication status. **Save draft for review** does not publish. **Publish this policy** stays a separate action and now requires the owner confirmation checkbox.

## 3. Live review URLs

- https://dsamsovenandtable.com/privacy
- https://dsamsovenandtable.com/terms
- https://dsamsovenandtable.com/refunds
- https://dsamsovenandtable.com/allergens

These pages stay noindex until an approved version is published. Footer labels remain draft.

## 4. Owner decision register

See [BOMI-DSAMS-CUSTOMER-POLICIES-OWNER-DECISION-REGISTER-63844.md](./BOMI-DSAMS-CUSTOMER-POLICIES-OWNER-DECISION-REGISTER-63844.md).

## 5. Recommended answers, not established facts

Recommendations are listed in the decision register. Established facts used in the drafts include the published trading name, address, phone, email, hours `8:00am to 11:00pm`, unpublished storefront, guest checkout design, payment not taken on the website, browser-only enquiries, separate careers notice, and the absence of a verified allergen matrix.

The following remain recommendations only: cancellation cut-offs, deposit percentage, refund remedies, retention periods, lawful-basis wording, and governing-law wording.

## 6. Implementation notes

- Hosted function `bomi.storefront_public_site_content()` now also returns `websitePolicyReviews`. Review drafts are never returned as published policies.
- Website pages show published wording only when status is `published`. Otherwise they show the saved review draft, or the local proposed draft if BOMI has none.
- Checkout consent remains on the storefront overview Policies & consent form. Saving a website review draft does not activate a consent version.
- `0057` was not applied.

## 7. Test results

| Check | Result |
| --- | --- |
| BOMI site-content unit tests | passed |
| D Sams unit tests, including draft completeness | 75 passed |
| BOMI web and API typecheck | passed |
| D Sams typecheck | passed |
| Local privacy, terms, refunds and allergens pages | complete review drafts, no owner-question lists, noindex |
| Mobile allergens page at 390px | readable, no horizontal overflow, noindex |
| BOMI Delivery editor | four drafts visible as owner review; save and reload kept the terms draft |
| Checkout consent versions | still draft, not active |
| Storefront publication | still unpublished |
| Publish clicked | no |

## 8. Publication statement

No policy was published. No policy was marked owner-approved. Online payments were not enabled. Payment-provider configuration was not changed.
