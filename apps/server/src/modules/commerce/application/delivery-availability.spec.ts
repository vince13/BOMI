import type { CommercePublicDeliveryCoverageArea } from "@bomi/contracts";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  addressMatchesCoverageArea,
  computeStorefrontDeliveryAvailability,
  zoneMatchesAddress,
} from "./delivery-availability";
import { publicDeliveryOptions } from "./delivery";

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STOREFRONT = "a5000000-0000-4000-8000-000000000001";
const ZONE = "ae000000-0000-4000-8000-000000000001";
const STATE = "ab000000-0000-4000-8000-000000000001";
const LGA = "ac000000-0000-4000-8000-000000000001";
const LOCALITY = "ad000000-0000-4000-8000-000000000001";
const OTHER_LOCALITY = "ad000000-0000-4000-8000-000000000002";
const POINT = "af000000-0000-4000-8000-000000000001";

const localityArea: CommercePublicDeliveryCoverageArea = {
  coverageLevel: "locality",
  stateId: STATE,
  lgaId: LGA,
  localityId: LOCALITY,
};

function combo(input: {
  deliveryCapability?: boolean;
  collectionCapability?: boolean;
  deliveryEnabled?: boolean;
  collectionEnabled?: boolean;
  areas?: CommercePublicDeliveryCoverageArea[];
  slots?: number;
  points?: number;
}) {
  return computeStorefrontDeliveryAvailability({
    deliveryCapability: input.deliveryCapability ?? true,
    collectionCapability: input.collectionCapability ?? true,
    zones: [
      {
        id: ZONE,
        deliveryEnabled: input.deliveryEnabled ?? true,
        collectionEnabled: input.collectionEnabled ?? true,
      },
    ],
    areasByZone: new Map([[ZONE, input.areas ?? [localityArea]]]),
    slotCountByZone: new Map([[ZONE, input.slots ?? 2]]),
    activeCollectionPoints:
      (input.points ?? 0) > 0
        ? [
            {
              id: POINT,
              name: "Synthetic counter",
              addressLine: "1 Test Road",
              instructions: null,
            },
          ]
        : [],
  });
}

describe("storefront delivery and collection availability rules", () => {
  it("hides collection when storefront collection capability is disabled even if a point and zone collection exist", () => {
    const result = combo({ collectionCapability: false, collectionEnabled: true, points: 1 });
    expect(result.collection).toEqual({
      available: false,
      reason: "capability_disabled",
    });
    expect(result.zones[ZONE]?.collectionEnabled).toBe(false);
  });

  it("marks collection unavailable when capability is enabled but no active collection point exists", () => {
    const result = combo({ collectionCapability: true, collectionEnabled: true, points: 0 });
    expect(result.collection).toEqual({
      available: false,
      reason: "no_collection_point",
    });
    expect(result.zones[ZONE]?.collectionEnabled).toBe(false);
  });

  it("makes collection available when capability is enabled and an active point exists", () => {
    const result = combo({ collectionCapability: true, collectionEnabled: true, points: 1 });
    expect(result.collection).toEqual({ available: true, reason: null });
    expect(result.zones[ZONE]?.collectionEnabled).toBe(true);
  });

  it("marks delivery unavailable when delivery is enabled but no coverage areas exist", () => {
    const result = combo({ deliveryEnabled: true, areas: [], slots: 2 });
    expect(result.delivery).toMatchObject({
      serviceEnabled: true,
      available: false,
      coverageConfigured: false,
      reason: "no_coverage",
    });
    expect(result.zones[ZONE]?.deliveryAvailable).toBe(false);
  });

  it("marks delivery unavailable when coverage matches but no active slots exist", () => {
    const result = combo({ deliveryEnabled: true, areas: [localityArea], slots: 0 });
    expect(result.delivery).toMatchObject({
      serviceEnabled: true,
      available: false,
      coverageConfigured: true,
      hasActiveSlots: false,
      reason: "no_slots",
    });
    expect(result.zones[ZONE]?.deliveryAvailable).toBe(false);
  });

  it("marks delivery available when capability, coverage and active slots all exist", () => {
    const result = combo({ deliveryEnabled: true, areas: [localityArea], slots: 1 });
    expect(result.delivery).toMatchObject({
      serviceEnabled: true,
      available: true,
      coverageConfigured: true,
      hasActiveSlots: true,
      reason: null,
    });
    expect(result.zones[ZONE]?.deliveryAvailable).toBe(true);
  });

  it("honours storefront delivery capability even when a zone is delivery-enabled", () => {
    const result = combo({ deliveryCapability: false, deliveryEnabled: true });
    expect(result.delivery).toMatchObject({
      serviceEnabled: false,
      available: false,
      reason: "capability_disabled",
    });
  });

  it("matches addresses only at the configured coverage level", () => {
    const address = { stateId: STATE, lgaId: LGA, localityId: LOCALITY };
    expect(addressMatchesCoverageArea(localityArea, address)).toBe(true);
    expect(zoneMatchesAddress([localityArea], address)).toBe(true);
    expect(
      addressMatchesCoverageArea(localityArea, {
        stateId: STATE,
        lgaId: LGA,
        localityId: OTHER_LOCALITY,
      }),
    ).toBe(false);
    expect(zoneMatchesAddress([localityArea], { stateId: STATE })).toBe(false);
    expect(zoneMatchesAddress([localityArea], { stateId: STATE, lgaId: LGA })).toBe(false);
    const lgaArea: CommercePublicDeliveryCoverageArea = {
      coverageLevel: "lga",
      stateId: STATE,
      lgaId: LGA,
      localityId: null,
    };
    expect(zoneMatchesAddress([lgaArea], { stateId: STATE, lgaId: LGA })).toBe(true);
    expect(zoneMatchesAddress([lgaArea], { stateId: STATE, lgaId: "other" })).toBe(false);
    const stateArea: CommercePublicDeliveryCoverageArea = {
      coverageLevel: "state",
      stateId: STATE,
      lgaId: null,
      localityId: null,
    };
    expect(zoneMatchesAddress([stateArea], { stateId: STATE })).toBe(true);
    expect(zoneMatchesAddress([stateArea], { stateId: "other" })).toBe(false);
  });
});

