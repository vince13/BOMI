import type { NodeChoice } from "./organisation.server";
import type { JsonRecord } from "./records";

export type OnboardingDraftBusiness = {
  legalName?: string;
  operatingName?: string;
  profile?: string;
  sourceNote?: string;
};

export type OnboardingDraftOwnerContact = {
  name?: string;
  email?: string;
  phone?: string;
  note?: string;
};

function draftObject(row: JsonRecord): Record<string, unknown> {
  const raw = row.draft_content;
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

export function draftBusiness(row: JsonRecord): OnboardingDraftBusiness {
  const section = draftObject(row).business;
  if (!section || typeof section !== "object" || Array.isArray(section)) return {};
  return section as OnboardingDraftBusiness;
}

export function draftOwnerContact(row: JsonRecord): OnboardingDraftOwnerContact {
  const section = draftObject(row).ownerContact;
  if (!section || typeof section !== "object" || Array.isArray(section)) return {};
  return section as OnboardingDraftOwnerContact;
}

export function scopeNodeLabel(
  row: JsonRecord,
  nodes: readonly NodeChoice[],
): string {
  const scopeType = String(row.scope_type ?? "tenant");
  const scopeId = row.scope_id == null ? null : String(row.scope_id);
  if (scopeType === "tenant" || !scopeId) return "Tenant-wide";
  const node = nodes.find((n) => n.scopeType === scopeType && n.id === scopeId);
  if (node) return `${node.name} (${scopeType.replace("_", " ")})`;
  return `${scopeType.replace("_", " ")} · ${scopeId.slice(0, 8)}…`;
}

export function onboardingBusinessLabel(row: JsonRecord, nodes: readonly NodeChoice[]): string {
  const business = draftBusiness(row);
  const fromDraft =
    String(business.operatingName ?? "").trim() ||
    String(business.legalName ?? "").trim();
  if (fromDraft) return fromDraft;
  const fromScope = scopeNodeLabel(row, nodes);
  if (fromScope !== "Tenant-wide") return fromScope;
  return "New business (name not set yet)";
}

export function onboardingBusinessSubtitle(row: JsonRecord, nodes: readonly NodeChoice[]): string {
  const business = draftBusiness(row);
  const legal = String(business.legalName ?? "").trim();
  const operating = String(business.operatingName ?? "").trim();
  const parts: string[] = [scopeNodeLabel(row, nodes)];
  if (legal && operating && legal !== operating) parts.push(`Legal: ${legal}`);
  return parts.join(" · ");
}

export function profileSnippet(row: JsonRecord, max = 120): string {
  const profile = String(draftBusiness(row).profile ?? "").trim();
  if (!profile) return "No profile text yet.";
  return profile.length <= max ? profile : `${profile.slice(0, max)}…`;
}