"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { WorkspacePolicy } from "../../../lib/storefront-workspace.server";
import type { DiscoveredWebsitePolicy } from "../../../lib/storefront-website-commerce";

export function PolicyForm({
  businessId,
  policies,
  discoveredPolicies = [],
}: {
  businessId: string;
  policies: readonly WorkspacePolicy[];
  discoveredPolicies?: readonly DiscoveredWebsitePolicy[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [policyType, setPolicyType] = useState("privacy");
  const [version, setVersion] = useState("1.0");
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [documentUrl, setDocumentUrl] = useState("");
  const [contentHash, setContentHash] = useState("");
  const [policyText, setPolicyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!documentUrl.trim() || documentUrl.trim().length < 8) {
      setError("Add the public policy document URL.");
      return;
    }
    let nextHash = contentHash.trim();
    if ((!nextHash || nextHash.length < 8) && policyText.trim().length >= 8) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(policyText.trim()));
      const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      nextHash = `sha256:${hex}`;
      setContentHash(nextHash);
    }
    if (!nextHash || nextHash.length < 8) {
      setError("Paste the approved policy wording so BOMI can create a content reference.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/bomi/commerce/policy-versions", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          policyType,
          version: version.trim(),
          effectiveAt: new Date(`${effectiveDate}T00:00:00+01:00`).toISOString(),
          status: "active",
          contentHash: nextHash,
          documentUrl: documentUrl.trim(),
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The policy could not be saved.");
      toast.success("Policy version activated.");
      setDocumentUrl("");
      setContentHash("");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "The policy could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Policies & consent</p>
      <h2 className="bs-display mt-1 text-2xl">The fine print, clearly versioned.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        Customers must accept an active privacy version before ordering. Marketing consent is
        separate and optional. Activate a policy only after the business has approved the wording
        and public document address. This form records checkout consent. Review drafts are saved
        from Storefront → Delivery and do not activate checkout consent. Publish from that page
        only after the owner approves the wording.
      </p>
      {discoveredPolicies.length > 0 ? (
        <div className="mt-4 grid gap-2">
          {discoveredPolicies.map((policy) => (
            <article key={policy.url} className="min-w-0 max-w-full rounded-xl border border-[var(--bs-line)] bg-[#fffdf9] p-3">
              <p className="break-words text-sm font-semibold">
                {policy.title.replace(/&amp;/g, "&")} · {policy.draft ? "website draft" : "website page"}
              </p>
              <p className="mt-1 break-all text-xs text-[var(--bs-muted)]">{policy.url}</p>
              <p className="mt-2 line-clamp-4 text-sm text-[var(--bs-muted)]">{policy.text}</p>
            </article>
          ))}
        </div>
      ) : null}
      {policies.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {policies.map((policy) => (
            <li
              key={policy.id}
              className="rounded-full border border-[var(--bs-line)] bg-[#fbf7f0] px-3 py-1 text-xs"
            >
              {policy.policyType} v{policy.version} · {policy.status}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs text-[#7a4a12]">
          No policy versions yet. Activate a privacy version before publishing so checkout can
          record consent evidence.
        </p>
      )}
      <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="policy-type" className="bs-label">
            Policy type
          </label>
          <select
            id="policy-type"
            className="bs-select"
            value={policyType}
            onChange={(event) => setPolicyType(event.target.value)}
          >
            <option value="privacy">Privacy</option>
            <option value="terms">Terms</option>
            <option value="marketing">Marketing</option>
            <option value="returns">Returns</option>
          </select>
        </div>
        <div>
          <label htmlFor="policy-version" className="bs-label">
            Version
          </label>
          <input
            id="policy-version"
            className="bs-input"
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="policy-date" className="bs-label">
            Effective date
          </label>
          <input
            id="policy-date"
            type="date"
            className="bs-input"
            value={effectiveDate}
            onChange={(event) => setEffectiveDate(event.target.value)}
            required
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="policy-text" className="bs-label">
            Approved policy wording
          </label>
          <textarea
            id="policy-text"
            className="bs-textarea"
            value={policyText}
            onChange={(event) => setPolicyText(event.target.value)}
            placeholder="Paste the approved policy text. BOMI will create a content reference from it."
          />
          <p className="mt-2 text-xs text-[var(--bs-muted)]">
            BOMI creates the content reference from this approved wording when you activate the
            policy. You do not need to calculate a hash.
          </p>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="policy-url" className="bs-label">
            Public document URL
          </label>
          <input
            id="policy-url"
            className="bs-input"
            value={documentUrl}
            onChange={(event) => setDocumentUrl(event.target.value)}
            placeholder="https://yourbusiness.com/privacy"
            required
          />
        </div>
        {error ? (
          <p
            role="alert"
            className="sm:col-span-2 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
          >
            {error}
          </p>
        ) : null}
        <div className="sm:col-span-2 flex justify-end">
          <button type="submit" className="bs-btn bs-btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Activate approved policy"}
          </button>
        </div>
      </form>
    </section>
  );
}
