# ADR-004 supplement — Supabase JWKS (ES256) verification

**Date:** 8 December 2026  
**Context:** Hosted project `wadhuazwjgyvdcfceunu` publishes JWKS with **ES256** only (`/auth/v1/.well-known/jwks.json`). Customer Supabase Auth access tokens use asymmetric signing. Operator assurance continues to use **locally minted HS256** JWTs verified with `SUPABASE_JWT_SECRET`.

**Decision:** NestJS `verifySupabaseAccessToken` verifies **HS256** (shared secret) and **ES256/RS256** (JWKS). No `alg:none` fallback. JWKS URL defaults to `{SUPABASE_JWT_ISSUER}/.well-known/jwks.json` or `SUPABASE_JWKS_URL`.

**Operator impact:** Unchanged when `SUPABASE_JWT_SECRET` remains configured for minted tokens.

**Security:** Issuer, audience, expiry, and UUID `sub` enforced for both paths.

**Approval:** Adopted under C-PKG-01 end-to-end completion mandate (production customer Auth).