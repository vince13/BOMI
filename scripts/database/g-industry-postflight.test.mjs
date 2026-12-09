import assert from "node:assert/strict";
import { test } from "node:test";
import {
  G_C4_BUSINESS,
  G_INDUSTRY_EXPECTED_PERMISSION_CODES,
  verifyEffectivePermissionsAtBusiness,
  verifySqlGrantCodes,
} from "./g-industry-postflight.mjs";

test("G-INDUSTRY requires 22 distinct industry codes", () => {
  assert.equal(G_INDUSTRY_EXPECTED_PERMISSION_CODES.length, 22);
  assert.equal(new Set(G_INDUSTRY_EXPECTED_PERMISSION_CODES).size, 22);
});

test("verifySqlGrantCodes for full industry set", () => {
  const ok = verifySqlGrantCodes(
    [...G_INDUSTRY_EXPECTED_PERMISSION_CODES],
    G_INDUSTRY_EXPECTED_PERMISSION_CODES,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.foundCount, 22);
});

test("verifyEffectivePermissionsAtBusiness for industry subset", () => {
  const rows = G_INDUSTRY_EXPECTED_PERMISSION_CODES.map((code) => ({
    code,
    scope_type: "business",
    scope_id: G_C4_BUSINESS,
  }));
  const result = verifyEffectivePermissionsAtBusiness(
    rows,
    G_C4_BUSINESS,
    G_INDUSTRY_EXPECTED_PERMISSION_CODES,
  );
  assert.equal(result.ok, true);
  assert.equal(result.foundCount, 22);
});