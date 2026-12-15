import type {
  CommerceCollectionAvailabilityReason,
  CommerceDeliveryAvailabilityReason,
  CommercePublicCollectionPoint,
  CommercePublicDeliveryCoverageArea,
} from "@bomi/contracts";

export interface DeliveryAddressScope {
  stateId?: string | null;
  lgaId?: string | null;
  localityId?: string | null;
}

export interface StorefrontAvailabilityZone {
  id: string;
  deliveryEnabled: boolean;
  collectionEnabled: boolean;
}

export interface DeliveryAvailabilityComputation {
  delivery: {
    serviceEnabled: boolean;
    available: boolean;
    coverageConfigured: boolean;
    hasActiveSlots: boolean;
    reason: CommerceDeliveryAvailabilityReason;
  };
  collection: {
    available: boolean;
    reason: CommerceCollectionAvailabilityReason;
  };
  zones: Record<
    string,
    {
      deliveryEnabled: boolean;
      deliveryAvailable: boolean;
      coverageConfigured: boolean;
      hasActiveSlots: boolean;
      collectionEnabled: boolean;
    }
  >;
}

/**
 * An area covers an address only at its configured level:
 * - state coverage matches the selected state,
 * - LGA coverage requires the matching LGA,
 * - locality coverage requires the matching locality.
 * A locality row that also stores parent ids must not implicitly cover its whole state/LGA.
 */
export function addressMatchesCoverageArea(
  area: CommercePublicDeliveryCoverageArea,
  address: DeliveryAddressScope,
): boolean {
  if (area.coverageLevel === "locality") {
    return Boolean(address.localityId && area.localityId === address.localityId);
  }
  if (area.coverageLevel === "lga") {
    return Boolean(address.lgaId && area.lgaId === address.lgaId);
  }
  return Boolean(address.stateId && area.stateId === address.stateId);
}

export function zoneMatchesAddress(
  areas: readonly CommercePublicDeliveryCoverageArea[],
  address: DeliveryAddressScope,
): boolean {
  return areas.some((area) => addressMatchesCoverageArea(area, address));
}

export function computeStorefrontDeliveryAvailability(input: {
  deliveryCapability: boolean;
  collectionCapability: boolean;
  zones: readonly StorefrontAvailabilityZone[];
  areasByZone: ReadonlyMap<string, readonly CommercePublicDeliveryCoverageArea[]>;
  slotCountByZone: ReadonlyMap<string, number>;
  activeCollectionPoints: readonly CommercePublicCollectionPoint[];
}): DeliveryAvailabilityComputation {
  const activeDeliveryZones = input.zones.filter((zone) => zone.deliveryEnabled);
  const zoneState: DeliveryAvailabilityComputation["zones"] = {};
  for (const zone of input.zones) {
    const coverageConfigured = (input.areasByZone.get(zone.id)?.length ?? 0) > 0;
    const hasActiveSlots = (input.slotCountByZone.get(zone.id) ?? 0) > 0;
    const deliveryEnabled = input.deliveryCapability && zone.deliveryEnabled;
    const collectionEnabled =
      input.collectionCapability &&
      input.activeCollectionPoints.length > 0 &&
      zone.collectionEnabled;
    zoneState[zone.id] = {
      deliveryEnabled,
      deliveryAvailable: deliveryEnabled && coverageConfigured && hasActiveSlots,
      coverageConfigured,
      hasActiveSlots,
      collectionEnabled,
    };
  }
  const coverageConfigured = activeDeliveryZones.some(
    (zone) => (input.areasByZone.get(zone.id)?.length ?? 0) > 0,
  );
  const hasActiveSlots = activeDeliveryZones.some(
    (zone) =>
      (input.slotCountByZone.get(zone.id) ?? 0) > 0 &&
      (input.areasByZone.get(zone.id)?.length ?? 0) > 0,
  );
  const deliveryAvailable =
    input.deliveryCapability &&
    activeDeliveryZones.some((zone) => zoneState[zone.id]?.deliveryAvailable === true);
  let deliveryReason: CommerceDeliveryAvailabilityReason = null;
  if (!input.deliveryCapability) {
    deliveryReason = "capability_disabled";
  } else if (activeDeliveryZones.length === 0) {
    deliveryReason = "no_delivery_zone";
  } else if (!coverageConfigured) {
    deliveryReason = "no_coverage";
  } else if (!hasActiveSlots) {
    deliveryReason = "no_slots";
  } else if (!deliveryAvailable) {
    deliveryReason = "no_slots";
  }
  const collectionAvailable = input.collectionCapability && input.activeCollectionPoints.length > 0;
  const collectionReason: CommerceCollectionAvailabilityReason = !input.collectionCapability
    ? "capability_disabled"
    : input.activeCollectionPoints.length === 0
      ? "no_collection_point"
      : null;
  return {
    delivery: {
      serviceEnabled: input.deliveryCapability && activeDeliveryZones.length > 0,
      available: deliveryAvailable,
      coverageConfigured,
      hasActiveSlots,
      reason: deliveryReason,
    },
    collection: {
      available: collectionAvailable,
      reason: collectionReason,
    },
    zones: zoneState,
  };
}
