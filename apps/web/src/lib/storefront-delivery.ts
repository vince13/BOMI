import type {
  StorefrontCollectionReason,
  StorefrontData,
  StorefrontDeliveryCoverageArea,
  StorefrontDeliveryReason,
  StorefrontDeliverySlot,
  StorefrontGeography,
} from "./storefront-types";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function deliveryAvailabilityMessage(
  delivery: Pick<StorefrontData["delivery"], "available" | "serviceEnabled" | "reason">,
): string {
  if (delivery.available) return "";
  switch (delivery.reason as StorefrontDeliveryReason) {
    case "capability_disabled":
      return "Delivery is not enabled for this storefront.";
    case "no_delivery_zone":
      return "No delivery zone is configured yet.";
    case "no_coverage":
      return "Delivery coverage areas are not configured yet.";
    case "no_slots":
      return "No active delivery slots are available yet.";
    default:
      return delivery.serviceEnabled
        ? "Delivery is not available for the selected address."
        : "Delivery is not available yet.";
  }
}

export function collectionAvailabilityMessage(collection: {
  collectionEnabled: boolean;
  collectionReason: StorefrontCollectionReason;
}): string {
  if (collection.collectionEnabled) return "";
  if (collection.collectionReason === "capability_disabled") {
    return "Collection is not enabled for this storefront.";
  }
  if (collection.collectionReason === "no_collection_point") {
    return "Collection is not available yet — no active collection point is configured.";
  }
  return "Collection is not available yet.";
}

export function formatDeliverySlots(slots: readonly StorefrontDeliverySlot[]): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const slot of slots) {
    const label = `${DAY_NAMES[slot.dayOfWeek] ?? `Day ${slot.dayOfWeek + 1}`} ${slot.startTime.slice(0, 5)}–${slot.endTime.slice(0, 5)}`;
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels;
}

export interface CoverageSelection {
  stateId: string;
  lgaId: string;
  localityId: string;
}

export interface EligibleCoverageGeography {
  states: StorefrontGeography["states"];
  lgas: StorefrontGeography["lgas"];
  localities: StorefrontGeography["localities"];
  requiresLga: boolean;
  requiresLocality: boolean;
  covered: boolean;
  coverageHint: string;
}

export function addressCoveredByArea(
  area: StorefrontDeliveryCoverageArea,
  selection: CoverageSelection,
): boolean {
  if (area.coverageLevel === "locality") {
    return Boolean(selection.localityId && area.localityId === selection.localityId);
  }
  if (area.coverageLevel === "lga") {
    return Boolean(selection.lgaId && area.lgaId === selection.lgaId);
  }
  return Boolean(selection.stateId && area.stateId === selection.stateId);
}

/**
 * Filters the broad geography dataset to places with configured delivery coverage.
 * State-level coverage unlocks all LGAs/localities in that state; LGA coverage unlocks
 * that LGA; locality coverage shows only covered towns/areas and requires a selection.
 */
export function eligibleCoverageGeography(
  geography: StorefrontGeography,
  areas: readonly StorefrontDeliveryCoverageArea[],
  selection: CoverageSelection,
  checkoutMode = false,
): EligibleCoverageGeography {
  if (checkoutMode) {
    const stateId = selection.stateId || geography.states[0]?.id || "";
    const lgas = geography.lgas.filter((lga) => lga.stateId === stateId);
    const lgaId = selection.lgaId || lgas[0]?.id || "";
    const localities = geography.localities.filter((loc) => loc.lgaId === lgaId);
    return {
      states: geography.states,
      lgas,
      localities,
      requiresLga: false,
      requiresLocality: false,
      covered: Boolean(stateId),
      coverageHint: "",
    };
  }
  if (areas.length === 0) {
    return {
      states: [],
      lgas: [],
      localities: [],
      requiresLga: false,
      requiresLocality: false,
      covered: false,
      coverageHint: "Delivery coverage is not configured yet.",
    };
  }
  const stateIds = new Set(
    areas.map((area) => area.stateId).filter((value): value is string => typeof value === "string"),
  );
  const states = geography.states.filter((state) => stateIds.has(state.id));
  const stateId = selection.stateId;
  const stateWide =
    Boolean(stateId) &&
    areas.some((area) => area.coverageLevel === "state" && area.stateId === stateId);
  const lgas =
    stateId && states.some((state) => state.id === stateId)
      ? geography.lgas.filter(
          (lga) =>
            lga.stateId === stateId &&
            (stateWide ||
              areas.some(
                (area) =>
                  area.lgaId === lga.id &&
                  (area.coverageLevel === "lga" || area.coverageLevel === "locality"),
              )),
        )
      : [];
  const requiresLga = Boolean(stateId) && !stateWide && lgas.length > 0;
  const lgaId = selection.lgaId;
  const lgaWide =
    stateWide ||
    (Boolean(lgaId) &&
      lgas.some((lga) => lga.id === lgaId) &&
      areas.some((area) => area.coverageLevel === "lga" && area.lgaId === lgaId));
  const localities =
    lgaId && lgas.some((lga) => lga.id === lgaId)
      ? geography.localities.filter(
          (locality) =>
            locality.lgaId === lgaId &&
            (lgaWide ||
              areas.some(
                (area) => area.coverageLevel === "locality" && area.localityId === locality.id,
              )),
        )
      : [];
  const requiresLocality =
    Boolean(lgaId) && !lgaWide && localities.length > 0 && lgaId === selection.lgaId;
  let covered = false;
  if (selection.stateId && states.some((state) => state.id === selection.stateId)) {
    if (stateWide) {
      covered = true;
    } else if (selection.lgaId && lgas.some((lga) => lga.id === selection.lgaId)) {
      if (lgaWide) {
        covered = true;
      } else {
        covered = Boolean(
          selection.localityId &&
          localities.some((locality) => locality.id === selection.localityId),
        );
      }
    }
  }
  let coverageHint = "";
  if (!states.length) {
    coverageHint = "Delivery coverage is not configured for any area yet.";
  } else if (!selection.stateId) {
    coverageHint = "Select a covered state to check delivery.";
  } else if (!states.some((state) => state.id === selection.stateId)) {
    coverageHint = "This state is outside the configured delivery coverage.";
  } else if (requiresLga && !selection.lgaId) {
    coverageHint = "Select your local government area to check delivery coverage.";
  } else if (selection.lgaId && !lgas.some((lga) => lga.id === selection.lgaId)) {
    coverageHint = "This local government area is outside the configured delivery coverage.";
  } else if (requiresLocality && !selection.localityId) {
    coverageHint = "Select your town or area to check delivery coverage.";
  } else if (!covered) {
    coverageHint = "This address is outside the configured delivery coverage.";
  }
  return { states, lgas, localities, requiresLga, requiresLocality, covered, coverageHint };
}
