# Project history reconstruction

The source material available in this workspace is three conversation exports, now stored at `docs/project-history/source/`:

1. `1. P01 to P07 - Nwosu - Management Services Platform.pdf` — 416 pages. The original idea, P00–P07, and the Food & Beverage handover.
2. `2. P08 to P16a - Nwosu - Management Services Platform.pdf` — 440 pages. P08–P16, including the correction that Food & Beverage is its own module and the first product requirements.
3. `3. P16b EXT to P21 plus master prompt - Nwosu - Management Services Platform.pdf` — 88 pages. The P16 visual-quality amendment, P17–P21, and the master execution instruction.

No other pre-P00 conversation file was in the folder. The first export begins with the original management-services idea, so the pre-P00 discussion that exists is inside that file. If further ChatGPT exports exist outside this folder, they were not available here and are not treated as read.

## What the business is

BOMI is a management institution and a software platform. TechMaloo Analytica Ltd. owns it. A client keeps the business and the decisions reserved in the contract. BOMI supplies agreed operations, the system those operations run on, and an assurance function that is not the same team as the people doing the work.

The product is not a hotel program, a construction program, or a restaurant program. Those are modules on one core. It is also not a promise of zero theft or guaranteed profit.

The first real deployment is D Sams Oven & Table in Ogbosi: a bakery and a restaurant in one building, with the owner in Lagos. D Sams is a client configuration. It does not own the Food & Beverage module. MoonFlow is a possible later integration and is not a dependency. OkposiDigital is a reference for visual finish only.

## How the plan was corrected

- Food & Beverage was added as a third module and then given its own phase, P11, after it had been skipped between Hospitality and a reporting phase that had been numbered P11. Reporting moved to P12.
- P10 stayed unapproved through the close of planning. The owner approved it on 29 November 2026. That approval is not backdated.
- P02 and P05 were used as working baselines and are approved on the same date by the owner directive.
- The master instruction stopped the P-series at P21 and required implementation packages, session reports, and a review loop.
- The 29 November 2026 directive replaces any earlier AWS-first hosting notes with Vercel, Supabase, and Cloudflare R2, without relaxing the security or financial rules.

## Decision classes

Approved decisions are in `BOMI_MASTER_DECISION_REGISTER.md` and `docs/implementation/approval-register.md`.

Explicitly rejected or retired:

- Building a separate product for one client.
- Starting with microservices.
- Letting AI approve payments, dismiss staff, declare guilt, certify an audit, or rewrite original evidence.
- Treating a notification as an approval, or an upload as verification.
- Using the Vercel Hobby plan for this commercial product.
- Keeping AWS as the default place new infrastructure goes.

Unresolved after this package:

- Where the NestJS process runs.
- Which transactional email provider to buy.
- Which monitoring product receives OpenTelemetry.
- Supabase and Fly.io regions, at the moment a project is actually created.
- Whether point-in-time recovery is purchased before production.
