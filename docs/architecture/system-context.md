# System context

```mermaid
flowchart LR
  subgraph client [People]
    Owner[Owner or manager]
    Staff[Operational staff]
  end
  subgraph vercel [Vercel]
    Web[Next.js PWA]
  end
  subgraph apiHost [NestJS host - pending approval]
    Api[NestJS API]
    Worker[Queue worker]
  end
  subgraph supabase [Supabase]
    Auth[Supabase Auth]
    Db[(PostgreSQL and RLS)]
    Queue[Supabase Queues]
  end
  subgraph cloudflare [Cloudflare]
    R2[R2 private evidence]
  end
  Owner --> Web
  Staff --> Web
  Web -->|HTTPS, no service secrets| Api
  Api --> Auth
  Api --> Db
  Api --> Queue
  Worker --> Queue
  Worker --> Db
  Api -->|presign after authorisation| R2
  Staff -->|short-lived URL| R2
```

The diagram is the approved target. BOMI-IMPL-002 verifies an HS256 token and can open one `bomi_app` transaction for a selected tenant. No Supabase project, queue worker, live login route, or live signed URL exists. The browser must not hold the database password, the Supabase service role, or the R2 secret. A signed upload URL is to be issued only after BOMI has decided the caller may write that tenant's evidence.

Industry modules are not in this diagram because they are not built. When they arrive, they are modules inside the same NestJS process, using the same database and the same permission check. Their build order is P20, recorded in `docs/implementation/implementation-register.md`: Food & Beverage, then reporting and AI, then Hospitality and Construction.

AI is absent on purpose. It is a later capability with its own provider boundary, and it does not get a direct connection that can change authoritative rows.
