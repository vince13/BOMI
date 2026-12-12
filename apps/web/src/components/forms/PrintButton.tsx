"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white"
    >
      Print / save PDF
    </button>
  );
}
