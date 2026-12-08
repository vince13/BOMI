# Architecture decision records

Approval status is either an owner decision or a recommendation waiting for one. A recommendation is not an approval.

## ADR-001 — Frontend framework and hosting

- **Decision.** Next.js and React, styled with Tailwind, delivered as an installable PWA, hosted on Vercel.
- **Context.** P16 requires a polished PWA. P20 selected Next.js. The owner selected Vercel and removed CloudFront as a default.
- **Options.** A separate CDN in front of another host. Vercel for the Next.js application.
- **Selected approach.** Vercel project rooted at `apps/web`, with monorepo installs from the repository root. Commercial use requires Vercel Pro. The Hobby plan is limited to personal, non-commercial use in Vercel's terms and is not eligible.
- **Reasons.** The framework and the host were both named by the owner. Vercel already provides the edge delivery, so a second CDN is unused complexity.
- **Consequences.** Preview deployments exist only after a Vercel project is created. That creation is a later, explicit step. This package does not deploy.
- **Security.** Frontend environment variables must not include the service role, the database URL, or R2 secrets.
- **Cost.** Pro is $20 per month plus a $20 usage credit, then on-demand charges. Taxes are extra. Source: Vercel pricing and terms, checked 29 November 2026.
- **Reversibility.** The application is a normal Next.js app. Moving host means moving build and environment settings, not rewriting the product.
- **Approval.** Approved 29 November 2026.

## ADR-002 — Backend framework and hosting

- **Decision.** NestJS is the API. The host is not decided.
- **Context.** The owner required an evaluation of running NestJS on Vercel versus a separate non-AWS container host, and forbade silent retention of ECS or a substitute.
- **Options.**
  - A. Adapt NestJS to Vercel's execution model.
  - B. A persistent container platform. Fly.io, Render, and Cloud Run were compared. Render is simpler and prices a service at a flat monthly rate, with regions in the United States, Frankfurt, and Singapore. Cloud Run can scale to zero and has an African region, with more platform surface. Fly.io runs persistent machines, has a Johannesburg region, and bills by the second.
- **Selected approach.** Recommend Option B, a persistent container host, with Fly.io still the first platform to evaluate. The region is not chosen. Johannesburg remains possible. A Frankfurt or London machine next to a European Supabase region is the pairing to compare, because Supabase has no African region. Do not provision either.
- **Reasons.** NestJS is a long-running process with a worker. Vercel functions are a poor fit for that shape: connection lifetime, background work, and execution limits would have to be redesigned around the host. Johannesburg is the closest Fly.io region in this comparison to operations in Nigeria, but every database call would leave the continent. The deliverable is a Docker image, so leaving Fly.io later does not strand the code. Render remains the simpler fallback if the owner prefers a flat service price.
- **Consequences.** Staging machines can be stopped. Production is not created in this package. Fly.io Johannesburg does not offer Fly's own managed Postgres; that is acceptable because Postgres is Supabase. The Supabase region is fixed at project creation. See `docs/operations/backend-hosting-evaluation.md`.
- **Security.** Secrets live in the host's secret store. The container does not receive the Supabase service role for ordinary requests.
- **Cost.** A shared 256 MB machine in Johannesburg is about $2.86 per month if it runs continuously, from the published $2.19 Ashburn price times the 1.303 regional multiplier. A 1 GB shared machine is about $8.73 using the $6.70 Ashburn figure times the same multiplier. Stopped root filesystems are about $0.15 per GB-month. Egress from Africa is $0.12 per GB, which is why evidence downloads must go to R2 directly. Sources: Fly.io pricing and region pages, checked 29 November 2026. Confirm the live quote before purchase.
- **Reversibility.** High, because the image is ordinary Docker. Data does not live on the Fly volume.
- **Approval.** NestJS approved. Host **pending owner approval**.

## ADR-003 — Supabase PostgreSQL

