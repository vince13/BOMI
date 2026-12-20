"use client";

import { useState, type ReactNode } from "react";

export function StorefrontPreviewFrame({ children }: { children: ReactNode }) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="bs-kicker">Customer preview</span>
          <span className="text-xs text-[var(--bs-muted)]">
            Draft and ready products can be reviewed here. Customers only see published items after
            the storefront is published.
          </span>
        </div>
        <div className="flex gap-1 rounded-full border border-[var(--bs-line)] bg-[#fffdf9] p-1">
          <button
            type="button"
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              device === "desktop" ? "bg-[var(--bomi-ink)] text-white" : "text-[var(--bs-muted)]"
            }`}
            onClick={() => setDevice("desktop")}
          >
            Desktop
          </button>
          <button
            type="button"
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              device === "mobile" ? "bg-[var(--bomi-ink)] text-white" : "text-[var(--bs-muted)]"
            }`}
            onClick={() => setDevice("mobile")}
          >
            Mobile
          </button>
        </div>
      </div>
      <div className="rounded-[1.5rem] border border-[var(--bs-line)] bg-[#e9e2d7] p-2 sm:p-4">
        <div className="mb-2 flex items-center gap-1.5 px-1" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-[#d78574]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#e4bd6c]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#8db893]" />
          <span className="ml-2 flex-1 truncate rounded-md bg-white/60 px-2 py-1 text-[0.62rem] text-[#7d766c]">
            Storefront preview
          </span>
        </div>
        <div
          className={`mx-auto overflow-hidden rounded-[1.1rem] border border-black/10 bg-white shadow-[0_20px_60px_rgba(14,26,36,0.14)] transition-[max-width] duration-300 ${
            device === "mobile" ? "max-w-[390px]" : "max-w-full"
          }`}
        >
          <div className="max-h-[860px] overflow-y-auto">{children}</div>
        </div>
      </div>
    </div>
  );
}
