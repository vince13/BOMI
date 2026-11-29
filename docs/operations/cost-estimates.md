# Cost estimates

Checked 29 November 2026 against the vendors' public pricing pages. Figures are US dollars, exclude VAT and Nigerian taxes, and will move. "Free" below means "inside a published allowance", not "no meter exists".

No paid account was opened.

## What was checked

- Vercel: Hobby is non-commercial. Pro is $20 per month, includes one deploying seat and $20 of usage credit, then on-demand use. [Vercel pricing](https://vercel.com/pricing), [Hobby terms](https://vercel.com/docs/plans/hobby).
- Supabase: Pro from $25 per month with $10 compute credit covering one Micro instance. A second project on Micro is about $10 more. Daily backups kept 7 days. Disk past 8 GB is $0.125 per GB. [Supabase pricing](https://supabase.com/pricing).
- R2 Standard: $0.015 per GB-month, Class A $4.50 per million, Class B $0.36 per million. Monthly free allowance 10 GB, 1 million Class A, 10 million Class B. Egress $0. [R2 pricing](https://developers.cloudflare.com/r2/pricing/).
- Fly.io: shared 256 MB about $2.19 per month in Ashburn and about $2.86 in Johannesburg (multiplier 1.303). Shared 1 GB about $6.70 in Ashburn and about $8.73 in Johannesburg. Africa egress $0.12 per GB. [Fly.io pricing](https://fly.io/docs/about/pricing/).
- Resend: free 3,000 per month and 100 per day. Pro $20 for 50,000. [Resend pricing](https://resend.com/pricing).
- Postmark, for the comparison only: Basic $15 for 10,000. [Postmark pricing](https://postmarkapp.com/pricing).

## Development, this package

| Item                                  | Monthly                                           | Notes                                        |
| ------------------------------------- | ------------------------------------------------- | -------------------------------------------- |
| Engineer machine and Docker Postgres  | $0                                                | Already available                            |
| GitHub private repository and Actions | $0 until the plan's included minutes are exceeded | Confirm the org plan before heavy browser CI |
| Vercel, Supabase, R2, Fly.io, Resend  | $0                                                | Not created                                  |

## Small pilot, one site, production still closed

Assumes staging only: one Vercel Pro team, one Supabase Pro project on Micro, no Fly machines left running, R2 inside the free allowance, email inside Resend's free cap.

| Item                    | Monthly                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------- |
| Vercel Pro              | $20, plus any use beyond the $20 credit                                               |
| Supabase Pro, one Micro | $25                                                                                   |
| R2                      | $0 if storage stays under 10 GB and operations stay inside the free counts            |
| Fly.io                  | $0 if machines are not created, or about $1 of root-disk if a stopped machine is kept |
| Resend                  | $0 under 3,000 messages and 100 a day. The daily cap is easy to hit                   |
| Monitoring destination  | Not priced                                                                            |
| **Known subscriptions** | **about $45 before tax**                                                              |

The $45 figure is a staging subscription floor. It is not a production operating cost. It excludes tax, bandwidth overages, a running API host, email above the free cap, monitoring, backups beyond the included daily snapshots, and support.

Add production only after approval. A second Supabase Micro project is about $10. One Johannesburg API machine at 1 GB and one 256 MB worker, always on, are about $8.73 + $2.86 = $11.59 before egress, using the Johannesburg multiplier. A European Fly.io region has a lower published multiplier and lower egress, and it is the pairing to compare with Supabase because Supabase has no African region. Evidence downloads through R2 avoid the host's egress charge. A busy email day needs Resend Pro at $20.

A pilot with staging and a small always-on production, still inside R2's free allowance and under the email cap, is about $45 + $10 + $12 = **$67 before tax, egress, and overages** if the API is costed at the Johannesburg figure. That number is a subscription floor, not a bill.

## Growing, about ten client businesses

| Item                   | Monthly                                    | Driver                                                                                                                        |
| ---------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Vercel Pro             | $20 plus overage                           | Bandwidth and any server-side rendering past the credit. Unknown until measured                                               |
| Supabase               | about $40                                  | Pro $25, production Small compute $15, staging Micro $10, minus the $10 credit. Disk past 8 GB adds $0.125 per GB             |
| R2                     | about $2 to $10                            | 100 GB is $1.50 of storage. Operations depend on how often evidence is written                                                |
| Fly.io                 | about $25 to $45                           | Larger shared machines in Johannesburg, plus staging if it is left on. Africa egress if someone proxies files through the API |
| Resend Pro             | $20                                        | 50,000 transactional messages                                                                                                 |
| Monitoring             | Unknown                                    | Choose one product with a current quote                                                                                       |
| Point-in-time recovery | Unknown                                    | Not included in the 7-day daily backup statement                                                                              |
| **Floor**              | **about $110 to $150 before the unknowns** | Tax, overages, and support are extra                                                                                          |

## Costs not known

- VAT and local tax.
- Vercel on-demand rates after the credit.
- Supabase monthly-active-user charges above 100,000.
- Fly egress if the presigned-URL rule is ignored.
- Point-in-time recovery and any log-drain add-on. Supabase lists log drains at an additional $60 per drain per project.
- A domain name.
- GitHub Actions minutes above the private-plan inclusion, especially Playwright with browser installs.
- Support plans.

The cheap path is still the one that keeps tenant isolation, private evidence, and a real ledger. Those are not the line items to cut.
