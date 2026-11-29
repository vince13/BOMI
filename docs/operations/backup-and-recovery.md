# Backup and recovery

Nothing in the cloud needs a backup today. No Supabase project and no R2 bucket exist. Nothing here was purchased.

## Targets that do not exist yet

Recovery is not real until the owner defines both targets for production:

- Recovery point objective: the most recent point in time the business can afford to lose.
- Recovery time objective: the longest the business can wait before the service and its evidence are usable again.

Those two numbers are not chosen. Daily backups cannot be judged against an undefined recovery point, and a restore rehearsal cannot be judged against an undefined recovery time. Both decisions belong to the owner before production data exists. This package does not invent them.

## Database

When a Supabase Pro project is approved, the published baseline is a daily backup kept for 7 days. That can lose up to a day of changes. It is acceptable only for synthetic data.

Point-in-time recovery is a separate purchase. It is not included in the statement above, and it was not bought. The owner decides whether to buy it or to accept the daily gap before any client data is stored.

The migration role restores. The request role does not. A restore is rehearsed onto an empty staging project before production is opened to a client. Audit rows are not edited in place to make a restore look consistent.

## Evidence objects

Postgres records that a tenant owns an object. R2 holds the bytes. Neither side is a backup of the other.

Before production, the owner has to choose how object bytes survive deletion and corruption. The options are R2 versioning, a second bucket, or an export. None is enabled, because no bucket exists. The retention of those copies has to be at least as long as the database recovery point. A database restored to Monday cannot prove an evidence file that was deleted on Tuesday and has no retained copy.

## One restoration

A recovery is finished only when three things agree:

1. The database is restored to the chosen point.
2. The object bytes that the restored metadata names are still readable.
3. The application is running against that pair, as `bomi_app` for requests and as the migration role for the restore itself.

Orphan objects and metadata that points at nothing are both incidents. They are fixed by restoring the missing side or by an audited administrative correction. They are not fixed by deleting audit rows.

This procedure has not been executed. There was no backup to restore.
