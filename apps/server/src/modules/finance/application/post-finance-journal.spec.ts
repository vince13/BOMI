import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { postFinanceJournal, recordFinanceInvoice } from "./post-finance-journal";

const scopeId = "c2222222-2222-4222-8222-222222222222";

describe("finance journals", () => {
  it("posts a balanced journal from the session tenant and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ journal_id: "f1111111-1111-4111-8111-111111111111" }] };
      },
    } as SessionQueryClient;
    await expect(
      postFinanceJournal(client, {
        scopeType: "business",
        scopeId,
        currencyCode: "NGN",
        lines: [
          {
            accountId: "f2222222-2222-4222-8222-222222222222",
            debit: "100.0000",
            credit: "0.0000",
          },
          {
            accountId: "f3333333-3333-4333-8333-333333333333",
            debit: "0.0000",
            credit: "100.0000",
          },
        ],
      }),
    ).resolves.toEqual({ ok: true, journalId: "f1111111-1111-4111-8111-111111111111" });
    expect(sql).toContain("bomi.record_posted_journal");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("owner_user_account_id");
  });

  it("records an invoice without creating a payment or naming an actor", async () => {
    let sql = "";
    const client: SessionQueryClient = {
      query: (async (text: string) => {
        sql = text;
        return { rows: [{ id: "f4444444-4444-4444-8444-444444444444" }] };
      }) as SessionQueryClient["query"],
    };
    await expect(
      recordFinanceInvoice(client, {
        amount: "80.0000",
        currencyCode: "NGN",
        description: "Kitchen supplies",
        scopeType: "business",
        scopeId,
      }),
    ).resolves.toEqual({ ok: true, id: "f4444444-4444-4444-8444-444444444444" });
    expect(sql).toContain("INSERT INTO finance_invoices");
    expect(sql).toContain("bomi.current_tenant_id()");
    expect(sql).not.toContain("finance_payments");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("owner_user_account_id");
  });

  it("fails closed when the journal does not balance", async () => {
    const unbalanced = Object.assign(new Error("a journal must balance"), { code: "23514" });
    const client: SessionQueryClient = {
      query: async () => {
        throw unbalanced;
      },
    };
    await expect(
      postFinanceJournal(client, {
        scopeType: "business",
        scopeId,
        currencyCode: "NGN",
        lines: [],
      }),
    ).resolves.toEqual({ ok: false, reason: "finance_journal_unbalanced" });
  });

  it("fails closed when the database rejects the journal", async () => {
    const denied = Object.assign(new Error("finance access is not granted"), { code: "42501" });
    const client: SessionQueryClient = {
      query: async () => {
        throw denied;
      },
    };
    await expect(
      postFinanceJournal(client, {
        scopeType: "business",
        scopeId,
        currencyCode: "NGN",
        lines: [],
      }),
    ).resolves.toEqual({ ok: false, reason: "finance_access_not_granted" });
  });
});
