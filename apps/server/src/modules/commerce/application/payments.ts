import { createHash } from "node:crypto";
import type { CommercePaymentIntentStatus } from "@bomi/contracts";
import type {
  CommercePaymentIntentCreateInput,
  CommercePaymentIntentQueryInput,
  CommercePaymentSettingsQueryInput,
  CommercePaymentSettingsUpdateInput,
  CommercePaymentCheckoutPreviewQueryInput,
  CommercePaymentProvidersForOrderQueryInput,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { isoRequired, numberOrZero, requireCommercePermission } from "./commerce-common";
import {
  assertPreferredProviderEnabled,
  capabilityIncludes,
  redactProviderConfig,
  validateEnablementAgainstRegistry,
  type RegistryCapabilityRow,
} from "./payment-config-validation";
import { mapPaymentDatabaseError, paymentDenied, paymentErrorCodes } from "./payment-errors";
import { createDefaultPaymentProviderRegistry } from "./payment-provider-registry";
import { peekPaymentWebhookProviderReference } from "./payment-webhook-peek";
import { verifyPaymentProviderWebhook } from "./payment-webhook-verify";

const registry = createDefaultPaymentProviderRegistry();

async function storefrontBusinessId(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<string> {
  const row = await client.query<{ business_id: string }>(
    `SELECT business_id FROM commerce_storefronts
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [storefrontId],
  );
  if (!row.rows[0]) {
    throw new ApiException(404, "not_found", "Storefront was not found.");
  }
  return row.rows[0].business_id;
}

async function requireStorefrontPaymentPermission(
  client: SessionQueryClient,
  storefrontId: string,
  permission: "commerce.payment.read" | "commerce.payment.configure",
): Promise<string> {
  const businessId = await storefrontBusinessId(client, storefrontId);
  await requireCommercePermission(client, permission, businessId);
  return businessId;
}

async function loadRegistryMap(client: SessionQueryClient): Promise<Map<string, RegistryCapabilityRow>> {
  const rows = await client.query<RegistryCapabilityRow>(
    `SELECT provider_key, status, capabilities
       FROM commerce_payment_provider_registry
      ORDER BY sort_order, provider_key`,
  );
  const map = new Map<string, RegistryCapabilityRow>();
  for (const row of rows.rows) {
    map.set(row.provider_key, {
      provider_key: row.provider_key,
      status: row.status,
      capabilities: row.capabilities as Record<string, unknown>,
    });
  }
  return map;
}

export async function listPaymentProviderRegistry(client: SessionQueryClient) {
  await requireCommercePermission(client, "commerce.payment.read", null);
  const rows = await client.query<{
    provider_key: string;
    display_name: string;
    status: string;
    capabilities: Record<string, unknown>;
    sort_order: number;
  }>(
    `SELECT provider_key, display_name, status, capabilities, sort_order
       FROM commerce_payment_provider_registry
      ORDER BY sort_order, provider_key`,
  );
  return {
    providers: rows.rows.map((row) => ({
      providerKey: row.provider_key,
      displayName: row.display_name,
      status: row.status,
      capabilities: row.capabilities,
      sortOrder: row.sort_order,
      adapterRegistered: registry.has(row.provider_key),
    })),
  };
}

export async function getStorefrontPaymentSettings(
  client: SessionQueryClient,
  query: CommercePaymentSettingsQueryInput,
) {
  await requireStorefrontPaymentPermission(client, query.storefrontId, "commerce.payment.read");
  const settings = await client.query<{
    enabled: boolean;
    preferred_provider: string;
    updated_at: unknown;
  }>(
    `SELECT enabled, preferred_provider, updated_at
       FROM commerce_storefront_payment_settings
      WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [query.storefrontId],
  );
  const enablements = await client.query<{
    provider: string;
    enabled: boolean;
    config: Record<string, unknown>;
  }>(
    `SELECT provider, enabled, config
       FROM commerce_storefront_payment_provider_enablements
      WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id()
      ORDER BY provider`,
    [query.storefrontId],
  );
  const base = settings.rows[0];
  return {
    storefrontId: query.storefrontId,
    enabled: base?.enabled ?? false,
    preferredProvider: base?.preferred_provider ?? null,
    updatedAt: base ? isoRequired(base.updated_at) : null,
    providerEnablements: enablements.rows.map((row) => ({
      provider: row.provider,
      enabled: row.enabled,
      config: redactProviderConfig(row.config ?? {}),
    })),
  };
}

export async function updateStorefrontPaymentSettings(
  client: SessionQueryClient,
  body: CommercePaymentSettingsUpdateInput,
) {
  await requireStorefrontPaymentPermission(client, body.storefrontId, "commerce.payment.configure");
  const registryMap = await loadRegistryMap(client);
  const enablements = body.providerEnablements.map((entry) => ({
    provider: entry.provider,
    enabled: entry.enabled,
    config: entry.config ?? {},
  }));
  assertPreferredProviderEnabled(body.preferredProvider, enablements);
  for (const entry of enablements) {
    const checkoutModes =
      typeof entry.config.checkoutModes === "object" && Array.isArray(entry.config.checkoutModes)
        ? (entry.config.checkoutModes as string[])
        : [];
    const paymentMethods =
      typeof entry.config.paymentMethods === "object" &&
      Array.isArray(entry.config.paymentMethods)
        ? (entry.config.paymentMethods as string[])
        : [];
    validateEnablementAgainstRegistry(
      registryMap,
      entry.provider,
      entry.enabled,
      checkoutModes,
      paymentMethods,
    );
  }
  const payload = enablements.map((e) => ({
    provider: e.provider,
    enabled: e.enabled,
    config: e.config,
  }));
  try {
    await client.query(
      `SELECT bomi.commerce_configure_storefront_payment($1::uuid, $2::boolean, $3::text, $4::jsonb)`,
      [body.storefrontId, body.enabled, body.preferredProvider, JSON.stringify(payload)],
    );
  } catch (error) {
    throw mapPaymentDatabaseError(error);
  }
  return getStorefrontPaymentSettings(client, { storefrontId: body.storefrontId });
}

export async function publicStorefrontCheckoutOptions(
  client: SessionQueryClient,
  query: { currencyCode: string; fulfilmentMethod: "delivery" | "collection" },
) {
  const storefrontId = (
    await client.query<{ id: string; business_id: string }>(
      `SELECT id, business_id FROM commerce_storefronts
        WHERE id = bomi.current_storefront_id() AND tenant_id = bomi.current_tenant_id()`,
    )
  ).rows[0];
  if (!storefrontId) {
    throw new ApiException(404, "not_found", "Storefront was not found.");
  }
  const settings = await client.query<{ enabled: boolean }>(
    `SELECT enabled FROM commerce_storefront_payment_settings
      WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [storefrontId.id],
  );
  const paymentsEnabled = settings.rows[0]?.enabled === true;
  const businessPolicy = await client.query<{ cod_allowed: boolean }>(
    `SELECT cod_allowed FROM commerce_business_payment_policy
      WHERE business_id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [storefrontId.business_id],
  );
  const storefrontPolicy = await client.query<{ cod_restricted: boolean }>(
    `SELECT cod_restricted FROM commerce_storefront_payment_policy
      WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [storefrontId.id],
  );
  const codAllowed =
    businessPolicy.rows[0]?.cod_allowed === true &&
    storefrontPolicy.rows[0]?.cod_restricted !== true;

  const currency = query.currencyCode.toUpperCase();
  const providers = paymentsEnabled
    ? (
        await client.query<{
          provider_key: string;
          display_name: string;
          is_preferred: boolean;
        }>(
          `SELECT provider_key, display_name, is_preferred
             FROM bomi.commerce_list_checkout_payment_providers(
               $1::uuid, $2::text, 'inline', NULL
             )`,
          [storefrontId.id, currency],
        )
      ).rows
    : [];

  const onlineProviders = providers.filter((row) => row.provider_key !== "moniepoint");
  const methods: string[] = [];
  if (paymentsEnabled && onlineProviders.length > 0) {
    methods.push("online_prepaid");
  }
  if (codAllowed) {
    methods.push(
      query.fulfilmentMethod === "delivery" ? "cash_on_delivery" : "cash_on_collection",
    );
  }
  if (methods.length === 0) {
    methods.push("not_required");
  }

  return {
    paymentsEnabled,
    codAllowed,
    methods,
    onlineProviders: onlineProviders.map((row) => ({
      providerKey: row.provider_key,
      displayName: row.display_name,
      isPreferred: row.is_preferred,
    })),
    notes: {
      moniepointOnlineCheckout: "not_offered",
      posPrepaidRequiresOperatorVerification: true,
    },
  };
}

async function resolvePaymentOrderId(
  client: SessionQueryClient,
  body: CommercePaymentIntentCreateInput,
): Promise<string> {
  if (body.orderId) return body.orderId;
  if (!body.orderReference) {
    throw new ApiException(400, "validation_failed", "Order reference is required.");
  }
  const row = await client.query<{ id: string }>(
    `SELECT id FROM commerce_orders
      WHERE public_reference = $1
        AND storefront_id = bomi.current_storefront_id()
        AND tenant_id = bomi.current_tenant_id()`,
    [body.orderReference],
  );
  if (!row.rows[0]) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  return row.rows[0].id;
}

export async function previewStorefrontCheckout(
  client: SessionQueryClient,
  query: CommercePaymentCheckoutPreviewQueryInput,
) {
  await requireStorefrontPaymentPermission(client, query.storefrontId, "commerce.payment.read");
  const rows = await client.query<{
    provider_key: string;
    display_name: string;
    is_preferred: boolean;
    sort_order: number;
  }>(
    `SELECT provider_key, display_name, is_preferred, sort_order
       FROM bomi.commerce_list_checkout_payment_providers(
         $1::uuid, $2::text, $3::text, $4::text
       )`,
    [
      query.storefrontId,
      query.currencyCode.toUpperCase(),
      query.checkoutMode,
      query.paymentMethod ?? null,
    ],
  );
  const registryMap = await loadRegistryMap(client);
  return {
    storefrontId: query.storefrontId,
    currencyCode: query.currencyCode.toUpperCase(),
    checkoutMode: query.checkoutMode,
    paymentMethod: query.paymentMethod ?? null,
    providers: rows.rows.map((row) => {
      const reg = registryMap.get(row.provider_key);
      return {
        providerKey: row.provider_key,
        displayName: row.display_name,
        isPreferred: row.is_preferred,
        sortOrder: row.sort_order,
        checkoutModes: (reg?.capabilities.checkoutModes as string[]) ?? [],
        paymentMethods: (reg?.capabilities.paymentMethods as string[]) ?? [],
      };
    }),
  };
}

export async function listOrderEligiblePaymentProviders(
  client: SessionQueryClient,
  query: CommercePaymentProvidersForOrderQueryInput,
) {
  const order = await client.query<{
    id: string;
    storefront_id: string;
    currency_code: string;
    business_id: string;
  }>(
    `SELECT id, storefront_id, currency_code, business_id
       FROM commerce_orders
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [query.orderId],
  );
  if (!order.rows[0]) {
    throw new ApiException(404, "not_found", "Order was not found.");
  }
  const { storefront_id: storefrontId, currency_code: currencyCode } = order.rows[0];
  await requireStorefrontPaymentPermission(client, storefrontId, "commerce.payment.read");
  const providers = await client.query<{
    provider_key: string;
    display_name: string;
    is_preferred: boolean;
    sort_order: number;
  }>(
    `SELECT provider_key, display_name, is_preferred, sort_order
       FROM bomi.commerce_list_checkout_payment_providers(
         $1::uuid, $2::text, $3::text, $4::text
       )`,
    [storefrontId, currencyCode, query.checkoutMode, query.paymentMethod ?? null],
  );
  return {
    orderId: query.orderId,
    storefrontId,
    currencyCode,
    checkoutMode: query.checkoutMode,
    paymentMethod: query.paymentMethod ?? null,
    providers: providers.rows.map((row) => ({
      providerKey: row.provider_key,
      displayName: row.display_name,
      isPreferred: row.is_preferred,
      sortOrder: row.sort_order,
    })),
  };
}

type IntentRow = {
  id: string;
  storefront_id: string;
  order_id: string;
  order_public_reference: string;
  provider: string;
  provider_reference: string;
  status: CommercePaymentIntentStatus;
  currency_code: string;
  amount_minor: number | string;
  idempotency_key: string | null;
  expires_at: unknown;
  created_at: unknown;
  updated_at: unknown;
};

function mapIntent(row: IntentRow, clientPayload?: Record<string, unknown>) {
  return {
    id: row.id,
    storefrontId: row.storefront_id,
    orderId: row.order_id,
    orderReference: row.order_public_reference,
    provider: row.provider,
    providerReference: row.provider_reference,
    status: row.status,
    currencyCode: row.currency_code,
    amountMinor: numberOrZero(row.amount_minor),
    idempotencyKey: row.idempotency_key,
    expiresAt: row.expires_at ? isoRequired(row.expires_at) : null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
    customerAction: clientPayload ?? null,
  };
}

async function loadIntentById(client: SessionQueryClient, intentId: string): Promise<IntentRow> {
  const row = await client.query<IntentRow>(
    `SELECT id, storefront_id, order_id, order_public_reference, provider,
            provider_reference, status, currency_code, amount_minor,
            idempotency_key, expires_at, created_at, updated_at
       FROM commerce_payment_intents
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [intentId],
  );
  if (!row.rows[0]) {
    throw paymentDenied(paymentErrorCodes.intent_not_found, "Payment intent was not found.");
  }
  return row.rows[0];
}

async function recordAdapterInitialization(
  client: SessionQueryClient,
  intent: IntentRow,
  normalizedStatus: CommercePaymentIntentStatus,
): Promise<void> {
  const eventId = `adapter_init:${intent.id}`;
  const digest = createHash("sha256").update(eventId, "utf8").digest("hex");
  await client.query<{ commerce_apply_payment_provider_event: string }>(
    `SELECT bomi.commerce_apply_payment_provider_event(
       $1, $2, $3, $4, $5, $6::bigint, $7, $8
     ) AS commerce_apply_payment_provider_event`,
    [
      intent.provider,
      eventId,
      intent.provider_reference,
      "payment_requires_action",
      normalizedStatus,
      numberOrZero(intent.amount_minor),
      intent.currency_code,
      digest,
    ],
  );
}

export async function createPaymentIntent(
  client: SessionQueryClient,
  body: CommercePaymentIntentCreateInput,
  idempotencyKey: string | undefined,
  options: { storefrontSession: boolean },
) {
  if (!idempotencyKey?.trim()) {
    throw new ApiException(400, "idempotency_key_required", "Idempotency-Key header is required.");
  }
  try {
    const orderId = await resolvePaymentOrderId(client, body);
    const created = await client.query<{ id: string }>(
      `SELECT bomi.commerce_create_payment_intent(
         $1::uuid, $2::text, $3::text, $4::text, $5::text
       ) AS id`,
      [
        orderId,
        idempotencyKey.trim(),
        body.selectedProvider ?? null,
        body.checkoutMode,
        body.paymentMethod ?? null,
      ],
    );
    const intentId = created.rows[0]?.id;
    if (!intentId) {
      throw new ApiException(503, "payment_intent_create_failed", "Payment intent was not created.");
    }
    let intent = await loadIntentById(client, intentId);
    if (!options.storefrontSession) {
      await requireStorefrontPaymentPermission(
        client,
        intent.storefront_id,
        "commerce.payment.configure",
      );
    }
    const adapter = registry.resolveAdapter(intent.provider);
    let clientPayload: Record<string, unknown>;
    if (intent.status !== "created") {
      return mapIntent(intent, {
        provider: intent.provider,
        providerReference: intent.provider_reference,
        idempotentReplay: true,
        status: intent.status,
      });
    }
    try {
      const initialized = await adapter.initializePayment({
        amountMinor: numberOrZero(intent.amount_minor),
        currencyCode: intent.currency_code,
        providerReference: intent.provider_reference,
        idempotencyKey: idempotencyKey.trim(),
        metadata: {
          checkoutMode: body.checkoutMode,
          paymentMethod: body.paymentMethod ?? "",
          orderId: intent.order_id,
        },
      });
      clientPayload = initialized.clientPayload;
      if (
        initialized.status !== intent.status &&
        paymentIntentTransitionLocal(intent.status, initialized.status)
      ) {
        await recordAdapterInitialization(client, intent, initialized.status);
        intent = await loadIntentById(client, intentId);
      }
    } catch (error) {
      throw paymentDenied(
        paymentErrorCodes.provider_unavailable,
        error instanceof Error ? error.message : "Provider initialization failed.",
      );
    }
    return mapIntent(intent, clientPayload);
  } catch (error) {
    if (error instanceof ApiException) throw error;
    throw mapPaymentDatabaseError(error);
  }
}

function paymentIntentTransitionLocal(from: string, to: CommercePaymentIntentStatus): boolean {
  if (from === to) return false;
  if (from === "created" && (to === "requires_action" || to === "processing")) return true;
  return false;
}

export async function getPaymentIntentForStorefront(
  client: SessionQueryClient,
  reference: string,
) {
  const row = await client.query<IntentRow>(
    `SELECT id, storefront_id, order_id, order_public_reference, provider,
            provider_reference, status, currency_code, amount_minor,
            idempotency_key, expires_at, created_at, updated_at
       FROM commerce_payment_intents
      WHERE provider_reference = $1
        AND tenant_id = bomi.current_tenant_id()`,
    [reference],
  );
  if (!row.rows[0]) {
    throw paymentDenied(paymentErrorCodes.intent_not_found, "Payment intent was not found.");
  }
  return mapIntent(row.rows[0]);
}

export async function getPaymentIntent(
  client: SessionQueryClient,
  intentId: string,
) {
  const intent = await loadIntentById(client, intentId);
  await requireStorefrontPaymentPermission(client, intent.storefront_id, "commerce.payment.read");
  const events = await client.query<{
    provider_event_id: string;
    event_type: string;
    normalized_status: string;
    apply_result: string;
    created_at: unknown;
  }>(
    `SELECT provider_event_id, event_type, normalized_status, apply_result, created_at
       FROM commerce_payment_provider_events
      WHERE payment_intent_id = $1::uuid
      ORDER BY created_at`,
    [intentId],
  );
  return {
    ...mapIntent(intent),
    providerEvents: events.rows.map((e) => ({
      providerEventId: e.provider_event_id,
      eventType: e.event_type,
      normalizedStatus: e.normalized_status,
      applyResult: e.apply_result,
      createdAt: isoRequired(e.created_at),
    })),
  };
}

export async function listPaymentIntents(
  client: SessionQueryClient,
  query: CommercePaymentIntentQueryInput,
) {
  await requireStorefrontPaymentPermission(client, query.storefrontId, "commerce.payment.read");
  const rows = await client.query<IntentRow>(
    `SELECT id, storefront_id, order_id, order_public_reference, provider,
            provider_reference, status, currency_code, amount_minor,
            idempotency_key, expires_at, created_at, updated_at
       FROM commerce_payment_intents
      WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id()
      ORDER BY created_at DESC
      LIMIT $2`,
    [query.storefrontId, query.limit],
  );
  return {
    items: rows.rows.map((row) => mapIntent(row)),
  };
}

export async function applyNormalizedProviderEvent(
  client: SessionQueryClient,
  event: {
    provider: string;
    providerEventId: string;
    providerReference: string;
    eventType: string;
    normalizedStatus: CommercePaymentIntentStatus;
    amountMinor: number;
    currencyCode: string;
    payloadDigest: string;
  },
): Promise<string> {
  try {
    const row = await client.query<{ result: string }>(
      `SELECT bomi.commerce_apply_payment_provider_event(
         $1, $2, $3, $4, $5, $6::bigint, $7, $8
       ) AS result`,
      [
        event.provider,
        event.providerEventId,
        event.providerReference,
        event.eventType,
        event.normalizedStatus,
        event.amountMinor,
        event.currencyCode.toUpperCase(),
        event.payloadDigest,
      ],
    );
    return row.rows[0]?.result ?? "pending";
  } catch (error) {
    throw mapPaymentDatabaseError(error);
  }
}

export async function ingestPaymentProviderWebhook(
  client: SessionQueryClient,
  providerKey: string,
  headers: Record<string, string | undefined>,
  rawBody: string,
  parsedBody: unknown,
): Promise<{ ok: boolean; applyResult: string }> {
  if (!registry.has(providerKey)) {
    throw paymentDenied(
      paymentErrorCodes.provider_not_registered,
      "Payment provider is not registered.",
    );
  }
  const providerReference = peekPaymentWebhookProviderReference(providerKey, parsedBody);
  const verified = await verifyPaymentProviderWebhook(
    client,
    providerKey,
    headers,
    rawBody,
    parsedBody,
    providerReference,
  );
  if (!verified) {
    throw paymentDenied(
      paymentErrorCodes.webhook_signature_invalid,
      "Webhook signature verification failed.",
    );
  }
  const adapter = registry.resolveAdapter(providerKey);
  const normalized = adapter.normalizeWebhookEvent?.(parsedBody);
  if (!normalized) {
    throw paymentDenied(
      paymentErrorCodes.webhook_payload_invalid,
      "Webhook payload could not be normalized.",
    );
  }
  if (normalized.provider !== providerKey) {
    throw paymentDenied(
      paymentErrorCodes.webhook_provider_mismatch,
      "Webhook provider does not match route.",
    );
  }
  const applyResult = await applyNormalizedProviderEvent(client, {
    provider: normalized.provider,
    providerEventId: normalized.providerEventId,
    providerReference: normalized.providerReference,
    eventType: normalized.eventType,
    normalizedStatus: normalized.normalizedStatus,
    amountMinor: normalized.amountMinor,
    currencyCode: normalized.currencyCode,
    payloadDigest: normalized.payloadDigest,
  });
  if (applyResult === "rejected_terminal_conflict") {
    throw paymentDenied(paymentErrorCodes.payment_state_conflict, applyResult);
  }
  return { ok: true, applyResult };
}
