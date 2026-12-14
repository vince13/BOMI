"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { NodeChoice } from "../../../lib/organisation.server";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function CreateStorefrontForm({ nodes }: { nodes: readonly NodeChoice[] }) {
  const router = useRouter();
  const toast = useToast();
  const businesses = useMemo(() => nodes.filter((node) => node.scopeType === "business"), [nodes]);
  const [businessId, setBusinessId] = useState(businesses[0]?.id ?? "");
  const branches = useMemo(
    () => nodes.filter((node) => node.scopeType === "branch" || node.scopeType === "location"),
    [nodes],
  );
  const [branchId, setBranchId] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [tagline, setTagline] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const finalSlug = slugify(slug || name);
    if (!businessId || !name.trim() || finalSlug.length < 2) {
      setError("Choose a business and give your storefront a name.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/bomi/commerce/storefronts", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          ...(branchId ? { branchId } : {}),
          name: name.trim(),
          slug: finalSlug,
          defaultCurrency: "NGN",
          timeZone: "Africa/Lagos",
          publicConfig: {
            tagline: tagline.trim(),
            contactEmail: contactEmail.trim(),
            template: "editorial-warm",
          },
          ...(finalSlug ? { domain: undefined } : {}),
        }),
      });
      const body = (await response.json()) as { id?: string; message?: string };
      if (!response.ok || !body.id) {
        setError(body.message ?? "The storefront could not be created.");
        return;
      }
      toast.success("Storefront created. Let's make it yours.");
      router.push(`/storefront/${body.id}`);
    } catch {
      setError("The storefront could not be created. No changes were saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="bs-card-raised p-5 sm:p-7">
      <div>
        <p className="bs-kicker">New storefront</p>
        <h2 className="bs-display mt-1 text-3xl">Give it a home.</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
          Start with the basics. Product, delivery and design details come next in a guided setup.
        </p>
      </div>
      {businesses.length === 0 ? (
        <p className="mt-5 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          No business is available to your account. Ask an administrator for access to a business.
        </p>
      ) : null}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="new-store-business" className="bs-label">
            Business
          </label>
          <select
            id="new-store-business"
            className="bs-select"
            value={businessId}
            onChange={(event) => setBusinessId(event.target.value)}
          >
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="new-store-branch" className="bs-label">
            Branch / location <span className="normal-case tracking-normal">(optional)</span>
          </label>
          <select
            id="new-store-branch"
            className="bs-select"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
          >
            <option value="">Whole business</option>
            {branches.map((branch) => (
              <option key={`${branch.scopeType}-${branch.id}`} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="new-store-name" className="bs-label">
            Storefront name
          </label>
          <input
            id="new-store-name"
            className="bs-input"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (!slugTouched) setSlug(slugify(event.target.value));
            }}
            placeholder="Aroma & Fire"
            required
          />
        </div>
        <div>
          <label htmlFor="new-store-slug" className="bs-label">
            Web address
          </label>
          <div className="flex items-center rounded-[0.7rem] border border-[#d8cfc2] bg-[#fbf7f0] px-3">
            <span className="text-xs text-[var(--bs-muted)]">/store/</span>
            <input
              id="new-store-slug"
              className="w-full border-0 bg-transparent py-2.5 text-sm outline-none"
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(slugify(event.target.value));
              }}
              placeholder="aroma-and-fire"
            />
          </div>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="new-store-tagline" className="bs-label">
            Tagline <span className="normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id="new-store-tagline"
            className="bs-input"
            value={tagline}
            onChange={(event) => setTagline(event.target.value)}
            placeholder="A neighbourhood kitchen, cooked over flame."
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="new-store-email" className="bs-label">
            Contact email <span className="normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id="new-store-email"
            type="email"
            className="bs-input"
            value={contactEmail}
            onChange={(event) => setContactEmail(event.target.value)}
            placeholder="hello@yourbusiness.com"
          />
        </div>
      </div>
      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--bs-muted)]">
          Saved as a draft. Nothing is visible to customers until you publish.
        </p>
        <button
          type="submit"
          className="bs-btn bs-btn-accent px-5"
          disabled={saving || businesses.length === 0}
        >
          {saving ? "Creating…" : "Create storefront"}
        </button>
      </div>
    </form>
  );
}
