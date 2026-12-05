# Industry module register

| Module          | Blueprint | Blueprint status          | Package       | Design                               | Implementation                                                                                                                                                                                                                                                                                                                                                  |
| --------------- | --------- | ------------------------- | ------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Food & Beverage | P11       | Approved                  | BOMI-IMPL-009 | In scope for the shared platform now | Accepted 30 November 2026. D Sams Oven & Table is the first deployment, not this module                                                                                                                                                                                                                                                                         |
| Hospitality     | P09       | Approved                  | BOMI-IMPL-012 | In scope for the shared platform now | Accepted 2 December 2026. D Sams is not this module                                                                                                                                                                                                                                                                                                             |
| Construction    | P10       | Approved 29 November 2026 | BOMI-IMPL-013 | In scope for the shared platform now | Accepted 4 December 2026 (Release 1, P10 C1–C3 only). P10 C4–C12 remain deferred. Eight inherited residuals and bounded R9 remain open. The Hospitality release condition is met. It depends on the shared core, not on Hospitality screens. P10 closed the blueprint gate and did not move this build forward |

DEC-024, 30 November 2026, separates those two columns. Architecture and integration boundaries for all three are part of the Universal Core work. Engineering, testing, and release stay sequential. Designing a module is not permission to implement it early.

All three use one identity, tenant hierarchy, permission, finance, evidence, and reporting core. A tenant is not one business, one legal entity, one industry, or one location.

A hotel with a restaurant and a bakery uses Hospitality for accommodation and Food & Beverage for the food operations. Shared workforce, finance, procurement authority, reporting, and permissions stay in the core.

A construction company that also operates accommodation uses Construction for projects and sites and Hospitality for the rooms. The same core supports both.

A group may run all three through different legal entities, brands, branches, or locations, with separation where required and consolidation where authorised.

P19 was written while P10 was still pending. That sentence is superseded. Empty module trees are not added before the package that builds them.

All deferred capabilities beyond the accepted database cores — including `P10 C4–C12`, Food & Beverage (`P11`) and Hospitality (`P09`) operational/HTTP/PWA features, AI (`P12`) runtime intelligence, and the non-package `D Sams Oven & Table` deployment gate — are tracked separately in `docs/implementation/deferred-scope-register.md`.
