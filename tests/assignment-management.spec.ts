import { hasAssignmentTarget } from "../apps/server/src/modules/workforce/application/assignment-targets";
import { assignmentReplaceSchema } from "../packages/validation/src/core-api";

const scopeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const nodeId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("assignment management", () => {
  it("requires at least one target", () => {
    expect(hasAssignmentTarget({})).toBe(false);
    expect(hasAssignmentTarget({ departmentId: nodeId })).toBe(true);
    expect(hasAssignmentTarget({ teamId: nodeId })).toBe(true);
    expect(hasAssignmentTarget({ positionId: nodeId })).toBe(true);
  });

  it("accepts a replacement with a new scope and target", () => {
    const parsed = assignmentReplaceSchema.parse({
      scopeType: "business",
      scopeId,
      departmentId: nodeId,
      positionId: nodeId,
    });
    expect(parsed.scopeType).toBe("business");
  });

  it("rejects a replacement with no target or missing scope", () => {
    expect(() => assignmentReplaceSchema.parse({ scopeType: "business", scopeId })).toThrow();
    expect(() =>
      assignmentReplaceSchema.parse({ scopeType: "business", positionId: nodeId }),
    ).toThrow();
  });
});
