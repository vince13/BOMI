# Requirements traceability

This matrix traces the foundation package to the approved requirements. It is not a claim that the later requirements are already built.

| Requirement                                                                 | Source                    | Where it lives now                               | State in IMPL-001                                                         |
| --------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| Standalone TechMaloo platform, not MoonFlow                                 | P00                       | README, constitution summary                     | Documented                                                                |
| Four-layer architecture                                                     | P04, P14                  | `docs/architecture/system-context.md`            | Documented                                                                |
| One universal core, industry modules extend it                              | P04, P11                  | Industry module register                         | Boundary documented. Modules not built                                    |
| Tenant isolation in the database, not only the screen                       | P13, P17, owner directive | `database/policies`, isolation test              | Implemented and covered by `pnpm test:isolation` when Postgres is running |
| Do not trust a client-supplied tenant id                                    | Owner directive           | `packages/permissions`                           | Implemented and unit-tested                                               |
| Supabase Auth does not replace BOMI permissions                             | Owner directive           | Authorise-tenant use case, ADR-004, ADR-005      | Rule implemented. Live Auth is not connected                              |
| Identity separate from employment                                           | P05                       | `user_accounts` has no employment columns        | Schema only                                                               |
| Evidence metadata separate from the object, private bucket, short-lived URL | P08, owner directive      | R2 adapter and `evidence_objects`                | Adapter implemented. No bucket provisioned                                |
| Checksum is not proof of the event                                          | P08                       | SQL comment, SECURITY.md                         | Documented                                                                |
| Audit history is not silently editable                                      | P07, P08                  | No UPDATE grant for `bomi_app` on `audit_events` | Enforced in the isolation test                                            |
| Append-only corrections rather than deletion                                | P07                       | No DELETE grant for `bomi_app`                   | Grant reviewed. Not yet a full reversal workflow                          |
| PWA, own visual baseline, no fake operating figures                         | P16                       | `apps/web`                                       | Foundation screen and manifest. Offline workflows not built               |
| AI has no autonomous authority and is not in this package                   | P12                       | Architecture document                            | Not implemented, by scope                                                 |
| Construction blueprint approved, implementation sequenced                   | P10, owner directive      | Phase and industry registers                     | Recorded. Not built                                                       |
| Financial, procurement, inventory, workforce, workflow engines              | P05–P08, P15              | Not in this package                              | Later packages                                                            |
| D Sams as the first F&B deployment, not the owner of the module             | P11                       | Project history                                  | Not configured. No client data                                            |
| Row-level security tests in CI                                              | P21, owner directive      | `.github/workflows/foundation.yml`               | Workflow written. Not yet executed on GitHub                              |
| No production deploy or live integration                                    | P21, owner directive      | Environment document                             | Held                                                                      |

## Still open inside the traced set

- P02 and P05 are approved as of 29 November 2026. Their detailed commercial numbers and workforce workflows are not implemented.
- Backend host, email provider, and monitoring destination are traced to evaluations, not to running services.
- Point-in-time recovery on Supabase is not assumed to be included in the Pro plan's 7-day daily backups.
