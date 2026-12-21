"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import {
  readWebsitePolicies,
  sha256ContentHash,
  WEBSITE_POLICY_KEYS,
  WEBSITE_POLICY_LABELS,
  type WebsitePolicyKey,
} from "../../../lib/storefront-site-content";
import { StatusPill } from "./SetupPrimitives";

async function latestPublicConfig(storefrontId: string, fallback: Record<string, unknown>) {
  const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
    headers: { "x-bomi-request": "1" },
  });
  if (!response.ok) return fallback;
  const body = (await response.json()) as { publicConfig?: Record<string, unknown> };
  return body.publicConfig && typeof body.publicConfig === "object" ? body.publicConfig : fallback;
}

export function WebsitePolicyPublishForm({
  storefrontId,
  businessId,
  publicConfig,
  websiteUrl,
}: {
  storefrontId: string;
  businessId: string;
  publicConfig: Record<string, unknown>;
  websiteUrl: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const saved = useMemo(() => readWebsitePolicies(publicConfig), [publicConfig]);
  const [policyKey, setPolicyKey] = useState<WebsitePolicyKey>("privacy");
  const selected = saved[policyKey];
  const [title, setTitle] = useState(selected?.title || WEBSITE_POLICY_LABELS.privacy.title);
  const [version, setVersion] = useState(selected?.version || "1.0");
  const [body, setBody] = useState(selected?.body || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  function choosePolicy(next: WebsitePolicyKey) {
    const current = saved[next];
    setPolicyKey(next);
    setTitle(current?.title || WEBSITE_POLICY_LABELS[next].title);
    setVersion(current?.version || "1.0");
    setBody(current?.body || "");
    setError("");
    setSavedMessage("");
  }

  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSavedMessage("");
    const nextTitle = title.trim();
    const nextBody = body.trim();
    const nextVersion = version.trim() || "1.0";
    if (nextBody.length < 80) {
      setError("Paste the approved policy wording before publishing. Draft notes cannot be published.");
      return;
    }
    if (!nextTitle) {
      setError("Give the published policy a title.");
      return;
    }
    setBusy(true);
    try {
      const currentConfig = await latestPublicConfig(storefrontId, publicConfig);
      const currentPolicies = readWebsitePolicies(currentConfig);
      const publishedAt = new Date().toISOString();
      const nextPolicies = {
        ...Object.fromEntries(
          Object.entries(currentPolicies).map(([key, policy]) => [key, policy]),
        ),
        [policyKey]: {
          title: nextTitle,
          body: nextBody,
          status: "published",
          version: nextVersion,
          publishedAt,
        },
      };
      const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          publicConfig: {
            ...currentConfig,
            websitePolicies: nextPolicies,
          },
        }),
      });
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? "The policy could not be published.");

      if (policyKey !== "allergens" && websiteUrl) {
        const documentUrl = `${websiteUrl.replace(/\/+$/, "")}${WEBSITE_POLICY_LABELS[policyKey].path}`;
        const policyResponse = await fetch("/api/bomi/commerce/policy-versions", {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({
            businessId,
            policyType: policyKey,
            version: nextVersion,
            effectiveAt: publishedAt,
            status: "active",
            contentHash: await sha256ContentHash(nextBody),
            documentUrl,
          }),
        });
        if (!policyResponse.ok) {
          const policyBody = (await policyResponse.json()) as { message?: string };
          throw new Error(
            policyBody.message ??
              "The website wording was saved, but the checkout policy version could not be activated.",
          );
        }
      }

      const message = `${WEBSITE_POLICY_LABELS[policyKey].title} published as version ${nextVersion}.`;
      setSavedMessage(message);
      toast.success(message);
      router.refresh();
    } catch (publishError) {
      setError(
        publishError instanceof Error ? publishError.message : "The policy could not be published.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6" id="website-policies">
      <p className="bs-kicker">Website policies</p>
      <h2 className="bs-display mt-1 text-2xl">Publish the approved wording.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        The live pages stay marked as draft until you paste the owner-approved text and publish it
        here. Publishing replaces the draft page with that wording. BOMI does not write legal text
        for you.
      </p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {WEBSITE_POLICY_KEYS.map((key) => (
          <li key={key}>
            <button
              type="button"
              className={`rounded-full border px-3 py-1 text-xs ${
                policyKey === key
                  ? "border-[#1f6b4a] bg-[#edf7f1] text-[#1f6b4a]"
                  : "border-[var(--bs-line)] bg-white"
              }`}
              onClick={() => choosePolicy(key)}
            >
              {WEBSITE_POLICY_LABELS[key].title} ·{" "}
              {saved[key]?.status === "published" ? "published" : "draft"}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <StatusPill tone={saved[policyKey]?.status === "published" ? "good" : "warn"}>
          {saved[policyKey]?.status === "published"
            ? `${WEBSITE_POLICY_LABELS[policyKey].title} published in BOMI`
            : `${WEBSITE_POLICY_LABELS[policyKey].title} still draft`}
        </StatusPill>
        {websiteUrl ? (
          <a
            href={`${websiteUrl.replace(/\/+$/, "")}${WEBSITE_POLICY_LABELS[policyKey].path}`}
            target="_blank"
            rel="noopener noreferrer"
            className="bs-btn bs-btn-light text-xs"
          >
            Open website page
          </a>
        ) : null}
      </div>
      <form onSubmit={publish} className="mt-5 grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="bs-label">
            Published title
            <input
              className="bs-input mt-1"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="bs-label">
            Version
            <input
              className="bs-input mt-1"
              value={version}
              onChange={(event) => setVersion(event.target.value)}
            />
          </label>
        </div>
        <label className="bs-label">
          Approved policy wording
          <textarea
            className="bs-textarea mt-1 min-h-48"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Paste the approved policy text. Draft owner-decision notes cannot be published."
          />
        </label>
        {savedMessage ? (
          <p className="rounded-xl border border-[#b9d8c6] bg-[#edf7f1] p-3 text-sm text-[#1f6b4a]">
            {savedMessage}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button type="submit" className="bs-btn bs-btn-primary" disabled={busy}>
            {busy ? "Publishing…" : "Publish this policy"}
          </button>
        </div>
      </form>
    </section>
  );
}
