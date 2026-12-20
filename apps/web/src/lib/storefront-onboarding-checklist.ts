import type {
  WorkspaceCatalogueItem,
  WorkspaceDeliveryZone,
  WorkspacePolicy,
  WorkspaceProduct,
  WorkspaceStorefront,
} from "./storefront-workspace.server";
import {
  existingWebsiteUrl,
  flagConfig,
  resolveWebsiteOnboardingRoute,
  textConfig,
} from "./storefront-onboarding-route";
import type { WebsiteDiscovery } from "./storefront-website-discovery.server";

export interface SetupStep {
  id:
    | "website"
    | "identity"
    | "connection"
    | "appearance"
    | "catalogue"
    | "delivery"
    | "policy"
    | "publish";
  title: string;
  description: string;
  complete: boolean;
  href: string;
}

export function checklistForRoute(input: {
  storefront: WorkspaceStorefront;
  products: WorkspaceProduct[];
  zones: WorkspaceDeliveryZone[];
  policies: WorkspacePolicy[];
  catalogue: WorkspaceCatalogueItem[];
  credentialsActive: boolean;
  discovery: WebsiteDiscovery | null;
}): SetupStep[] {
  return resolveWebsiteOnboardingRoute(input.storefront) === "existing_website"
    ? existingWebsiteChecklist(input)
    : newWebsiteChecklist(input);
}

function newWebsiteChecklist(input: {
  storefront: WorkspaceStorefront;
  products: WorkspaceProduct[];
  zones: WorkspaceDeliveryZone[];
  policies: WorkspacePolicy[];
  catalogue: WorkspaceCatalogueItem[];
}): SetupStep[] {
  const config = input.storefront.publicConfig;
  const published = input.catalogue.some((item) => item.status === "published");
  const activeZones = input.zones.filter((zone) => zone.status === "active");
  const activePrivacy = input.policies.some(
    (policy) => policy.policyType === "privacy" && policy.status === "active",
  );
  return [
    {
      id: "identity",
      title: "Business details",
      description: "Name, contact details and a short introduction.",
      complete: Boolean(
        input.storefront.name &&
          input.storefront.slug &&
          textConfig(config, "contactEmail") &&
          textConfig(config, "address"),
      ),
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "appearance",
      title: "Appearance",
      description: "Choose your colours, imagery and homepage story.",
      complete: Boolean(
        textConfig(config, "tagline") &&
          (textConfig(config, "heroImage") || flagConfig(config, "retainExistingWebsiteImagery")),
      ),
      href: `/storefront/${input.storefront.id}/appearance`,
    },
    {
      id: "catalogue",
      title: "Catalogue",
      description: "Add approved products and prices, then publish at least one item to the storefront.",
      complete: published && input.products.some((product) => product.status === "active"),
      href: `/storefront/${input.storefront.id}/catalogue`,
    },
    {
      id: "delivery",
      title: "Delivery & collection",
      description: "Set where you deliver, what you charge and when.",
      complete: activeZones.some(
        (zone) =>
          zone.areas.length > 0 &&
          (zone.deliveryEnabled || zone.collectionEnabled) &&
          zone.status === "active",
      ),
      href: `/storefront/${input.storefront.id}/delivery`,
    },
    {
      id: "policy",
      title: "Policies",
      description: "Attach the privacy and terms version customers accept.",
      complete: activePrivacy,
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "publish",
      title: "Publish",
      description: "Review the customer preview and publish when ready.",
      complete: input.storefront.status === "active" && input.storefront.publicationState === "published",
      href: `/storefront/${input.storefront.id}/preview`,
    },
  ];
}

function existingWebsiteChecklist(input: {
  storefront: WorkspaceStorefront;
  products: WorkspaceProduct[];
  zones: WorkspaceDeliveryZone[];
  policies: WorkspacePolicy[];
  catalogue: WorkspaceCatalogueItem[];
  credentialsActive: boolean;
  discovery: WebsiteDiscovery | null;
}): SetupStep[] {
  const websiteUrl = existingWebsiteUrl(input.storefront);
  const published = input.catalogue.some((item) => item.status === "published");
  const activeZones = input.zones.filter((zone) => zone.status === "active");
  const activePrivacy = input.policies.some(
    (policy) => policy.policyType === "privacy" && policy.status === "active",
  );
  const identityKnown = Boolean(
    input.storefront.name &&
      (textConfig(input.storefront.publicConfig, "contactEmail") || input.discovery?.contactEmail) &&
      (textConfig(input.storefront.publicConfig, "address") || input.discovery?.address),
  );
  const connectionReady = Boolean(
    websiteUrl && input.credentialsActive && input.discovery?.connection?.configured,
  );
  return [
    {
      id: "website",
      title: "Existing website identified",
      description: websiteUrl
        ? `BOMI will keep ${websiteUrl.replace(/^https:\/\//, "")} as the customer website.`
        : "Confirm the established customer website address.",
      complete: Boolean(websiteUrl),
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "identity",
      title: "Business identity recognised",
      description: "Reuse the name, contact details and address already shown on the website.",
      complete: identityKnown,
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "connection",
      title: "Website connection",
      description: "Domain, storefront association and server credential for the existing website.",
      complete: connectionReady,
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "catalogue",
      title: "Commerce catalogue",
      description:
        "Approve sellable products, variants, prices and URL mapping. An empty catalogue is a commerce gap, not a missing website.",
      complete: published && input.products.some((product) => product.status === "active"),
      href: `/storefront/${input.storefront.id}/catalogue`,
    },
    {
      id: "delivery",
      title: "Delivery & collection",
      description: "Approve fulfilment coverage, fees and collection points.",
      complete: activeZones.some(
        (zone) =>
          zone.areas.length > 0 &&
          (zone.deliveryEnabled || zone.collectionEnabled) &&
          zone.status === "active",
      ),
      href: `/storefront/${input.storefront.id}/delivery`,
    },
    {
      id: "policy",
      title: "Customer policies",
      description: "Confirm current privacy and terms before checkout can use them.",
      complete: activePrivacy,
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "publish",
      title: "Publication approval",
      description: "Publish BOMI commerce only after the business approves the catalogue and policies.",
      complete: input.storefront.status === "active" && input.storefront.publicationState === "published",
      href: `/storefront/${input.storefront.id}`,
    },
  ];
}
