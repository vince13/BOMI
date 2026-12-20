"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import {
  STOREFRONT_CONTACT_PHONE_ERROR,
  STOREFRONT_CONTACT_PHONE_HINT,
  isStorefrontContactPhone,
  normalizeStorefrontContactPhone,
} from "../../../lib/storefront-contact-phone";

type Mode = "identity" | "appearance";

export function StorefrontContentForm({
  storefrontId,
  name,
  publicConfig,
  mode,
  onboardingRoute = "new_website",
}: {
  storefrontId: string;
  name: string;
  publicConfig: Record<string, unknown>;
  mode: Mode;
  onboardingRoute?: "new_website" | "existing_website";
}) {
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const value = (key: string, fallback = "") =>
    typeof publicConfig[key] === "string" ? String(publicConfig[key]) : fallback;
  const [storeName, setStoreName] = useState(name);
  const [tagline, setTagline] = useState(value("tagline"));
  const [description, setDescription] = useState(value("description"));
  const [contactEmail, setContactEmail] = useState(value("contactEmail"));
  const [contactPhone, setContactPhone] = useState(value("contactPhone"));
  const [address, setAddress] = useState(value("address"));
  const [heroTitle, setHeroTitle] = useState(value("heroTitle"));
  const [heroBody, setHeroBody] = useState(value("heroBody"));
  const [heroImage, setHeroImage] = useState(value("heroImage"));
  const [storyTitle, setStoryTitle] = useState(value("storyTitle"));
  const [storyBody, setStoryBody] = useState(value("storyBody"));
  const [storyImage, setStoryImage] = useState(value("storyImage"));
  const [accentColor, setAccentColor] = useState(value("accentColor", "#b95b35"));
  const [instagram, setInstagram] = useState(value("instagram"));
  const [deliveryNote, setDeliveryNote] = useState(value("deliveryNote"));
  const [collectionNote, setCollectionNote] = useState(value("collectionNote"));
  const [retainExistingWebsiteImagery, setRetainExistingWebsiteImagery] = useState(
    publicConfig.retainExistingWebsiteImagery === true ||
      publicConfig.retainExistingWebsiteImagery === "true",
  );

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const normalizedPhone = normalizeStorefrontContactPhone(contactPhone);
    if (mode === "identity" && !isStorefrontContactPhone(normalizedPhone)) {
      setError(STOREFRONT_CONTACT_PHONE_ERROR);
      setSaving(false);
      return;
    }
    const nextConfig = {
      ...publicConfig,
      tagline,
      description,
      contactEmail,
      contactPhone: mode === "identity" ? normalizedPhone : contactPhone,
      address,
      heroTitle,
      heroBody,
      heroImage,
      storyTitle,
      storyBody,
      storyImage,
      accentColor,
      instagram,
      deliveryNote,
      collectionNote,
      retainExistingWebsiteImagery,
    };
    try {
      const response = await fetch(
        `/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify(
            mode === "identity"
              ? { name: storeName, publicConfig: nextConfig }
              : { publicConfig: nextConfig },
          ),
        },
      );
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "Changes could not be saved.");
        return;
      }
      if (mode === "identity") setContactPhone(normalizedPhone);
      toast.success(mode === "identity" ? "Business details saved." : "Appearance saved.");
      router.refresh();
    } catch {
      setError("The storefront could not be updated. Reload the page to confirm whether the details were saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="bs-card p-5 sm:p-6">
      {mode === "identity" ? (
        <>
          <div>
            <p className="bs-kicker">
              {onboardingRoute === "existing_website" ? "Existing website" : "Customers see"}
            </p>
            <h2 className="bs-display mt-1 text-2xl">
              {onboardingRoute === "existing_website"
                ? "Confirm the details already on the website."
                : "The essentials."}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
              {onboardingRoute === "existing_website"
                ? "These details are reused from the established website. Confirm them if they affect contact, fulfilment or legal disclosures. This does not create a new website."
                : "Keep this clear and human. You can refine the story and imagery in Appearance."}
            </p>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <TextField label="Store name" id="sf-name" value={storeName} onChange={setStoreName} />
            <TextField
              label="Tagline"
              id="sf-tagline"
              value={tagline}
              onChange={setTagline}
              placeholder="Approved tagline"
            />
            <TextArea
              label="Short introduction"
              id="sf-description"
              value={description}
              onChange={setDescription}
              className="sm:col-span-2"
              placeholder="What should a customer know before they browse?"
            />
            <TextField
              label="Contact email"
              id="sf-email"
              value={contactEmail}
              onChange={setContactEmail}
              type="email"
            />
            <TextField
              label="Contact phone"
              id="sf-phone"
              value={contactPhone}
              onChange={setContactPhone}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={32}
              placeholder="070 483 11757"
              hint={STOREFRONT_CONTACT_PHONE_HINT}
            />
            <TextField
              label="Address"
              id="sf-address"
              value={address}
              onChange={setAddress}
              className="sm:col-span-2"
              placeholder="Where customers can find or collect from you"
            />
          </div>
        </>
      ) : (
        <>
          <div>
            <p className="bs-kicker">
              {onboardingRoute === "existing_website" ? "Existing website presentation" : "Your storefront identity"}
            </p>
            <h2 className="bs-display mt-1 text-2xl">
              {onboardingRoute === "existing_website" ? "Keep the current website look." : "Set the mood."}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
              {onboardingRoute === "existing_website"
                ? "The established website remains the customer presentation. BOMI does not replace the logo, homepage or navigation unless a replacement is approved."
                : "The template keeps the layout consistent while these choices make it yours."}
            </p>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <TextField label="Tagline" id="sf-tagline" value={tagline} onChange={setTagline} />
            <label className="block">
              <span className="bs-label">Accent colour</span>
              <span className="flex items-center gap-3 rounded-[0.7rem] border border-[#d8cfc2] bg-[#fffdf9] p-1.5">
                <input
                  type="color"
                  aria-label="Accent colour picker"
                  value={accentColor}
                  onChange={(event) => setAccentColor(event.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-md border-0 bg-transparent"
                />
                <input
                  aria-label="Accent colour hex"
                  className="w-full border-0 bg-transparent text-sm outline-none"
                  value={accentColor}
                  onChange={(event) => setAccentColor(event.target.value)}
                />
              </span>
            </label>
            <TextField
              label="Hero heading"
              id="sf-hero-title"
              value={heroTitle}
              onChange={setHeroTitle}
              className="sm:col-span-2"
              placeholder="Approved hero heading"
            />
            <TextArea
              label="Hero description"
              id="sf-hero-body"
              value={heroBody}
              onChange={setHeroBody}
              className="sm:col-span-2"
            />
            <TextField
              label="Hero image URL"
              id="sf-hero-image"
              value={heroImage}
              onChange={setHeroImage}
              className="sm:col-span-2"
              placeholder="https://…"
            />
            <label className="flex items-start gap-3 rounded-[0.9rem] border border-[var(--bs-line)] bg-[#fbf7f0] p-3 text-sm sm:col-span-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={retainExistingWebsiteImagery}
                onChange={(event) => setRetainExistingWebsiteImagery(event.target.checked)}
              />
              <span>
                Keep the existing website photographs unless a BOMI replacement is approved.
                Leave the hero image blank when the current website hero should stay.
              </span>
            </label>
            <TextField
              label="Story heading"
              id="sf-story-title"
              value={storyTitle}
              onChange={setStoryTitle}
            />
            <TextField
              label="Story image URL"
              id="sf-story-image"
              value={storyImage}
              onChange={setStoryImage}
            />
            <TextArea
              label="Story"
              id="sf-story-body"
              value={storyBody}
              onChange={setStoryBody}
              className="sm:col-span-2"
            />
            <TextField
              label="Delivery note"
              id="sf-delivery-note"
              value={deliveryNote}
              onChange={setDeliveryNote}
            />
            <TextField
              label="Collection note"
              id="sf-collection-note"
              value={collectionNote}
              onChange={setCollectionNote}
            />
            <TextField
              label="Instagram"
              id="sf-instagram"
              value={instagram}
              onChange={setInstagram}
              placeholder="@yourkitchen"
            />
          </div>
          <div className="mt-5 flex items-center gap-3 rounded-[0.9rem] border border-[var(--bs-line)] bg-[#fbf7f0] p-3">
            <span
              className="h-10 w-10 shrink-0 rounded-full border border-black/10"
              style={{ background: accentColor }}
              aria-hidden
            />
            <p className="text-xs leading-relaxed text-[var(--bs-muted)]">
              Tip: choose one confident accent, then let your food photography carry the page.
            </p>
          </div>
        </>
      )}
      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex justify-end">
        <button type="submit" className="bs-btn bs-btn-primary" disabled={saving}>
          {saving ? "Saving…" : mode === "identity" ? "Save details" : "Save appearance"}
        </button>
      </div>
    </form>
  );
}

function TextField({
  label,
  id,
  value,
  onChange,
  placeholder,
  type = "text",
  className = "",
  inputMode,
  autoComplete,
  maxLength,
  hint,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
  inputMode?: "tel" | "email" | "text";
  autoComplete?: string;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="bs-label">
        {label}
      </label>
      <input
        id={id}
        type={type}
        className="bs-input"
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? <p className="mt-1 text-xs text-[var(--bs-muted)]">{hint}</p> : null}
    </div>
  );
}

function TextArea({
  label,
  id,
  value,
  onChange,
  placeholder,
  className = "",
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="bs-label">
        {label}
      </label>
      <textarea
        id={id}
        className="bs-textarea"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
