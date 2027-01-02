"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Callout } from "../Callout";
import { FormCard } from "../FormCard";
import { SurfaceCard } from "../SurfaceCard";
import {
  BusinessLifecycleControls,
  TenantLifecycleControls,
} from "./OrganisationLifecycleControls";

export interface TenantProfileView {
  id: string;
  legal_name: string;
  status: string;
  display_time_zone: string;
  display_time_zone_label: string;
  canEdit: boolean;
  canManageLifecycle?: boolean;
}

export interface LegalEntityProfileView {
  id: string;
  name: string;
  registration_number: string | null;
  jurisdiction: string | null;
  status: string;
  canEdit: boolean;
}

export interface BusinessProfileView {
  id: string;
  legal_entity_id: string;
  legalEntityName: string;
  name: string;
  profile_summary: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  status: string;
  canEdit: boolean;
  canManageLifecycle?: boolean;
}

export interface SubNodeProfileView {
  id: string;
  kind: "brand" | "branch" | "location";
  businessName: string;
  name: string;
  status: string;
  canEdit: boolean;
}

async function patchProfile(path: string, body: Record<string, unknown>) {
  const response = await fetch(path, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-bomi-request": "1",
    },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as { message?: string };
  if (!response.ok) {
    throw new Error(payload.message ?? `Update failed (${response.status}).`);
  }
  return payload;
}

