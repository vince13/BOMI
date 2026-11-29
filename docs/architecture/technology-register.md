# Technology register

Recorded 29 November 2026. Exact resolved versions are in `pnpm-lock.yaml` after installation. The ranges below are what the package files request. Do not treat a range as a promise that a later major version is approved.

| Concern                     | Choice                                                           | Approval                                     |
| --------------------------- | ---------------------------------------------------------------- | -------------------------------------------- |
| Language                    | TypeScript                                                       | Approved                                     |
| Runtime                     | Node.js 24, the current LTS line used for local verification     | Approved as Node.js LTS                      |
| Web                         | Next.js and React                                                | Approved                                     |
| Styling                     | Tailwind CSS                                                     | Approved                                     |
| API                         | NestJS                                                           | Approved                                     |
| API host                    | Fly.io, Johannesburg, recommended                                | Pending owner approval                       |
| Web host                    | Vercel Pro. Hobby is non-commercial and is not eligible          | Approved                                     |
| Database                    | Supabase PostgreSQL                                              | Approved. Project not created                |
| Auth                        | Supabase Auth                                                    | Approved. Project not created                |
| Permissions                 | BOMI membership and row-level security                           | Approved                                     |
| ORM and schema client       | Prisma                                                           | Approved                                     |
| Reviewed security SQL       | `database/migrations`, `database/functions`, `database/policies` | In force for the foundation                  |
| Files                       | Cloudflare R2 via the S3-compatible API                          | Approved. Bucket not created                 |
| Queue                       | Supabase Queues (pgmq)                                           | Selected, not activated                      |
| Email                       | Resend, recommended over Postmark for this volume                | Pending owner approval                       |
| Instrumentation             | OpenTelemetry                                                    | Approved                                     |
| Error and trace destination | Not selected                                                     | Pending                                      |
| Repository                  | Private GitHub                                                   | Approved. Remote not created in this session |
| CI                          | GitHub Actions, Dependabot, CodeQL                               | Configured. Not yet run on GitHub            |
| Containers                  | Docker, for local Postgres and a server image                    | Image not published                          |
| API docs                    | OpenAPI through NestJS Swagger                                   | Foundation health document only              |
| API collections             | Bruno collection for `/health`                                   | Added                                        |
| Unit and integration tests  | Jest                                                             | Added                                        |
| Browser tests               | Playwright                                                       | Added                                        |
| Formatting and lint         | Prettier, ESLint, `tsc`                                          | Added                                        |

## Explicitly not in the foundation

Kubernetes, Kafka, Redis, a second queue, a second ORM, a vector database, a second email provider, AWS infrastructure, and a separate CDN.

Redis can be reconsidered when a measurement shows Postgres-backed queues are not enough. pgvector can be reconsidered when semantic search is an approved feature.
