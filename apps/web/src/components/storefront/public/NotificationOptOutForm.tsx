"use client";

import { useState } from "react";

type OptOutResult = "opted_out" | "used" | "expired" | "invalid";

const RESULT_MESSAGE: Record<OptOutResult, string> = {
  opted_out:
    "You have opted out of order-status notifications for this storefront on this channel. Marketing consent has not been changed.",
  used: "This opt-out link has already been used.",
  expired: "This opt-out link has expired.",
  invalid: "This opt-out link is not valid.",
};

export function NotificationOptOutForm({
  slug,
  token,
  storefrontName,
}: {
  slug: string;
  token: string;
  storefrontName: string;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OptOutResult | null>(null);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/store/${encodeURIComponent(slug)}/notifications/opt-out`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({ token }),
          signal: AbortSignal.timeout(45_000),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { result?: string; code?: string; message?: string }
        | null;
      if (!response.ok) {
        setError(
          payload?.code === "rate_limited"
            ? "Too many requests. Try again later."
            : payload?.code === "storefront_not_configured"
              ? "This storefront is not connected yet."
              : "The opt-out request could not be completed. Try again later.",
        );
        return;
      }
      const next = payload?.result;
      setResult(
        next === "opted_out" || next === "used" || next === "expired" || next === "invalid"
          ? next
          : "invalid",
      );
    } catch {
      setError("The opt-out request could not be completed. Try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f3ec] px-4 py-12 text-[#18201d]">
      <section className="w-full max-w-lg rounded-[1.5rem] border border-[#e4ddd2] bg-[#fffdf9] p-6 shadow-sm sm:p-8">
        <p className="text-[0.67rem] font-semibold uppercase tracking-[0.18em] text-[#6c675f]">
          {storefrontName}
        </p>
        <h1 className="sf-display mt-2 text-3xl sm:text-4xl">Order-status notifications</h1>
        {result ? (
          <div data-testid="opt-out-result" role="status" className="mt-5 grid gap-3">
            <p className="rounded-xl border border-[#d8cfc2] bg-[#f7f3ec] p-4 text-sm leading-relaxed">
              {RESULT_MESSAGE[result]}
            </p>
            {result !== "opted_out" ? (
              <p className="text-xs leading-relaxed text-[#6c675f]">
                If you still receive order-status messages you do not want, contact the store.
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <p className="mt-4 text-sm leading-relaxed text-[#6c675f]">
              Confirm below to stop transactional order-status messages for this storefront on this
              channel. This does not change marketing consent. This page makes no change until you
              confirm.
            </p>
            {error ? (
              <p
                role="alert"
                data-testid="opt-out-error"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"
              >
                {error}
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                data-testid="opt-out-confirm"
                className="sf-btn sf-btn-primary"
                onClick={() => void submit()}
                disabled={busy}
              >
                {busy ? "Confirming…" : "Confirm opt out"}
              </button>
              <a href={`/store/${encodeURIComponent(slug)}`} className="sf-btn sf-btn-light">
                Back to storefront
              </a>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
