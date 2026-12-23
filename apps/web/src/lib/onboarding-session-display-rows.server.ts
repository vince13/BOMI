import type { NodeChoice } from "./organisation.server";
import type { OnboardingSessionDisplayRow } from "./onboarding-session-display-types";
import {
  draftBusiness,
  draftOwnerContact,
  onboardingBusinessLabel,
  onboardingBusinessSubtitle,
  profileSnippet,
  scopeNodeLabel,
} from "./onboarding-session-display";
import type { JsonRecord } from "./records";
import { workflowActorLabel } from "./workflow-directory-labels";

function ownerContactSummary(row: JsonRecord): string {
  const contact = draftOwnerContact(row);
  const parts = [
    contact.name?.trim(),
    contact.email?.trim(),
    contact.phone?.trim(),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "–";
}

function formatUpdated(value: unknown): string {
  if (!value) return "–";
  const text = String(value);
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text.slice(0, 10);
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function buildOnboardingSessionDisplayRows(
  sessions: JsonRecord[],
  nodes: readonly NodeChoice[],
  userLabels: Map<string, string>,
): OnboardingSessionDisplayRow[] {
  return sessions.map((row) => {
    const id = String(row.id ?? "");
    const business = draftBusiness(row);
    const hasName =
      Boolean(String(business.legalName ?? "").trim()) ||
      Boolean(String(business.operatingName ?? "").trim());
    const status = String(row.status ?? "draft");
    const startOnBusiness =
      !hasName && status !== "activated" && status !== "archived";
    return {
      id,
      href: startOnBusiness ? `/onboarding/${id}/business` : `/onboarding/${id}`,
      businessLabel: onboardingBusinessLabel(row, nodes),
      businessSubtitle: onboardingBusinessSubtitle(row, nodes),
      status: String(row.status ?? "draft"),
      ownerLabel: workflowActorLabel(row.owner_user_account_id, userLabels),
      updatedLabel: formatUpdated(row.updated_at),
      details: {
        scopeLabel: scopeNodeLabel(row, nodes),
        revision: row.revision != null ? `rev ${row.revision}` : "–",
        legalName: String(business.legalName ?? "").trim(),
        operatingName: String(business.operatingName ?? "").trim(),
        profileSnippet: profileSnippet(row),
        ownerContactSummary: ownerContactSummary(row),
      },
    };
  });
}