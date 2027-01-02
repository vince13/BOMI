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

// ---------------------------------------------------------------------------
// WP02 — Deployment and placement framework
// ---------------------------------------------------------------------------

export type AppPlacementType =
  | "dedicated_page"
  | "page_section"
  | "navigation_item"
  | "embedded_component"
  | "contextual_action";

export type AppPlacementStatus =
  | "draft"
  | "configured"
  | "ready_for_publication"
  | "published"
  | "suspended"
  | "unpublished";

export interface AppChannelAdapterSummary {
  code: string;
  name: string;
  description: string;
  lifecycleStatus: "active" | "retired";
  supportedPlacementTypes: string[];
}

export interface AppChannelSummary {
  id: string;
  tenantId: string;
  businessId: string;
  businessName: string;
  storefrontId: string;
  storefrontName: string;
  storefrontSlug: string;
  primaryDomain: string | null;
  channelType: string;
  adapterCode: string;
  adapterName: string;
  status: "active" | "suspended" | "retired";
  supportedPlacementTypes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AvailableStorefrontSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  publicationState: string;
  primaryDomain: string | null;
  registeredChannelId: string | null;
}

export interface AppPlacementVersion {
  id: string;
  version: number;
  placementType: AppPlacementType;
  publicConfig: Record<string, unknown>;
  internalConfig: Record<string, unknown>;
  changeReason: string | null;
  createdBy: string;
  createdAt: string;
}

export interface AppPlacementEvent {
  id: string;
  eventType:
    | "created"
    | "configured"
    | "ready"
    | "published"
    | "suspended"
    | "unpublished";
  actorUserAccountId: string | null;
  detail: Record<string, unknown>;
  occurredAt: string;
}

export interface AppPlacementSummary {
  id: string;
  tenantId: string;
  businessId: string;
  installationId: string;
  appKey: string;
  appName: string;
  installationStatus: AppInstallationStatus;
  channelId: string;
  channelName: string;
  placementType: AppPlacementType;
  name: string;
  status: AppPlacementStatus;
  version: number;
  publicConfig: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  suspendedAt: string | null;
  unpublishedAt: string | null;
}

export interface AppPlacementDetail extends AppPlacementSummary {
  internalConfig: Record<string, unknown>;
  versions: AppPlacementVersion[];
  events: AppPlacementEvent[];
}

export interface AppDeploymentPlacement {
  placementId: string;
  placementType: AppPlacementType;
  name: string;
  placementVersion: number;
  publicConfig: Record<string, unknown>;
  app: {
    appKey: string;
    name: string;
    version: string;
    iconAsset: string | null;
    contractVersion: string;
  };
}

export interface AppDeploymentResponse {
  contractVersion: "v1";
  generatedAt: string;
  channel: {
    id: string;
    channelType: string;
    adapterCode: string;
    name: string;
    storefrontId: string;
    slug: string;
  };
  placements: AppDeploymentPlacement[];
}
