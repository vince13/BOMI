# Tenant foundation schema

`database/prisma/schema.prisma` matches `database/migrations/0001_tenant_foundation.sql`.

Tables: `tenants`, `user_accounts`, `tenant_memberships`, `organisations`, `audit_events`, `evidence_objects`.

`user_accounts` identifies a login. It is not an employment record, a wage, or a role. Those belong to later workforce and permission tables.

Apply order for a disposable or staging database:

1. `database/migrations/0001_tenant_foundation.sql`
2. `database/functions/001_tenant_access.sql`
3. `database/policies/001_rls_tenant_isolation.sql`

`pnpm test:isolation` does this against a database it creates and then drops. It does not migrate a shared development database.

Seeds are not loaded. There is no client data in this package.
