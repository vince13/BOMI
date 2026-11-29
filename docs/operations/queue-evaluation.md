# Queue evaluation

Status: **Supabase Queues is suitable and is the selected design. It is not turned on.**

Supabase Queues is pgmq inside the same Postgres database. The vendor documents durable messages, a visibility timeout so a crashed worker sees the message again, and archival instead of silent deletion. Sending a message in the same transaction as the business change is supported, which means a job does not exist unless the change commits. That is the property BOMI needs for finance and stock.

| Requirement      | pgmq                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------- |
| Durable jobs     | Yes, in Postgres. Unlogged queues exist and must not be used for financial work        |
| Retry            | Visibility timeout returns an unacknowledged message                                   |
| Failure handling | The handler records a BOMI failure row. Archival keeps the message                     |
| Dead letter      | A terminal `failed_jobs` table owned by BOMI, not a second queue product               |
| Visibility       | SQL and the Supabase queue view                                                        |
| Idempotency      | Required in the handler. "Exactly once within a visibility window" is not a substitute |
| Scheduling       | A message is not a calendar. Delayed or recurring work is a later, explicit design     |
| Workers          | The NestJS worker polls. There is no push consumer to configure                        |
| Monitoring       | Queue length is a SQL query. Alerts wait on the monitoring destination                 |

Amazon SQS is not used. Redis is not added. A business transaction is successful when its database transaction commits, not when a message is sent. The send belongs inside that transaction.

Source: Supabase Queues and pgmq documentation, checked 29 November 2026.
