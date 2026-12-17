/** Typed paths and fetch helpers for Storefront Commerce payment APIs. */

export interface PaymentProviderRegistryEntry {
  providerKey: string;
  displayName: string;
  status: string;
  capabilities: Record<string, unknown>;
  sortOrder: number;
  adapterRegistered: boolean;
}

export interface PaymentProviderRegistryResponse {
  providers: PaymentProviderRegistryEntry[];
}

export interface PaymentProviderEnablement {
  provider: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface StorefrontPaymentSettings {
  storefrontId: string;
  enabled: boolean;
  preferredProvider: string | null;
  updatedAt: string | null;
  providerEnablements: PaymentProviderEnablement[];
}

export type PaymentConnectionStatus =
  | "draft"
  | "pending_verification"
  | "active"
  | "degraded"
  | "revoked"
  | "expired"
  | string;

export interface BusinessPaymentConnection {
  id: string;
  businessId: string;
  provider: string;
  environment: "test" | "live" | string;
  status: PaymentConnectionStatus;
  displayName?: string | null;
  merchantIdMasked?: string | null;
  outboundReady?: boolean;
  webhookReady?: boolean;
  updatedAt?: string | null;
  createdAt?: string | null;
}

export type BusinessPaymentConnectionsResponse =
  | BusinessPaymentConnection[]
  | { connections: BusinessPaymentConnection[] };

export const commercePaymentApiPaths = {
  providerRegistry: () => "/api/v1/commerce/payments/providers/registry",
  settings: (storefrontId: string) =>
    `/api/v1/commerce/payments/settings?storefrontId=${encodeURIComponent(storefrontId)}`,
  businessPaymentConnections: (businessId: string) =>
    `/api/v1/commerce/businesses/${encodeURIComponent(businessId)}/payment-connections`,
} as const;

export const commercePaymentClientPaths = {
  providerRegistry: () => "/api/bomi/commerce/payments/providers/registry",
  settings: (storefrontId: string) =>
    `/api/bomi/commerce/payments/settings?storefrontId=${encodeURIComponent(storefrontId)}`,
  updateSettings: () => "/api/bomi/commerce/payments/settings",
  businessPaymentConnections: (businessId: string) =>
    `/api/bomi/commerce/businesses/${encodeURIComponent(businessId)}/payment-connections`,
} as const;

export function normalizePaymentConnections(
  payload: BusinessPaymentConnectionsResponse | null | undefined,
): BusinessPaymentConnection[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.connections)) return payload.connections;
  return [];
}

export function connectionStatusTone(
  status: PaymentConnectionStatus,
): "good" | "warn" | "neutral" | "accent" {
  switch (status) {
    case "active":
      return "good";
    case "pending_verification":
    case "degraded":
      return "warn";
    case "draft":
      return "accent";
    default:
      return "neutral";
  }
}

async function clientJson<T>(path: string, method: "GET" | "POST" | "PUT", body?: unknown): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (method !== "GET") {
    headers["content-type"] = "application/json";
    headers["x-bomi-request"] = "1";
  }
  const response = await fetch(path, {
    method,
    headers,
    cache: "no-store",
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const payload = (await response.json().catch(() => null)) as
    | { message?: string; code?: string }
    | T
    | null;
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
        ? payload.message
        : "The request could not be completed.";
    const error = new Error(message) as Error & { status?: number; code?: string };
    error.status = response.status;
    if (payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string") {
      error.code = payload.code;
    }
    throw error;
  }
  return payload as T;
}

export async function fetchPaymentProviderRegistryClient(): Promise<PaymentProviderRegistryResponse> {
  return clientJson(commercePaymentClientPaths.providerRegistry(), "GET");
}

export async function fetchStorefrontPaymentSettingsClient(
  storefrontId: string,
): Promise<StorefrontPaymentSettings> {
  return clientJson(commercePaymentClientPaths.settings(storefrontId), "GET");
}

export async function updateStorefrontPaymentSettingsClient(
  body: {
    storefrontId: string;
    enabled: boolean;
    preferredProvider: string;
    providerEnablements: PaymentProviderEnablement[];
  },
): Promise<StorefrontPaymentSettings> {
  return clientJson(commercePaymentClientPaths.updateSettings(), "PUT", body);
}

export async function fetchBusinessPaymentConnectionsClient(
  businessId: string,
): Promise<BusinessPaymentConnection[]> {
  const payload = await clientJson<BusinessPaymentConnectionsResponse>(
    commercePaymentClientPaths.businessPaymentConnections(businessId),
    "GET",
  );
  return normalizePaymentConnections(payload);
}