import type {
  AppChannelAdapterSummary,
  AppChannelSummary,
  AppDeploymentResponse,
  AppPlacementDetail,
  AppPlacementEvent,
  AppPlacementSummary,
  AppPlacementVersion,
  AvailableStorefrontSummary,
} from "@bomi/contracts";
import {
  placementInternalConfigSchema,
  placementPublicConfigSchemaForType,
  type AppChannelCapabilitiesUpdateInput,
  type AppChannelRegisterInput,
  type AppPlacementConfigUpdateInput,
  type AppPlacementCreateInput,
  type AppPlacementTransitionInput,
  type PlacementType,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  appHubDatabaseError,
  currentActorId,
  iso,
  isoRequired,
  objectOrEmpty,
  recordAudit,
  requireAnyAppsPermission,
  requireAppsPermission,
} from "./app-hub";

interface ChannelRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  business_name: string;
  storefront_id: string;
  storefront_name: string;
  storefront_slug: string;
  primary_domain: string | null;
  channel_type: string;
  adapter_code: string;
  adapter_name: string;
  status: string;
  created_at: unknown;
  updated_at: unknown;
  supported_placement_types: unknown;
}

interface AdapterRow {
  [key: string]: unknown;
  code: string;
  name: string;
  description: string;
  lifecycle_status: string;
  supported_placement_types: unknown;
}

interface PlacementRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  installation_id: string;
  channel_id: string;
  app_key: string;
  app_name: string;
  installation_status: string;
  channel_name: string;
  placement_type: string;
  name: string;
  status: string;
  version: number;
  public_config: unknown;
  internal_config: unknown;
  created_at: unknown;
  updated_at: unknown;
  published_at: unknown;
  suspended_at: unknown;
  unpublished_at: unknown;
}

const CHANNEL_SELECT = `
  SELECT channel.id, channel.tenant_id, channel.business_id,
         business.name AS business_name,
         channel.storefront_id, storefront.name AS storefront_name,
         storefront.slug AS storefront_slug,
         primary_domain.hostname AS primary_domain,
         channel.channel_type, channel.adapter_code,
         adapter.name AS adapter_name, channel.status,
         channel.created_at, channel.updated_at,
         COALESCE((
           SELECT array_agg(capability.placement_type ORDER BY capability.placement_type)
             FROM app_channel_placement_capabilities AS capability
            WHERE capability.channel_id = channel.id
              AND capability.tenant_id = channel.tenant_id
              AND capability.enabled = true
         ), ARRAY[]::text[]) AS supported_placement_types
    FROM app_channels AS channel
    JOIN businesses AS business
      ON business.id = channel.business_id
     AND business.tenant_id = channel.tenant_id
    JOIN commerce_storefronts AS storefront
      ON storefront.id = channel.storefront_id
     AND storefront.tenant_id = channel.tenant_id
    JOIN app_channel_adapters AS adapter ON adapter.code = channel.adapter_code
    LEFT JOIN LATERAL (
      SELECT domain.hostname
        FROM commerce_storefront_domains AS domain
       WHERE domain.tenant_id = channel.tenant_id
         AND domain.storefront_id = channel.storefront_id
         AND domain.status = 'active'
       ORDER BY domain.is_primary DESC, domain.created_at
       LIMIT 1
    ) AS primary_domain ON true
`;

const PLACEMENT_SELECT = `
  SELECT placement.id, placement.tenant_id, placement.business_id,
         placement.installation_id, placement.channel_id,
         application.app_key, application.name AS app_name,
         installation.status AS installation_status,
         storefront.name AS channel_name,
         placement.placement_type, placement.name, placement.status, placement.version,
         placement.public_config, placement.internal_config,
         placement.created_at, placement.updated_at,
         placement.published_at, placement.suspended_at, placement.unpublished_at
    FROM app_placements AS placement
    JOIN app_installations AS installation
      ON installation.id = placement.installation_id
     AND installation.tenant_id = placement.tenant_id
    JOIN app_catalogue AS application ON application.id = installation.app_id
    JOIN app_channels AS channel
      ON channel.id = placement.channel_id
     AND channel.tenant_id = placement.tenant_id
    JOIN commerce_storefronts AS storefront
      ON storefront.id = channel.storefront_id
     AND storefront.tenant_id = channel.tenant_id
`;

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function mapChannel(row: ChannelRow): AppChannelSummary {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    businessId: row.business_id,
    businessName: row.business_name,
    storefrontId: row.storefront_id,
    storefrontName: row.storefront_name,
    storefrontSlug: row.storefront_slug,
    primaryDomain: row.primary_domain,
    channelType: row.channel_type,
    adapterCode: row.adapter_code,
    adapterName: row.adapter_name,
    status: row.status as AppChannelSummary["status"],
    supportedPlacementTypes: stringArray(row.supported_placement_types),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapPlacement(row: PlacementRow): AppPlacementSummary {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    businessId: row.business_id,
    installationId: row.installation_id,
    appKey: row.app_key,
    appName: row.app_name,
    installationStatus: row.installation_status as AppPlacementSummary["installationStatus"],
    channelId: row.channel_id,
    channelName: row.channel_name,
    placementType: row.placement_type as PlacementType,
    name: row.name,
    status: row.status as AppPlacementSummary["status"],
    version: Number(row.version),
    publicConfig: objectOrEmpty(row.public_config),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
    publishedAt: iso(row.published_at),
    suspendedAt: iso(row.suspended_at),
    unpublishedAt: iso(row.unpublished_at),
  };
}

