# Backend hosting evaluation

Status: **recommended, pending owner approval**. Nothing was provisioned.

NestJS stays. The question is where the process runs.

## Option A — Vercel

Vercel is the right host for the Next.js application. It is a poor default for this API.

The API needs a process that outlives a single request: database transactions, signed-URL issuance, and a worker that reads a queue until a message is finished. Vercel runs request-scoped functions. Putting NestJS there means rewriting the process around invocation limits, cold starts, and a connection pool that must be recreated constantly. Background work would become another product. The evaluation rejects Option A for the API. The web application still deploys there.

## Option B — a container host that is not AWS

|                     | Fly.io                               | Render                                        | Cloud Run                                                                              |
| ------------------- | ------------------------------------ | --------------------------------------------- | -------------------------------------------------------------------------------------- |
| Persistent process  | Yes, a Machine                       | Yes, a web service                            | Request-based, with a long timeout and scale-to-zero                                   |
| Worker              | Second process group in the same app | Second paid service                           | Second service                                                                         |
| Rollback            | Release history                      | Deploy history                                | Revision traffic                                                                       |
| Region near Nigeria | Johannesburg                         | Frankfurt is the closest listed public region | Africa is available on Google Cloud; confirm the Cloud Run region before relying on it |
| Operational weight  | Docker and a small CLI               | Git-based service, less to learn              | IAM, revisions, and a cloud project                                                    |
| Exit                | Move the image                       | Move the image                                | Move the image                                                                         |

## Recommendation

Use a persistent container host for the API and the worker. Fly.io remains the candidate to evaluate first, because it runs a long-lived process and a second process group for the worker without turning the API into a request function. Render remains the simpler fallback. Neither is approved.

Johannesburg is still a viable Fly.io region for the process, and it is the closest of the compared regions to operations in Nigeria. It is a weaker pairing once the database location is included. Supabase has no African region. The region is chosen when the project is created and cannot be changed afterwards. The official list, checked 29 November 2026, is `us-west-1`, `us-west-2`, `us-east-1`, `us-east-2`, `ca-central-1`, `eu-west-1`, `eu-west-2`, `eu-west-3`, `eu-central-1`, `eu-central-2`, `eu-north-1`, `ap-south-1`, `ap-southeast-1`, `ap-southeast-2`, `ap-northeast-1`, `ap-northeast-2`, and `sa-east-1`. Supabase's own grouping uses `us-east-1` for the Americas, `eu-central-1` for Europe, and `ap-southeast-1` for Asia Pacific. Source: [Supabase regions](https://supabase.com/docs/guides/platform/regions).

Backend-to-database latency is what must guide the region. An API city that is close to users and far from the database makes every query pay the long hop. An API in Johannesburg therefore talks to a database in another continent. This project has not measured that hop. A third-party note published on 15 April 2026 (ecomsolve) quotes roughly 170 ms from Johannesburg to Ireland and 175 ms to Frankfurt. Treat those figures as someone else's measurement, not as evidence from this repository. Each query in a request pays that hop. A page or worker step that runs several queries pays it several times.

The pairing to compare before purchase is an API next to the database: Fly.io Frankfurt or London with Supabase `eu-central-1` or `eu-west-1`. Users in Nigeria then pay the distance to Europe once per request, and the API-to-database call stays short. Fly's published egress from Europe is lower than the $0.12 per GB Africa rate. Johannesburg stays available if the owner would rather keep the process close to users and accept the database hop.

Supabase runs its managed Postgres in those cloud regions. That does not add AWS services to BOMI. The approved file store remains Cloudflare R2, and the S3-compatible client is pointed at R2 only.

Do not put evidence bytes through the API network. The browser should upload and download with a short-lived R2 URL. Stop staging machines when nobody is testing. Do not create the host or the Supabase project until both are approved, including the region.

The Dockerfile in `apps/server` was not built or published in this package. Prices are in `docs/operations/cost-estimates.md` and ADR-002.
