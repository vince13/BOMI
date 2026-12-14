"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function CategoryCreateForm({
  businessId,
  categories,
}: {
  businessId: string;
  categories: ReadonlyArray<{ id: string; name: string; slug: string; status: string }>;
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!name.trim()) return;
    setBusy(true);
    try {
      const response = await fetch("/api/bomi/commerce/categories", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          slug: slugify(name),
          name: name.trim(),
          position: categories.length,
          status: "active",
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The category could not be added.");
      toast.success("Category added.");
      setName("");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "The category could not be added.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Categories</p>
      <h2 className="bs-display mt-1 text-2xl">Give the menu shape.</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {categories.map((category) => (
          <span
            key={category.id}
            className="rounded-full border border-[var(--bs-line)] bg-[#fbf7f0] px-3 py-1 text-xs"
          >
            {category.name}
          </span>
        ))}
        {categories.length === 0 ? (
          <span className="text-xs text-[var(--bs-muted)]">No categories yet.</span>
        ) : null}
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="category-name" className="sr-only">
          Category name
        </label>
        <input
          id="category-name"
          className="bs-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Mains, grill, drinks…"
        />
        <button type="submit" className="bs-btn bs-btn-light shrink-0" disabled={busy}>
          {busy ? "Adding…" : "Add category"}
        </button>
      </div>
      {error ? <p className="mt-2 text-xs text-[#8c2424]">{error}</p> : null}
    </form>
  );
}
