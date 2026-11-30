# Secrets

| Secret                                     | Who holds it                                             | Who must not see it                             |
| ------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------- |
| `DATABASE_URL`                             | Migration job and local developer                        | Browser, committed files                        |
| `DATABASE_URL_APP`                         | NestJS only                                              | Browser                                         |
| Supabase service role                      | A break-glass administrative path, if it is ever enabled | Browser, request handlers, logs                 |
| Supabase anon key and URL                  | Browser, when login is built                             | They are public by design and are not authority |
| `SUPABASE_JWT_SECRET`                      | NestJS                                                   | Browser                                         |
| `SUPABASE_JWT_ISSUER`                      | NestJS                                                   | Browser, token claims                           |
| `SUPABASE_JWT_AUDIENCE`                    | NestJS                                                   | Browser, token claims                           |
| R2 access key and secret                   | NestJS                                                   | Browser                                         |
| Vercel environment                         | Vercel project                                           | Git                                             |
| API host environment                       | The approved host                                        | Git                                             |

`.env.example` lists names and empty values. `.gitignore` excludes `.env` and `.env.*` except the example.

Rotation, once a secret exists: issue the new value, deploy it, confirm health, then revoke the old value. Database passwords rotate by creating the new role password and restarting the API before the old password is removed.

No live secret was created in this package. There is nothing to rotate yet.

Encryption in transit is TLS on Vercel, Supabase, and R2. Encryption at rest is the vendor default on those services and should be confirmed on the project checklist when each project is created. This package does not add a customer-managed key.
