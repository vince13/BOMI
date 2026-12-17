import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { listPermissions } from "../../../../../lib/organisation.server";
import {
  commercePaymentApiPaths,
  normalizePaymentConnections,
  type BusinessPaymentConnectionsResponse,
  type PaymentProviderRegistryResponse,
  type StorefrontPaymentSettings,
} from "../../../../../lib/commerce-payments";
import { PaymentsManager } from "../../../../../components/storefront/setup/PaymentsManager";

export const dynamic = "force-dynamic";

interface StorefrontSummary {
  id: string;
  businessId: string;
  businessName: string;
  name: string;
}

export default async function StorefrontPaymentsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const encodedId = encodeURIComponent(id);

  const storefrontResult = await apiGet<StorefrontSummary>(
    `/api/v1/commerce/storefronts/${encodedId}`,
  );

  if (!storefrontResult.ok) {
    const denied = storefrontResult.status === 403;
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">
          {denied ? "Payments access is restricted." : "Payments are unavailable."}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm text-[var(--bs-muted)]">
          {denied
            ? "Your account needs commerce access scoped to this storefront's business."
            : storefrontResult.message}
        </p>
        <Link href={`/storefront/${encodedId}`} className="bs-btn bs-btn-primary mt-5">
          Back to storefront
        </Link>
      </section>
    );
  }

  const { businessId, businessName } = storefrontResult.data;

  const [registryResult, settingsResult, connectionsResult, permissionsResult] = await Promise.all([
    apiGet<PaymentProviderRegistryResponse>(commercePaymentApiPaths.providerRegistry()),
    apiGet<StorefrontPaymentSettings>(commercePaymentApiPaths.settings(id)),
    apiGet<BusinessPaymentConnectionsResponse>(
      commercePaymentApiPaths.businessPaymentConnections(businessId),
    ),
    listPermissions(),
  ]);

  if (!settingsResult.ok) {
    const denied = settingsResult.status === 403;
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">
          {denied ? "Payments access is restricted." : "Payment settings are unavailable."}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm text-[var(--bs-muted)]">
          {denied
            ? "Your account needs the commerce.payment.read permission scoped to this storefront's business or tenant."
            : settingsResult.message}
        </p>
        <Link href={`/storefront/${encodedId}`} className="bs-btn bs-btn-primary mt-5">
          Back to storefront
        </Link>
      </section>
    );
  }

  const permissions = permissionsResult.ok ? permissionsResult.data : [];
  const canConfigure = permissions.some(
    (permission) => permission.code === "commerce.payment.configure",
  );
  const canConnect = permissions.some((permission) => permission.code === "commerce.payment.connect");

  const connectionsAvailable = connectionsResult.ok;
  let connectionsMessage = "";
  if (!connectionsResult.ok) {
    if (connectionsResult.status === 404 || connectionsResult.status === 503) {
      connectionsMessage =
        "Merchant connection APIs are not available on this environment yet. This section will list business-owned provider links once they are provisioned.";
    } else if (connectionsResult.status === 403) {
      connectionsMessage =
        "You can view payment settings, but merchant connections require commerce.payment.read or commerce.payment.connect on this business.";
    } else {
      connectionsMessage = connectionsResult.message;
    }
  }

  const registryProviders = registryResult.ok ? registryResult.data.providers : [];

  return (
    <PaymentsManager
      storefrontId={id}
      businessId={businessId}
      businessName={businessName}
      registryProviders={registryProviders}
      initialSettings={settingsResult.data}
      initialConnections={
        connectionsAvailable ? normalizePaymentConnections(connectionsResult.data) : []
      }
      connectionsAvailable={connectionsAvailable}
      connectionsMessage={connectionsMessage}
      canConfigure={canConfigure}
      canConnect={canConnect}
    />
  );
}