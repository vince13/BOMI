import {
  annotateEscalationRecipientOptions,
  userHasWorkflowAtScope,
} from "../../apps/web/src/lib/workflow-assignee-options";

const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "22222222-2222-4222-8222-222222222222";

const grants = [
  {
    actor_user_account_id: userA,
    code: "workflow.read",
    scope_type: "business",
    scope_id: business,
  },
  {
    actor_user_account_id: userA,
    code: "workflow.approve",
    scope_type: "business",
    scope_id: business,
  },
];

describe("workflow assignee options", () => {
  it("marks users without any workflow grant as disabled", () => {
    const options = annotateEscalationRecipientOptions(
      [
        { id: userA, label: "Approver" },
        { id: userB, label: "No grants" },
      ],
      grants,
    );
    expect(options.find((o) => o.id === userB)?.disabled).toBe(true);
    expect(options.find((o) => o.id === userA)?.disabled).toBeFalsy();
  });

  it("marks users without grant at task scope as disabled when scope is known", () => {
    const options = annotateEscalationRecipientOptions(
      [{ id: userA, label: "Approver" }],
      grants,
      { scopeType: "branch", scopeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
    );
    expect(options[0]?.disabled).toBe(true);
    expect(userHasWorkflowAtScope(grants, userA, "business", business)).toBe(true);
  });
});