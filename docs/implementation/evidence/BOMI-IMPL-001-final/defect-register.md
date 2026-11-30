# Final defect register

Date: 29 November 2026. VG1-009 is not a defect in a finished login path. The live token check was never in this package.

| ID | Final status | What closed it, or why it stays open |
| --- | --- | --- |
| VG1-001 | Closed | The first repair installed Node inside the PostgreSQL container. That install failed once (I/O, then DNS) and a later rerun passed. That method is withdrawn. The runner now leaves PostgreSQL as the only process in the database container. When the Mac cannot open the published port, a separate `node:22-alpine` container runs the same script on the Docker network. `isolation-node-container.txt` records the pass as `bomi_app`. The failed install remains in `local-verification.txt`. |
| VG1-002 | Closed | The harness covers tenant separation, cross-tenant read and write, update, delete, missing and suspended actors, audit and evidence immutability, PUBLIC grants, transaction-local context, connection reuse, concurrent actors, and a join. |
| VG1-003 | Closed | `REVOKE ALL` from `PUBLIC` is in the policy file. The passing harness reports no PUBLIC table grants. |
| VG1-004 | Closed | Upload keys require the authorised tenant UUID and safe segments. Jest covers the rejected forms. A prefix is still not authorisation if the caller forges both arguments. |
| VG1-005 | Closed | The Next.js plugin is detected. The production build in the final sequence did not print the warning. |
| VG1-006 | Closed | `pnpm db:validate` passes with the local placeholder URL. |
| VG1-007 | Open, external | The workflow now pins third-party actions to commit SHAs resolved on 29 November 2026, uses Node 24 and pnpm 10.15.0, installs from the lockfile, and runs Prisma, typecheck, lint, Jest, isolation, both builds, and Playwright Chromium. It was not executed. No GitHub CLI, no GitHub token in the environment, no git remote, and no Origin namespace were available. |
| VG1-008 | Closed as a document defect | Fly.io is not approved. Johannesburg is not the chosen region. Backend-to-database latency is the criterion recorded for the later decision. The owner still chooses the host and the region. |
| VG1-009 | Deferred boundary, not a failed login implementation | `bomi_app` can set `bomi.user_account_id` if it can run SQL. The role is `NOLOGIN`. No route sets the value. Verifying a Supabase token before that write is BOMI-IMPL-002 and was not built. |
| VG1-010 | Closed as a foundation limit | Download, delete, overwrite, and a database ownership check are not in the adapter. They must be built, with original evidence preserved, before those operations are offered. No bucket was created. |
