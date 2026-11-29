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

Use Fly.io for the API and the worker, in Johannesburg, on the smallest shared machines that stay within memory. Stop the staging machines when nobody is testing. Do not put evidence bytes through that network: the browser should upload and download with a short-lived R2 URL, because Fly charges $0.12 per GB of egress from Africa.

Render is the alternative if a flatter monthly price and a simpler dashboard matter more than the Johannesburg region. It is not the recommendation.

Do not create the Fly application until this ADR is approved. The Dockerfile in `apps/server` is the artifact that recommendation depends on. This session did not publish an image.

Prices and the arithmetic are in `docs/operations/cost-estimates.md` and ADR-002.
