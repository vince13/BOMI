/**
 * @jest-environment jsdom
 */
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AnalysisForm } from "./AnalysisForm";

const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const MODEL = "a1111111-1111-4111-8111-111111111111";
const PROMPT = "a2222222-2222-4222-8222-222222222222";
const SOURCE = "f1111111-1111-4111-8111-111111111111";

const nodes = [{ id: BUSINESS, name: "D Sams Kitchen", scopeType: "business" as const }];

const modelsResult = {
  ok: true as const,
  data: [
    {
      id: MODEL,
      provider_label: "OpenAI",
      version_label: "gpt-4.1-mini",
      scope_type: "business",
      scope_id: BUSINESS,
      created_at: "2026-12-01T10:00:00Z",
    },
  ],
};

const promptsResult = {
  ok: true as const,
  data: [
    {
      id: PROMPT,
      model_version_id: MODEL,
      prompt_text: "Explain the finance variance with clear assumptions.",
      scope_type: "business",
      scope_id: BUSINESS,
      created_at: "2026-12-01T10:00:00Z",
    },
  ],
};

function mockResponse(body: unknown, ok = true, status = 200) {
  return Promise.resolve({
    ok,
    status,
    json: async () => body,
  });
}

function mountForm(onSuccess: jest.Mock) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(AnalysisForm, {
        allowedNodes: nodes,
        modelsResult,
        promptsResult,
        canRead: true,
        canManageModelLabels: true,
        onCancel: jest.fn(),
        onSuccess,
        onOpenModelForm: jest.fn(),
        onOpenPromptForm: jest.fn(),
      }),
    );
  });
  return { container, root };
}

async function flushAsync(ms = 0) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    for (let index = 0; index < 8; index += 1) await Promise.resolve();
  });
}

