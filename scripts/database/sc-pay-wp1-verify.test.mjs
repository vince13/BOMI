import test from "node:test";
import assert from "node:assert/strict";
import { recordVerificationCheck } from "./sc-pay-wp1-verify.mjs";

test("recordVerificationCheck records failure without detail string", () => {
  const checks = {};
  const failures = [];
  recordVerificationCheck(checks, failures, "function_x_owner", false);
  assert.equal(checks.function_x_owner, false);
  assert.deepEqual(failures, ["function_x_owner"]);
});

test("recordVerificationCheck records failure with detail string", () => {
  const checks = {};
  const failures = [];
  recordVerificationCheck(checks, failures, "function_x_owner", false, "got=postgres");
  assert.deepEqual(failures, ["function_x_owner: got=postgres"]);
});

test("recordVerificationCheck passes successful ownership check", () => {
  const checks = {};
  const failures = [];
  recordVerificationCheck(checks, failures, "function_x_owner", true, "got=postgres");
  assert.equal(checks.function_x_owner, true);
  assert.deepEqual(failures, []);
});