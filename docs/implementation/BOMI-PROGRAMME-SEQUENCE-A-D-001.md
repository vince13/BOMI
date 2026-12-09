# BOMI — Programme sequence A → D (owner request, 9 December 2026)

Execution order agreed after Workstream D mandatory shell closure (**25/25** production, **G-INDUSTRY** passed).

| Step | Track | Deliverable in repo | Owner / gate still required |
| ---- | ----- | ------------------- | --------------------------- |
| **A** | GATE-DSAMS / Workstream F | **Delivered** — engineering track + `docs/pilot/d-sams-configuration.local.json` (assurance IDs); run `apply-d-sams-configuration.mjs` | Gate A/B/C/F sign-off still owner |
| **B** | STEP-12 / P10-C4 | **Delivered in repo** — `0017_construction_c4.sql`, RLS, API, `/construction/commercial`; scope **CONFIRMED** in `BOMI-P10-C4-SCOPE.md` | Apply migration on hosted DB; re-run G-INDUSTRY (22 codes); deploy |
| **C** | STEP-13 / AI runtime T1 | **Implemented in repo** — `AiController`, `/intelligence`, `hosted-operational-grants-ai.mjs`, completion report | Deploy + run AI grants on hosted |
| **D** | Industry depth | **P11-1b delivered** — F&B dispatch/return POST + PWA; G-INDUSTRY +2 FB codes | Hosp 2a / P11 1a / 1c remain scope-only |

Programme residuals unchanged: **R9**, **RES-1–8**, **`authority_limits.enforcement = not_enforced`**.