# Industry module register

| Module | Blueprint | Blueprint status | Package | Design | Implementation |
| --- | --- | --- | --- | --- | --- |
| Food & Beverage | P11 | Approved | BOMI-IMPL-009 | In scope for the shared platform now | Not started. First module to be built. D Sams Oven & Table is the first deployment, not this module |
| Hospitality | P09 | Approved | BOMI-IMPL-012 | In scope for the shared platform now | Not started. Built after reporting and AI, per P20 Stage 7 and DEC-024 |
| Construction | P10 | Approved 29 November 2026 | BOMI-IMPL-013 | In scope for the shared platform now | Not started. Released after Hospitality. It depends on the shared core, not on Hospitality screens. P10 closed the blueprint gate and did not move this build forward |

DEC-024, 30 November 2026, separates those two columns. Architecture and integration boundaries for all three are part of the Universal Core work. Engineering, testing, and release stay sequential. Designing a module is not permission to implement it early.

All three use one identity, tenant hierarchy, permission, finance, evidence, and reporting core. A tenant is not one business, one legal entity, one industry, or one location.

A hotel with a restaurant and a bakery uses Hospitality for accommodation and Food & Beverage for the food operations. Shared workforce, finance, procurement authority, reporting, and permissions stay in the core.

A construction company that also operates accommodation uses Construction for projects and sites and Hospitality for the rooms. The same core supports both.

A group may run all three through different legal entities, brands, branches, or locations, with separation where required and consolidation where authorised.

P19 was written while P10 was still pending. That sentence is superseded. Empty module trees are not added before the package that builds them.
