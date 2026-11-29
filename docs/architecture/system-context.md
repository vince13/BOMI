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

The browser never holds the database password, the Supabase service role, or the R2 secret. A signed upload URL is issued only after BOMI has decided the caller may write that tenant's evidence.

Industry modules are not in this diagram because they are not in this package. When they arrive, they are modules inside the same NestJS process, using the same database and the same permission check.

AI is absent on purpose. It is a later capability with its own provider boundary, and it does not get a direct connection that can change authoritative rows.
