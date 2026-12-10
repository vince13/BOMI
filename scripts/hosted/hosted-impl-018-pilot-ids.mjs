/** Disposable IMPL-018 hosted pilot tenant — NOT assurance (G-C4) or D Sams. */
import { G_C4_TENANT, G_C4_BUSINESS } from "../database/g-c4-postflight.mjs";
import { M0_IDS } from "../database/mvp-m0-ids.mjs";

export const PILOT = {
  tenantId: "a0190180-0000-4000-8000-000000000001",
  legalName: "IMPL-018 Pilot Activation Tenant (disposable)",
  submitterUserId: "a0190180-0000-4000-8000-000000000002",
  submitterSubject: "a0190180-0000-4000-8000-000000000003",
  operatorUserId: "a0190180-0000-4000-8000-000000000004",
  operatorSubject: "a0190180-0000-4000-8000-000000000005",
  staffUserId: "a0190180-0000-4000-8000-000000000006",
  staffSubject: "a0190180-0000-4000-8000-000000000007",
};

const FORBIDDEN = new Set([
  G_C4_TENANT,
  G_C4_BUSINESS,
  M0_IDS.tenantId,
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
]);

export function assertPilotIdsSafe() {
  for (const [k, v] of Object.entries(PILOT)) {
    if (typeof v === "string" && FORBIDDEN.has(v)) {
      throw new Error(`pilot id ${k} collides with assurance/forbidden uuid`);
    }
  }
}