# BOMI — P12 AI runtime tranche 1 (STEP-13)

**Status:** **IMPLEMENTATION IN PROGRESS** (9 December 2026)  
**Deferred:** Live LLM/provider adapters, async queue generation, config activation UI (`P12-AI-CONFIG-UI`).

## Tranche 1 delivers

| Item | Detail |
| ---- | ------ |
| HTTP API | Register model label, register prompt version, **human-entered** analysis via `recordAiAnalysis` |
| Operational reads | `operational/ai/*` list routes |
| PWA | `/intelligence` — read analyses/models; forms for manual recording (no vendor call) |
| Permissions | `ai_permission_grants` in `requirePermission` |

## Explicitly not in tranche 1

- Provider SDK, API keys, streaming responses
- `ai.propose_configuration` / review / activation HTTP (tranche 2)
- Autonomous posting, stock, workflow, or evidence mutation

## Verification

- `pnpm typecheck`
- Optional disposable DB spec mirroring hospitality pattern
- Production journey add `/intelligence` when deployed