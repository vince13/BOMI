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

The diagram is the approved target. BOMI-IMPL-002 verifies an HS256 token and can open one `bomi_app` transaction for a selected tenant. BOMI-IMPL-006 can register an original and build a private upload or download only after the database accepts that session. BOMI-IMPL-004 records departments, teams, positions, employment, and assignments in that same database. No Supabase project, queue worker, live login route, workforce route, live bucket, or live signed URL exists. The browser must not hold the database password, the Supabase service role, or the R2 secret.

The diagram shows the approved platform. It does not show a separate stack per industry. Food & Beverage, Hospitality, and Construction are modules inside the same NestJS process, the same database, and the same permission check. None of them is built.

DEC-024, 30 November 2026, requires their boundaries to be designed with the Universal Core, before the first industry module is implemented. The build order remains the P20 order in `docs/implementation/implementation-register.md`: shared platform, Food & Beverage, reporting, AI, Hospitality, then Construction. One core serves a tenant that runs one, two, or all three.

```mermaid
flowchart TB
  subgraph core [Universal Management Core]
    Org[Organisation and authority]
    Work[Workforce and workflow]
    Money[Finance procurement inventory]
    Proof[Evidence audit reporting AI]
  end
  Fb[Food and Beverage]
  Hosp[Hospitality]
  Cons[Construction]
  Fb --> core
  Hosp --> core
  Cons --> core
  Fb -. explicit grant .-> Hosp
```

The core owns identity, hierarchy, module activation, permissions, delegated authority, shared workforce structure, finance, procurement, inventory, the shared asset register, workflow, evidence, reporting, and AI. Evidence is built before workforce. Assets stay beside inventory and are not copied into an industry module. Each module owns its own operation. A cross-module read or write needs an explicit grant. Reporting and AI are core services. They are not built inside Food & Beverage, and they are not given a direct connection that can change authoritative rows. AI remains a later stage with its own provider boundary.
