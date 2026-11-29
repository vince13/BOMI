# Contributing

Work continues as implementation packages. Do not add P22 or another planning phase.

- Keep industry behaviour in its module and shared behaviour in the universal core.
- Do not trust a tenant id from the browser. Derive it from the authenticated user and an active membership.
- Do not put service-role credentials, R2 secrets, or database passwords in `apps/web`.
- Reviewed SQL under `database/` changes in the same commit as `database/prisma/schema.prisma`.
- Do not describe a feature as accepted because the code exists. Acceptance is an owner decision.
- Do not provision production, import live client data, or add a paid provider without the approval recorded in an ADR.

Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` before handing work on. Run `pnpm test:isolation` when the database security files change.
