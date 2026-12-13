import { buildDirectoryRows } from "../apps/server/src/modules/organisation/application/directory-rows";

const authUsers = new Map([
  [
    "auth-1",
    {
      email: "admin@example.com",
      name: "Auth Name",
      emailConfirmedAt: "2026-01-01T00:00:00Z",
      invitedAt: null,
      lastSignInAt: "2026-01-02T00:00:00Z",
    },
  ],
  [
    "auth-2",
    {
      email: "keeper@example.com",
      name: null,
      emailConfirmedAt: null,
      invitedAt: "2026-01-01T00:00:00Z",
      lastSignInAt: null,
    },
  ],
]);

const rows = [
  { id: "ua-1", status: "active", supabase_user_id: "auth-1", legal_name: "D Sams Administrator" },
  { id: "ua-2", status: "active", supabase_user_id: "auth-2", legal_name: null },
  { id: "ua-3", status: "active", supabase_user_id: "missing", legal_name: "Store keeper" },
  { id: "ua-4", status: "active", supabase_user_id: null, legal_name: null },
];

describe("directory rows", () => {
  it("prefers the workforce legal name and keeps the email", () => {
    const row = buildDirectoryRows(rows, authUsers).find((r) => r.id === "ua-1");
    expect(row).toMatchObject({
      name: "D Sams Administrator",
      email: "admin@example.com",
      display_label: "D Sams Administrator",
    });
  });

  it("falls back to email when there is no name", () => {
    const row = buildDirectoryRows(rows, authUsers).find((r) => r.id === "ua-2");
    expect(row).toMatchObject({
      name: null,
      email: "keeper@example.com",
      display_label: "keeper@example.com",
    });
  });

  it("uses a neutral label and never the account id", () => {
    const list = buildDirectoryRows(rows, authUsers);
    const orphan = list.find((r) => r.id === "ua-4");
    expect(orphan?.display_label).toBe("Unlinked account");
    expect(orphan?.display_label).not.toContain(orphan?.id);
  });

  it("keeps a legal name when the auth user is missing", () => {
    const row = buildDirectoryRows(rows, authUsers).find((r) => r.id === "ua-3");
    expect(row).toMatchObject({ name: "Store keeper", email: null });
  });

  it("sorts by display label", () => {
    expect(buildDirectoryRows(rows, authUsers).map((r) => r.id)).toEqual([
      "ua-1",
      "ua-2",
      "ua-3",
      "ua-4",
    ]);
  });
});
