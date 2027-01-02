const FIELD_LABELS: Record<string, string> = {
  appKey: "Application",
  version: "Version",
  configVersion: "Configuration version",
  schemaRef: "Configuration schema",
  changedFields: "Changed fields",
  reason: "Reason",
  previousStatus: "Previous status",
  placementType: "Placement type",
  channelId: "Channel",
  installationId: "Installation",
  status: "Status",
  dataRetained: "Data retained",
  fromVersion: "Previous version",
  toVersion: "New version",
  defaultGalleryVisibility: "Default gallery visibility",
  uploadMaxBytes: "Maximum upload size",
  allowedImageTypes: "Allowed image types",
  guestUploadsEnabledByDefault: "Guest uploads for new events",
  retentionDays: "Media retention",
  brandDisplayName: "Brand display name",
  path: "Page path",
  title: "Title",
  description: "Description",
  heading: "Heading",
  sectionKey: "Section key",
  componentKey: "Component key",
  label: "Label",
  href: "Link path",
  position: "Position",
  actionKey: "Action key",
  cacheSeconds: "Internal cache seconds",
  internalNote: "Internal note",
};

const GALLERY_VISIBILITY: Record<
  string,
  { label: string; description: string }
> = {
  restricted: {
    label: "Restricted — private link only",
    description:
      "Not listed publicly. Only people with a private share link you create can view or download approved photos.",
  },
  public: {
    label: "Public — visible on your website",
    description:
      "Approved photos can appear on approved website pages (for example D Sams) and anyone with the public gallery link can view them.",
  },
  private: {
    label: "Private — organisers only",
    description:
      "Hidden from public galleries and share links. Only authorised organisers can review and download photos.",
  },
};