async function loadAdapterRow(
  client: SessionQueryClient,
  adapterCode: string,
): Promise<AdapterRow | null> {
  const result = await client.query<AdapterRow>(
    `SELECT code, name, description, lifecycle_status, supported_placement_types
       FROM app_channel_adapters
      WHERE code = $1`,
    [adapterCode],
  );
  return result.rows[0] ?? null;
}

async function loadChannelRow(
  client: SessionQueryClient,
  channelId: string,
): Promise<ChannelRow | null> {
  const result = await client.query<ChannelRow>(
    `${CHANNEL_SELECT}
      WHERE channel.tenant_id = bomi.current_tenant_id()
        AND channel.id = $1::uuid`,
    [channelId],
  );
  return result.rows[0] ?? null;
}

async function loadPlacementRow(
  client: SessionQueryClient,
  placementId: string,
): Promise<PlacementRow | null> {
  const result = await client.query<PlacementRow>(
    `${PLACEMENT_SELECT}
      WHERE placement.tenant_id = bomi.current_tenant_id()
        AND placement.id = $1::uuid`,
    [placementId],
  );
  return result.rows[0] ?? null;
}

function validateAdapterPlacementTypes(
  adapter: AdapterRow,
  requested: readonly string[],
): void {
  const supported = stringArray(adapter.supported_placement_types);
  const unsupported = requested.filter((type) => !supported.includes(type));
  if (unsupported.length > 0) {
    throw new ApiException(
      400,
      "placement_type_not_supported",
      `This channel adapter does not support placement type: ${unsupported.join(", ")}.`,
    );
  }
}

export async function listChannelAdapters(
  client: SessionQueryClient,
  businessId: string,
): Promise<AppChannelAdapterSummary[]> {
  await requireAnyAppsPermission(
    client,
    ["apps.catalogue.read", "apps.placements.manage", "apps.manage"],
    businessId,
  );
  const result = await client.query<AdapterRow>(
    `SELECT code, name, description, lifecycle_status, supported_placement_types
       FROM app_channel_adapters
      ORDER BY name, code`,
  );
  return result.rows.map((row) => ({
    code: row.code,
    name: row.name,
    description: row.description,
    lifecycleStatus: row.lifecycle_status as AppChannelAdapterSummary["lifecycleStatus"],
    supportedPlacementTypes: stringArray(row.supported_placement_types),
  }));
}

export async function listAvailableStorefronts(
  client: SessionQueryClient,
  businessId: string,
): Promise<AvailableStorefrontSummary[]> {
  await requireAppsPermission(client, "apps.placements.manage", businessId);
  const result = await client.query<{
    id: string;
    name: string;
    slug: string;
    status: string;
    publication_state: string;
    primary_domain: string | null;
    registered_channel_id: string | null;
  }>(
    `SELECT storefront.id, storefront.name, storefront.slug, storefront.status,
            storefront.publication_state,
            primary_domain.hostname AS primary_domain,
            channel.id AS registered_channel_id
       FROM commerce_storefronts AS storefront
       LEFT JOIN app_channels AS channel
         ON channel.storefront_id = storefront.id
        AND channel.tenant_id = storefront.tenant_id
       LEFT JOIN LATERAL (
         SELECT domain.hostname
           FROM commerce_storefront_domains AS domain
          WHERE domain.tenant_id = storefront.tenant_id
            AND domain.storefront_id = storefront.id
            AND domain.status = 'active'
          ORDER BY domain.is_primary DESC, domain.created_at
          LIMIT 1
       ) AS primary_domain ON true
      WHERE storefront.tenant_id = bomi.current_tenant_id()
        AND storefront.business_id = $1::uuid
        AND storefront.status <> 'archived'
      ORDER BY storefront.name, storefront.id`,
    [businessId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    publicationState: row.publication_state,
    primaryDomain: row.primary_domain,
    registeredChannelId: row.registered_channel_id,
  }));
}

