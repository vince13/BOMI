# Product boundary

The product requirements are P15, amended by P16 and the 29 November 2026 directive. The implementation order is P20 and P21, recorded in `docs/implementation/implementation-register.md`. On 30 November 2026 the owner added DEC-024: design all three industries together, and implement them in that order. DEC-024 does not amend P20 or P21.

Hospitality, Construction, and Food & Beverage are three modules of one platform. They are not three products and they do not each have a core. The shared platform is designed for all three before the first module is built. The build order stays: core, then finance, procurement and inventory, then Food & Beverage, then reporting and operational assurance, then AI, then Hospitality, then Construction.

Food & Beverage covers restaurants, bakeries, cafés, commercial kitchens, catering, food production, service, and distribution. D Sams Oven & Table is the first deployment and validation environment of that module. It does not define the module and it does not own the reusable source.

Hospitality covers accommodation: reservations, rooms, front desk, housekeeping, guest management, and maintenance. A hotel that also serves food uses the Hospitality module and the Food & Beverage module together. Hospitality does not own the kitchen. Food & Beverage does not own the rooms.

Construction covers project and site management as specified in P10: project, site, workforce assignment, materials, procurement use, equipment, progress, cost, and evidence. It uses the same identity, tenant hierarchy, permissions, finance, and evidence core. P10 is approved. Its build position is still after AI.

A tenant may run one, two, or all three modules, through more than one legal entity, brand, branch, or location. The platform must be able to keep those operations apart and to consolidate what the organisation is allowed to consolidate.

Food & Beverage is accepted. Reporting and operational assurance are accepted. AI management intelligence is accepted. Hospitality is accepted. Construction Release 1 (BOMI-IMPL-013, P10 C1–C3 only) was accepted on 4 December 2026; P10 C4–C12 remain deferred. BOMI-IMPL-003, BOMI-IMPL-006, BOMI-IMPL-004, BOMI-IMPL-005, BOMI-IMPL-007, BOMI-IMPL-008, BOMI-IMPL-009, BOMI-IMPL-010, BOMI-IMPL-011, BOMI-IMPL-012, and BOMI-IMPL-013 (Release 1, P10 C1–C3) are accepted as database and application-kernel foundations (`no domain HTTP routes or PWA operational screens are live yet`). Eight inherited residuals and bounded open platform residual R9 remain open. Deferred product capabilities, owner gates, and deployment gates (including `D Sams Oven & Table`) are tracked in `docs/implementation/deferred-scope-register.md`; Platform Operationalisation governance and the proposed next scope gate (`docs/implementation/BOMI-IMPL-014-SCOPE.md`) await owner decision.