function deliveryOptionsClient(input: {
  deliveryCapability: boolean;
  collectionCapability: boolean;
  collectionEnabled: boolean;
  points: Array<{ id: string; name: string; address_line: string; instructions: string | null }>;
  areas: Array<{
    zone_id: string;
    coverage_level: "state" | "lga" | "locality";
    state_id: string | null;
    lga_id: string | null;
    locality_id: string | null;
  }>;
  slots: Array<{
    id: string;
    zone_id: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    cutoff_minutes: number;
    capacity: number | null;
    status: string;
  }>;
}): SessionQueryClient {
  return {
    async query<Row extends Record<string, unknown>>(sql: string, params?: readonly unknown[]) {
      if (sql.includes("FROM commerce_storefronts")) {
        return {
          rows: [
            {
              id: STOREFRONT,
              name: "Synthetic Store",
              slug: "synthetic-store",
              default_currency: "NGN",
              time_zone: "Africa/Lagos",
              public_config: {},
              status: "active",
              publication_state: "published",
            },
          ] as unknown as Row[],
        };
      }
      if (sql.includes("FROM commerce_storefront_capabilities")) {
        return {
          rows: [
            { capability: "delivery", enabled: input.deliveryCapability },
            { capability: "collection", enabled: input.collectionCapability },
          ] as unknown as Row[],
        };
      }
      if (sql.includes("FROM commerce_delivery_zones")) {
        return {
          rows: [
            {
              id: ZONE,
              tenant_id: TENANT,
              storefront_id: STOREFRONT,
              branch_id: null,
              name: "Smoke zone",
              status: "active",
              currency_code: "NGN",
              delivery_enabled: true,
              collection_enabled: input.collectionEnabled,
              delivery_fee_minor: 50000,
              minimum_order_minor: 0,
              free_delivery_threshold_minor: null,
              lead_time_minutes: 30,
              capacity_per_slot: null,
              metadata: {},
            },
          ] as unknown as Row[],
        };
      }
      if (sql.includes("FROM commerce_collection_points")) {
        return { rows: input.points as unknown as Row[] };
      }
      if (sql.includes("FROM commerce_delivery_zone_areas")) {
        return { rows: input.areas as unknown as Row[] };
      }
      if (sql.includes("FROM commerce_delivery_slots")) {
        return { rows: input.slots as unknown as Row[] };
      }
      if (sql.includes("current_storefront_id") || params) return { rows: [] as Row[] };
      throw new Error(`Unexpected SQL: ${sql.slice(0, 100)}`);
    },
  };
}

const slot = {
  id: "slot-1",
  zone_id: ZONE,
  day_of_week: 1,
  start_time: "09:00",
  end_time: "17:00",
  cutoff_minutes: 0,
  capacity: 5,
  status: "active",
};

