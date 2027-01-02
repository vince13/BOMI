import type {
  AppCatalogueEntry,
  AppInstallationConfigVersion,
  AppInstallationDetail,
  AppInstallationEvent,
  AppInstallationSummary,
  AppVersionSummary,
} from "@bomi/contracts";
import {
  appConfigSchemaForRef,
  type AppInstallationConfigUpdateInput,
  type AppInstallationCreateInput,
  type AppInstallationTransitionInput,
  type AppInstallationUpgradeInput,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { assertScopeWithinOperatingBusiness } from "../../organisation/application/operating-context-enforcement";
import { permissionGranted, requirePermission } from "../../organisation/application/require-permission";

export type AppsPermissionCode =
  | "apps.catalogue.read"
  | "apps.install"
  | "apps.manage"
  | "apps.configure"
  | "apps.placements.manage"
  | "apps.publish"
  | "apps.uninstall";

export async function requireAppsPermission(
  client: SessionQueryClient,
  permissionCode: AppsPermissionCode,
  businessId: string,
): Promise<void> {
  await requirePermission(client, {
    table: "apps_permission_grants",
    permissionCode,
    scopeType: "business",
    scopeId: businessId,
  });
}

export async function requireAnyAppsPermission(
  client: SessionQueryClient,
  permissionCodes: readonly AppsPermissionCode[],
  businessId: string,
): Promise<void> {
  await assertScopeWithinOperatingBusiness(client, "business", businessId);
  for (const permissionCode of permissionCodes) {
    if (
      await permissionGranted(client, {
        table: "apps_permission_grants",
        permissionCode,
        scopeType: "business",
        scopeId: businessId,
      })
    ) {
      return;
    }
  }
  throw new ApiException(403, "permission_denied", "Permission is not granted.");
}

export async function currentActorId(client: SessionQueryClient): Promise<string> {
  const result = await client.query<{ actor: string | null }>(
    "SELECT bomi.current_user_account_id() AS actor",
  );
  const actor = result.rows[0]?.actor;
  if (!actor) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  return actor;
}

export function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function isoRequired(value: unknown): string {
  return iso(value) ?? new Date(0).toISOString();
}

export function objectOrEmpty(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function appHubDatabaseError(error: unknown, fallbackMessage: string): never {
  const record =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  if (code === "42501") {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (code === "23505") {
    throw new ApiException(409, "installation_conflict", "A conflicting record already exists.");
  }
  if (code === "23503" || code === "23514" || code === "23502" || code === "22P02") {
    throw new ApiException(400, "validation_failed", fallbackMessage);
  }
  if (code === "40001") {
    throw new ApiException(409, "installation_conflict", "The record changed. Reload and retry.");
  }
  if (message.toLowerCase().includes("installation")) {
    throw new ApiException(400, "validation_failed", fallbackMessage);
  }
  throw error;
}

interface AppRow {
  [key: string]: unknown;
  id: string;
  app_key: string;
  name: string;
  description: string;
  icon_asset: string | null;
  publisher: string;
  origin: string;
  category: string;
  availability_status: string;
  lifecycle_status: string;
  installation_eligibility: unknown;
  supported_channels: unknown;
}

interface AppVersionRow {
  [key: string]: unknown;
  id: string;
  app_id: string;
  version: string;
  lifecycle_status: string;
  is_current: boolean;
  config_schema_ref: string;
  config_schema_version: number;
  required_permissions: unknown;
  supported_placement_types: unknown;
  contract_version: string;
}

interface InstallationRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  business_name: string;
  app_id: string;
  app_key: string;
  app_name: string;
  app_description: string;
  app_category: string;
  app_icon_asset: string | null;
  app_version_id: string;
  installed_version: string;
  installed_config_schema_ref: string;
  installed_config_schema_version: number;
  latest_version: string | null;
  status: string;
  installed_by: string;
  installed_at: unknown;
  suspended_at: unknown;
  uninstalled_at: unknown;
  updated_at: unknown;
  current_config_version: number | null;
  current_config: unknown;
}

const VERSION_COLUMNS = `
  id, app_id, version, lifecycle_status, is_current, config_schema_ref,
  config_schema_version, required_permissions, supported_placement_types, contract_version
`;

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function mapVersion(row: AppVersionRow): AppVersionSummary {
  return {
    id: row.id,
    version: row.version,
    lifecycleStatus: row.lifecycle_status as AppVersionSummary["lifecycleStatus"],
    isCurrent: row.is_current === true,
    configSchemaRef: row.config_schema_ref,
    configSchemaVersion: Number(row.config_schema_version),
    requiredPermissions: stringArray(row.required_permissions),
    supportedPlacementTypes: stringArray(row.supported_placement_types),
    contractVersion: row.contract_version,
  };
}

export async function listCatalogue(
  client: SessionQueryClient,
  businessId: string,
): Promise<AppCatalogueEntry[]> {
  await requireAppsPermission(client, "apps.catalogue.read", businessId);
  const apps = await client.query<AppRow>(
    `SELECT id, app_key, name, description, icon_asset, publisher, origin, category,
            availability_status, lifecycle_status, installation_eligibility, supported_channels
       FROM app_catalogue
      WHERE lifecycle_status = 'published'
        AND availability_status = 'available'
      ORDER BY name, app_key`,
  );
  if (apps.rows.length === 0) return [];
  const versions = await client.query<AppVersionRow>(
    `SELECT ${VERSION_COLUMNS}
       FROM app_versions
      WHERE lifecycle_status = 'published'
        AND app_id = ANY($1::uuid[])
      ORDER BY app_id, version DESC, id`,
    [apps.rows.map((row) => row.id)],
  );
  const versionsByApp = new Map<string, AppVersionRow[]>();
  for (const version of versions.rows) {
    const list = versionsByApp.get(version.app_id) ?? [];
    list.push(version);
    versionsByApp.set(version.app_id, list);
  }
  return apps.rows.map((app) => {
    const appVersions = versionsByApp.get(app.id) ?? [];
    const current = appVersions.find((version) => version.is_current) ?? null;
    return {
      id: app.id,
      appKey: app.app_key,
      name: app.name,
      description: app.description,
      iconAsset: app.icon_asset,
      publisher: app.publisher,
      origin: app.origin as AppCatalogueEntry["origin"],
      category: app.category,
      availabilityStatus: app.availability_status as AppCatalogueEntry["availabilityStatus"],
      lifecycleStatus: app.lifecycle_status as AppCatalogueEntry["lifecycleStatus"],
      installationEligibility: objectOrEmpty(app.installation_eligibility),
      supportedChannels: stringArray(app.supported_channels),
      currentVersion: current ? mapVersion(current) : null,
      publishedVersions: appVersions.map(mapVersion),
    };
  });
}

const INSTALLATION_SELECT = `
  SELECT installation.id, installation.tenant_id, installation.business_id,
         business.name AS business_name,
         installation.app_id, application.app_key, application.name AS app_name,
         application.description AS app_description, application.category AS app_category,
         application.icon_asset AS app_icon_asset, installation.app_version_id,
         installation.installed_version, installed_version_row.config_schema_ref AS installed_config_schema_ref,
         installed_version_row.config_schema_version AS installed_config_schema_version,
         latest.version AS latest_version,
         installation.status, installation.installed_by, installation.installed_at,
         installation.suspended_at, installation.uninstalled_at, installation.updated_at,
         current_config.version AS current_config_version,
         current_config.config AS current_config
    FROM app_installations AS installation
    JOIN app_catalogue AS application ON application.id = installation.app_id
    JOIN app_versions AS installed_version_row
      ON installed_version_row.id = installation.app_version_id
     AND installed_version_row.app_id = installation.app_id
    JOIN businesses AS business
      ON business.id = installation.business_id
     AND business.tenant_id = installation.tenant_id
    LEFT JOIN app_versions AS latest
      ON latest.app_id = application.id
     AND latest.is_current
     AND latest.lifecycle_status = 'published'
    LEFT JOIN LATERAL (
      SELECT config_version.version, config_version.config
        FROM app_installation_config_versions AS config_version
       WHERE config_version.tenant_id = installation.tenant_id
         AND config_version.installation_id = installation.id
       ORDER BY config_version.version DESC
       LIMIT 1
    ) AS current_config ON true
`;

function mapInstallation(row: InstallationRow): AppInstallationSummary {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    businessId: row.business_id,
    businessName: row.business_name,
    appId: row.app_id,
    appKey: row.app_key,
    appName: row.app_name,
    appDescription: row.app_description,
    appCategory: row.app_category,
    appIconAsset: row.app_icon_asset,
    installedVersion: row.installed_version,
    installedConfigSchemaRef: row.installed_config_schema_ref,
    installedConfigSchemaVersion: Number(row.installed_config_schema_version),
    latestVersion: row.latest_version,
    updateAvailable: Boolean(row.latest_version && row.latest_version !== row.installed_version),
    status: row.status as AppInstallationSummary["status"],
    installedBy: row.installed_by,
    installedAt: isoRequired(row.installed_at),
    suspendedAt: iso(row.suspended_at),
    uninstalledAt: iso(row.uninstalled_at),
    currentConfigVersion:
      row.current_config_version === null || row.current_config_version === undefined
        ? null
        : Number(row.current_config_version),
    currentConfig:
      row.current_config === null || row.current_config === undefined
        ? null
        : objectOrEmpty(row.current_config),
    updatedAt: isoRequired(row.updated_at),
  };
}

async function loadInstallationRow(
  client: SessionQueryClient,
  installationId: string,
): Promise<InstallationRow | null> {
  const result = await client.query<InstallationRow>(
    `${INSTALLATION_SELECT}
      WHERE installation.tenant_id = bomi.current_tenant_id()
        AND installation.id = $1::uuid`,
    [installationId],
  );
  return result.rows[0] ?? null;
}

async function loadInstallationDetailRow(
  client: SessionQueryClient,
  installationId: string,
): Promise<{ row: InstallationRow; detail: AppInstallationDetail }> {
  const row = await loadInstallationRow(client, installationId);
  if (!row) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  const [configs, events] = await Promise.all([
    client.query<{
      id: string;
      version: number;
      schema_ref: string;
      schema_version: number;
      config: unknown;
      change_reason: string | null;
      created_by: string;
      created_at: unknown;
    }>(
      `SELECT id, version, schema_ref, schema_version, config, change_reason, created_by, created_at
         FROM app_installation_config_versions
        WHERE tenant_id = bomi.current_tenant_id()
          AND installation_id = $1::uuid
        ORDER BY version DESC, id`,
      [installationId],
    ),
    client.query<{
      id: string;
      event_type: string;
      actor_user_account_id: string | null;
      detail: unknown;
      occurred_at: unknown;
    }>(
      `SELECT id, event_type, actor_user_account_id, detail, occurred_at
         FROM app_installation_events
        WHERE tenant_id = bomi.current_tenant_id()
          AND installation_id = $1::uuid
        ORDER BY occurred_at DESC, id DESC
        LIMIT 100`,
      [installationId],
    ),
  ]);
  const configVersions: AppInstallationConfigVersion[] = configs.rows.map((config) => ({
    id: config.id,
    version: Number(config.version),
    schemaRef: config.schema_ref,
    schemaVersion: Number(config.schema_version),
    config: objectOrEmpty(config.config),
    changeReason: config.change_reason,
    createdBy: config.created_by,
    createdAt: isoRequired(config.created_at),
  }));
  const history: AppInstallationEvent[] = events.rows.map((event) => ({
    id: event.id,
    eventType: event.event_type as AppInstallationEvent["eventType"],
    actorUserAccountId: event.actor_user_account_id,
    detail: objectOrEmpty(event.detail),
    occurredAt: isoRequired(event.occurred_at),
  }));
  return {
    row,
    detail: { ...mapInstallation(row), configVersions, events: history },
  };
}

export async function recordAudit(
  client: SessionQueryClient,
  input: {
    action: string;
    objectType: string;
    objectId: string | null;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  await client.query("SELECT bomi.record_app_hub_audit($1, $2, $3::uuid, $4::jsonb)", [
    input.action,
    input.objectType,
    input.objectId,
    JSON.stringify(input.payload),
  ]);
}

async function insertEvent(
  client: SessionQueryClient,
  input: {
    tenantId: string;
    businessId: string;
    installationId: string;
    eventType: AppInstallationEvent["eventType"];
    actorId: string;
    detail?: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO app_installation_events
       (tenant_id, business_id, installation_id, event_type, actor_user_account_id, detail)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, $6::jsonb)`,
    [
      input.tenantId,
      input.businessId,
      input.installationId,
      input.eventType,
      input.actorId,
      JSON.stringify(input.detail ?? {}),
    ],
  );
}

function parseConfig(
  schemaRef: string,
  rawConfig: unknown,
  context: { existing?: boolean } = {},
): Record<string, unknown> {
  const schema = appConfigSchemaForRef(schemaRef);
  if (!schema) {
    throw new ApiException(
      503,
      "configuration_schema_unavailable",
      "This application version has no configuration validator.",
    );
  }
  const parsed = schema.safeParse(rawConfig);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path?.join(".") || "config";
    const detail = issue?.message ?? "is invalid";
    throw new ApiException(
      400,
      "configuration_invalid",
      context.existing
        ? `Existing configuration is not valid for the target version (${path}: ${detail}). Supply a compatible configuration.`
        : `Configuration is not valid (${path}: ${detail}).`,
    );
  }
  return objectOrEmpty(parsed.data);
}

function changedConfigFields(
  previous: Record<string, unknown> | null,
  next: Record<string, unknown>,
): string[] {
  const keys = new Set([...Object.keys(previous ?? {}), ...Object.keys(next)]);
  return [...keys]
    .filter((key) => JSON.stringify(previous?.[key]) !== JSON.stringify(next[key]))
    .sort();
}

async function loadLatestConfig(
  client: SessionQueryClient,
  installationId: string,
): Promise<{ version: number; config: Record<string, unknown> } | null> {
  const result = await client.query<{ version: number; config: unknown }>(
    `SELECT version, config
       FROM app_installation_config_versions
      WHERE tenant_id = bomi.current_tenant_id()
        AND installation_id = $1::uuid
      ORDER BY version DESC
      LIMIT 1`,
    [installationId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { version: Number(row.version), config: objectOrEmpty(row.config) };
}

async function loadVersionRow(
  client: SessionQueryClient,
  appId: string,
  input: { version?: string } = {},
): Promise<AppVersionRow> {
  const result = input.version
    ? await client.query<AppVersionRow>(
        `SELECT ${VERSION_COLUMNS}
           FROM app_versions
          WHERE app_id = $1::uuid
            AND version = $2
            AND lifecycle_status = 'published'`,
        [appId, input.version],
      )
    : await client.query<AppVersionRow>(
        `SELECT ${VERSION_COLUMNS}
           FROM app_versions
          WHERE app_id = $1::uuid
            AND is_current
            AND lifecycle_status = 'published'`,
        [appId],
      );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(
      404,
      "app_version_not_available",
      "Requested application version is not available.",
    );
  }
  return row;
}

async function loadAppForKey(client: SessionQueryClient, appKey: string): Promise<AppRow> {
  const result = await client.query<AppRow>(
    `SELECT id, app_key, name, description, icon_asset, publisher, origin, category,
            availability_status, lifecycle_status, installation_eligibility, supported_channels
       FROM app_catalogue
      WHERE app_key = $1`,
    [appKey],
  );
  const app = result.rows[0];
  if (
    !app ||
    app.lifecycle_status !== "published" ||
    app.availability_status !== "available"
  ) {
    throw new ApiException(404, "app_not_available", "Application is not available.");
  }
  return app;
}

export async function listInstallations(
  client: SessionQueryClient,
  businessId: string,
): Promise<AppInstallationSummary[]> {
  await requireAppsPermission(client, "apps.manage", businessId);
  const result = await client.query<InstallationRow>(
    `${INSTALLATION_SELECT}
      WHERE installation.tenant_id = bomi.current_tenant_id()
        AND installation.business_id = $1::uuid
      ORDER BY application.name, installation.installed_at DESC, installation.id`,
    [businessId],
  );
  return result.rows.map(mapInstallation);
}

export async function getInstallation(
  client: SessionQueryClient,
  installationId: string,
): Promise<AppInstallationDetail> {
  const initial = await loadInstallationRow(client, installationId);
  if (!initial) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAnyAppsPermission(
    client,
    ["apps.manage", "apps.configure"],
    initial.business_id,
  );
  return (await loadInstallationDetailRow(client, installationId)).detail;
}

export async function installApplication(
  client: SessionQueryClient,
  input: AppInstallationCreateInput,
): Promise<AppInstallationDetail> {
  await requireAppsPermission(client, "apps.install", input.businessId);
  if (input.config !== undefined) {
    await requireAppsPermission(client, "apps.configure", input.businessId);
  }
  const app = await loadAppForKey(client, input.appKey);
  const version = await loadVersionRow(client, app.id, { version: input.version });
  const existing = await client.query<{ id: string }>(
    `SELECT id
       FROM app_installations
      WHERE tenant_id = bomi.current_tenant_id()
        AND business_id = $1::uuid
        AND app_id = $2::uuid
        AND status <> 'uninstalled'
      LIMIT 1`,
    [input.businessId, app.id],
  );
  if (existing.rows[0]) {
    throw new ApiException(
      409,
      "installation_exists",
      "This application is already installed for the business.",
    );
  }
  const config =
    input.config === undefined
      ? null
      : parseConfig(version.config_schema_ref, input.config);
  const actor = await currentActorId(client);
  let installationId: string;
  let tenantId: string;
  try {
    const inserted = await client.query<{ id: string; tenant_id: string }>(
      `INSERT INTO app_installations
         (tenant_id, business_id, app_id, app_version_id, installed_version, status, installed_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6::uuid)
       RETURNING id, tenant_id`,
      [
        input.businessId,
        app.id,
        version.id,
        version.version,
        config ? "configured" : "installed",
        actor,
      ],
    );
    installationId = inserted.rows[0]?.id ?? "";
    tenantId = inserted.rows[0]?.tenant_id ?? "";
    if (!installationId || !tenantId) {
      throw new ApiException(503, "installation_not_created", "The installation could not be created.");
    }
    if (config) {
      await client.query(
        `INSERT INTO app_installation_config_versions
           (tenant_id, business_id, installation_id, version, schema_ref, schema_version,
            config, change_reason, created_by)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, 1, $3, $4, $5::jsonb, $6, $7::uuid)`,
        [
          input.businessId,
          installationId,
          version.config_schema_ref,
          version.config_schema_version,
          JSON.stringify(config),
          input.changeReason ?? null,
          actor,
        ],
      );
    }
    await insertEvent(client, {
      tenantId,
      businessId: input.businessId,
      installationId,
      eventType: "installed",
      actorId: actor,
      detail: {
        appKey: app.app_key,
        version: version.version,
        configVersion: config ? 1 : null,
        reason: input.changeReason ?? null,
      },
    });
    if (config) {
      await insertEvent(client, {
        tenantId,
        businessId: input.businessId,
        installationId,
        eventType: "configured",
        actorId: actor,
        detail: { configVersion: 1, schemaRef: version.config_schema_ref },
      });
    }
    await recordAudit(client, {
      action: "app.installed",
      objectType: "app_installation",
      objectId: installationId,
      payload: {
        businessId: input.businessId,
        appKey: app.app_key,
        appId: app.id,
        version: version.version,
        configVersion: config ? 1 : null,
        reason: input.changeReason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The application installation request is not valid.");
  }
  return (await loadInstallationDetailRow(client, installationId)).detail;
}

export async function updateInstallationConfig(
  client: SessionQueryClient,
  installationId: string,
  input: AppInstallationConfigUpdateInput,
): Promise<AppInstallationDetail> {
  const row = await loadInstallationRow(client, installationId);
  if (!row) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAppsPermission(client, "apps.configure", row.business_id);
  if (row.status === "uninstalled") {
    throw new ApiException(
      409,
      "invalid_installation_state",
      "An uninstalled application cannot be configured.",
    );
  }
  if (row.status === "suspended") {
    throw new ApiException(
      409,
      "invalid_installation_state",
      "A suspended application cannot be configured.",
    );
  }
  const versionResult = await client.query<{
    config_schema_ref: string;
    config_schema_version: number;
  }>(
    `SELECT config_schema_ref, config_schema_version
       FROM app_versions
      WHERE app_id = $1::uuid
        AND id = $2::uuid`,
    [row.app_id, row.app_version_id],
  );
  const version = versionResult.rows[0];
  if (!version) {
    throw new ApiException(
      503,
      "application_version_unavailable",
      "The installed application version metadata is unavailable.",
    );
  }
  const config = parseConfig(version.config_schema_ref, input.config);
  const previous = await loadLatestConfig(client, installationId);
  const nextVersion = (previous?.version ?? 0) + 1;
  const actor = await currentActorId(client);
  try {
    await client.query(
      `INSERT INTO app_installation_config_versions
         (tenant_id, business_id, installation_id, version, schema_ref, schema_version,
          config, change_reason, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6::jsonb, $7, $8::uuid)`,
      [
        row.business_id,
        installationId,
        nextVersion,
        version.config_schema_ref,
        version.config_schema_version,
        JSON.stringify(config),
        input.changeReason ?? null,
        actor,
      ],
    );
    await client.query(
      `UPDATE app_installations
          SET status = CASE WHEN status = 'installed' THEN 'configured' ELSE status END,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [installationId],
    );
    await insertEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      installationId,
      eventType: "configured",
      actorId: actor,
      detail: {
        configVersion: nextVersion,
        schemaRef: version.config_schema_ref,
        changedFields: changedConfigFields(previous?.config ?? null, config),
        reason: input.changeReason ?? null,
      },
    });
    await recordAudit(client, {
      action: "app.configuration_updated",
      objectType: "app_installation",
      objectId: installationId,
      payload: {
        businessId: row.business_id,
        appKey: row.app_key,
        installationId,
        configVersion: nextVersion,
        schemaRef: version.config_schema_ref,
        changedFields: changedConfigFields(previous?.config ?? null, config),
        reason: input.changeReason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The configuration update is not valid.");
  }
  return (await loadInstallationDetailRow(client, installationId)).detail;
}

export async function upgradeInstallation(
  client: SessionQueryClient,
  installationId: string,
  input: AppInstallationUpgradeInput,
): Promise<AppInstallationDetail> {
  const row = await loadInstallationRow(client, installationId);
  if (!row) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAppsPermission(client, "apps.configure", row.business_id);
  if (!["installed", "configured", "active"].includes(row.status)) {
    throw new ApiException(
      409,
      "invalid_installation_state",
      "This application cannot be upgraded in its current state.",
    );
  }
  if (input.version === row.installed_version) {
    throw new ApiException(400, "version_unchanged", "The application is already on that version.");
  }
  const target = await loadVersionRow(client, row.app_id, { version: input.version });
  const previous = await loadLatestConfig(client, installationId);
  let nextConfig: Record<string, unknown> | null = null;
  let configVersionToRecord: number | null = null;
  if (input.config !== undefined) {
    nextConfig = parseConfig(target.config_schema_ref, input.config);
    configVersionToRecord = (previous?.version ?? 0) + 1;
  } else if (previous) {
    parseConfig(target.config_schema_ref, previous.config, { existing: true });
  }
  const actor = await currentActorId(client);
  try {
    if (nextConfig) {
      await client.query(
        `INSERT INTO app_installation_config_versions
           (tenant_id, business_id, installation_id, version, schema_ref, schema_version,
            config, change_reason, created_by)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6::jsonb, $7, $8::uuid)`,
        [
          row.business_id,
          installationId,
          configVersionToRecord,
          target.config_schema_ref,
          target.config_schema_version,
          JSON.stringify(nextConfig),
          input.changeReason ?? null,
          actor,
        ],
      );
    }
    const nextStatus =
      row.status === "installed" && (nextConfig || previous) ? "configured" : row.status;
    await client.query(
      `UPDATE app_installations
          SET app_version_id = $2::uuid,
              installed_version = $3,
              status = $4,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [installationId, target.id, target.version, nextStatus],
    );
    await insertEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      installationId,
      eventType: "version_changed",
      actorId: actor,
      detail: {
        fromVersion: row.installed_version,
        toVersion: target.version,
        configVersion: configVersionToRecord ?? previous?.version ?? null,
        changedFields: nextConfig
          ? changedConfigFields(previous?.config ?? null, nextConfig)
          : [],
        reason: input.changeReason ?? null,
      },
    });
    await recordAudit(client, {
      action: "app.version_changed",
      objectType: "app_installation",
      objectId: installationId,
      payload: {
        businessId: row.business_id,
        appKey: row.app_key,
        installationId,
        fromVersion: row.installed_version,
        toVersion: target.version,
        configVersion: configVersionToRecord ?? previous?.version ?? null,
        reason: input.changeReason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The application version upgrade is not valid.");
  }
  return (await loadInstallationDetailRow(client, installationId)).detail;
}

function assertInstallationState(
  current: string,
  allowed: readonly string[],
  message: string,
): void {
  if (!allowed.includes(current)) {
    throw new ApiException(409, "invalid_installation_state", message);
  }
}

export async function activateInstallation(
  client: SessionQueryClient,
  installationId: string,
  input: AppInstallationTransitionInput,
): Promise<AppInstallationDetail> {
  const row = await loadInstallationRow(client, installationId);
  if (!row) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAppsPermission(client, "apps.manage", row.business_id);
  assertInstallationState(
    row.status,
    ["configured"],
    row.status === "installed"
      ? "Configure the application before activating it."
      : "Only a configured application can be activated.",
  );
  if (row.current_config_version === null) {
    throw new ApiException(409, "configuration_required", "Configure the application before activating it.");
  }
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_installations
          SET status = 'active',
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [installationId],
    );
    await insertEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      installationId,
      eventType: "activated",
      actorId: actor,
      detail: { version: row.installed_version, reason: input.reason ?? null },
    });
    await recordAudit(client, {
      action: "app.activated",
      objectType: "app_installation",
      objectId: installationId,
      payload: {
        businessId: row.business_id,
        appKey: row.app_key,
        installationId,
        version: row.installed_version,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The application could not be activated.");
  }
  return (await loadInstallationDetailRow(client, installationId)).detail;
}

export async function suspendInstallation(
  client: SessionQueryClient,
  installationId: string,
  input: AppInstallationTransitionInput,
): Promise<AppInstallationDetail> {
  const row = await loadInstallationRow(client, installationId);
  if (!row) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAppsPermission(client, "apps.manage", row.business_id);
  assertInstallationState(row.status, ["active"], "Only an active application can be suspended.");
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_installations
          SET status = 'suspended',
              suspended_at = now(),
              suspended_by = $2::uuid,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [installationId, actor],
    );
    await insertEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      installationId,
      eventType: "suspended",
      actorId: actor,
      detail: { reason: input.reason ?? null },
    });
    await recordAudit(client, {
      action: "app.suspended",
      objectType: "app_installation",
      objectId: installationId,
      payload: {
        businessId: row.business_id,
        appKey: row.app_key,
        installationId,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The application could not be suspended.");
  }
  return (await loadInstallationDetailRow(client, installationId)).detail;
}

export async function reactivateInstallation(
  client: SessionQueryClient,
  installationId: string,
  input: AppInstallationTransitionInput,
): Promise<AppInstallationDetail> {
  const row = await loadInstallationRow(client, installationId);
  if (!row) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAppsPermission(client, "apps.manage", row.business_id);
  assertInstallationState(row.status, ["suspended"], "Only a suspended application can be reactivated.");
  if (row.current_config_version === null) {
    throw new ApiException(409, "configuration_required", "Configure the application before reactivating it.");
  }
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_installations
          SET status = 'active',
              suspended_at = NULL,
              suspended_by = NULL,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [installationId],
    );
    await insertEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      installationId,
      eventType: "reactivated",
      actorId: actor,
      detail: { reason: input.reason ?? null },
    });
    await recordAudit(client, {
      action: "app.reactivated",
      objectType: "app_installation",
      objectId: installationId,
      payload: {
        businessId: row.business_id,
        appKey: row.app_key,
        installationId,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The application could not be reactivated.");
  }
  return (await loadInstallationDetailRow(client, installationId)).detail;
}

export async function uninstallInstallation(
  client: SessionQueryClient,
  installationId: string,
  input: AppInstallationTransitionInput,
): Promise<AppInstallationDetail> {
  const row = await loadInstallationRow(client, installationId);
  if (!row) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAppsPermission(client, "apps.uninstall", row.business_id);
  assertInstallationState(
    row.status,
    ["installed", "configured", "active", "suspended"],
    "This application is already uninstalled.",
  );
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_installations
          SET status = 'uninstalled',
              uninstalled_at = now(),
              uninstalled_by = $2::uuid,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [installationId, actor],
    );
    await insertEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      installationId,
      eventType: "uninstalled",
      actorId: actor,
      detail: { reason: input.reason ?? null, dataRetained: true },
    });
    await recordAudit(client, {
      action: "app.uninstalled",
      objectType: "app_installation",
      objectId: installationId,
      payload: {
        businessId: row.business_id,
        appKey: row.app_key,
        installationId,
        dataRetained: true,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The application could not be uninstalled.");
  }
  return (await loadInstallationDetailRow(client, installationId)).detail;
}