export function OrganisationProfileManager({
  tenant,
  legalEntities,
  businesses,
  subNodes,
  activeOperatingBusinessName,
}: {
  tenant: TenantProfileView;
  legalEntities: readonly LegalEntityProfileView[];
  businesses: readonly BusinessProfileView[];
  subNodes: readonly SubNodeProfileView[];
  activeOperatingBusinessName: string | null;
}) {
  return (
    <div className="grid gap-8">
      <Callout tone="info" title="How BOMI separates company identity">
        <ul className="grid gap-1 text-sm">
          <li>
            <strong>Organisation (Tenant):</strong> Security, membership, and group administration
            boundary.
          </li>
          <li>
            <strong>Legal entity:</strong> Registered legal company responsible for one or more
            operating businesses (registered name, registration number, jurisdiction).
          </li>
          <li>
            <strong>Operating business:</strong> Individual trading unit whose activities, staff,
            permissions, and records are isolated from sibling businesses.
          </li>
          <li>
            <strong>Customer-facing storefront:</strong> Managed separately under{" "}
            <Link href="/storefront" className="font-medium text-[var(--bomi-copper)]">
              Storefront
            </Link>{" "}
            so public branding and slug never overwrite internal business identity.
          </li>
        </ul>
      </Callout>

      {activeOperatingBusinessName ? (
        <p className="text-xs text-[var(--bomi-text-muted)]" data-testid="profile-operating-context">
          Active operating business context: <strong>{activeOperatingBusinessName}</strong>. Switch
          operating business in the top bar to view or edit another business.
        </p>
      ) : null}

      <TenantProfileCard tenant={tenant} />

      <section aria-labelledby="legal-entities-heading" className="grid gap-4">
        <div>
          <h2 id="legal-entities-heading" className="text-lg font-semibold text-[var(--bomi-ink)]">
            Legal entities
          </h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            Registered legal persons belonging to {tenant.legal_name}. Editing a legal entity does
            not alter operating business trading names or storefront branding.
          </p>
        </div>
        {legalEntities.length === 0 ? (
          <SurfaceCard>
            <p className="text-sm text-[var(--bomi-text-muted)]">
              No legal entities are visible in this organisation yet.
            </p>
          </SurfaceCard>
        ) : (
          <div className="grid gap-4">
            {legalEntities.map((le) => (
              <LegalEntityProfileCard key={le.id} entity={le} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="operating-businesses-heading" className="grid gap-4">
        <div>
          <h2
            id="operating-businesses-heading"
            className="text-lg font-semibold text-[var(--bomi-ink)]"
          >
            Operating businesses
          </h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            Trading names and internal operational profile details for active operating businesses.
            Activities (industry modules) are managed separately under{" "}
            <Link href="/management/access" className="font-medium text-[var(--bomi-copper)]">
              Management → Access
            </Link>
            .
          </p>
        </div>
        {businesses.length === 0 ? (
          <SurfaceCard>
            <p className="text-sm text-[var(--bomi-text-muted)]">
              No operating businesses are visible in the current operating context.
            </p>
          </SurfaceCard>
        ) : (
          <div className="grid gap-4">
            {businesses.map((business) => (
              <BusinessProfileCard key={business.id} business={business} />
            ))}
          </div>
        )}
      </section>

      {subNodes.length > 0 ? (
        <section aria-labelledby="sub-nodes-heading" className="grid gap-4">
          <div>
            <h2 id="sub-nodes-heading" className="text-lg font-semibold text-[var(--bomi-ink)]">
              Brands, branches &amp; locations
            </h2>
            <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
              Subordinate organisational nodes under your visible operating businesses.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {subNodes.map((node) => (
              <SubNodeProfileCard key={`${node.kind}:${node.id}`} node={node} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function TenantProfileCard({ tenant }: { tenant: TenantProfileView }) {
  const router = useRouter();
  const [legalName, setLegalName] = useState(tenant.legal_name);
  const [displayTimeZone, setDisplayTimeZone] = useState(tenant.display_time_zone);
  const [displayTimeZoneLabel, setDisplayTimeZoneLabel] = useState(tenant.display_time_zone_label);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenant.canEdit || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await patchProfile("/api/bomi/organisation/tenant", {
        legalName: legalName.trim(),
        displayTimeZone: displayTimeZone.trim(),
        displayTimeZoneLabel: displayTimeZoneLabel.trim(),
      });
      setMessage("Organisation profile saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update organisation profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormCard
      title="Organisation (Tenant) profile"
      description="Organisation-level display name and timezone for your tenant boundary. Editable by tenant-scoped administrators only."
    >
      {!tenant.canEdit ? (
        <div className="grid gap-2 text-sm" data-testid="tenant-profile-readonly">
          <p>
            <span className="text-[var(--bomi-text-muted)]">Organisation name:</span>{" "}
            <strong>{tenant.legal_name}</strong>
          </p>
          <p>
            <span className="text-[var(--bomi-text-muted)]">Display timezone:</span>{" "}
            {tenant.display_time_zone} ({tenant.display_time_zone_label})
          </p>
          <p className="text-xs text-[var(--bomi-text-muted)]">
            Editing organisation-level profile fields requires tenant-scoped administration
            authority.
          </p>
        </div>
      ) : (
        <form className="grid gap-4" onSubmit={onSubmit} data-testid="tenant-profile-form">
          <label className="grid gap-1 text-sm">
            <span className="font-medium text-[var(--bomi-ink)]">Organisation name</span>
            <input
              type="text"
              required
              maxLength={200}
              className="bomi-input bomi-focus-ring"
              value={legalName}
              onChange={(event) => setLegalName(event.target.value)}
              disabled={busy}
              data-testid="tenant-legal-name-input"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">Display timezone (IANA)</span>
              <input
                type="text"
                required
                maxLength={100}
                className="bomi-input bomi-focus-ring"
                value={displayTimeZone}
                onChange={(event) => setDisplayTimeZone(event.target.value)}
                disabled={busy}
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">Timezone label</span>
              <input
                type="text"
                required
                maxLength={80}
                className="bomi-input bomi-focus-ring"
                value={displayTimeZoneLabel}
                onChange={(event) => setDisplayTimeZoneLabel(event.target.value)}
                disabled={busy}
              />
            </label>
          </div>
          <button
            type="submit"
            className="bomi-btn-primary w-fit"
            disabled={busy || !legalName.trim()}
            data-testid="tenant-profile-save"
          >
            {busy ? "Saving…" : "Save organisation profile"}
          </button>
          {message ? (
            <p className="text-sm text-green-800" role="status" data-testid="tenant-profile-saved">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-[var(--bomi-danger)]" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
      {tenant.canManageLifecycle ? (
        <TenantLifecycleControls legalName={tenant.legal_name} status={tenant.status} />
      ) : null}
    </FormCard>
  );
}

function LegalEntityProfileCard({ entity }: { entity: LegalEntityProfileView }) {
  const router = useRouter();
  const [name, setName] = useState(entity.name);
  const [registrationNumber, setRegistrationNumber] = useState(entity.registration_number ?? "");
  const [jurisdiction, setJurisdiction] = useState(entity.jurisdiction ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entity.canEdit || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await patchProfile(`/api/bomi/organisation/legal-entities/${entity.id}`, {
        name: name.trim(),
        registrationNumber: registrationNumber.trim() || null,
        jurisdiction: jurisdiction.trim() || null,
      });
      setMessage("Legal entity profile saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update legal entity.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard data-testid={`legal-entity-card-${entity.id}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Legal entity · {entity.status}
          </p>
          <h3 className="text-base font-semibold text-[var(--bomi-ink)]">{entity.name}</h3>
        </div>
      </div>
      {!entity.canEdit ? (
        <div className="grid gap-1 text-sm text-[var(--bomi-text-muted)]">
          <p>Registration number: {entity.registration_number ?? "Not recorded"}</p>
          <p>Jurisdiction: {entity.jurisdiction ?? "Not recorded"}</p>
          <p className="mt-1 text-xs">
            Editing a legal entity requires tenant-scoped or legal-entity-scoped administration
            authority.
          </p>
        </div>
      ) : (
        <form className="grid gap-3" onSubmit={onSubmit}>
          <label className="grid gap-1 text-sm">
            <span className="font-medium text-[var(--bomi-ink)]">Registered legal name</span>
            <input
              type="text"
              required
              maxLength={200}
              className="bomi-input bomi-focus-ring"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">Registration number</span>
              <input
                type="text"
                maxLength={100}
                className="bomi-input bomi-focus-ring"
                placeholder="e.g. RC-1234567"
                value={registrationNumber}
                onChange={(event) => setRegistrationNumber(event.target.value)}
                disabled={busy}
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">Jurisdiction</span>
              <input
                type="text"
                maxLength={120}
                className="bomi-input bomi-focus-ring"
                placeholder="e.g. Nigeria"
                value={jurisdiction}
                onChange={(event) => setJurisdiction(event.target.value)}
                disabled={busy}
              />
            </label>
          </div>
          <button
            type="submit"
            className="bomi-btn-primary w-fit"
            disabled={busy || !name.trim()}
          >
            {busy ? "Saving…" : "Save legal entity"}
          </button>
          {message ? (
            <p className="text-sm text-green-800" role="status">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-[var(--bomi-danger)]" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </SurfaceCard>
  );
}

function BusinessProfileCard({ business }: { business: BusinessProfileView }) {
  const router = useRouter();
  const [name, setName] = useState(business.name);
  const [profileSummary, setProfileSummary] = useState(business.profile_summary ?? "");
  const [contactEmail, setContactEmail] = useState(business.contact_email ?? "");
  const [contactPhone, setContactPhone] = useState(business.contact_phone ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business.canEdit || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await patchProfile(`/api/bomi/organisation/businesses/${business.id}`, {
        name: name.trim(),
        profileSummary: profileSummary.trim() || null,
        contactEmail: contactEmail.trim() || null,
        contactPhone: contactPhone.trim() || null,
      });
      setMessage("Operating business profile saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update business profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard data-testid={`business-profile-card-${business.id}`}>
      <div className="mb-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
          Operating business · {business.status} · Legal entity: {business.legalEntityName}
        </p>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">{business.name}</h3>
      </div>
      {!business.canEdit ? (
        <div className="grid gap-1 text-sm text-[var(--bomi-text-muted)]">
          <p>Profile summary: {business.profile_summary ?? "Not recorded"}</p>
          <p>Operational email: {business.contact_email ?? "Not recorded"}</p>
          <p>Operational phone: {business.contact_phone ?? "Not recorded"}</p>
          <p className="mt-1 text-xs">
            Editing this business requires tenant-scoped or business-scoped administration
            authority for this exact operating business.
          </p>
        </div>
      ) : (
        <form className="grid gap-3" onSubmit={onSubmit}>
          <label className="grid gap-1 text-sm">
            <span className="font-medium text-[var(--bomi-ink)]">Operating / trading name</span>
            <input
              type="text"
              required
              maxLength={200}
              className="bomi-input bomi-focus-ring"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium text-[var(--bomi-ink)]">Internal business summary</span>
            <textarea
              maxLength={1000}
              className="bomi-input bomi-focus-ring min-h-20"
              placeholder="Internal operational overview (not customer storefront copy)"
              value={profileSummary}
              onChange={(event) => setProfileSummary(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">Operational email</span>
              <input
                type="email"
                maxLength={200}
                className="bomi-input bomi-focus-ring"
                placeholder="ops@company.com"
                value={contactEmail}
                onChange={(event) => setContactEmail(event.target.value)}
                disabled={busy}
              />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">Operational phone</span>
              <input
                type="text"
                maxLength={50}
                className="bomi-input bomi-focus-ring"
                placeholder="+234…"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
                disabled={busy}
              />
            </label>
          </div>
          <button
            type="submit"
            className="bomi-btn-primary w-fit"
            disabled={busy || !name.trim()}
          >
            {busy ? "Saving…" : "Save business profile"}
          </button>
          {message ? (
            <p className="text-sm text-green-800" role="status">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-[var(--bomi-danger)]" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
      {business.canManageLifecycle ? (
        <BusinessLifecycleControls
          businessId={business.id}
          businessName={business.name}
          status={business.status}
        />
      ) : null}
    </SurfaceCard>
  );
}

const SUB_NODE_ENDPOINT = {
  brand: "/api/bomi/organisation/brands",
  branch: "/api/bomi/organisation/branches",
  location: "/api/bomi/organisation/locations",
} as const;

function SubNodeProfileCard({ node }: { node: SubNodeProfileView }) {
  const router = useRouter();
  const [name, setName] = useState(node.name);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!node.canEdit || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await patchProfile(`${SUB_NODE_ENDPOINT[node.kind]}/${node.id}`, {
        name: name.trim(),
      });
      setMessage("Saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update name.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard>
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        {node.kind} · {node.businessName}
      </p>
      {!node.canEdit ? (
        <p className="mt-1 text-sm font-medium text-[var(--bomi-ink)]">{node.name}</p>
      ) : (
        <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={onSubmit}>
          <input
            type="text"
            required
            maxLength={200}
            aria-label={`${node.kind} name`}
            className="bomi-input bomi-focus-ring min-w-0 flex-1"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={busy}
          />
          <button type="submit" className="bomi-btn-secondary" disabled={busy || !name.trim()}>
            {busy ? "Saving…" : "Save"}
          </button>
          {message ? <span className="text-xs text-green-800">{message}</span> : null}
          {error ? <span className="text-xs text-[var(--bomi-danger)]">{error}</span> : null}
        </form>
      )}
    </SurfaceCard>
  );
}
