/**
 * @jest-environment jsdom
 */
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NotificationOptOutForm } from "./NotificationOptOutForm";

const SLUG = "acceptance-store";
const TOKEN = "valid-opt-out-token";

function mountForm() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(NotificationOptOutForm, {
        slug: SLUG,
        token: TOKEN,
        storefrontName: "Acceptance Atelier",
      }),
    );
  });
  return { container, root };
}

async function clickConfirm() {
  const button = document.querySelector<HTMLButtonElement>("[data-testid='opt-out-confirm']");
  expect(button).toBeTruthy();
  await act(async () => {
    button!.click();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("NotificationOptOutForm", () => {
  let root: Root | undefined;
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    document.body.innerHTML = "";
    root = undefined;
  });

  it("posts to the storefront opt-out BFF when the customer confirms", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ result: "opted_out", channel: "email" }),
    });
    ({ root } = mountForm());
    await clickConfirm();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/store/${encodeURIComponent(SLUG)}/notifications/opt-out`);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "content-type": "application/json",
      "x-bomi-request": "1",
    });
    expect(JSON.parse(String(init.body))).toEqual({ token: TOKEN });
    expect(document.querySelector("[data-testid='opt-out-result']")?.textContent).toContain(
      "opted out of order-status notifications",
    );
    expect(document.querySelector("[data-testid='opt-out-confirm']")).toBeNull();
  });

  it("renders distinct safe result copy for used, expired and invalid tokens", async () => {
    const cases = [
      { result: "used", snippet: "already been used" },
      { result: "expired", snippet: "expired" },
      { result: "invalid", snippet: "not valid" },
    ] as const;

    for (const entry of cases) {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: entry.result, channel: "email" }),
      });
      ({ root } = mountForm());
      await clickConfirm();
      expect(document.querySelector("[data-testid='opt-out-result']")?.textContent).toContain(
        entry.snippet,
      );
      act(() => {
        root?.unmount();
      });
      document.body.innerHTML = "";
    }
  });

  it("shows a safe error when the BFF rejects the request", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ code: "storefront_not_configured", message: "not connected" }),
    });
    ({ root } = mountForm());
    await clickConfirm();
    expect(document.querySelector("[data-testid='opt-out-error']")?.textContent).toContain(
      "not connected yet",
    );
    expect(document.querySelector("[data-testid='opt-out-result']")).toBeNull();
  });
});