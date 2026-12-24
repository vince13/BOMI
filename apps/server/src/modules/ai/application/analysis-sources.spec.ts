import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  AI_ANALYSIS_SOURCE_QUERIES,
  listAiSourceRecords,
  listAvailableAiSourceTypes,
} from "./analysis-sources";
import { AI_ANALYSIS_SOURCE_TYPES } from "@bomi/validation";

interface FakeOptions {
  allowed?: ReadonlySet<string>;
  rows?: Record<string, unknown>[];
}

function fakeClient(options: FakeOptions = {}) {
  const calls: Array<{ sql: string; params: readonly unknown[] }> = [];
  const allowed = options.allowed ?? new Set<string>();
  const client: SessionQueryClient = {
    query: async <Row extends Record<string, unknown>>(
      sql: string,
      params: readonly unknown[] = [],
    ) => {
      calls.push({ sql, params });
      if (sql.includes("AS allowed")) {
        const code = String(params[0] ?? "");
        return { rows: [{ allowed: allowed.has(code) }] as unknown as Row[] };
      }
      return { rows: (options.rows ?? []) as Row[] };
    },
  };
  return { client, calls };
}

const SCOPE = {
  scopeType: "business" as const,
  scopeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab",
};

describe("AI analysis source options", () => {
  it("has an allowlisted query for every catalogued source type", () => {
    for (const entry of AI_ANALYSIS_SOURCE_TYPES) {
      const config = AI_ANALYSIS_SOURCE_QUERIES[entry.id];
      expect(config).toBeDefined();
      expect(config?.table).not.toContain(" ");
      expect(config?.searchColumns.length).toBeGreaterThan(0);
      expect(config?.permissionCode.endsWith(".read")).toBe(true);
    }
  });

  it("lists only source types whose underlying read permission is held at this scope", async () => {
    const { client, calls } = fakeClient({
      allowed: new Set(["finance.read", "reporting.read", "audit.read"]),
    });
    const types = await listAvailableAiSourceTypes(client, SCOPE);
    const keys = types.map((entry) => entry.id).sort();
    expect(keys).toEqual(
      [
        "audit:audit_event",
        "finance:finance_budget",
        "finance:finance_commitment",
        "finance:finance_invoice",
        "finance:finance_journal",
        "finance:finance_payment",
        "reporting:operational_exception",
      ].sort(),
    );
    const auditCheck = calls.find(
      (call) =>
        call.sql.includes("AS allowed") &&
        call.params[0] === "audit.read" &&
        call.params[1] === "tenant" &&
        call.params[2] === null,
    );
    expect(auditCheck).toBeDefined();
    const financeCheck = calls.find(
      (call) =>
        call.sql.includes("AS allowed") &&
        call.params[0] === "finance.read" &&
        call.params[1] === SCOPE.scopeType &&
        call.params[2] === SCOPE.scopeId,
    );
    expect(financeCheck).toBeDefined();
  });

  it("deduplicates permission checks per grant table and code", async () => {
    const { client, calls } = fakeClient({ allowed: new Set(["finance.read"]) });
    await listAvailableAiSourceTypes(client, SCOPE);
    const financeChecks = calls.filter(
      (call) => call.sql.includes("AS allowed") && call.params[0] === "finance.read",
    );
    expect(financeChecks).toHaveLength(1);
  });

  it("rejects unknown source types without querying a table", async () => {
    const { client, calls } = fakeClient();
    await expect(
      listAiSourceRecords(client, {
        ...SCOPE,
        sourceModule: "finance",
        sourceKind: "not_a_table",
        limit: 25,
      }),
    ).resolves.toEqual({ ok: false, reason: "unknown_source_type" });
    expect(calls).toHaveLength(0);
  });

  it("refuses a source type when the underlying module read permission is missing", async () => {
    const { client, calls } = fakeClient({ allowed: new Set() });
    await expect(
      listAiSourceRecords(client, {
        ...SCOPE,
        sourceModule: "finance",
        sourceKind: "finance_invoice",
        limit: 25,
      }),
    ).resolves.toEqual({ ok: false, reason: "permission_denied" });
    expect(calls.filter((call) => !call.sql.includes("AS allowed"))).toHaveLength(0);
  });

  it("queries the allowlisted table within the analysis scope and returns readable options", async () => {
    const { client, calls } = fakeClient({
      allowed: new Set(["finance.read"]),
      rows: [
        {
          id: "f1111111-1111-4111-8111-111111111111",
          description: "Cement supplier invoice",
          amount: "125000.0000",
          currency_code: "NGN",
          created_at: "2026-12-01T10:00:00Z",
        },
      ],
    });
    const result = await listAiSourceRecords(client, {
      ...SCOPE,
      sourceModule: "finance",
      sourceKind: "finance_invoice",
      q: "Cement",
      limit: 10,
    });
    expect(result).toEqual({
      ok: true,
      records: [
        {
          id: "f1111111-1111-4111-8111-111111111111",
          label: "Cement supplier invoice",
          detail: "NGN 125,000.00 · 01 Dec 2026",
        },
      ],
    });
    const tableQuery = calls.find((call) => !call.sql.includes("AS allowed"));
    expect(tableQuery?.sql).toContain("FROM finance_invoices");
    expect(tableQuery?.sql).not.toContain("construction_");
    expect(tableQuery?.sql).toContain("tenant_id = bomi.current_tenant_id()");
    expect(tableQuery?.sql).toContain("scope_type = $1");
    expect(tableQuery?.sql).toContain("scope_id = $2::uuid");
    expect(tableQuery?.sql).toContain("ILIKE $3 ESCAPE");
    expect(tableQuery?.params).toEqual([SCOPE.scopeType, SCOPE.scopeId, "%Cement%", 10]);
  });

  it("escapes wildcard characters in the search text", async () => {
    const { client, calls } = fakeClient({
      allowed: new Set(["finance.read"]),
      rows: [],
    });
    await listAiSourceRecords(client, {
      ...SCOPE,
      sourceModule: "finance",
      sourceKind: "finance_invoice",
      q: "50%_off\\",
      limit: 5,
    });
    const tableQuery = calls.find((call) => !call.sql.includes("AS allowed"));
    expect(tableQuery?.params[2]).toBe("%50\\%\\_off\\\\%");
  });

  it("applies tenant-level audit permission and lists tenant audit events without a node scope filter", async () => {
    const { client, calls } = fakeClient({
      allowed: new Set(["audit.read"]),
      rows: [
        {
          id: "a1111111-1111-4111-8111-111111111111",
          action: "workflow.task.approved",
          object_type: "workflow_task",
          occurred_at: "2026-12-02T09:30:00Z",
        },
      ],
    });
    const result = await listAiSourceRecords(client, {
      ...SCOPE,
      sourceModule: "audit",
      sourceKind: "audit_event",
      limit: 25,
    });
    expect(result).toEqual({
      ok: true,
      records: [
        {
          id: "a1111111-1111-4111-8111-111111111111",
          label: "workflow.task.approved · workflow task",
          detail: "Occurred · 02 Dec 2026",
        },
      ],
    });
    const auditCheck = calls.find(
      (call) => call.sql.includes("AS allowed") && call.params[0] === "audit.read",
    );
    expect(auditCheck?.params).toEqual(["audit.read", "tenant", null]);
    const tableQuery = calls.find((call) => !call.sql.includes("AS allowed"));
    expect(tableQuery?.sql).toContain("FROM audit_events");
    expect(tableQuery?.sql).not.toContain("scope_type = $1");
    expect(tableQuery?.params).toEqual([25]);
  });
});
