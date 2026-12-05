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

The diagram is the approved target. BOMI-IMPL-002 verifies an HS256 token and can open one `bomi_app` transaction for a selected tenant. BOMI-IMPL-006 can register an original and build a private upload or download only after the database accepts that session. BOMI-IMPL-004 records departments, teams, positions, employment, and assignments in that same database. BOMI-IMPL-005 records a task, an explicit decision by a different actor, and an escalation that leaves the task undecided. BOMI-IMPL-007 posts one balanced journal into the shared ledger and keeps an invoice, a payment, a budget, and a commitment as separate records. BOMI-IMPL-008 records a supplier, a requisition, an order, one goods receipt, a stock movement, a count, an invoice match, and an asset. A receipt does not post a journal. BOMI-IMPL-009 records a product, a recipe, a menu, a production batch, a service order, a settlement, a dispatch, a return, and waste. Production and waste move the shared stock. A settlement posts the shared ledger. BOMI-IMPL-010 records a management report, an operational exception, an evidence review, and an assurance investigation. A report cites existing records. It does not post a journal or move stock. BOMI-IMPL-011 records an analysis, a human review of that analysis, a configuration proposal, and an activation that does not create organisation rows. An analysis cites existing records. It does not post a journal, move stock, decide a task, or change evidence. No provider is contacted. BOMI-IMPL-012 records a room, a reservation, check-in, check-out, and a settlement of the quoted amount through the shared ledger. It does not create a kitchen. BOMI-IMPL-013 records construction projects, authorisations, linear scope versions, sites, WBS nodes, work packages, activities, dependencies, linear schedule baselines and entries, reported and verified progress, and delays (`P10 C1–C3` only). No Supabase project, queue worker, live login route, workforce route, workflow route, finance route, procurement route, food route, reporting route, AI route, hospitality route, construction route, live bucket, or live signed URL exists. The browser must not hold the database password, the Supabase service role, or the R2 secret.

The diagram shows the approved platform. It does not show a separate stack per industry. Food & Beverage, Hospitality, and Construction are modules inside the same NestJS process, the same database, and the same permission check. Food & Beverage is accepted. Reporting is accepted. AI is accepted. Hospitality is accepted. Construction Release 1 (BOMI-IMPL-013, P10 C1–C3 only) was accepted on 4 December 2026; P10 C4–C12 remain deferred. Eight inherited residuals and bounded open platform residual R9 remain open. Platform Operationalisation planning and the proposed next-package scope gate (`docs/implementation/BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE.md`, `docs/implementation/BOMI-IMPL-014-SCOPE.md`, `docs/implementation/deferred-scope-register.md`) await owner decisions and authorisation before runtime HTTP/auth/PWA implementation begins.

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

The core owns identity, hierarchy, module activation, permissions, delegated authority, shared workforce structure, finance, procurement, inventory, the shared asset register, workflow, evidence, reporting, and AI. Evidence is built before workforce. Assets stay beside inventory and are not copied into an industry module. Each module owns its own operation. A cross-module read or write needs an explicit grant. Reporting and AI are core services. They are not built inside Food & Beverage, and they are not given a direct connection that can change authoritative rows. AI cites records and does not contact a provider.
