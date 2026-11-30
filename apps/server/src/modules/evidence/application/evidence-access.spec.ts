import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { annotateEvidence, openEvidenceOriginal, registerEvidenceOriginal } from "./evidence-access";

const request = {
  scopeType: "business" as const,
  scopeId: "c2222222-2222-4222-8222-222222222222",
  objectKey: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/originals/receipt.pdf",
  contentType: "application/pdf",
  byteSize: 1200,
  checksumSha256: "abc123",
};

describe("evidence access", () => {
  it("does not sign an upload when the database refuses the original", async () => {
    let signed = false;
    const denied = Object.assign(new Error("evidence capture is not granted"), { code: "42501" });
    const client: SessionQueryClient = {
      query: async () => {
        throw denied;
      },
    };
    await expect(
      registerEvidenceOriginal(client, "bomi-evidence-dev", request, async () => {
        signed = true;
        return "https://example.invalid/upload";
      }),
    ).resolves.toEqual({ ok: false, reason: "evidence_access_not_granted" });
    expect(signed).toBe(false);
  });

  it("registers the original from the session tenant and signs the stored key", async () => {
    let sql = "";
    const storedKey = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/originals/stored.pdf";
    const client: SessionQueryClient = {
      query: async <Row extends Record<string, unknown>>(text: string) => {
        if (text.includes("INSERT")) {
          sql = text;
        }
        if (text.startsWith("INSERT") || text.includes("INSERT INTO evidence_objects")) {
          return { rows: [] as Row[], rowCount: 1 };
        }
        return {
          rows: [
            {
              id: "evidence",
              tenant_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              object_key: storedKey,
              checksum_sha256: "abc123",
              byte_size: 1200,
              content_type: "application/pdf",
            } as unknown as Row,
          ],
        };
      },
    };
    let signedKey = "";
    const result = await registerEvidenceOriginal(client, "bomi-evidence-dev", request, async (parameters) => {
      signedKey = parameters.key;
      return "https://example.invalid/upload";
    });
    expect(result).toEqual({ ok: true, evidenceObjectId: "evidence", uploadUrl: "https://example.invalid/upload" });
    expect(signedKey).toBe(storedKey);
    expect(sql).toContain("INSERT INTO evidence_objects");
    expect(sql).toContain("bomi.current_tenant_id()");
    expect(sql).not.toContain("created_by");
    expect(sql).not.toContain("actor");
  });

  it("does not sign or return the original when the registrar cannot read it", async () => {
    let signed = false;
    const client: SessionQueryClient = {
      query: async () => ({ rows: [], rowCount: 1 }),
    };
    await expect(
      registerEvidenceOriginal(client, "bomi-evidence-dev", request, async () => {
        signed = true;
        return "https://example.invalid/upload";
      }),
    ).resolves.toEqual({ ok: true });
    expect(signed).toBe(false);
  });

  it("builds a download from the stored original and refuses a hidden row", async () => {
    const client: SessionQueryClient = {
      query: async () => ({ rows: [] }),
    };
    await expect(openEvidenceOriginal(client, "bomi-evidence-dev", "evidence")).resolves.toEqual({
      ok: false,
      reason: "evidence_access_not_granted",
    });
  });

  it("adds an annotation without sending an actor", async () => {
    let sql = "";
    const client: SessionQueryClient = {
      query: async (text: string) => {
        sql = text;
        return { rows: [] };
      },
    };
    await expect(annotateEvidence(client, { evidenceObjectId: "evidence", note: "Later count" })).resolves.toEqual({
      ok: true,
    });
    expect(sql).toContain("INSERT INTO evidence_annotations");
    expect(sql).toContain("bomi.current_tenant_id()");
    expect(sql).not.toContain("actor");
  });
});