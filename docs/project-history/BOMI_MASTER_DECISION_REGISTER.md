# Master decision register

Status values follow the owner directive of 29 November 2026. "Approved" means the owner has decided. "Recommended" means this package proposes it and the owner has not decided.

| ID      | Decision                                                                                    | Status                                                             |
| ------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| DEC-001 | BOMI is a standalone TechMaloo platform                                                     | Approved, P00                                                      |
| DEC-002 | Three divisions: Management Services, Management Technology, Operational Assurance          | Approved, P00                                                      |
| DEC-003 | Four layers: core, industry modules, AI, integrations                                       | Approved, P04                                                      |
| DEC-004 | Modular monolith and monorepo before any microservice split                                 | Approved, P14 and P19                                              |
| DEC-005 | Hospitality, Construction, and Food & Beverage are the initial modules                      | Approved. Construction blueprint approved 29 November 2026         |
| DEC-006 | D Sams is the first Food & Beverage deployment, not the product                             | Approved, P11                                                      |
| DEC-007 | Client operating spend stays distinct from BOMI's fee                                       | Approved, P02 on 29 November 2026                                  |
| DEC-008 | Technology can be bought without managed operations                                         | Approved, P02                                                      |
| DEC-009 | One workflow engine. Escalation does not silently approve                                   | Approved, P06                                                      |
| DEC-010 | Double-entry ledger. Invoice is not a payment. Budget, commitment, and actual stay distinct | Approved, P07. Built in IMPL-007. Accepted 30 November 2026 |
| DEC-011 | Evidence, verification, audit, and investigation are different records                      | Approved, P08                                                      |
| DEC-012 | AI is evidence-linked and cannot take consequential decisions                               | Approved, P12. Built in IMPL-011. Accepted 1 December 2026. The restriction remains. Seven residuals remain open |
| DEC-013 | Next.js on Vercel, NestJS, TypeScript, Tailwind, pnpm, Prisma, private GitHub               | Approved 29 November 2026                                          |
| DEC-014 | Supabase for PostgreSQL and authentication. BOMI keeps the permission engine                | Approved 29 November 2026                                          |
| DEC-015 | PostgreSQL row-level security for tenant-owned data                                         | Approved 29 November 2026. Foundation policies implemented         |
| DEC-016 | Cloudflare R2 for documents and evidence. Private buckets. No R2 secret in the browser      | Approved 29 November 2026. Adapter implemented. Bucket not created |
| DEC-017 | AWS is not a default dependency. The S3-compatible SDK may talk to R2                       | Approved 29 November 2026                                          |
| DEC-018 | Supabase Queues (pgmq) for the first background queue, with BOMI-owned idempotency          | Selected because the evaluation found it sufficient. Not activated |
| DEC-019 | Persistent container host for NestJS. Fly.io is the candidate; the region is not chosen     | Recommended. Pending owner approval                                |
| DEC-020 | Resend as the single transactional email provider                                           | Recommended. Pending owner approval                                |
| DEC-021 | OpenTelemetry as the instrumentation standard. One destination, not yet chosen              | Standard approved. Destination pending                             |
| DEC-022 | Redis, Kubernetes, Kafka, a second ORM, and a vector database wait for a measured need      | Approved as a restraint, 29 November 2026                          |
| DEC-023 | Production stays unprovisioned until a separate owner instruction                           | In force                                                           |
| DEC-024 | Design all three industry modules together. Implement, validate, and release them in the P20 order | Approved 30 November 2026. Does not amend P20 or P21. Recorded in `docs/implementation/implementation-register.md` |

Superseded:

- Any planning note that named AWS ECS, SQS, SES, CloudFront, Secrets Manager, or KMS as the default. Those are withdrawn unless a later ADR brings one back with an owner approval.
- The P19 statement that Construction could not be treated as approved. P10 is approved. Implementation of that module is still a later package.