- **Decision.** Supabase is the managed PostgreSQL service for development, staging, and, later, production. Each environment is its own project. None is created yet.
- **Context.** The owner selected Supabase and required backups and a connection path Prisma can use.
- **Options.** Self-hosted Postgres, another managed Postgres, Supabase.
- **Selected approach.** Supabase, with Prisma talking to the pooler as `bomi_app` for requests and a separate migration connection for schema changes.
- **Reasons.** One service covers Postgres, Auth, backups, and queues, which matches the cost instruction. Local proof of the SQL uses a disposable Postgres container so the rules can be tested without a cloud project.
- **Consequences.** Free projects pause after a week and are capped at two per organisation. A Pro organisation cannot also hold a free project. Staging and production should be planned as paid projects when they are authorised. The region is chosen at creation time, next to the API region, and is not guessed here.
- **Security.** Network access and the `bomi_app` password are the practical boundary around session-variable impersonation. See `docs/security/rls-and-authorisation.md`.
- **Cost.** Pro is $25 per month and includes $10 of compute credit, which covers one Micro instance. A second Micro project in the same organisation adds about $10. Daily backups are kept for 7 days on Pro. Disk beyond 8 GB is $0.125 per GB. Source: Supabase pricing, checked 29 November 2026.
- **Reversibility.** The schema is ordinary Postgres SQL. Leaving Supabase means moving the database and replacing Auth. That is a real migration, not a config flag.
- **Approval.** Approved. Provisioning is not approved.

## ADR-004 — Supabase Auth

- **Decision.** Supabase Auth is the login mechanism. BOMI owns membership, roles, delegated authority, and separation of duties.
- **Context.** The owner allowed Supabase Auth and forbade it from becoming the permission engine.
- **Options.** A second identity vendor, or Supabase Auth.
- **Selected approach.** Verify Supabase JWTs in NestJS. Map the subject to `user_accounts`. Decide the tenant with BOMI membership.
- **Reasons.** A second identity system would duplicate the selected platform. Putting permissions in Auth metadata would hide authority from the audit model.
- **Consequences.** BOMI-IMPL-002 verifies an HS256 token locally against the legacy shared secret, the configured issuer, and the configured audience, then maps the subject inside one `bomi_app` transaction. No Supabase project is connected. Missing configuration fails closed. Asymmetric signing keys and JWKS are not implemented; adopting them needs an owner decision.
- **Interim execution (8 December 2026, Workstream A).** Owner directed **continue HS256** with the **operator authentication runbook** (`docs/operations/operator-authentication-runbook.md`) and `scripts/hosted/mint-operator-hs256-jwt.mjs`. **JWKS migration is explicitly not authorised** without a separately justified decision.
- **Security.** The anon key may reach the browser when login is built. The service role may not. The JWT secret, issuer, and audience stay on the server.
- **Cost.** Included in the Supabase plan until monthly active users pass the plan allowance. Pro includes 100,000, then $0.00325 per extra user. Source: Supabase pricing, checked 29 November 2026.
- **Reversibility.** Moderate. User ids are stored in `user_accounts.supabase_user_id` so a later provider can be mapped without merging identity and employment.
- **Approval.** Approved. HS256 interim reaffirmed 8 December 2026.

## ADR-005 — Row-level security and BOMI authorisation

- **Decision.** Tenant-owned tables use forced row-level security. Application code also refuses a tenant the user is not an active member of.
- **Context.** A screen filter is not isolation. Prisma does not create policies.
- **Options.** Application checks only. Database policies only. Both.
- **Selected approach.** Both. Policies are reviewed SQL. Prisma mirrors the tables.
- **Reasons.** Either layer can be bypassed alone: a missed query, or a superuser connection. The request role has neither `BYPASSRLS` nor broad grants.
- **Consequences.** Every new tenant table needs a policy in the same change as the table. The service role must stay out of request handlers.
- **Security.** Documented in `docs/security/rls-and-authorisation.md`. A checksum and an object key remain non-proofs, unchanged by this ADR.
- **Cost.** No separate product.
- **Reversibility.** Policies can be replaced. Dropping them would be a security regression and needs an owner decision.
- **Approval.** Approved.

