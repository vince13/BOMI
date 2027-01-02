export interface AppVersionSummary {
  id: string;
  version: string;
  lifecycleStatus: "draft" | "published" | "retired";
  isCurrent: boolean;
  configSchemaRef: string;
  configSchemaVersion: number;
  requiredPermissions: string[];
  supportedPlacementTypes: string[];
  contractVersion: string;
}

export interface AppCatalogueEntry {
  id: string;
  appKey: string;
  name: string;
  description: string;
  iconAsset: string | null;
  publisher: string;
  origin: "bomi_native" | "approved_third_party" | "business_specific";
  category: string;
  availabilityStatus: "available" | "restricted" | "retired";
  lifecycleStatus: "draft" | "published" | "suspended" | "retired";
  installationEligibility: Record<string, unknown>;
  supportedChannels: string[];
  currentVersion: AppVersionSummary | null;
  publishedVersions: AppVersionSummary[];
}

export type AppInstallationStatus =
  | "installed"
  | "configured"
  | "active"
  | "suspended"
  | "uninstalled";

export interface AppInstallationConfigVersion {
  id: string;
  version: number;
  schemaRef: string;
  schemaVersion: number;
  config: Record<string, unknown>;
  changeReason: string | null;
  createdBy: string;
  createdAt: string;
}

export interface AppInstallationEvent {
  id: string;
  eventType:
    | "installed"
    | "configured"
    | "version_changed"
    | "activated"
    | "suspended"
    | "reactivated"
    | "uninstalled";
  actorUserAccountId: string | null;
  detail: Record<string, unknown>;
  occurredAt: string;
}

export interface AppInstallationSummary {
  id: string;
  tenantId: string;
  businessId: string;
  businessName: string;
  appId: string;
  appKey: string;
  appName: string;
  appDescription: string;
  appCategory: string;
  appIconAsset: string | null;
  installedVersion: string;
  installedConfigSchemaRef: string;
  installedConfigSchemaVersion: number;
  latestVersion: string | null;
  updateAvailable: boolean;
  status: AppInstallationStatus;
  installedBy: string;
  installedAt: string;
  suspendedAt: string | null;
  uninstalledAt: string | null;
  currentConfigVersion: number | null;
  currentConfig: Record<string, unknown> | null;
  updatedAt: string;
}

export interface AppInstallationDetail extends AppInstallationSummary {
  configVersions: AppInstallationConfigVersion[];
  events: AppInstallationEvent[];
}
