"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { NodeChoice } from "../../../lib/organisation.server";
import { hostnameFromWebsiteUrl } from "../../../lib/storefront-onboarding-route";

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
  const [route, setRoute] = useState<"new_website" | "existing_website">("new_website");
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
  const [websiteUrl, setWebsiteUrl] = useState("");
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
    const hostname = route === "existing_website" ? hostnameFromWebsiteUrl(websiteUrl) : null;
    if (route === "existing_website" && !hostname) {
      setError("Enter the established customer website address.");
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
            websiteOnboardingRoute: route,
            ...(route === "new_website" ? { template: "editorial-warm" } : {}),
            ...(route === "existing_website" && hostname
              ? {
                  existingWebsiteUrl: `https://${hostname}`,
                  retainExistingWebsiteImagery: true,
                }
              : {}),
          },
          ...(hostname ? { domain: hostname } : {}),
        }),
      });
      const body = (await response.json()) as { id?: string; message?: string };
      if (!response.ok || !body.id) {
        setError(body.message ?? "The storefront could not be created.");
        return;
      }
      toast.success(
        route === "existing_website"
          ? "Existing website connected. Let's review what BOMI found."
          : "Storefront created. Let's make it yours.",
      );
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
        <p className="bs-kicker">Start commerce</p>
        <h2 className="bs-display mt-1 text-3xl">How should customers reach this business?</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
          Choose a new BOMI website, or connect a website the business already runs. The two
          journeys stay different after this choice.
        </p>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          className={`rounded-2xl border p-4 text-left ${
            route === "new_website"
              ? "border-[var(--bs-accent)] bg-[#f8e9df]"
              : "border-[var(--bs-line)] bg-white"
          }`}
          onClick={() => setRoute("new_website")}
        >
          <p className="text-sm font-semibold">Create a new website</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
            For a business that does not already have a customer website. BOMI provides the
            storefront, branding and publication steps.
          </p>
        </button>
        <button
          type="button"
          className={`rounded-2xl border p-4 text-left ${
            route === "existing_website"
              ? "border-[var(--bs-accent)] bg-[#f8e9df]"
              : "border-[var(--bs-line)] bg-white"
          }`}
          onClick={() => setRoute("existing_website")}
        >
          <p className="text-sm font-semibold">Connect an existing website</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
            For a business that already has a live website. BOMI reuses that identity and only
            asks for missing commerce information.
          </p>
        </button>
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
            {route === "existing_website" ? "Business name" : "Storefront name"}
          </label>
          <input
            id="new-store-name"
            className="bs-input"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (!slugTouched) setSlug(slugify(event.target.value));
            }}
            placeholder={route === "existing_website" ? "Name already used on the website" : "Aroma & Fire"}
            required
          />
        </div>
        <div>
          <label htmlFor="new-store-slug" className="bs-label">
            {route === "existing_website" ? "BOMI catalogue key" : "Web address"}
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
        {route === "existing_website" ? (
          <div className="sm:col-span-2">
            <label htmlFor="existing-store-url" className="bs-label">
              Existing website address
            </label>
            <input
              id="existing-store-url"
              className="bs-input"
              value={websiteUrl}
              onChange={(event) => setWebsiteUrl(event.target.value)}
              placeholder="yourbusiness.com"
              required
            />
          </div>
        ) : (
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
        )}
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
          {saving
            ? "Saving…"
            : route === "existing_website"
              ? "Connect website"
              : "Create storefront"}
        </button>
      </div>
    </form>
  );
}