## ADR-006 — Prisma and reviewed SQL

- **Decision.** Prisma describes tables and generates a typed client. Migrations that create tables may be produced with Prisma Migrate. Row-level security, roles, and grants stay in reviewed SQL that Prisma does not own.
- **Context.** Prisma will drop or ignore objects it does not understand if it is treated as the only migration path.
- **Options.** Prisma only. SQL only. Both, with a written order.
- **Selected approach.** Apply `database/migrations`, then `database/functions`, then `database/policies`. Change the Prisma schema in the same commit as the table SQL.
- **Reasons.** The owner asked for Prisma Migrate plus reviewed SQL. The security objects need a review that a generated dump does not provide.
- **Consequences.** The foundation migration is hand-written SQL that matches the Prisma schema, rather than a generated first migration. Later table changes should use Prisma Migrate and then a separate reviewed policy file.
- **Security.** A migration connection is privileged. It is not the runtime connection.
- **Cost.** No separate product.
- **Reversibility.** High while the dataset is synthetic.
- **Approval.** Approved as the method. No production migration is approved.

## ADR-007 — Cloudflare R2

- **Decision.** Evidence and business files go to a private R2 bucket. The server uses the S3-compatible API pointed at the R2 endpoint. That dependency is the AWS SDK for JavaScript, not AWS infrastructure.
- **Context.** The owner selected R2 and allowed the S3-compatible client.
- **Options.** Supabase Storage, a public bucket, AWS S3, R2.
- **Selected approach.** R2, default private, presigned upload and download of at most 15 minutes, tenant-prefixed keys, metadata row in Postgres.
- **Reasons.** Egress from R2 is free, which matters because evidence will be downloaded by people on ordinary connections. Supabase Storage would be a second store beside the database we already pay for, and the owner named R2.
- **Consequences.** No bucket is created in this package. The factory returns "not configured" when credentials are absent.
- **Security.** No public ACL. No secret in the web bundle. The signed URL is not issued until BOMI authorises the tenant. Original bytes are a new object when a correction is stored. The key is not permission.
- **Cost.** Standard storage is $0.015 per GB-month. Class A operations are $4.50 per million and Class B $0.36 per million, with a free monthly allowance of 10 GB, 1 million Class A, and 10 million Class B. Infrequent Access is not used yet because retrieval fees and a 30-day minimum do not suit active evidence. Source: Cloudflare R2 pricing, checked 29 November 2026.
- **Reversibility.** The storage port can point at another S3-compatible service. Metadata stays in Postgres. Moving existing objects is a copy job.
- **Approval.** Approved. Creating the bucket waits for an owner instruction so it is not a surprise charge.

## ADR-008 — Background processing

- **Decision.** Use Supabase Queues, which is pgmq, when background work starts. Do not add SQS or Redis now.
- **Context.** The owner asked for a suitability test against durability, retry, failure handling, visibility, idempotency, scheduling, workers, and monitoring.
- **Options.** Supabase Queues. A second queue product. Redis.
- **Selected approach.** pgmq for durable messages. BOMI records idempotency and terminal failure in its own tables. NestJS workers poll. A message is archived only after the business transaction commits. Scheduling that is not "run this message" uses the database clock in a later package, not a second scheduler product.
- **Reasons.** pgmq keeps the message in the same database transaction as the change that caused it, which is the property the financial rules need. Visibility timeouts provide retry. Archival is the retained history. A dead-letter queue is not a separate product: a failed job row is. The published model is exactly-once within a visibility window, which still requires idempotent handlers.
- **Consequences.** Nothing is enabled, because no Supabase project exists. High-volume fan-out can be revisited if the database becomes the bottleneck.
- **Security.** Queue functions are not exposed to the browser. Workers use the same tenant rules as the API when they touch tenant data.
- **Cost.** Messages sit in Postgres. There is no separate queue invoice. They consume disk and compute already billed by Supabase.
- **Reversibility.** The worker depends on a small queue interface. Replacing pgmq means a new adapter and a drain of the old queue.
- **Approval.** The directive said to adopt it if suitable. This evaluation finds it suitable, so it is the selected design. It is not activated.

