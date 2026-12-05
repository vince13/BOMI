# BOMI web

Next.js application for the PWA. The only implemented screens are the root foundation page (`src/app/page.tsx`) and `/api/health`. It does not connect to the API/database or show operating numbers.

Note on current placeholder copy: `src/app/page.tsx` still displays the historical `BOMI-IMPL-001` / `Foundation, not accepted` text as application source code (`preserved untouched during documentation reconciliation`). Operational PWA interfaces (`P16`) and placeholder replacement await owner authorisation as subsequent Platform Operationalisation work (`PLAT-BIZ-API-PWA` in `docs/implementation/deferred-scope-register.md`, kept outside candidate `BOMI-IMPL-014`).

```bash
pnpm --filter @bomi/web dev
pnpm --filter @bomi/web build
pnpm --filter @bomi/web test:e2e
```

Visual tokens live in `packages/design-system` and are a working baseline, not a finished brand.
