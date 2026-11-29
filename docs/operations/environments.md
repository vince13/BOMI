# Environments

| Environment | Where it runs                                                                                          | Data                                                         | State                             |
| ----------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | --------------------------------- |
| Development | Engineer machine. Postgres from `infrastructure/development/docker-compose.yml` on port 54329          | Synthetic only                                               | Available after Docker is started |
| Staging     | Vercel preview or a staging project, Supabase staging project, R2 staging bucket, API host if approved | Synthetic, or a documented pilot load after a migration plan | Not created                       |
| Production  | Separate projects and secrets                                                                          | Client records, only after an authorised migration           | Not created and not authorised    |

Development and staging do not share passwords, API keys, or databases. The web app of one environment cannot see the database of another.

Production provisioning, production migrations, and live client imports are outside `BOMI-IMPL-001`.

Local files:

- Compose file: `infrastructure/development/docker-compose.yml`
- Variable names: `.env.example`
- Disposable isolation database: `bomi_isolation`, created and dropped by `pnpm test:isolation`

`infrastructure/staging/` and `infrastructure/production/` are intentionally empty of live configuration. Adding credentials there would be a mistake. When an environment is approved, its configuration belongs in the host's secret store, and this directory gains only non-secret documentation.