describe("public delivery options projection", () => {
  it("hides zone-based collection when storefront capability is disabled", async () => {
    const result = await publicDeliveryOptions(
      deliveryOptionsClient({
        deliveryCapability: true,
        collectionCapability: false,
        collectionEnabled: true,
        points: [{ id: POINT, name: "Counter", address_line: "1 Road", instructions: null }],
        areas: [
          {
            zone_id: ZONE,
            coverage_level: "locality",
            state_id: STATE,
            lga_id: LGA,
            locality_id: LOCALITY,
          },
        ],
        slots: [slot],
      }),
      {},
    );
    expect(result.capabilities).toEqual({ delivery: true, collection: false });
    expect(result.collection).toEqual({
      available: false,
      reason: "capability_disabled",
      points: [],
    });
    expect(result.zones[0]).toMatchObject({
      deliveryEnabled: true,
      deliveryAvailable: true,
      collectionEnabled: false,
      collectionPoints: [],
    });
    expect(result.delivery).toMatchObject({ available: true, reason: null });
  });

  it("reports missing active collection point and disabled zone collection correctly", async () => {
    const result = await publicDeliveryOptions(
      deliveryOptionsClient({
        deliveryCapability: true,
        collectionCapability: true,
        collectionEnabled: true,
        points: [],
        areas: [
          {
            zone_id: ZONE,
            coverage_level: "locality",
            state_id: STATE,
            lga_id: LGA,
            locality_id: LOCALITY,
          },
        ],
        slots: [slot],
      }),
      {},
    );
    expect(result.collection).toEqual({
      available: false,
      reason: "no_collection_point",
      points: [],
    });
    const zoneDisabled = await publicDeliveryOptions(
      deliveryOptionsClient({
        deliveryCapability: true,
        collectionCapability: true,
        collectionEnabled: false,
        points: [{ id: POINT, name: "Counter", address_line: "1 Road", instructions: null }],
        areas: [
          {
            zone_id: ZONE,
            coverage_level: "locality",
            state_id: STATE,
            lga_id: LGA,
            locality_id: LOCALITY,
          },
        ],
        slots: [slot],
      }),
      {},
    );
    expect(zoneDisabled.collection).toMatchObject({
      available: true,
      points: [{ id: POINT, name: "Counter" }],
    });
    expect(zoneDisabled.zones[0]?.collectionEnabled).toBe(false);
  });

  it("returns coverage and active slot availability, and filters out matching addresses by coverage level", async () => {
    const client = deliveryOptionsClient({
      deliveryCapability: true,
      collectionCapability: true,
      collectionEnabled: true,
      points: [{ id: POINT, name: "Counter", address_line: "1 Road", instructions: null }],
      areas: [
        {
          zone_id: ZONE,
          coverage_level: "locality",
          state_id: STATE,
          lga_id: LGA,
          locality_id: LOCALITY,
        },
      ],
      slots: [slot],
    });
    const covered = await publicDeliveryOptions(client, {
      stateId: STATE,
      lgaId: LGA,
      localityId: LOCALITY,
    });
    expect(covered.zones).toHaveLength(1);
    expect(covered.zones[0]).toMatchObject({
      deliveryAvailable: true,
      coverageConfigured: true,
      hasActiveSlots: true,
      coverageAreas: [
        { coverageLevel: "locality", stateId: STATE, lgaId: LGA, localityId: LOCALITY },
      ],
      collectionPoints: [{ id: POINT, name: "Counter" }],
    });
    expect(covered.collection.points).toEqual([
      { id: POINT, name: "Counter", addressLine: "1 Road", instructions: null },
    ]);
    const outside = await publicDeliveryOptions(client, {
      stateId: STATE,
      lgaId: LGA,
      localityId: OTHER_LOCALITY,
    });
    expect(outside.zones).toEqual([]);
  });

  it("reports no coverage, no slots and capability-disabled states explicitly", async () => {
    const noCoverage = await publicDeliveryOptions(
      deliveryOptionsClient({
        deliveryCapability: true,
        collectionCapability: false,
        collectionEnabled: false,
        points: [],
        areas: [],
        slots: [slot],
      }),
      {},
    );
    expect(noCoverage.delivery).toMatchObject({
      serviceEnabled: true,
      available: false,
      coverageConfigured: false,
      reason: "no_coverage",
    });
    const noSlots = await publicDeliveryOptions(
      deliveryOptionsClient({
        deliveryCapability: true,
        collectionCapability: false,
        collectionEnabled: false,
        points: [],
        areas: [
          {
            zone_id: ZONE,
            coverage_level: "locality",
            state_id: STATE,
            lga_id: LGA,
            locality_id: LOCALITY,
          },
        ],
        slots: [],
      }),
      {},
    );
    expect(noSlots.delivery).toMatchObject({
      available: false,
      coverageConfigured: true,
      hasActiveSlots: false,
      reason: "no_slots",
    });
    const disabled = await publicDeliveryOptions(
      deliveryOptionsClient({
        deliveryCapability: false,
        collectionCapability: false,
        collectionEnabled: false,
        points: [],
        areas: [],
        slots: [],
      }),
      {},
    );
    expect(disabled.delivery).toMatchObject({
      serviceEnabled: false,
      available: false,
      reason: "capability_disabled",
    });
  });
});
