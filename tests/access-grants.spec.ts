import {
  actorLabel,
  groupAccessGrants,
  permissionAllowedAtTenant,
  SYSTEM_ACCOUNT_ID,
} from "../apps/web/src/lib/access-grants";

const rows = [
  {
    id: "g1",
    actor_user_account_id: "u1",
    actor_label: "D Sams Administrator",
    actor_email: "admin@example.com",
    permission_code: "access.manage_grants",
    scope_label: "tenant: Tenant (whole organisation)",
    status: "active",
  },
  {
    id: "g2",
    actor_user_account_id: "u1",
    actor_label: "D Sams Administrator",
    actor_email: "admin@example.com",
    permission_code: "access.manage_grants",
    scope_label: "business: D Sams Oven & Table (business)",
    status: "revoked",
  },
  {
    id: "g3",
    actor_user_account_id: "u1",
    actor_label: "D Sams Administrator",
    actor_email: "admin@example.com",
    permission_code: "finance.read",
    scope_label: "tenant: Tenant (whole organisation)",
    status: "active",
  },
  {
    id: "g4",
    actor_user_account_id: "u2",
    actor_label: "Store keeper",
    actor_email: null,
    permission_code: "inventory.read",
    scope_label: "business: D Sams Oven & Table (business)",
    status: "active",
  },
];

describe("access grant grouping", () => {
  it("renders one group per user with all credentials", () => {
    const groups = groupAccessGrants(rows);
    expect(groups).toHaveLength(2);
    const admin = groups.find((group) => group.actorId === "u1");
    expect(admin?.rows).toHaveLength(3);
    expect(admin?.activeCount).toBe(2);
    expect(admin?.scopeCount).toBe(2);
    expect(admin?.email).toBe("admin@example.com");
  });

  it("sorts credentials inside a group", () => {
    const admin = groupAccessGrants(rows).find((group) => group.actorId === "u1");
    expect(admin?.rows.map((row) => row.id)).toEqual(["g2", "g1", "g3"]);
  });

  it("sorts groups by displayed name", () => {
    expect(groupAccessGrants(rows).map((group) => group.label)).toEqual([
      "D Sams Administrator",
      "Store keeper",
    ]);
  });

  it("never shows a raw account id as a label", () => {
    const labels = new Map([["u9", "Named user"]]);
    expect(actorLabel("u9", labels)).toBe("Named user");
    expect(actorLabel("missing-uuid", labels)).toBe("Former member");
    expect(actorLabel(SYSTEM_ACCOUNT_ID, labels)).toBe("System account");
    expect(actorLabel("", labels)).toBe("–");
  });

  it("knows which permissions can be granted tenant-wide", () => {
    expect(permissionAllowedAtTenant("access.manage_grants")).toBe(true);
    expect(permissionAllowedAtTenant("workflow.approve")).toBe(true);
    expect(permissionAllowedAtTenant("evidence.read")).toBe(true);
    expect(permissionAllowedAtTenant("audit.read")).toBe(true);
    expect(permissionAllowedAtTenant("finance.read")).toBe(false);
    expect(permissionAllowedAtTenant("inventory.count")).toBe(false);
  });

  it("uses a neutral label when the enriched row has none", () => {
    const groups = groupAccessGrants([
      {
        id: "g5",
        actor_user_account_id: SYSTEM_ACCOUNT_ID,
        permission_code: "access.manage_grants",
        scope_label: "tenant: Tenant (whole organisation)",
        status: "revoked",
      },
    ]);
    expect(groups[0].label).toBe("System account");
    expect(groups[0].email).toBeNull();
  });
});
