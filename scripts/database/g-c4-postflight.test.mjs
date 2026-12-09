import assert from "node:assert/strict";
import { test } from "node:test";
import {
  G_C4_BUSINESS,
  G_C4_EXPECTED_PERMISSION_CODES,
  verifyEffectivePermissionsAtBusiness,
  verifySqlGrantCodes,
} from "./g-c4-postflight.mjs";

test("verifySqlGrantCodes requires all 12 with no extras", () => {
  const ok = verifySqlGrantCodes([...G_C4_EXPECTED_PERMISSION_CODES]);
  assert.equal(ok.ok, true);
  assert.equal(ok.foundCount, 12);
  assert.deepEqual(ok.missing, []);
});

test("verifySqlGrantCodes fails when procurement.read missing", () => {
  const partial = G_C4_EXPECTED_PERMISSION_CODES.filter((c) => c !== "procurement.read");
  const result = verifySqlGrantCodes(partial);
  assert.equal(result.ok, false);
  assert.deepEqual(result.missing, ["procurement.read"]);
});

test("verifyEffectivePermissionsAtBusiness filters scope at assurance business", () => {
  const rows = [
    { code: "finance.read", scope_type: "business", scope_id: G_C4_BUSINESS },
    { code: "finance.post", scope_type: "business", scope_id: G_C4_BUSINESS },
    { code: "evidence.read", scope_type: "business", scope_id: G_C4_BUSINESS },
    {
      code: "finance.manage_accounts",
      scope_type: "business",
      scope_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    },
  ];
  const result = verifyEffectivePermissionsAtBusiness(rows, G_C4_BUSINESS, [
    "finance.read",
    "finance.post",
    "finance.manage_accounts",
  ]);
  assert.equal(result.ok, false);
  assert.equal(result.foundCount, 2);
  assert.deepEqual(result.missing, ["finance.manage_accounts"]);
});

test("verifyEffectivePermissionsAtBusiness succeeds for full G-C4 set", () => {
  const rows = G_C4_EXPECTED_PERMISSION_CODES.map((code) => ({
    code,
    scope_type: "business",
    scope_id: G_C4_BUSINESS,
  }));
  const result = verifyEffectivePermissionsAtBusiness(rows, G_C4_BUSINESS);
  assert.equal(result.ok, true);
  assert.equal(result.foundCount, 12);
});