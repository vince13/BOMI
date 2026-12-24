jest.mock("../../organisation/application/require-permission", () => ({
  requirePermission: jest.fn(async () => undefined),
  requireAllPermissions: jest.fn(async () => undefined),
  requireAccessManageGrants: jest.fn(async () => undefined),
  requireWorkflowPermission: jest.fn(async () => undefined),
  permissionGranted: jest.fn(async () => false),
}));

import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { permissionGranted } from "../../organisation/application/require-permission";
import * as onboarding from "./onboarding";

// BOMI-IMPL-017 WP02 service tests. NO shared/live; no canonical write; no client injection; no-self; append-only; transaction; no activation.

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ACTOR = "11111111-1111-4111-8111-111111111111";
const OWNER = ACTOR;
const OTHER = "22222222-2222-4222-8222-222222222222";
const SESSION = "33333333-3333-4333-8333-333333333333";
const REVISION = "44444444-4444-4444-8444-444444444444";

type MockClient = SessionQueryClient & { query: jest.Mock };

function mockClient(
  impl?: (sql: string, params?: readonly unknown[]) => { rows: unknown[] },
): MockClient {
  const query = jest.fn(async (sql: string, params?: readonly unknown[]) => {
    if (impl) return impl(sql, params);
    if (sql.includes("bomi.current_user_account_id"))
      return { rows: [{ actor: ACTOR, tenant: TENANT }] };
    return { rows: [] };
  });
  return { query } as MockClient;
}

describe("WP02 onboarding service – actor/tenant derivation + no injection", () => {
  it("createOnboardingSession inserts only scope/organisation/draftContent; no client tenant/owner/status/revision", async () => {
    const c = mockClient((sql) => {
      if (sql.includes("bomi.current_user_account_id"))
        return { rows: [{ actor: ACTOR, tenant: TENANT }] };
      if (sql.startsWith("INSERT INTO onboarding_sessions")) return { rows: [{ id: SESSION }] };
      return { rows: [] };
    });
    await onboarding.createOnboardingSession(c, { scopeType: "tenant", draftContent: { a: 1 } });
    const insert = c.query.mock.calls.find((x) =>
      String(x[0]).startsWith("INSERT INTO onboarding_sessions"),
    )!;
    expect(String(insert[0])).not.toMatch(/tenant_id\s*,/);
    expect(String(insert[0])).not.toMatch(/owner_user_account_id/);
    expect(String(insert[0])).not.toMatch(/status/);
    expect(String(insert[0])).not.toMatch(/revision/);
    expect(String(insert[0])).toContain("scope_type");
    // no canonical INSERT
    expect(
      c.query.mock.calls.some((x) =>
        /INSERT INTO (legal_entities|businesses|locations|organisations|evidence|audit|permission)/i.test(
          String(x[0]),
        ),
      ),
    ).toBe(false);
  });

  it("requires a server actor", async () => {
    const c = mockClient((sql) =>
      sql.includes("bomi.current_user_account_id")
        ? { rows: [{ actor: null, tenant: TENANT }] }
        : { rows: [] },
    );
    await expect(
      onboarding.createOnboardingSession(c, { scopeType: "tenant" }),
    ).rejects.toBeInstanceOf(ApiException);
  });
});

