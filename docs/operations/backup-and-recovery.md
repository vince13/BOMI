# Backup and recovery

Nothing in the cloud needs a backup today, because no cloud database or bucket has been created.

When a Supabase Pro project is approved:

- Supabase keeps daily backups for 7 days on the Pro plan. That is the baseline.
- Point-in-time recovery is not described as included. Buy it, or explicitly accept the gap, before production holds client data.
- Restore is rehearsed onto an empty staging project before production is opened to a client.
- The migration role is the role that restores. The request role is not.

R2 stores the bytes. Postgres stores the fact that a tenant owns those bytes. A restore is complete only when both agree. Losing one side is an incident: orphan objects or metadata that points at nothing. Both are recoverable only if the other side still exists, so the two retention periods need to be chosen together before production.

Application code does not delete audit rows. A restore must not be "fixed" by editing them in place.

This procedure has not been executed. There was no backup to restore.
