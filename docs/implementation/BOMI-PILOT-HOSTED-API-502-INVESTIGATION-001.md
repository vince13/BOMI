# DEF-PILOT-HOSTED-API-UNAVAILABLE — investigation (read-only)

**Service:** Render web `BOMI` (`srv-dcbdslflk1mc73d6v2qg`)  
**URL:** `https://bomi-gtxf.onrender.com`  
**Plan:** Free (Frankfurt) · Docker · health check `/health`

---

## 1. Symptom

Evening **18 Dec 2026:** external probes returned **502** HTML from Render edge; PWA `POST /api/session` → **503**; API JSON probes failed (`<!DOCTYPE…`).

Morning **19 Dec 2026:** `/health` → **200** JSON; `/health/grant-routing` → **200**; `hosted-pilot-readonly-uat.mjs` → **9/9 PASS**.

---

## 2. Established cause

| Factor | Evidence |
|--------|----------|
| **No failed deploy** | Latest deploy `dep-dcio3f5bedkc739jqh9g` **live** at commit `1727e7f` (18 Dec 18:56 UTC); build succeeded |
| **App healthy when warm** | Render app logs show continuous `GET /health` **200** from instance `srv-dcbdslflk1mc73d6v2qg-wtzsf` |
| **502 on edge during cold/transient window** | Probe task 25508: first `GET /health` **200**, immediate follow-up to `/health/grant-routing` → `connection reset by peer` (typical spin-up / proxy race on free tier) |
| **Not startup crash / DB** | No error stack in recent app logs; grant-routing and commerce GET succeed when warm; buildCommit `1727e7f` in probe |

**Conclusion:** **Free-tier service spin-down / cold start** and transient edge proxy behaviour — **not** application regression, deployment failure, or database connectivity loss at rest.

---

## 3. Smallest remediation (owner action)

1. **Operational:** Before hosted UAT or demos, hit `GET /health` once and wait for **200** JSON (allow ~30–60s on cold start).  
2. **Optional (cost):** Upgrade off **free** plan or use a **cron/manual ping** to reduce spin-down frequency (owner cost decision — not executed).  
3. **No code change required** for this defect class.

**Not recommended without owner approval:** redeploy, env changes, or plan upgrades.

---

## 4. Status

| Defect | State |
|--------|--------|
| DEF-PILOT-HOSTED-API-UNAVAILABLE | **MITIGATED** when service warm; **RECURRABLE** on free-tier idle spin-down |

**End of investigation.**