export function formatStatus(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "Not set";
  const spaced = raw.replace(/[_-]+/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function humanizeFieldKey(input: string): string {
  return input
    .split(".")
    .map((part) => {
      if (FIELD_LABELS[part]) return FIELD_LABELS[part];
      const words = part
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .trim()
        .toLowerCase();
      return words ? words.charAt(0).toUpperCase() + words.slice(1) : part;
    })
    .join(" → ");
}

export function formatConfigValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not set";
  if (key === "defaultGalleryVisibility" && typeof value === "string") {
    return GALLERY_VISIBILITY[value]?.label ?? formatStatus(value);
  }
  if (key === "uploadMaxBytes" && typeof value === "number") {
    const mb = value / (1024 * 1024);
    const rounded = Number.isInteger(mb) ? String(mb) : mb.toFixed(1);
    return `${rounded} MB`;
  }
  if (key === "retentionDays" && typeof value === "number") {
    return `${value} ${value === 1 ? "day" : "days"}`;
  }
  if (key === "allowedImageTypes" && Array.isArray(value)) {
    return value.map((item) => String(item).replace("image/", "").toUpperCase()).join(", ");
  }
  if (key === "guestUploadsEnabledByDefault" && typeof value === "boolean") {
    return value ? "Open by default" : "Closed by default";
  }
  if (key === "dataRetained" && typeof value === "boolean") {
    return value ? "Configuration and business data retained" : "No";
  }
  if (key === "changedFields" && Array.isArray(value)) {
    if (value.length === 0) return "None";
    return value.map((field) => humanizeFieldKey(String(field))).join(", ");
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map((item) => String(item)).join(", ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([entryKey, entryValue]) => `${humanizeFieldKey(entryKey)}: ${formatConfigValue(entryKey, entryValue)}`)
      .join("; ");
  }
  return String(value);
}

export interface SummaryEntry {
  label: string;
  value: string;
  description?: string;
}

const KNOWN_CONFIG_ORDER = [
  "defaultGalleryVisibility",
  "uploadMaxBytes",
  "allowedImageTypes",
  "guestUploadsEnabledByDefault",
  "retentionDays",
  "brandDisplayName",
];

export function configSummaryEntries(
  config: Record<string, unknown> | null | undefined,
): SummaryEntry[] {
  if (!config) return [];
  const keys = [
    ...KNOWN_CONFIG_ORDER.filter((key) => key in config),
    ...Object.keys(config).filter((key) => !KNOWN_CONFIG_ORDER.includes(key)),
  ];
  return keys.map((key) => {
    const value = config[key];
    const visibility =
      key === "defaultGalleryVisibility" && typeof value === "string"
        ? GALLERY_VISIBILITY[value]
        : undefined;
    return {
      label: humanizeFieldKey(key),
      value: formatConfigValue(key, value),
      ...(visibility ? { description: visibility.description } : {}),
    };
  });
}

function linesFromDetail(detail: Record<string, unknown>, skipKeys: string[] = []): string[] {
  const skip = new Set(skipKeys);
  const lines: string[] = [];
  for (const [key, value] of Object.entries(detail)) {
    if (skip.has(key)) continue;
    if (value === null || value === undefined || value === "") continue;
    lines.push(`${humanizeFieldKey(key)}: ${formatConfigValue(key, value)}`);
  }
  return lines;
}

export function installationEventPresentation(
  eventType: string,
  detail: Record<string, unknown>,
): { label: string; lines: string[] } {
  const reason =
    typeof detail.reason === "string" && detail.reason.trim()
      ? `Reason: ${detail.reason.trim()}`
      : "";
  const reasonLines = reason ? [reason] : [];
  switch (eventType) {
    case "installed": {
      const lines = ["Application installed"];
      if (detail.version) lines.push(`Version ${String(detail.version)}`);
      lines.push(
        detail.configVersion
          ? `Configuration version ${String(detail.configVersion)} saved`
          : "Default configuration not saved yet",
      );
      return { label: "Installed", lines: [...lines, ...reasonLines] };
    }
    case "configured": {
      const lines: string[] = [];
      if (detail.configVersion) {
        lines.push(`Configuration version ${String(detail.configVersion)} saved`);
      }
      if (Array.isArray(detail.changedFields) && detail.changedFields.length > 0) {
        lines.push(
          `Changed: ${detail.changedFields.map((field) => humanizeFieldKey(String(field))).join(", ")}`,
        );
      }
      return { label: "Configuration saved", lines: [...lines, ...reasonLines] };
    }
    case "version_changed": {
      const lines: string[] = [];
      if (detail.fromVersion || detail.toVersion) {
        lines.push(`Version ${String(detail.fromVersion ?? "?")} → ${String(detail.toVersion ?? "?")}`);
      }
      if (detail.configVersion) {
        lines.push(`Configuration version ${String(detail.configVersion)}`);
      }
      if (Array.isArray(detail.changedFields) && detail.changedFields.length > 0) {
        lines.push(
          `Changed: ${detail.changedFields.map((field) => humanizeFieldKey(String(field))).join(", ")}`,
        );
      }
      return { label: "Application version updated", lines: [...lines, ...reasonLines] };
    }
    case "activated": {
      const lines: string[] = [];
      if (detail.version) lines.push(`Version ${String(detail.version)} activated`);
      return { label: "Activated", lines: [...lines, ...reasonLines] };
    }
    case "suspended":
      return { label: "Suspended", lines: reasonLines };
    case "reactivated":
      return { label: "Reactivated", lines: reasonLines };
    case "uninstalled":
      return {
        label: "Uninstalled",
        lines: [...(detail.dataRetained ? ["Configuration and business data retained"] : []), ...reasonLines],
      };
    default:
      return {
        label: formatStatus(eventType),
        lines: linesFromDetail(detail, ["reason", "appKey"]).concat(reasonLines),
      };
  }
}

export function placementEventPresentation(
  eventType: string,
  detail: Record<string, unknown>,
): { label: string; lines: string[] } {
  const reason =
    typeof detail.reason === "string" && detail.reason.trim()
      ? `Reason: ${detail.reason.trim()}`
      : "";
  const reasonLines = reason ? [reason] : [];
  switch (eventType) {
    case "created": {
      const lines: string[] = [];
      if (detail.placementType) lines.push(`Type: ${formatStatus(detail.placementType)}`);
      if (detail.status) {
        lines.push(
          `Initial status: ${formatStatus(detail.status)}${detail.version ? ` · configuration v${String(detail.version)}` : " · not configured yet"}`,
        );
      }
      return { label: "Placement created", lines: [...lines, ...reasonLines] };
    }
    case "configured": {
      const lines: string[] = [];
      if (detail.version) lines.push(`Configuration version ${String(detail.version)} saved`);
      if (Array.isArray(detail.changedFields) && detail.changedFields.length > 0) {
        lines.push(
          `Changed: ${detail.changedFields.map((field) => humanizeFieldKey(String(field))).join(", ")}`,
        );
      }
      return { label: "Configuration saved", lines: [...lines, ...reasonLines] };
    }
    case "ready": {
      const lines = detail.version
        ? [`Configuration version ${String(detail.version)} marked ready`]
        : ["Marked ready for publication"];
      return { label: "Ready for publication", lines: [...lines, ...reasonLines] };
    }
    case "published": {
      const lines: string[] = [];
      if (detail.version) lines.push(`Configuration version ${String(detail.version)} published`);
      if (detail.previousStatus) {
        lines.push(`Previous status: ${formatStatus(detail.previousStatus)}`);
      }
      return { label: "Published", lines: [...lines, ...reasonLines] };
    }
    case "suspended":
      return { label: "Publication suspended", lines: reasonLines };
    case "unpublished": {
      const lines = detail.previousStatus
        ? [`Previous status: ${formatStatus(detail.previousStatus)}`]
        : [];
      return { label: "Unpublished", lines: [...lines, ...reasonLines] };
    }
    default:
      return {
        label: formatStatus(eventType),
        lines: linesFromDetail(detail, [
          "reason",
          "channelId",
          "installationId",
          "appKey",
        ]).concat(reasonLines),
      };
  }
}

export function placementPublicConfigEntries(
  placementType: string,
  config: Record<string, unknown>,
): SummaryEntry[] {
  const preferredOrder = [
    "path",
    "title",
    "description",
    "sectionKey",
    "componentKey",
    "label",
    "href",
    "position",
    "actionKey",
  ];
  const keys = [
    ...preferredOrder.filter((key) => key in config),
    ...Object.keys(config).filter((key) => !preferredOrder.includes(key)),
  ];
  return keys.map((key) => {
    let label = humanizeFieldKey(key);
    if (key === "title" && (placementType === "page_section" || placementType === "embedded_component")) {
      label = "Heading";
    } else if (key === "label" && placementType === "navigation_item") {
      label = "Navigation label";
    } else if (key === "label" && placementType === "contextual_action") {
      label = "Action label";
    } else if (key === "title" && placementType === "dedicated_page") {
      label = "Page title";
    } else if (key === "href") {
      label = "Link path";
    } else if (key === "description") {
      label = "Public description";
    }
    return { label, value: formatConfigValue(key, config[key]) };
  });
}

export function placementInternalConfigEntries(
  config: Record<string, unknown>,
): SummaryEntry[] {
  const preferredOrder = ["cacheSeconds", "internalNote"];
  const keys = [
    ...preferredOrder.filter((key) => key in config),
    ...Object.keys(config).filter((key) => !preferredOrder.includes(key)),
  ];
  return keys.map((key) => ({
    label: humanizeFieldKey(key),
    value: formatConfigValue(key, config[key]),
  }));
}