## ADR-009 — Transactional email

- **Decision.** Recommend Resend as the only transactional email provider. Do not integrate it in this package.
- **Context.** Amazon SES is withdrawn. The owner asked for one provider, compared on reliability, cost, domain authentication, API, webhooks, bounces, data protection, and simplicity.
- **Options.** Resend and Postmark. A marketing-mail product was not considered, because the need is transactional.
- **Selected approach.** Resend, behind one email interface, when the owner approves the spend.
- **Reasons.** Both can authenticate a domain and report bounces. Resend's free tier is 3,000 messages a month with a 100-message daily cap, which is enough to build against and too tight for a busy pilot day. Its Pro plan is $20 for 50,000 messages. Postmark's entry paid plan is $15 for 10,000 and has a smaller free tier of 100 messages a month. At the volumes BOMI is likely to reach, Resend costs less, and one provider is enough. Sources: Resend and Postmark pricing pages, checked 29 November 2026.
- **Consequences.** Password resets and approval notices do not send until this is approved and a domain is authenticated.
- **Security.** API keys stay on the server. Email content must not include evidence files; it may link to a signed URL that BOMI issues at read time.
- **Cost.** $0 inside the free limits, then $20 per month at the first paid tier. The daily cap is the reason not to pretend the free tier will carry production.
- **Reversibility.** High before templates and domain reputation accumulate.
- **Approval.** **Pending owner approval.**

## ADR-010 — Secrets

- **Decision.** Secrets live in the host that needs them: Vercel for the web, Supabase for its own keys, the API host for server secrets, and a least-privilege Cloudflare token for R2. Nothing secret is committed.
- **Context.** The owner forbade AWS Secrets Manager and KMS unless a later need is approved.
- **Options.** A cloud KMS now. Provider environment stores.
- **Selected approach.** Provider environment stores, a committed `.env.example` with empty values, and a gitignore rule for `.env`.
- **Reasons.** The foundation has no running host. Adding a KMS would be a new vendor without a secret to protect yet.
- **Consequences.** Rotation procedure is documented and not automated.
- **Security.** See `docs/operations/secrets.md`.
- **Cost.** Included in the selected hosts. No KMS fee.
- **Reversibility.** High.
- **Approval.** Approved as the pattern. No production secret exists.

## ADR-011 — Monitoring and observability

- **Decision.** Instrument with OpenTelemetry. Keep Vercel, Supabase, and Cloudflare logs. Do not buy a second monitoring product in this package.
- **Context.** The owner asked for one destination after a cost and coverage comparison, and forbade a stack of overlapping tools.
- **Options.** Platform logs only. Sentry or Grafana Cloud as a single destination later. A full APM suite now.
- **Selected approach.** Structured logs from the API to its host, plus the three platform consoles. Choose the external destination when there is a running staging environment and a current price in front of the owner.
- **Reasons.** Buying Sentry or Grafana before a process exists adds a vendor and a bill without a trace to look at. Naming one now would pretend a price check that was not completed for those products.
- **Consequences.** The first deployed staging environment must not go live without an agreed place for errors and alerts. That decision is explicitly open.
- **Security.** Logs must not contain tokens, evidence bytes, or full identity documents.
- **Cost.** $0 until a destination is chosen. Platform log retention follows each vendor's plan. Supabase Pro lists 7-day log retention.
- **Reversibility.** OpenTelemetry keeps the application from binding to the destination.
- **Approval.** OpenTelemetry approved. Destination **pending**.

## ADR-012 — Deployment and environments

