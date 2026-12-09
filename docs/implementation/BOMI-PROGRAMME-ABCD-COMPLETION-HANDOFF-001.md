# Programme A→D completion handoff (9 December 2026)

## A — GATE-DSAMS (engineering)

- Track doc: `BOMI-WORKSTREAM-F-GATE-DSAMS-ENGINEERING-TRACK-001.md`
- Run: `node scripts/pilot/d-sams-readiness-check.mjs` (expects G-C4 + G-INDUSTRY + health + customer test creds)
- Configure: copy `docs/pilot/d-sams-configuration-template.json` → `d-sams-configuration.local.json`, fill owner data, `node scripts/pilot/apply-d-sams-configuration.mjs`
- **GATE-DSAMS** remains open until Gate A/B/C/F per `D-SAMS-*` set

## B — P10-C4

- Review and confirm: `BOMI-P10-C4-SCOPE.md`
- No migration until confirmation

## C — AI tranche 1

- Deploy API + PWA; grant `ai.read`, `ai.register_model`, `ai.record_analysis` on pilot scope
- Production journey: `/intelligence` (added to `workstream-c-production.spec.ts`)

## D — Depth

- Hospitality tranche 2: `BOMI-P09-HOSP-EXT-TRANCHE-2-SCOPE.md` (start with **2a** rate plans if prioritised)
- F&B advanced: `BOMI-P11-ADVANCED-TRANCHE-1-SCOPE.md` (pick **1a**, **1b**, or **1c**)

## Index

`BOMI-PROGRAMME-SEQUENCE-A-D-001.md`