function setNativeValue(
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
) {
  const prototype = Object.getPrototypeOf(element);
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
  descriptor?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("AnalysisForm", () => {
  let root: Root | undefined;
  const fetchMock = jest.fn();
  let resolvePost: ((value: unknown) => void) | null = null;

  beforeEach(() => {
    fetchMock.mockReset();
    resolvePost = null;
    global.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Promise((resolve) => {
          resolvePost = resolve;
        });
      }
      if (url.startsWith("/api/bomi/ai/source-types")) {
        return mockResponse([
          {
            id: "finance:finance_invoice",
            sourceModule: "finance",
            sourceKind: "finance_invoice",
            moduleLabel: "Finance",
            typeLabel: "Invoice",
            recordLabel: "invoice",
            help: "A finance invoice recorded at this level.",
          },
        ]);
      }
      if (url.startsWith("/api/bomi/ai/source-records")) {
        return mockResponse([
          {
            id: SOURCE,
            label: "Cement supplier invoice",
            detail: "NGN 125000 · 01 Dec 2026",
          },
        ]);
      }
      return mockResponse({}, false, 404);
    });
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    document.body.innerHTML = "";
    root = undefined;
  });

  it("uses human-readable selectors, preserves entries on validation failure and blocks duplicate submits", async () => {
    const onSuccess = jest.fn();
    ({ root } = mountForm(onSuccess));
    await flushAsync(10);

    const text = document.body.textContent ?? "";
    expect(text).not.toContain("UUID");
    expect(
      document.querySelector("[data-testid='analysis-model-picker-selected']")?.textContent,
    ).toContain("OpenAI — gpt-4.1-mini");
    expect(
      document.querySelector("[data-testid='analysis-prompt-picker-selected']")?.textContent,
    ).toContain("Explain the finance variance");
    expect(document.querySelectorAll("input[placeholder*='UUID' i]")).toHaveLength(0);

    const assumptions = document.getElementById("analysis-assumptions") as HTMLTextAreaElement;
    const uncertainty = document.getElementById("analysis-uncertainty") as HTMLTextAreaElement;
    const interpretation = document.getElementById(
      "analysis-interpretation",
    ) as HTMLTextAreaElement;
    setNativeValue(assumptions, "The period is closed.");
    setNativeValue(interpretation, "Payments were higher because two invoices were paid early.");
    const submit = document.querySelector<HTMLButtonElement>(
      "[data-testid='form-record-analysis-submit']",
    );
    expect(submit).toBeTruthy();

    await act(async () => {
      submit!.click();
      await Promise.resolve();
    });
    await flushAsync(10);

    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/bomi/ai/analyses",
      expect.objectContaining({ method: "POST" }),
    );
    expect(document.getElementById("analysis-uncertainty-error")?.textContent).toContain(
      "could make this interpretation incomplete or wrong",
    );
    expect(document.getElementById("analysis-source-record-error")?.textContent).toContain(
      "Select the record this analysis relies on",
    );
    expect(assumptions.value).toBe("The period is closed.");
    expect(interpretation.value).toBe("Payments were higher because two invoices were paid early.");

    setNativeValue(uncertainty, "Two invoices are not yet matched to goods receipts.");
    const recordButton = document.querySelector<HTMLButtonElement>(
      "[data-testid='analysis-source-records'] button[role='option']",
    );
    expect(recordButton).toBeTruthy();
    await act(async () => {
      recordButton!.click();
      await Promise.resolve();
    });
    await flushAsync(10);
    expect(
      document.querySelector("[data-testid='analysis-source-selected']")?.textContent,
    ).toContain("Cement supplier invoice");

    await act(async () => {
      submit!.click();
      await Promise.resolve();
    });
    expect(submit!.disabled).toBe(true);
    await act(async () => {
      submit!.click();
      await Promise.resolve();
    });
    const postCalls = fetchMock.mock.calls.filter(
      (call) => (call[1] as RequestInit | undefined)?.method === "POST",
    );
    expect(postCalls).toHaveLength(1);
    expect(postCalls[0]?.[0]).toBe("/api/bomi/ai/analyses");
    expect(JSON.parse(String((postCalls[0]?.[1] as RequestInit).body))).toMatchObject({
      analysisKind: "explanation",
      modelVersionId: MODEL,
      promptVersionId: PROMPT,
      sourceModule: "finance",
      sourceKind: "finance_invoice",
      sourceId: SOURCE,
      scopeType: "business",
      scopeId: BUSINESS,
      assumptions: "The period is closed.",
      uncertainty: "Two invoices are not yet matched to goods receipts.",
      interpretation: "Payments were higher because two invoices were paid early.",
    });

    await act(async () => {
      resolvePost?.({ ok: true, status: 201, json: async () => ({ ok: true, id: "analysis-1" }) });
      await Promise.resolve();
    });
    await flushAsync();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess.mock.calls[0]?.[0]).toContain("D Sams Kitchen (Business)");
    expect(onSuccess.mock.calls[0]?.[0]).toContain("OpenAI — gpt-4.1-mini");
    expect(onSuccess.mock.calls[0]?.[0]).toContain("source record was not changed");
  });

  it("keeps entries and explains a server refusal without clearing the form", async () => {
    const onSuccess = jest.fn();
    ({ root } = mountForm(onSuccess));
    await flushAsync(10);
    const assumptions = document.getElementById("analysis-assumptions") as HTMLTextAreaElement;
    const uncertainty = document.getElementById("analysis-uncertainty") as HTMLTextAreaElement;
    const interpretation = document.getElementById(
      "analysis-interpretation",
    ) as HTMLTextAreaElement;
    setNativeValue(assumptions, "Assume the ledger is complete.");
    setNativeValue(uncertainty, "One invoice may be unmatched.");
    setNativeValue(interpretation, "Spend variance needs review.");
    await flushAsync(10);
    const recordButton = document.querySelector<HTMLButtonElement>(
      "[data-testid='analysis-source-records'] button[role='option']",
    );
    await act(async () => {
      recordButton!.click();
      await Promise.resolve();
    });
    await flushAsync(10);
    const submit = document.querySelector<HTMLButtonElement>(
      "[data-testid='form-record-analysis-submit']",
    );
    await act(async () => {
      submit!.click();
      await Promise.resolve();
    });
    await act(async () => {
      resolvePost?.({
        ok: false,
        status: 403,
        json: async () => ({ code: "permission_denied", message: "Not permitted" }),
      });
      await Promise.resolve();
    });
    await flushAsync();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(
      document.querySelector("[data-testid='form-record-analysis-error']")?.textContent,
    ).toContain("do not have permission");
    expect(assumptions.value).toBe("Assume the ledger is complete.");
    expect(interpretation.value).toBe("Spend variance needs review.");
  });
});