- **Decision.** Three environments: development on the engineer's machine, staging as the first cloud environment when authorised, production only under a separate owner instruction.
- **Context.** The owner required separation and forbade production provisioning.
- **Options.** One shared cloud project. Three isolated configurations.
- **Selected approach.** Separate credentials and separate Supabase projects. The web and API of an environment talk only to that environment's data and bucket.
- **Reasons.** A shared database makes tenant tests and client pilots unsafe.
- **Consequences.** Nothing cloud-side is created by this package. Local Postgres is Docker Compose.
- **Security.** Staging is not a copy of live client data.
- **Cost.** See `docs/operations/cost-estimates.md`. An uncreated environment costs nothing.
- **Reversibility.** High before data exists.
- **Approval.** Approved as the model. Creation of staging is still an owner step because it starts the Supabase and Vercel bills.

## ADR-013 — Backup and recovery

- **Decision.** Rely on Supabase's daily backups once a Pro project exists, and on R2's stored objects for evidence bytes. Do not claim point-in-time recovery.
- **Context.** Pro includes daily backups stored for 7 days. Point-in-time recovery is a separate purchase and was not confirmed as included.
- **Options.** Accept 7-day daily backups for the pilot. Add point-in-time recovery before production. Run an extra dump job.
- **Selected approach.** Daily backups are the documented baseline. Point-in-time recovery is an open production decision. A restore is rehearsed on staging before production is allowed to hold client data.
- **Reasons.** Paying for a backup feature on a database that does not exist yet does not improve this package.
- **Consequences.** A failure between daily backups can lose up to a day of staging data. That is acceptable only while the data is synthetic. Production recovery point and recovery time are not defined. R2 object retention is not configured. A restore has to bring the database and the evidence bytes back to the same point. See `docs/operations/backup-and-recovery.md`.
- **Security.** Backup access is an administrative path and uses the migration role's protection, not the browser.
- **Cost.** Included in Pro for the 7-day daily backups. Point-in-time recovery is an unknown extra and is listed that way in the cost note.
- **Reversibility.** Not applicable. Recovery is the point.
- **Approval.** Baseline approved as the design. Purchasing point-in-time recovery is **pending**, and it should be decided before production data exists.

## ADR-014 — Provider abstraction

- **Decision.** Put an interface in front of storage, email, queues, and future AI or payment providers where the business code would otherwise call the vendor. Do not add an interface that has only one caller and no rule to protect.
- **Context.** The owner asked for boundaries without decorative architecture.
- **Options.** Call vendors from domain code. Wrap every library. Wrap the ones that can strand a business rule.
- **Selected approach.** `R2ObjectStorage` hides the S3 client. Tenant authorisation stays outside it. Email and queue interfaces arrive with the package that first sends mail or enqueues work. Auth verification is already a small interface so tests do not call Supabase.
- **Reasons.** The storage SDK is the dependency most likely to leak into evidence rules. An email interface with no sender would be an empty file.
- **Consequences.** Business records remain in Postgres even if a vendor is replaced.
- **Security.** The adapter cannot widen a tenant. It receives a request the application has already authorised, and it still refuses a key outside that tenant prefix.
- **Cost.** No extra product.
- **Reversibility.** High.
- **Approval.** Approved as the boundary rule.

## ADR-015 — Removal of AWS as a default

- **Decision.** New infrastructure does not start on AWS. The JavaScript S3 client is allowed only where it is aimed at R2 or another non-AWS endpoint named in an ADR.
- **Context.** Earlier planning had drifted toward a larger cloud default than the owner wants to pay for or operate.
- **Options.** Keep AWS "just in case". Remove it from the default path.
- **Selected approach.** Remove it. A future need is a new ADR with a cost, a security note, and an owner approval.
- **Reasons.** The selected platform already covers hosting, Postgres, auth, files, and queues.
- **Consequences.** Engineers do not add SQS, SES, S3, CloudFront, KMS, or ECS by habit.
- **Security.** The removal is not permission to drop row-level security, private buckets, or audit history.
- **Cost.** Avoids a second cloud bill.
- **Reversibility.** An approved ADR can add a specific service later.
- **Approval.** Approved 29 November 2026.
