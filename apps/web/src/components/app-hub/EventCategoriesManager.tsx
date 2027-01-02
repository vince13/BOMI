"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

export function EventCategoriesManager({
  installationId,
  categories,
  canManage,
}: {
  installationId: string;
  categories: Array<{
    id: string;
    code: string;
    label: string;
    position: number;
    status: string;
  }>;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>(
    Object.fromEntries(categories.map((category) => [category.id, category.label])),
  );

  async function createCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/bomi/moments/event-categories", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ installationId, code: code.trim(), label: label.trim(), position: 50 }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The category could not be created.");
        return;
      }
      toast.success("Event category created.");
      setCode("");
      setLabel("");
      router.refresh();
    } catch {
      setError("The category could not be created. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  async function updateCategory(categoryId: string, changes: Record<string, unknown>) {
    setError("");
    try {
      const response = await fetch(`/api/bomi/moments/event-categories/${categoryId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(changes),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The category could not be updated.");
        return;
      }
      toast.success("Event category updated.");
      router.refresh();
    } catch {
      setError("The category could not be updated. No changes were saved.");
    }
  }

  return (
    <div className="bs-card p-5">
      <p className="bs-kicker">Event categories</p>
      <h2 className="bs-display mt-1 text-2xl">Configurable categories</h2>
      <div className="mt-3 grid gap-2">
        {categories.map((category) => (
          <div
            key={category.id}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--bs-line)] bg-white/70 p-2 text-xs"
          >
            <span className="font-mono text-[var(--bs-muted)]">{category.code}</span>
            {canManage ? (
              <>
                <input
                  aria-label={`Label for ${category.code}`}
                  className="bs-input min-w-0 flex-1 py-1 text-xs"
                  value={labels[category.id] ?? category.label}
                  onChange={(event) =>
                    setLabels((current) => ({ ...current, [category.id]: event.target.value }))
                  }
                />
                <button
                  type="button"
                  className="bs-btn bs-btn-light px-3 py-1 text-xs"
                  onClick={() =>
                    void updateCategory(category.id, {
                      label: (labels[category.id] ?? category.label).trim(),
                    })
                  }
                >
                  Save
                </button>
                {category.status === "active" ? (
                  <button
                    type="button"
                    className="bs-btn bs-btn-light px-3 py-1 text-xs"
                    onClick={() => void updateCategory(category.id, { status: "archived" })}
                  >
                    Archive
                  </button>
                ) : (
                  <span className="text-[var(--bs-muted)]">archived</span>
                )}
              </>
            ) : (
              <span>{category.label}</span>
            )}
          </div>
        ))}
      </div>
      {canManage ? (
        <form onSubmit={createCategory} className="mt-4 grid gap-2 border-t border-[var(--bs-line)] pt-4">
          <div className="grid grid-cols-2 gap-2">
            <input
              aria-label="New category code"
              className="bs-input text-xs"
              placeholder="code e.g. gala-night"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
            <input
              aria-label="New category label"
              className="bs-input text-xs"
              placeholder="Label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </div>
          <button type="submit" className="bs-btn bs-btn-light text-xs" disabled={busy}>
            {busy ? "Adding…" : "Add category"}
          </button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
