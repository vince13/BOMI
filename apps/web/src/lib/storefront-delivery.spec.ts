import {
  collectionAvailabilityMessage,
  deliveryAvailabilityMessage,
  eligibleCoverageGeography,
} from "./storefront-delivery";
import type { StorefrontGeography } from "./storefront-types";

const geography: StorefrontGeography = {
  countries: [{ code: "NG", name: "Nigeria" }],
  states: [
    { id: "state-a", countryCode: "NG", code: "A", name: "State A" },
    { id: "state-b", countryCode: "NG", code: "B", name: "State B" },
  ],
  lgas: [
    { id: "lga-a1", stateId: "state-a", code: "A1", name: "LGA A1" },
    { id: "lga-a2", stateId: "state-a", code: "A2", name: "LGA A2" },
    { id: "lga-b1", stateId: "state-b", code: "B1", name: "LGA B1" },
  ],
  localities: [
    {
      id: "loc-a1-covered",
      lgaId: "lga-a1",
      parentId: null,
      level: "town",
      name: "Covered",
      aliases: [],
    },
    {
      id: "loc-a1-other",
      lgaId: "lga-a1",
      parentId: null,
      level: "town",
      name: "Other",
      aliases: [],
    },
    {
      id: "loc-a2",
      lgaId: "lga-a2",
      parentId: null,
      level: "town",
      name: "LGA A2 town",
      aliases: [],
    },
  ],
};

describe("storefront delivery coverage presentation", () => {
  it("lists only covered states, LGAs and localities for locality coverage", () => {
    const result = eligibleCoverageGeography(
      geography,
      [
        {
          coverageLevel: "locality",
          stateId: "state-a",
          lgaId: "lga-a1",
          localityId: "loc-a1-covered",
        },
      ],
      { stateId: "state-a", lgaId: "", localityId: "" },
    );
    expect(result.states.map((state) => state.id)).toEqual(["state-a"]);
    expect(result.lgas.map((lga) => lga.id)).toEqual(["lga-a1"]);
    expect(result.requiresLga).toBe(true);
    expect(result.covered).toBe(false);
    expect(result.coverageHint).toMatch(/local government area/);
    const lgaSelected = eligibleCoverageGeography(
      geography,
      [
        {
          coverageLevel: "locality",
          stateId: "state-a",
          lgaId: "lga-a1",
          localityId: "loc-a1-covered",
        },
      ],
      { stateId: "state-a", lgaId: "lga-a1", localityId: "" },
    );
    expect(lgaSelected.localities.map((locality) => locality.id)).toEqual(["loc-a1-covered"]);
    expect(lgaSelected.requiresLocality).toBe(true);
    expect(lgaSelected.covered).toBe(false);
    expect(lgaSelected.coverageHint).toMatch(/town or area/);
    const covered = eligibleCoverageGeography(
      geography,
      [
        {
          coverageLevel: "locality",
          stateId: "state-a",
          lgaId: "lga-a1",
          localityId: "loc-a1-covered",
        },
      ],
      { stateId: "state-a", lgaId: "lga-a1", localityId: "loc-a1-covered" },
    );
    expect(covered.covered).toBe(true);
    expect(covered.coverageHint).toBe("");
  });

  it("treats state-level coverage as covering the state without forcing LGA/locality", () => {
    const result = eligibleCoverageGeography(
      geography,
      [{ coverageLevel: "state", stateId: "state-a", lgaId: null, localityId: null }],
      { stateId: "state-a", lgaId: "", localityId: "" },
    );
    expect(result.states.map((state) => state.id)).toEqual(["state-a"]);
    expect(result.lgas.map((lga) => lga.id)).toEqual(["lga-a1", "lga-a2"]);
    expect(result.requiresLga).toBe(false);
    expect(result.requiresLocality).toBe(false);
    expect(result.covered).toBe(true);
  });

  it("reports outside-coverage addresses and missing coverage clearly", () => {
    const outside = eligibleCoverageGeography(
      geography,
      [{ coverageLevel: "lga", stateId: "state-a", lgaId: "lga-a1", localityId: null }],
      { stateId: "state-a", lgaId: "lga-a2", localityId: "" },
    );
    expect(outside.covered).toBe(false);
    expect(outside.lgas.map((lga) => lga.id)).toEqual(["lga-a1"]);
    expect(outside.coverageHint).toMatch(/outside/);
    const none = eligibleCoverageGeography(geography, [], {
      stateId: "",
      lgaId: "",
      localityId: "",
    });
    expect(none.covered).toBe(false);
    expect(none.states).toEqual([]);
    expect(none.coverageHint).toMatch(/not configured/);
  });

  it("uses checkout mode to allow full sample/preview geography", () => {
    const result = eligibleCoverageGeography(
      geography,
      [],
      { stateId: "", lgaId: "", localityId: "" },
      true,
    );
    expect(result.states).toHaveLength(2);
    expect(result.covered).toBe(true);
  });

  it("provides clear delivery and collection unavailable messages", () => {
    expect(
      deliveryAvailabilityMessage({
        available: false,
        serviceEnabled: true,
        reason: "no_coverage",
      }),
    ).toMatch(/coverage areas are not configured/);
    expect(
      deliveryAvailabilityMessage({ available: false, serviceEnabled: true, reason: "no_slots" }),
    ).toMatch(/No active delivery slots/);
    expect(
      deliveryAvailabilityMessage({
        available: false,
        serviceEnabled: false,
        reason: "capability_disabled",
      }),
    ).toMatch(/not enabled/);
    expect(
      collectionAvailabilityMessage({
        collectionEnabled: false,
        collectionReason: "capability_disabled",
      }),
    ).toMatch(/not enabled/);
    expect(
      collectionAvailabilityMessage({
        collectionEnabled: false,
        collectionReason: "no_collection_point",
      }),
    ).toMatch(/no active collection point/);
    expect(collectionAvailabilityMessage({ collectionEnabled: true, collectionReason: null })).toBe(
      "",
    );
  });
});
