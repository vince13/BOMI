"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import {
  looksLikeUnfinishedPolicyNotes,
  policyFormMatchesPublished,
  readPublishedWebsitePolicies,
  readWebsitePolicies,
  readWebsitePolicyHistory,
  sha256ContentHash,
  WEBSITE_POLICY_KEYS,
  WEBSITE_POLICY_LABELS,
  websitePolicyStatusLabel,
  type SavedWebsitePolicy,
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

function emptyPolicy(key: WebsitePolicyKey): SavedWebsitePolicy {
  return {
    title: WEBSITE_POLICY_LABELS[key].title,
    body: "",
    status: "draft",
    version: "1.0",
    publishedAt: "",
    updatedAt: "",
    ownerApprovalStatus: "required",
    publicationStatus: "unpublished",
  };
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
  const publishedLive = useMemo(() => readPublishedWebsitePolicies(publicConfig), [publicConfig]);
  const history = useMemo(() => readWebsitePolicyHistory(publicConfig), [publicConfig]);
  const [policyKey, setPolicyKey] = useState<WebsitePolicyKey>("privacy");
  const selected = saved[policyKey] ?? emptyPolicy(policyKey);
  const [title, setTitle] = useState(selected.title || WEBSITE_POLICY_LABELS.privacy.title);
  const [version, setVersion] = useState(selected.version || "1.0");
  const [body, setBody] = useState(selected.body || "");
  const [ownerConfirmed, setOwnerConfirmed] = useState(false);
  const [busy, setBusy] = useState<"save" | "publish" | null>(null);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  function choosePolicy(next: WebsitePolicyKey) {
    const current = saved[next] ?? emptyPolicy(next);
    setPolicyKey(next);
    setTitle(current.title || WEBSITE_POLICY_LABELS[next].title);
    setVersion(current.version || "1.0");
    setBody(current.body || "");
    setOwnerConfirmed(false);
    setError("");
    setSavedMessage("");
  }

  useEffect(() => {
    const current = saved[policyKey] ?? emptyPolicy(policyKey);
    setTitle(current.title || WEBSITE_POLICY_LABELS[policyKey].title);
    setVersion(current.version || "1.0");
    setBody(current.body || "");
  }, [policyKey, saved]);

  async function persist(mode: "save" | "publish") {
    setError("");
    setSavedMessage("");
    const nextTitle = title.trim();
    const nextBody = body.trim();
    const nextVersion = version.trim() || "1.0";
    if (!nextTitle) {
      setError("Give the policy a title.");
      return;
    }
    if (nextBody.length < 80) {
      setError("Save the full proposed wording. Short notes cannot be stored as a review draft.");
      return;
    }
    if (looksLikeUnfinishedPolicyNotes(nextBody)) {
      setError("Remove unfinished owner-question notes before saving this wording.");
      return;
    }
    if (mode === "publish" && !canPublishUpdate) {
      setError("This policy is already published. Edit the wording or version above, then publish again.");
      return;
    }
    if (mode === "publish" && !ownerConfirmed) {
      setError("Publication requires the owner to confirm approval of this exact wording.");
      return;
    }
    setBusy(mode);
    try {
      const currentConfig = await latestPublicConfig(storefrontId, publicConfig);
      const currentPublished = readPublishedWebsitePolicies(currentConfig);
      const currentReviews = readWebsitePolicies({
        websitePolicyReviews: currentConfig.websitePolicyReviews,
      });
      const currentHistory = readWebsitePolicyHistory(currentConfig);
      const updatedAt = new Date().toISOString();
      const contentHash = await sha256ContentHash(nextBody);
      const reviewPolicy = {
        title: nextTitle,
        body: nextBody,
        status: "review" as const,
        version: nextVersion,
        publishedAt: currentPublished[policyKey]?.publishedAt ?? "",
        updatedAt,
        ownerApprovalStatus: "required" as const,
        publicationStatus: currentPublished[policyKey] ? "published" : "unpublished",
      };
      const publishedPolicy = {
        title: nextTitle,
        body: nextBody,
        status: "published" as const,
        version: nextVersion,
        publishedAt: updatedAt,
        updatedAt,
        ownerApprovalStatus: "approved" as const,
        publicationStatus: "published" as const,
      };
      const nextPublished = {
        ...Object.fromEntries(Object.entries(currentPublished).map(([key, policy]) => [key, policy])),
        ...(mode === "publish" ? { [policyKey]: publishedPolicy } : {}),
      };
      const nextReviews = {
        ...Object.fromEntries(Object.entries(currentReviews).map(([key, policy]) => [key, policy])),
        [policyKey]: mode === "publish" ? { ...publishedPolicy, status: "published" as const } : reviewPolicy,
      };
      const response = await fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          publicConfig: {
            ...currentConfig,
            websitePolicies: nextPublished,
            websitePolicyReviews: nextReviews,
            websitePolicyHistory: [
              ...currentHistory,
              {
                key: policyKey,
                title: nextTitle,
                version: nextVersion,
                status: mode === "publish" ? "published" : "review",
                updatedAt,
                contentHash,
              },
            ].slice(-40),
          },
        }),
      });
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? "The policy could not be saved.");

      if (mode === "publish" && policyKey !== "allergens" && websiteUrl) {
        const documentUrl = `${websiteUrl.replace(/\/+$/, "")}${WEBSITE_POLICY_LABELS[policyKey].path}`;
        const policyResponse = await fetch("/api/bomi/commerce/policy-versions", {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({
            businessId,
            policyType: policyKey,
            version: nextVersion,
            effectiveAt: updatedAt,
            status: "active",
            contentHash,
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

      const message =
        mode === "publish"
          ? `${WEBSITE_POLICY_LABELS[policyKey].title} published as version ${nextVersion}.`
          : `${WEBSITE_POLICY_LABELS[policyKey].title} saved for owner review. It is not published.`;
      setSavedMessage(message);
      toast.success(message);
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The policy could not be saved.");
    } finally {
      setBusy(null);
    }
  }

  const selectedHistory = history.filter((entry) => entry.key === policyKey).slice(-5).reverse();
  const publishedForKey = publishedLive[policyKey];
  const publishedMatchesForm = policyFormMatchesPublished(publishedForKey, { title, body, version });
  const canPublishUpdate = Boolean(publishedForKey) ? !publishedMatchesForm : true;

  async function onPublishSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canPublishUpdate) return;
    await persist("publish");
  }

  return (
    <section className="bs-card p-5 sm:p-6" id="website-policies">
      <p className="bs-kicker">Website policies</p>
      <h2 className="bs-display mt-1 text-2xl">Publish the customer-facing pages.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        This is the form that updates https://dsamsovenandtable.com/privacy, /terms, /refunds and
        /allergens. Save a draft for review without publishing, or tick the owner box and click
        Publish this policy to remove “(draft)” from the live site. The overview Policies &amp;
        consent form is separate and only records checkout consent versions.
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
              {WEBSITE_POLICY_LABELS[key].title} · {websitePolicyStatusLabel(saved[key])}
            </button>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid gap-3 rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--bs-muted)]">Policy name</dt>
          <dd className="mt-1 font-semibold">{WEBSITE_POLICY_LABELS[policyKey].title}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--bs-muted)]">Draft or review status</dt>
          <dd className="mt-1">
            <StatusPill tone={selected.status === "published" ? "good" : "warn"}>
              {websitePolicyStatusLabel(saved[policyKey])}
            </StatusPill>
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--bs-muted)]">Version number</dt>
          <dd className="mt-1">{selected.version || "Not saved"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--bs-muted)]">Last updated</dt>
          <dd className="mt-1">{selected.updatedAt ? selected.updatedAt.slice(0, 19).replace("T", " ") : "Not saved"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--bs-muted)]">Owner approval status</dt>
          <dd className="mt-1">{selected.ownerApprovalStatus === "approved" ? "Approved" : "Owner approval required"}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-[var(--bs-muted)]">Publication status</dt>
          <dd className="mt-1">{selected.publicationStatus === "published" ? "Published" : "Unpublished"}</dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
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
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void persist("save");
        }}
        className="mt-5 grid gap-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="bs-label">
            Policy title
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
          Full policy text
          <textarea
            className="bs-textarea mt-1 min-h-64"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Paste or edit the proposed policy wording for owner review."
          />
        </label>
        {selectedHistory.length > 0 ? (
          <div className="rounded-xl border border-[var(--bs-line)] p-3 text-xs text-[var(--bs-muted)]">
            <p className="font-semibold text-[var(--bs-ink)]">Recent version history</p>
            <ul className="mt-2 grid gap-1">
              {selectedHistory.map((entry) => (
                <li key={`${entry.updatedAt}-${entry.version}-${entry.status}`}>
                  {entry.version} · {entry.status} · {entry.updatedAt.slice(0, 19).replace("T", " ")}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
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
        <div className="flex flex-wrap justify-end gap-2">
          <button type="submit" className="bs-btn bs-btn-light" disabled={busy !== null}>
            {busy === "save" ? "Saving…" : "Save draft for review"}
          </button>
        </div>
      </form>
      <form onSubmit={(event) => void onPublishSubmit(event)} className="mt-5 grid gap-3 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4">
        <p className="text-sm leading-relaxed text-[#7a4a12]">
          {publishedMatchesForm && publishedForKey
            ? "This policy is live on the customer website with the wording shown above. To publish again, change the text or version number first, then approve and publish."
            : "Publishing is a separate owner action. Saving a review draft does not publish the policy and does not activate a checkout consent version."}
        </p>
        <label
          className={`flex items-start gap-2 text-sm ${publishedMatchesForm && publishedForKey ? "opacity-60" : ""}`}
        >
          <input
            type="checkbox"
            className="mt-1"
            checked={ownerConfirmed}
            disabled={publishedMatchesForm && Boolean(publishedForKey)}
            onChange={(event) => setOwnerConfirmed(event.target.checked)}
          />
          <span>I am the owner and I approve this exact wording for publication.</span>
        </label>
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:justify-end">
          {publishedMatchesForm && publishedForKey ? (
            <p className="text-xs text-[#7a4a12] sm:mr-auto">
              Published as version {publishedForKey.version || "1.0"} on the live site.
            </p>
          ) : null}
          <button
            type="submit"
            className={
              publishedMatchesForm && publishedForKey
                ? "bs-btn bs-btn-light cursor-not-allowed opacity-60"
                : "bs-btn bs-btn-primary"
            }
            disabled={busy !== null || (publishedMatchesForm && Boolean(publishedForKey))}
            aria-disabled={publishedMatchesForm && Boolean(publishedForKey)}
            title={
              publishedMatchesForm && publishedForKey
                ? "Change the policy text or version to publish an update."
                : undefined
            }
          >
            {busy === "publish"
              ? "Publishing…"
              : publishedMatchesForm && publishedForKey
                ? "Edit this policy"
                : publishedForKey
                  ? "Publish update"
                  : "Publish this policy"}
          </button>
        </div>
      </form>
    </section>
  );
}