export async function listChannels(
  client: SessionQueryClient,
  businessId: string,
): Promise<AppChannelSummary[]> {
  await requireAnyAppsPermission(
    client,
    ["apps.placements.manage", "apps.publish", "apps.manage"],
    businessId,
  );
  const result = await client.query<ChannelRow>(
    `${CHANNEL_SELECT}
      WHERE channel.tenant_id = bomi.current_tenant_id()
        AND channel.business_id = $1::uuid
      ORDER BY storefront.name, channel.id`,
    [businessId],
  );
  return result.rows.map(mapChannel);
}

export async function registerChannel(
  client: SessionQueryClient,
  input: AppChannelRegisterInput,
): Promise<AppChannelSummary> {
  await requireAppsPermission(client, "apps.placements.manage", input.businessId);
  const storefront = await client.query<{ id: string; status: string }>(
    `SELECT id, status
       FROM commerce_storefronts
      WHERE tenant_id = bomi.current_tenant_id()
        AND business_id = $1::uuid
        AND id = $2::uuid`,
    [input.businessId, input.storefrontId],
  );
  const storefrontRow = storefront.rows[0];
  if (!storefrontRow) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found for this business.");
  }
  if (storefrontRow.status === "archived") {
    throw new ApiException(
      400,
      "validation_failed",
      "An archived storefront cannot be registered as an application channel.",
    );
  }
  const adapter = await loadAdapterRow(client, input.adapterCode);
  if (!adapter || adapter.lifecycle_status !== "active") {
    throw new ApiException(
      400,
      "channel_adapter_not_available",
      "The selected channel adapter is not available.",
    );
  }
  validateAdapterPlacementTypes(adapter, input.supportedPlacementTypes);
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM app_channels WHERE storefront_id = $1::uuid LIMIT 1`,
    [input.storefrontId],
  );
  if (existing.rows[0]) {
    throw new ApiException(409, "channel_exists", "This storefront is already registered as a channel.");
  }
  const actor = await currentActorId(client);
  let channelId: string;
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO app_channels
         (tenant_id, business_id, storefront_id, channel_type, adapter_code, status, registered_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, 'storefront', $3, 'active', $4::uuid)
       RETURNING id`,
      [input.businessId, input.storefrontId, input.adapterCode, actor],
    );
    channelId = inserted.rows[0]?.id ?? "";
    if (!channelId) {
      throw new ApiException(503, "channel_not_created", "The channel could not be registered.");
    }
    const adapterTypes = stringArray(adapter.supported_placement_types);
    await client.query(
      `INSERT INTO app_channel_placement_capabilities
         (tenant_id, business_id, channel_id, placement_type, enabled)
       SELECT bomi.current_tenant_id(), $1::uuid, $2::uuid, adapter_type.placement_type,
              adapter_type.placement_type = ANY($3::text[])
         FROM unnest($4::text[]) AS adapter_type(placement_type)`,
      [input.businessId, channelId, input.supportedPlacementTypes, adapterTypes],
    );
    await recordAudit(client, {
      action: "app.channel_registered",
      objectType: "app_channel",
      objectId: channelId,
      payload: {
        businessId: input.businessId,
        storefrontId: input.storefrontId,
        adapterCode: input.adapterCode,
        supportedPlacementTypes: input.supportedPlacementTypes,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The channel registration request is not valid.");
  }
  const loaded = await loadChannelRow(client, channelId);
  if (!loaded) {
    throw new ApiException(404, "channel_not_found", "Channel was not found.");
  }
  return mapChannel(loaded);
}

export async function updateChannelCapabilities(
  client: SessionQueryClient,
  channelId: string,
  input: AppChannelCapabilitiesUpdateInput,
): Promise<AppChannelSummary> {
  const row = await loadChannelRow(client, channelId);
  if (!row) {
    throw new ApiException(404, "channel_not_found", "Channel was not found.");
  }
  await requireAppsPermission(client, "apps.placements.manage", row.business_id);
  const adapter = await loadAdapterRow(client, row.adapter_code);
  if (!adapter || adapter.lifecycle_status !== "active") {
    throw new ApiException(
      409,
      "channel_adapter_not_available",
      "The channel adapter for this channel is not available.",
    );
  }
  validateAdapterPlacementTypes(adapter, input.supportedPlacementTypes);
  const adapterTypes = stringArray(adapter.supported_placement_types);
  try {
    await client.query(
      `INSERT INTO app_channel_placement_capabilities
         (tenant_id, business_id, channel_id, placement_type, enabled)
       SELECT bomi.current_tenant_id(), $1::uuid, $2::uuid, adapter_type.placement_type,
              adapter_type.placement_type = ANY($3::text[])
         FROM unnest($4::text[]) AS adapter_type(placement_type)
       ON CONFLICT (channel_id, placement_type)
       DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = now()`,
      [row.business_id, channelId, input.supportedPlacementTypes, adapterTypes],
    );
    await recordAudit(client, {
      action: "app.channel_capabilities_updated",
      objectType: "app_channel",
      objectId: channelId,
      payload: {
        businessId: row.business_id,
        supportedPlacementTypes: input.supportedPlacementTypes,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The channel capability update is not valid.");
  }
  const loaded = await loadChannelRow(client, channelId);
  if (!loaded) {
    throw new ApiException(404, "channel_not_found", "Channel was not found.");
  }
  return mapChannel(loaded);
}

function parsePlacementPublicConfig(
  placementType: PlacementType,
  rawConfig: unknown,
): Record<string, unknown> {
  const schema = placementPublicConfigSchemaForType(placementType);
  const parsed = schema.safeParse(rawConfig);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path?.join(".") || "config";
    throw new ApiException(
      400,
      "placement_configuration_invalid",
      `Placement configuration is not valid (${path}: ${issue?.message ?? "is invalid"}).`,
    );
  }
  return objectOrEmpty(parsed.data);
}

function parsePlacementInternalConfig(rawConfig: unknown): Record<string, unknown> {
  const parsed = placementInternalConfigSchema.safeParse(rawConfig ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path?.join(".") || "internalConfig";
    throw new ApiException(
      400,
      "placement_configuration_invalid",
      `Internal placement configuration is not valid (${path}: ${issue?.message ?? "is invalid"}).`,
    );
  }
  return objectOrEmpty(parsed.data);
}

function changedConfigFields(
  previousPublic: Record<string, unknown> | null,
  nextPublic: Record<string, unknown>,
  previousInternal: Record<string, unknown> | null,
  nextInternal: Record<string, unknown>,
): string[] {
  const publicKeys = new Set([...Object.keys(previousPublic ?? {}), ...Object.keys(nextPublic)]);
  const internalKeys = new Set([
    ...Object.keys(previousInternal ?? {}),
    ...Object.keys(nextInternal),
  ]);
  const changed: string[] = [];
  for (const key of publicKeys) {
    if (JSON.stringify(previousPublic?.[key]) !== JSON.stringify(nextPublic[key])) {
      changed.push(key);
    }
  }
  for (const key of internalKeys) {
    if (JSON.stringify(previousInternal?.[key]) !== JSON.stringify(nextInternal[key])) {
      changed.push(`internalConfig.${key}`);
    }
  }
  return changed.sort();
}

async function assertPlacementCompatible(
  client: SessionQueryClient,
  installationId: string,
  channelId: string,
  placementType: PlacementType,
): Promise<void> {
  const result = await client.query<{ ok: boolean }>(
    `SELECT bomi.app_placement_compatible($1::uuid, $2::uuid, $3) AS ok`,
    [installationId, channelId, placementType],
  );
  if (result.rows[0]?.ok !== true) {
    throw new ApiException(
      400,
      "placement_not_compatible",
      "This placement type is not compatible with the installed application version and channel capabilities.",
    );
  }
}

async function insertPlacementEvent(
  client: SessionQueryClient,
  input: {
    tenantId: string;
    businessId: string;
    placementId: string;
    eventType: AppPlacementEvent["eventType"];
    actorId: string;
    detail?: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO app_placement_events
       (tenant_id, business_id, placement_id, event_type, actor_user_account_id, detail)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, $6::jsonb)`,
    [
      input.tenantId,
      input.businessId,
      input.placementId,
      input.eventType,
      input.actorId,
      JSON.stringify(input.detail ?? {}),
    ],
  );
}

async function loadPlacementDetail(
  client: SessionQueryClient,
  placementId: string,
): Promise<AppPlacementDetail> {
  const row = await loadPlacementRow(client, placementId);
  if (!row) {
    throw new ApiException(404, "placement_not_found", "Application placement was not found.");
  }
  const [versions, events] = await Promise.all([
    client.query<{
      id: string;
      version: number;
      placement_type: string;
      public_config: unknown;
      internal_config: unknown;
      change_reason: string | null;
      created_by: string;
      created_at: unknown;
    }>(
      `SELECT id, version, placement_type, public_config, internal_config,
              change_reason, created_by, created_at
         FROM app_placement_versions
        WHERE tenant_id = bomi.current_tenant_id()
          AND placement_id = $1::uuid
        ORDER BY version DESC, id`,
      [placementId],
    ),
    client.query<{
      id: string;
      event_type: string;
      actor_user_account_id: string | null;
      detail: unknown;
      occurred_at: unknown;
    }>(
      `SELECT id, event_type, actor_user_account_id, detail, occurred_at
         FROM app_placement_events
        WHERE tenant_id = bomi.current_tenant_id()
          AND placement_id = $1::uuid
        ORDER BY occurred_at DESC, id DESC
        LIMIT 100`,
      [placementId],
    ),
  ]);
  const mappedVersions: AppPlacementVersion[] = versions.rows.map((version) => ({
    id: version.id,
    version: Number(version.version),
    placementType: version.placement_type as PlacementType,
    publicConfig: objectOrEmpty(version.public_config),
    internalConfig: objectOrEmpty(version.internal_config),
    changeReason: version.change_reason,
    createdBy: version.created_by,
    createdAt: isoRequired(version.created_at),
  }));
  const mappedEvents: AppPlacementEvent[] = events.rows.map((event) => ({
    id: event.id,
    eventType: event.event_type as AppPlacementEvent["eventType"],
    actorUserAccountId: event.actor_user_account_id,
    detail: objectOrEmpty(event.detail),
    occurredAt: isoRequired(event.occurred_at),
  }));
  return {
    ...mapPlacement(row),
    internalConfig: objectOrEmpty(row.internal_config),
    versions: mappedVersions,
    events: mappedEvents,
  };
}

export async function listPlacements(
  client: SessionQueryClient,
  businessId: string,
): Promise<AppPlacementSummary[]> {
  await requireAnyAppsPermission(
    client,
    ["apps.placements.manage", "apps.publish", "apps.manage"],
    businessId,
  );
  const result = await client.query<PlacementRow>(
    `${PLACEMENT_SELECT}
      WHERE placement.tenant_id = bomi.current_tenant_id()
        AND placement.business_id = $1::uuid
      ORDER BY application.name, placement.placement_type, placement.name, placement.id`,
    [businessId],
  );
  return result.rows.map(mapPlacement);
}

export async function getPlacement(
  client: SessionQueryClient,
  placementId: string,
): Promise<AppPlacementDetail> {
  const initial = await loadPlacementRow(client, placementId);
  if (!initial) {
    throw new ApiException(404, "placement_not_found", "Application placement was not found.");
  }
  await requireAnyAppsPermission(
    client,
    ["apps.placements.manage", "apps.publish", "apps.manage"],
    initial.business_id,
  );
  return loadPlacementDetail(client, placementId);
}

export async function createPlacement(
  client: SessionQueryClient,
  input: AppPlacementCreateInput,
): Promise<AppPlacementDetail> {
  const installation = await client.query<{
    id: string;
    tenant_id: string;
    business_id: string;
    status: string;
    app_key: string;
  }>(
    `SELECT installation.id, installation.tenant_id, installation.business_id,
            installation.status, application.app_key
       FROM app_installations AS installation
       JOIN app_catalogue AS application ON application.id = installation.app_id
      WHERE installation.tenant_id = bomi.current_tenant_id()
        AND installation.id = $1::uuid`,
    [input.installationId],
  );
  const installationRow = installation.rows[0];
  if (!installationRow) {
    throw new ApiException(404, "installation_not_found", "Application installation was not found.");
  }
  await requireAppsPermission(client, "apps.placements.manage", installationRow.business_id);
  if (installationRow.status === "uninstalled") {
    throw new ApiException(
      409,
      "invalid_installation_state",
      "An uninstalled application cannot receive new website placements.",
    );
  }
  const channel = await client.query<{ id: string; business_id: string; status: string }>(
    `SELECT id, business_id, status
       FROM app_channels
      WHERE tenant_id = bomi.current_tenant_id()
        AND id = $1::uuid`,
    [input.channelId],
  );
  const channelRow = channel.rows[0];
  if (!channelRow) {
    throw new ApiException(404, "channel_not_found", "Channel was not found.");
  }
  if (channelRow.business_id !== installationRow.business_id) {
    throw new ApiException(
      400,
      "channel_business_mismatch",
      "The placement channel and application installation belong to different businesses.",
    );
  }
  if (channelRow.status !== "active") {
    throw new ApiException(409, "channel_not_active", "The channel is not active for placements.");
  }
  await assertPlacementCompatible(client, input.installationId, input.channelId, input.placementType);

  let publicConfig: Record<string, unknown> = {};
  let internalConfig: Record<string, unknown> = {};
  let status: "draft" | "configured" = "draft";
  let version = 0;
  if (input.publicConfig !== undefined) {
    publicConfig = parsePlacementPublicConfig(input.placementType, input.publicConfig);
    internalConfig = parsePlacementInternalConfig(input.internalConfig);
    status = "configured";
    version = 1;
  }
  const actor = await currentActorId(client);
  let placementId: string;
  let tenantId: string;
  try {
    const inserted = await client.query<{ id: string; tenant_id: string }>(
      `INSERT INTO app_placements
         (tenant_id, business_id, installation_id, channel_id, name, placement_type,
          status, version, public_config, internal_config, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::uuid)
       RETURNING id, tenant_id`,
      [
        installationRow.business_id,
        input.installationId,
        input.channelId,
        input.name,
        input.placementType,
        status,
        version,
        JSON.stringify(publicConfig),
        JSON.stringify(internalConfig),
        actor,
      ],
    );
    placementId = inserted.rows[0]?.id ?? "";
    tenantId = inserted.rows[0]?.tenant_id ?? "";
    if (!placementId || !tenantId) {
      throw new ApiException(503, "placement_not_created", "The placement could not be created.");
    }
    if (status === "configured") {
      await client.query(
        `INSERT INTO app_placement_versions
           (tenant_id, business_id, placement_id, version, placement_type,
            public_config, internal_config, change_reason, created_by)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, 1, $3, $4::jsonb, $5::jsonb, $6, $7::uuid)`,
        [
          installationRow.business_id,
          placementId,
          input.placementType,
          JSON.stringify(publicConfig),
          JSON.stringify(internalConfig),
          input.changeReason ?? null,
          actor,
        ],
      );
    }
    await insertPlacementEvent(client, {
      tenantId,
      businessId: installationRow.business_id,
      placementId,
      eventType: "created",
      actorId: actor,
      detail: {
        placementType: input.placementType,
        channelId: input.channelId,
        installationId: input.installationId,
        appKey: installationRow.app_key,
        status,
        version,
        reason: input.changeReason ?? null,
      },
    });
    await recordAudit(client, {
      action: "app.placement_created",
      objectType: "app_placement",
      objectId: placementId,
      payload: {
        businessId: installationRow.business_id,
        installationId: input.installationId,
        channelId: input.channelId,
        placementType: input.placementType,
        appKey: installationRow.app_key,
        status,
        version,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The placement request is not valid.");
  }
  return loadPlacementDetail(client, placementId);
}

export async function updatePlacementConfig(
  client: SessionQueryClient,
  placementId: string,
  input: AppPlacementConfigUpdateInput,
): Promise<AppPlacementDetail> {
  const row = await loadPlacementRow(client, placementId);
  if (!row) {
    throw new ApiException(404, "placement_not_found", "Application placement was not found.");
  }
  await requireAppsPermission(client, "apps.placements.manage", row.business_id);
  if (!["draft", "configured", "ready_for_publication", "unpublished"].includes(row.status)) {
    throw new ApiException(
      409,
      "invalid_placement_state",
      "Suspend or unpublish this placement before changing its configuration.",
    );
  }
  const placementType = row.placement_type as PlacementType;
  const publicConfig = parsePlacementPublicConfig(placementType, input.publicConfig);
  const internalConfig =
    input.internalConfig === undefined
      ? objectOrEmpty(row.internal_config)
      : parsePlacementInternalConfig(input.internalConfig);
  await assertPlacementCompatible(client, row.installation_id, row.channel_id, placementType);
  const latest = await client.query<{ max_version: number | null }>(
    `SELECT MAX(version)::int AS max_version
       FROM app_placement_versions
      WHERE tenant_id = bomi.current_tenant_id()
        AND placement_id = $1::uuid`,
    [placementId],
  );
  const nextVersion = (latest.rows[0]?.max_version ?? row.version) + 1;
  const actor = await currentActorId(client);
  try {
    await client.query(
      `INSERT INTO app_placement_versions
         (tenant_id, business_id, placement_id, version, placement_type,
          public_config, internal_config, change_reason, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5::jsonb, $6::jsonb, $7, $8::uuid)`,
      [
        row.business_id,
        placementId,
        nextVersion,
        placementType,
        JSON.stringify(publicConfig),
        JSON.stringify(internalConfig),
        input.changeReason ?? null,
        actor,
      ],
    );
    await client.query(
      `UPDATE app_placements
          SET public_config = $2::jsonb,
              internal_config = $3::jsonb,
              version = $4,
              status = 'configured',
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [
        placementId,
        JSON.stringify(publicConfig),
        JSON.stringify(internalConfig),
        nextVersion,
      ],
    );
    const changedFields = changedConfigFields(
      Object.keys(objectOrEmpty(row.public_config)).length ? objectOrEmpty(row.public_config) : null,
      publicConfig,
      Object.keys(objectOrEmpty(row.internal_config)).length
        ? objectOrEmpty(row.internal_config)
        : null,
      internalConfig,
    );
    await insertPlacementEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      placementId,
      eventType: "configured",
      actorId: actor,
      detail: {
        version: nextVersion,
        placementType,
        changedFields,
        reason: input.changeReason ?? null,
      },
    });
    await recordAudit(client, {
      action: "app.placement_config_updated",
      objectType: "app_placement",
      objectId: placementId,
      payload: {
        businessId: row.business_id,
        installationId: row.installation_id,
        channelId: row.channel_id,
        placementType,
        version: nextVersion,
        changedFields,
        reason: input.changeReason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The placement configuration update is not valid.");
  }
  return loadPlacementDetail(client, placementId);
}

export async function markPlacementReady(
  client: SessionQueryClient,
  placementId: string,
  input: AppPlacementTransitionInput,
): Promise<AppPlacementDetail> {
  const row = await loadPlacementRow(client, placementId);
  if (!row) {
    throw new ApiException(404, "placement_not_found", "Application placement was not found.");
  }
  await requireAppsPermission(client, "apps.placements.manage", row.business_id);
  if (!["configured", "unpublished"].includes(row.status) || Number(row.version) < 1) {
    throw new ApiException(
      409,
      "invalid_placement_state",
      "Only a configured placement can be marked ready for publication.",
    );
  }
  await assertPlacementCompatible(
    client,
    row.installation_id,
    row.channel_id,
    row.placement_type as PlacementType,
  );
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_placements
          SET status = 'ready_for_publication',
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [placementId],
    );
    await insertPlacementEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      placementId,
      eventType: "ready",
      actorId: actor,
      detail: { version: Number(row.version), reason: input.reason ?? null },
    });
    await recordAudit(client, {
      action: "app.placement_ready",
      objectType: "app_placement",
      objectId: placementId,
      payload: {
        businessId: row.business_id,
        installationId: row.installation_id,
        channelId: row.channel_id,
        placementType: row.placement_type,
        version: Number(row.version),
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The placement could not be marked ready.");
  }
  return loadPlacementDetail(client, placementId);
}

export async function publishPlacement(
  client: SessionQueryClient,
  placementId: string,
  input: AppPlacementTransitionInput,
): Promise<AppPlacementDetail> {
  const row = await loadPlacementRow(client, placementId);
  if (!row) {
    throw new ApiException(404, "placement_not_found", "Application placement was not found.");
  }
  await requireAppsPermission(client, "apps.publish", row.business_id);
  if (!["ready_for_publication", "suspended"].includes(row.status)) {
    throw new ApiException(
      409,
      "invalid_placement_state",
      "Only a placement marked ready for publication or suspended can be published.",
    );
  }
  if (row.installation_status !== "active") {
    throw new ApiException(
      409,
      "installation_not_active",
      "The application installation must be active before a placement can be published.",
    );
  }
  await assertPlacementCompatible(
    client,
    row.installation_id,
    row.channel_id,
    row.placement_type as PlacementType,
  );
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_placements
          SET status = 'published',
              published_at = now(),
              published_by = $2::uuid,
              suspended_at = NULL,
              suspended_by = NULL,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [placementId, actor],
    );
    await insertPlacementEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      placementId,
      eventType: "published",
      actorId: actor,
      detail: {
        version: Number(row.version),
        previousStatus: row.status,
        reason: input.reason ?? null,
      },
    });
    await recordAudit(client, {
      action: "app.placement_published",
      objectType: "app_placement",
      objectId: placementId,
      payload: {
        businessId: row.business_id,
        installationId: row.installation_id,
        channelId: row.channel_id,
        placementType: row.placement_type,
        version: Number(row.version),
        previousStatus: row.status,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The placement could not be published.");
  }
  return loadPlacementDetail(client, placementId);
}

export async function suspendPlacement(
  client: SessionQueryClient,
  placementId: string,
  input: AppPlacementTransitionInput,
): Promise<AppPlacementDetail> {
  const row = await loadPlacementRow(client, placementId);
  if (!row) {
    throw new ApiException(404, "placement_not_found", "Application placement was not found.");
  }
  await requireAppsPermission(client, "apps.publish", row.business_id);
  if (row.status !== "published") {
    throw new ApiException(409, "invalid_placement_state", "Only a published placement can be suspended.");
  }
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_placements
          SET status = 'suspended',
              suspended_at = now(),
              suspended_by = $2::uuid,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [placementId, actor],
    );
    await insertPlacementEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      placementId,
      eventType: "suspended",
      actorId: actor,
      detail: { reason: input.reason ?? null },
    });
    await recordAudit(client, {
      action: "app.placement_suspended",
      objectType: "app_placement",
      objectId: placementId,
      payload: {
        businessId: row.business_id,
        installationId: row.installation_id,
        channelId: row.channel_id,
        placementType: row.placement_type,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The placement could not be suspended.");
  }
  return loadPlacementDetail(client, placementId);
}

export async function unpublishPlacement(
  client: SessionQueryClient,
  placementId: string,
  input: AppPlacementTransitionInput,
): Promise<AppPlacementDetail> {
  const row = await loadPlacementRow(client, placementId);
  if (!row) {
    throw new ApiException(404, "placement_not_found", "Application placement was not found.");
  }
  await requireAppsPermission(client, "apps.publish", row.business_id);
  if (!["configured", "ready_for_publication", "published", "suspended"].includes(row.status)) {
    throw new ApiException(
      409,
      "invalid_placement_state",
      "This placement cannot be unpublished in its current state.",
    );
  }
  const actor = await currentActorId(client);
  try {
    await client.query(
      `UPDATE app_placements
          SET status = 'unpublished',
              unpublished_at = now(),
              unpublished_by = $2::uuid,
              updated_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND id = $1::uuid`,
      [placementId, actor],
    );
    await insertPlacementEvent(client, {
      tenantId: row.tenant_id,
      businessId: row.business_id,
      placementId,
      eventType: "unpublished",
      actorId: actor,
      detail: { previousStatus: row.status, reason: input.reason ?? null },
    });
    await recordAudit(client, {
      action: "app.placement_unpublished",
      objectType: "app_placement",
      objectId: placementId,
      payload: {
        businessId: row.business_id,
        installationId: row.installation_id,
        channelId: row.channel_id,
        placementType: row.placement_type,
        previousStatus: row.status,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    appHubDatabaseError(error, "The placement could not be unpublished.");
  }
  return loadPlacementDetail(client, placementId);
}

export async function getAppDeployment(
  client: SessionQueryClient,
): Promise<AppDeploymentResponse> {
  const channelResult = await client.query<{
    id: string;
    channel_type: string;
    adapter_code: string;
    storefront_id: string;
    storefront_name: string;
    storefront_slug: string;
  }>(
    `SELECT channel.id, channel.channel_type, channel.adapter_code,
            storefront.id AS storefront_id, storefront.name AS storefront_name,
            storefront.slug AS storefront_slug
       FROM app_channels AS channel
       JOIN commerce_storefronts AS storefront
         ON storefront.id = channel.storefront_id
        AND storefront.tenant_id = channel.tenant_id
      WHERE channel.tenant_id = bomi.current_tenant_id()
        AND channel.storefront_id = bomi.current_storefront_id()
        AND channel.status = 'active'
        AND storefront.status = 'active'
        AND storefront.publication_state = 'published'
      LIMIT 1`,
  );
  const channel = channelResult.rows[0];
  if (!channel) {
    throw new ApiException(
      404,
      "app_channel_not_registered",
      "This website is not registered for BOMI applications.",
    );
  }
  const placements = await client.query<{
    id: string;
    name: string;
    placement_type: string;
    version: number;
    public_config: unknown;
    app_key: string;
    app_name: string;
    icon_asset: string | null;
    installed_version: string;
    contract_version: string;
  }>(
    `SELECT placement.id, placement.name, placement.placement_type,
            placement.version, placement.public_config,
            application.app_key, application.name AS app_name,
            application.icon_asset, installation.installed_version,
            version.contract_version
       FROM app_placements AS placement
       JOIN app_channels AS channel
         ON channel.id = placement.channel_id
        AND channel.tenant_id = placement.tenant_id
        AND channel.business_id = placement.business_id
       JOIN app_installations AS installation
         ON installation.id = placement.installation_id
        AND installation.tenant_id = placement.tenant_id
        AND installation.business_id = placement.business_id
       JOIN app_versions AS version
         ON version.id = installation.app_version_id
        AND version.app_id = installation.app_id
       JOIN app_catalogue AS application ON application.id = installation.app_id
       JOIN commerce_storefronts AS storefront
         ON storefront.id = channel.storefront_id
        AND storefront.tenant_id = channel.tenant_id
      WHERE placement.tenant_id = bomi.current_tenant_id()
        AND channel.storefront_id = bomi.current_storefront_id()
        AND placement.status = 'published'
        AND channel.status = 'active'
        AND installation.status = 'active'
        AND application.lifecycle_status = 'published'
        AND application.availability_status = 'available'
        AND version.lifecycle_status = 'published'
        AND storefront.status = 'active'
        AND storefront.publication_state = 'published'
      ORDER BY application.name, placement.placement_type, placement.name, placement.id`,
  );
  return {
    contractVersion: "v1",
    generatedAt: new Date().toISOString(),
    channel: {
      id: channel.id,
      channelType: channel.channel_type,
      adapterCode: channel.adapter_code,
      name: channel.storefront_name,
      storefrontId: channel.storefront_id,
      slug: channel.storefront_slug,
    },
    placements: placements.rows.map((placement) => ({
      placementId: placement.id,
      placementType: placement.placement_type as PlacementType,
      name: placement.name,
      placementVersion: Number(placement.version),
      publicConfig: objectOrEmpty(placement.public_config),
      app: {
        appKey: placement.app_key,
        name: placement.app_name,
        version: placement.installed_version,
        iconAsset: placement.icon_asset,
        contractVersion: placement.contract_version,
      },
    })),
  };
}