describe("WP02 draft revision + optimistic concurrency", () => {
  it("updateOnboardingDraft revision=revision+1 + WHERE revision=expected; no owner/tenant/canonical change", async () => {
    const c = mockClient((sql) => {
      if (sql.includes("bomi.current_user_account_id"))
        return { rows: [{ actor: ACTOR, tenant: TENANT }] };
      if (sql.includes("FROM onboarding_sessions WHERE id"))
        return {
          rows: [
            {
              scope_type: "tenant",
              scope_id: null,
              status: "draft",
              revision: "1",
              owner_user_account_id: OWNER,
            },
          ],
        };
      if (sql.startsWith("UPDATE onboarding_sessions"))
        return { rows: [{ id: SESSION, revision: "2" }] };
      return { rows: [] };
    });
    await onboarding.updateOnboardingDraft(c, SESSION, {
      draftContent: { x: 1 },
      expectedRevision: 1,
    });
    const upd = c.query.mock.calls.find((x) =>
      String(x[0]).startsWith("UPDATE onboarding_sessions"),
    )!;
    expect(String(upd[0])).toContain("revision = revision + 1");
    expect(String(upd[0])).toContain("AND revision =");
    expect(String(upd[0])).not.toContain("owner_user_account_id");
    expect(String(upd[0])).not.toContain("tenant_id");
    expect(upd[1]).toEqual(expect.arrayContaining([SESSION, 1]));
  });

  it("stale revision -> 409 conflict", async () => {
    const c = mockClient((sql) => {
      if (sql.includes("bomi.current_user_account_id"))
        return { rows: [{ actor: ACTOR, tenant: TENANT }] };
      if (sql.includes("FROM onboarding_sessions WHERE id"))
        return {
          rows: [
            {
              scope_type: "tenant",
              scope_id: null,
              status: "draft",
              revision: "5",
              owner_user_account_id: OWNER,
            },
          ],
        };
      if (sql.startsWith("UPDATE onboarding_sessions")) return { rows: [] };
      return { rows: [] };
    });
    await expect(
      onboarding.updateOnboardingDraft(c, SESSION, { draftContent: {}, expectedRevision: 1 }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("submitted session not editable", async () => {
    const c = mockClient((sql) => {
      if (sql.includes("bomi.current_user_account_id"))
        return { rows: [{ actor: ACTOR, tenant: TENANT }] };
      if (sql.includes("FROM onboarding_sessions WHERE id"))
        return {
          rows: [
            {
              scope_type: "tenant",
              scope_id: null,
              status: "submitted",
              revision: "1",
              owner_user_account_id: OWNER,
            },
          ],
        };
      return { rows: [] };
    });
    await expect(
      onboarding.updateOnboardingDraft(c, SESSION, { draftContent: {}, expectedRevision: 1 }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("WP02 immutable submission + append-only source/reference", () => {
  it("submitOnboardingRevision uses bomi.onboarding_submit_revision + current tenant; no approval/activation", async () => {
    const c = mockClient((sql) => {
      if (sql.includes("bomi.current_user_account_id"))
        return { rows: [{ actor: ACTOR, tenant: TENANT }] };
      if (sql.includes("AS allowed")) return { rows: [{ allowed: true }] };
      if (sql.includes("workflow_permission_grants")) return { rows: [{ allowed: true }] };
      if (sql.includes("bomi.onboarding_submit_revision")) return { rows: [{ id: REVISION }] };
      if (sql.includes("FROM onboarding_sessions WHERE id"))
        return { rows: [{ id: SESSION, status: "submitted", scope_type: "tenant", scope_id: null, revision: "1", owner_user_account_id: OWNER }] };
      return { rows: [] };
    });
    const r = await onboarding.submitOnboardingRevision(c, SESSION, { expectedRevision: 1 });
    const call = c.query.mock.calls.find((x) =>
      String(x[0]).includes("bomi.onboarding_submit_revision"),
    )!;
    expect(String(call[0])).toContain("bomi.current_tenant_id()");
    expect(call[1]).toEqual([SESSION, 1]);
    expect(r.revisionId).toBe(REVISION);
    // no approval / activation / canonical
    expect(
      c.query.mock.calls.some((x) =>
        /status\s*=\s*'(approved|activated)'|module_activation|INSERT INTO (legal_entities|locations|organisations)/i.test(
          String(x[0]),
        ),
      ),
    ).toBe(false);
  });

  it("addOnboardingSource server-derives submitted_by; no client injection; append-only", async () => {
    const c = mockClient((sql) => {
      if (sql.includes("bomi.current_user_account_id"))
        return { rows: [{ actor: ACTOR, tenant: TENANT }] };
      if (sql.startsWith("INSERT INTO onboarding_sources")) return { rows: [{}] };
      return { rows: [] };
    });
    await onboarding.addOnboardingSource(c, SESSION, {
      sourceType: "owner_statement",
      sourceScope: "business",
      evidenceObjectId: null,
    });
    const ins = c.query.mock.calls.find((x) =>
      String(x[0]).startsWith("INSERT INTO onboarding_sources"),
    )!;
    expect(String(ins[0])).toContain("bomi.current_tenant_id()");
    expect(String(ins[0])).not.toMatch(/submitted_by\s*,/);
    expect(String(ins[0])).not.toMatch(/submitted_at\s*,/);
    expect(String(ins[0])).not.toMatch(/tenant_id\s*,\s*\$/);
    expect(String(ins[0])).toContain("bomi.current_tenant_id()");
  });

  it("addOnboardingReference references canonical only; no canonical create", async () => {
    const c = mockClient((sql) => {
      if (sql.includes("bomi.current_user_account_id"))
        return { rows: [{ actor: ACTOR, tenant: TENANT }] };
      if (sql.startsWith("INSERT INTO onboarding_references")) return { rows: [{}] };
      return { rows: [] };
    });
    await onboarding.addOnboardingReference(c, SESSION, {
      referenceType: "location",
      referenceId: REVISION,
      referenceState: "resolved",
    });
    expect(
      c.query.mock.calls.some((x) =>
        /INSERT INTO (locations|organisations|legal_entities|businesses)/i.test(String(x[0])),
      ),
    ).toBe(false);
  });
});

describe("WP02 owner review + no-self-approval + authority", () => {
  const base = (sql: string) => {
    if (sql.includes("bomi.current_user_account_id"))
      return { rows: [{ actor: ACTOR, tenant: TENANT }] };
    if (sql.includes("FROM onboarding_sessions WHERE id"))
      return {
        rows: [
          {
            scope_type: "tenant",
            scope_id: null,
            status: "submitted",
            revision: "1",
            owner_user_account_id: OWNER,
          },
        ],
      };
    return { rows: [] };
  };

  it("rejects no-self-approval when reviewer == submitted_by", async () => {
    const c = mockClient((sql) => {
      const b = base(sql);
      if (sql.includes("FROM onboarding_revisions WHERE id"))
        return { rows: [{ kind: "submitted", submitted_by: ACTOR }] };
      return b;
    });
    await expect(
      onboarding.submitOnboardingReview(c, SESSION, { revisionId: REVISION, decision: "approve" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("rejects no-self-approval when reviewer == session owner", async () => {
    const c = mockClient((sql) => {
      const b = base(sql);
      if (sql.includes("FROM onboarding_revisions WHERE id"))
        return { rows: [{ kind: "submitted", submitted_by: OTHER }] };
      return b;
    });
    await expect(
      onboarding.submitOnboardingReview(c, SESSION, { revisionId: REVISION, decision: "approve" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("only submitted revisions can be reviewed", async () => {
    const c = mockClient((sql) => {
      const b = base(sql);
      if (sql.includes("FROM onboarding_revisions WHERE id"))
        return { rows: [{ kind: "draft", submitted_by: OTHER }] };
      return b;
    });
    await expect(
      onboarding.submitOnboardingReview(c, SESSION, { revisionId: REVISION, decision: "approve" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("reject + request-clarification require reason", async () => {
    const c = mockClient(base);
    await expect(
      onboarding.submitOnboardingReview(c, SESSION, { revisionId: REVISION, decision: "reject" }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      onboarding.submitOnboardingReview(c, SESSION, {
        revisionId: REVISION,
        decision: "request-clarification",
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("onboarding session audit access", () => {
  const mockedPermissionGranted = permissionGranted as jest.MockedFunction<
    typeof permissionGranted
  >;

  function auditSessionClient(scopeType: "tenant" | "business"): MockClient {
    return mockClient((sql) => {
      if (sql.includes("FROM onboarding_sessions WHERE id")) {
        return {
          rows: [
            {
              scope_type: scopeType,
              scope_id: scopeType === "tenant" ? null : REVISION,
              status: "submitted",
              revision: "1",
              owner_user_account_id: OWNER,
            },
          ],
        };
      }
      if (sql.includes("FROM audit_events")) {
        return { rows: [{ id: "audit-1", action: "onboarding.submitted" }] };
      }
      return { rows: [] };
    });
  }

  afterEach(() => {
    mockedPermissionGranted.mockReset();
  });

  it("checks tenant audit.read in evidence_permission_grants", async () => {
    const requirements: unknown[] = [];
    mockedPermissionGranted.mockImplementation(async (_client, requirement) => {
      requirements.push(requirement);
      return (
        requirement.table === "evidence_permission_grants" &&
        requirement.permissionCode === "audit.read" &&
        requirement.scopeType === "tenant" &&
        requirement.scopeId === null
      );
    });
    const rows = await onboarding.listOnboardingAudit(auditSessionClient("business"), SESSION);
    expect(rows).toEqual([{ id: "audit-1", action: "onboarding.submitted" }]);
    expect(requirements[0]).toMatchObject({
      table: "evidence_permission_grants",
      permissionCode: "audit.read",
      scopeType: "tenant",
      scopeId: null,
    });
  });

  it("allows tenant workflow.approve on a child-scoped session", async () => {
    mockedPermissionGranted.mockImplementation(
      async (_client, requirement) =>
        requirement.permissionCode === "workflow.approve" &&
        requirement.scopeType === "tenant" &&
        requirement.scopeId === null,
    );
    const rows = await onboarding.listOnboardingAudit(auditSessionClient("business"), SESSION);
    expect(rows).toEqual([{ id: "audit-1", action: "onboarding.submitted" }]);
  });

  it("denies when no tenant audit.read or workflow grant exists", async () => {
    mockedPermissionGranted.mockResolvedValue(false);
    await expect(
      onboarding.listOnboardingAudit(auditSessionClient("business"), SESSION),
    ).rejects.toMatchObject({ status: 403 });
  });
});
