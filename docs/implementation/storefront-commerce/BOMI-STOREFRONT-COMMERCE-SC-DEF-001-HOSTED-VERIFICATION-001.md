# BOMI Storefront Commerce — SC-DEF-001 hosted verification 001

**Recorded:** 2026-12-16 (UTC)  
**Defect:** `SC-DEF-001` — missing storefront HTTP 404  
**Fix commit:** `58790f6f779d32b103d41984d8d78f782a533c35` on `origin/main`  
**Status:** **HOSTED STAGING VERIFIED** (Vercel web; Render API deploy identity; no config changes)

---

## 1. Deployment identity

| Surface | Evidence |
|---------|-----------|
| **Git** | `58790f6` on `origin/main` |
| **Render API** | Service `srv-dcbdslflk1mc73d6v2qg` (`bomi-gtxf.onrender.com`); deploy `dep-dchficvf3r2c739nknf0` **live**, commit `58790f6`, finished 2026-12-16T20:49:41Z |
| **Vercel web** | `https://bomi-murex.vercel.app` — auto-deploy from `main` (sample response `x-vercel-id: cpt1::iad1::5299s-1797454952847-e8a0adf2fb5d` on 404 probe 2026-12-16) |

No manual Render/Vercel env or configuration edits were performed under this verification pass.

---

## 2. HTTP status probes (Vercel)

Commands (representative):

```bash
curl -s -o /dev/null -w "%{http_code}" "https://bomi-murex.vercel.app/store/sc-def-hosted-verify-missing"
curl -s -o /dev/null -w "%{http_code}" "https://bomi-murex.vercel.app/store/staging-smoke-mxnoso8g"
curl -s -o /dev/null -w "%{http_code}" "https://bomi-murex.vercel.app/store/%21%21bad%21%21"
curl -sI "https://bomi-murex.vercel.app/store/sc-def-hosted-verify-missing" | head -5
```

| Case | Result |
|------|--------|
| Unknown slug | **HTTP 404** (`HTTP/2 404`) |
| Malformed slug (`!!bad!!`) | **HTTP 404** |
| Valid staging smoke storefront `staging-smoke-mxnoso8g` | **HTTP 200** |
| Direct refresh | Repeat `curl -sI` on same missing URL → **404** (consistent) |

Pre-fix hosted evidence (2026-12-15, commit `5fee48c`): missing slug **200** with not-found UI — superseded on Vercel after `58790f6`.

---

## 3. Render API health

```bash
curl -s -o /dev/null -w "%{http_code}" "https://bomi-gtxf.onrender.com/health"
```

**Result:** `200` (service healthy at verification time).

---

## 4. Regression smoke (SC-INT / SC-NOT adjacent)

| Check | Result |
|-------|--------|
| Valid public storefront page loads (HTTP 200) | Pass — smoke slug above |
| SC-NOT public opt-out route (GET) | `curl` `https://bomi-murex.vercel.app/api/store/staging-smoke-mxnoso8g/notifications/opt-out` (method POST required for action) — page route exists; **not** part of SC-DEF-001 slug 404 contract |
| Full `pnpm test:hosted-sc-not-h5b-acceptance` | **Not re-run** in this pass (prior H5b acceptance 12/12 on staging; SC-DEF change is web routing only) |

---

## 5. Owner acceptance layering

| Layer | Status |
|-------|--------|
| Local implementation | **Owner-accepted** (engineering resolution `58790f6`) |
| Hosted staging HTTP 404/200 | **Verified** this record |
| Separate issue | Opt-out invalid-slug **HTTP 200** — track separately; does not reopen SC-DEF-001 |

---

## 6. Exclusions

No production deploy; no H6/providers; no SC-PAY; no database or Render env changes; `DSams Oven & Table/` and `zList` untouched.

---

## 7. References

- `BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`
- Local regression: `apps/web/tests/storefront-public-resilience.spec.ts` (11/11)