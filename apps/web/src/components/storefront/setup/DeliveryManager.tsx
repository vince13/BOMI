"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import { StatusPill } from "./SetupPrimitives";
import type {
  WorkspaceCollectionPoint,
  WorkspaceDeliveryZone,
  WorkspaceGeography,
} from "../../../lib/storefront-workspace.server";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function nairaToMinor(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : 0;
}

export function DeliveryManager({
  storefrontId,
  zones,
  collectionPoints,
  collectionPointsUnavailable = false,
  geography,
}: {
  storefrontId: string;
  zones: readonly WorkspaceDeliveryZone[];
  collectionPoints: readonly WorkspaceCollectionPoint[];
  collectionPointsUnavailable?: boolean;
  geography: WorkspaceGeography;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [zoneName, setZoneName] = useState("");
  const [fee, setFee] = useState("");
  const [minimum, setMinimum] = useState("");
  const [freeThreshold, setFreeThreshold] = useState("");
  const [leadTime, setLeadTime] = useState("");
  const [capacity, setCapacity] = useState("");
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [collectionEnabled, setCollectionEnabled] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState(zones[0]?.id ?? "");
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) ?? zones[0];
  const [coverageLevel, setCoverageLevel] = useState<"state" | "lga" | "locality">("state");
  const [stateId, setStateId] = useState("");
  const [lgaId, setLgaId] = useState("");
  const [localityId, setLocalityId] = useState("");
  const [slotDays, setSlotDays] = useState<number[]>([]);
  const [slotStart, setSlotStart] = useState("");
  const [slotEnd, setSlotEnd] = useState("");
  const [slotCutoff, setSlotCutoff] = useState("");
  const [slotCapacity, setSlotCapacity] = useState("");
  const [pointName, setPointName] = useState("");
  const [pointAddress, setPointAddress] = useState("");
  const [zoneSaved, setZoneSaved] = useState("");
  const [areaSaved, setAreaSaved] = useState("");
  const [slotSaved, setSlotSaved] = useState("");
  const [pointSaved, setPointSaved] = useState("");

  useEffect(() => {
    if (selectedZoneId && zones.some((zone) => zone.id === selectedZoneId)) return;
    if (zones[0]?.id) setSelectedZoneId(zones[0].id);
  }, [selectedZoneId, zones]);

  const lgas = useMemo(
    () => geography.lgas.filter((lga) => !stateId || lga.stateId === stateId),
    [geography.lgas, stateId],
  );
  const localities = useMemo(
    () => geography.localities.filter((locality) => !lgaId || locality.lgaId === lgaId),
    [geography.localities, lgaId],
  );
  const savedPoints = collectionPoints.filter((point) => point.status === "active");

  async function request(path: string, body: unknown, method = "POST") {
    const response = await fetch(path, {
      method,
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { message?: string; id?: string };
    if (!response.ok) throw new Error(payload.message ?? "The change could not be saved.");
    return payload;
  }

  async function createZone(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setZoneSaved("");
    if (!zoneName.trim()) {
      setError("Give the delivery zone a name.");
      return;
    }
    if (!deliveryEnabled && !collectionEnabled) {
      setError("Choose delivery, collection, or both for this zone.");
      return;
    }
    if (deliveryEnabled && fee.trim() === "") {
      setError("Enter the approved delivery fee, or 0 if delivery is free.");
      return;
    }
    setBusy(true);
    try {
      const created = await request("/api/bomi/commerce/delivery-zones", {
        storefrontId,
        name: zoneName.trim(),
        status: "active",
        currencyCode: "NGN",
        deliveryEnabled,
        collectionEnabled,
        deliveryFeeMinor: nairaToMinor(fee),
        minimumOrderMinor: nairaToMinor(minimum),
        freeDeliveryThresholdMinor: freeThreshold.trim() ? nairaToMinor(freeThreshold) : null,
        leadTimeMinutes: Number.parseInt(leadTime, 10) || 0,
        capacityPerSlot: capacity.trim() ? Number.parseInt(capacity, 10) : null,
        metadata: {},
      });
      const message = `${zoneName.trim()} saved. It is listed below and under Zones and slots.`;
      setZoneSaved(message);
      toast.success("Delivery zone created.");
      if (created.id) setSelectedZoneId(created.id);
      setZoneName("");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "The zone could not be created.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function addArea(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedZone) return;
    setError("");
    setAreaSaved("");
    if (geography.states.length > 0 && !stateId) {
      setError("Choose the approved state for this coverage area.");
      return;
    }
    setBusy(true);
    try {
      await request(`/api/bomi/commerce/delivery-zones/${selectedZone.id}/areas`, {
        coverageLevel,
        countryCode: "NG",
        ...(coverageLevel === "state" ? { stateId } : {}),
        ...(coverageLevel === "lga" ? { stateId, lgaId } : {}),
        ...(coverageLevel === "locality" ? { stateId, lgaId, localityId } : {}),
      });
      const message = `Coverage saved for ${selectedZone.name}.`;
      setAreaSaved(message);
      toast.success("Coverage area added.");
      router.refresh();
    } catch (areaError) {
      setError(areaError instanceof Error ? areaError.message : "The area could not be added.");
    } finally {
      setBusy(false);
    }
  }

  function toggleSlotDay(day: number) {
    setSlotDays((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort(),
    );
  }

  async function addSlot(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedZone) return;
    setError("");
    setSlotSaved("");
    if (slotDays.length === 0) {
      setError("Choose one or more approved days for this slot.");
      return;
    }
    if (!slotStart || !slotEnd) {
      setError("Enter the approved start and end times for this slot.");
      return;
    }
    setBusy(true);
    try {
      const savedDays: string[] = [];
      for (const day of slotDays) {
        await request(`/api/bomi/commerce/delivery-zones/${selectedZone.id}/slots`, {
          dayOfWeek: day,
          startTime: slotStart,
          endTime: slotEnd,
          cutoffMinutes: Number.parseInt(slotCutoff, 10) || 0,
          capacity: slotCapacity.trim() ? Number.parseInt(slotCapacity, 10) : null,
        });
        savedDays.push(DAYS[day] ?? String(day));
      }
      const message = `Slots saved for ${selectedZone.name}: ${savedDays.join(", ")} · ${slotStart}–${slotEnd}.`;
      setSlotSaved(message);
      toast.success("Delivery slots added.");
      router.refresh();
    } catch (slotError) {
      setError(slotError instanceof Error ? slotError.message : "The slot could not be added.");
    } finally {
      setBusy(false);
    }
  }

  async function addCollectionPoint(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPointSaved("");
    if (!pointName.trim() || !pointAddress.trim()) {
      setError("Add a collection point name and address.");
      return;
    }
    setBusy(true);
    try {
      await request("/api/bomi/commerce/collection-points", {
        storefrontId,
        name: pointName.trim(),
        addressLine: pointAddress.trim(),
      });
      const message = `${pointName.trim()} saved at ${pointAddress.trim()}.`;
      setPointSaved(message);
      toast.success("Collection point added.");
      setPointName("");
      setPointAddress("");
      router.refresh();
    } catch (pointError) {
      setError(
        pointError instanceof Error
          ? pointError.message
          : "The collection point could not be added.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}

      <section className="bs-card p-5 sm:p-6" id="delivery-zones">
        <p className="bs-kicker">New delivery zone</p>
        <h2 className="bs-display mt-1 text-2xl">Where do you deliver?</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
          A zone groups the areas you serve with one set of fees and timing. Customers only see
          delivery as available when the storefront delivery capability is enabled and a zone has
          both a coverage area and at least one active slot. You can add more zones later for
          different parts of town.
        </p>
        {zoneSaved ? (
          <p className="mt-4 rounded-xl border border-[#b9d8c6] bg-[#edf7f1] p-3 text-sm text-[#1f6b4a]">
            {zoneSaved}
          </p>
        ) : null}
        {zones.length > 0 ? (
          <ul className="mt-4 grid gap-2">
            {zones.map((zone) => (
              <li
                key={zone.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bs-line)] bg-[#fbf7f0] px-3 py-2 text-sm"
              >
                <span>
                  {zone.name} · ₦{Math.round(zone.deliveryFeeMinor / 100).toLocaleString("en-NG")}
                </span>
                <span className="flex flex-wrap gap-2">
                  <StatusPill tone={zone.status === "active" ? "good" : "warn"}>{zone.status}</StatusPill>
                  <StatusPill tone="neutral">
                    {zone.areas.length} area{zone.areas.length === 1 ? "" : "s"}
                  </StatusPill>
                  <StatusPill tone={zone.slots.length > 0 ? "good" : "warn"}>
                    {zone.slots.length} slot{zone.slots.length === 1 ? "" : "s"}
                  </StatusPill>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
            No delivery zones are saved yet. A successful save will appear in this list.
          </p>
        )}
        <form onSubmit={createZone} className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label htmlFor="zone-name" className="bs-label">
              Zone name
            </label>
            <input
              id="zone-name"
              className="bs-input"
              value={zoneName}
              onChange={(event) => setZoneName(event.target.value)}
              placeholder="Approved zone name"
              required
            />
          </div>
          <div>
            <label htmlFor="zone-fee" className="bs-label">
              Delivery fee (₦)
            </label>
            <input
              id="zone-fee"
              type="number"
              min="0"
              className="bs-input"
              value={fee}
              onChange={(event) => setFee(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="zone-min" className="bs-label">
              Minimum order (₦)
            </label>
            <input
              id="zone-min"
              type="number"
              min="0"
              className="bs-input"
              value={minimum}
              onChange={(event) => setMinimum(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="zone-free" className="bs-label">
              Free delivery from (₦)
            </label>
            <input
              id="zone-free"
              type="number"
              min="0"
              className="bs-input"
              value={freeThreshold}
              onChange={(event) => setFreeThreshold(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="zone-lead" className="bs-label">
              Lead time (minutes)
            </label>
            <input
              id="zone-lead"
              type="number"
              min="0"
              className="bs-input"
              value={leadTime}
              onChange={(event) => setLeadTime(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="zone-capacity" className="bs-label">
              Capacity per slot
            </label>
            <input
              id="zone-capacity"
              type="number"
              min="1"
              className="bs-input"
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-end gap-4 pb-2 text-sm">
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={deliveryEnabled}
                onChange={(event) => setDeliveryEnabled(event.target.checked)}
              />
              Delivery
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={collectionEnabled}
                onChange={(event) => setCollectionEnabled(event.target.checked)}
              />
              Collection
            </label>
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button type="submit" className="bs-btn bs-btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Create zone"}
            </button>
          </div>
        </form>
      </section>

      {zones.length > 0 ? (
        <section className="bs-card p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="bs-kicker">Configure coverage</p>
              <h2 className="bs-display mt-1 text-2xl">Zones and slots.</h2>
            </div>
            <select
              aria-label="Select delivery zone"
              className="bs-select max-w-xs"
              value={selectedZone?.id ?? ""}
              onChange={(event) => setSelectedZoneId(event.target.value)}
            >
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name} · ₦{Math.round(zone.deliveryFeeMinor / 100)}
                </option>
              ))}
            </select>
          </div>

          {selectedZone ? (
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
                <h3 className="text-sm font-semibold">Coverage</h3>
                {areaSaved ? (
                  <p className="mt-2 rounded-xl border border-[#b9d8c6] bg-[#edf7f1] p-3 text-xs text-[#1f6b4a]">
                    {areaSaved}
                  </p>
                ) : null}
                {selectedZone.areas.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--bs-muted)]">
                    No areas yet. Add at least one state, LGA or locality.
                  </p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {selectedZone.areas.map((area) => {
                      const level = area.coverage_level ?? area.coverageLevel ?? "area";
                      const label =
                        level === "locality"
                          ? geography.localities.find(
                              (item) => item.id === (area.locality_id ?? area.localityId),
                            )?.name
                          : level === "lga"
                            ? geography.lgas.find((item) => item.id === (area.lga_id ?? area.lgaId))
                                ?.name
                            : geography.states.find(
                                (item) => item.id === (area.state_id ?? area.stateId),
                              )?.name;
                      return (
                        <li
                          key={area.id}
                          className="rounded-full border border-[var(--bs-line)] bg-white px-3 py-1 text-xs"
                        >
                          {label ?? `${level} coverage`}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {geography.states.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs leading-relaxed text-[#7a4a12]">
                    No approved state or local-government coverage list is loaded yet. Coverage cannot
                    be added until that approved geography list is available. Do not invent delivery
                    areas.
                  </p>
                ) : (
                  <form onSubmit={addArea} className="mt-4 grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label htmlFor="coverage-level" className="bs-label">
                          Level
                        </label>
                        <select
                          id="coverage-level"
                          className="bs-select"
                          value={coverageLevel}
                          onChange={(event) =>
                            setCoverageLevel(event.target.value as "state" | "lga" | "locality")
                          }
                        >
                          <option value="state">State</option>
                          <option value="lga">LGA</option>
                          <option value="locality">Town / area</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="coverage-state" className="bs-label">
                          State
                        </label>
                        <select
                          id="coverage-state"
                          className="bs-select"
                          value={stateId}
                          onChange={(event) => {
                            setStateId(event.target.value);
                            setLgaId("");
                            setLocalityId("");
                          }}
                        >
                          <option value="">Select state</option>
                          {geography.states.map((state) => (
                            <option key={state.id} value={state.id}>
                              {state.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      {coverageLevel !== "state" ? (
                        <div>
                          <label htmlFor="coverage-lga" className="bs-label">
                            LGA
                          </label>
                          <select
                            id="coverage-lga"
                            className="bs-select"
                            value={lgaId}
                            onChange={(event) => {
                              setLgaId(event.target.value);
                              setLocalityId("");
                            }}
                          >
                            <option value="">Select LGA</option>
                            {lgas.map((lga) => (
                              <option key={lga.id} value={lga.id}>
                                {lga.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                      {coverageLevel === "locality" ? (
                        <div>
                          <label htmlFor="coverage-locality" className="bs-label">
                            Town / area
                          </label>
                          <select
                            id="coverage-locality"
                            className="bs-select"
                            value={localityId}
                            onChange={(event) => setLocalityId(event.target.value)}
                          >
                            <option value="">Select area</option>
                            {localities.map((locality) => (
                              <option key={locality.id} value={locality.id}>
                                {locality.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="submit"
                      className="bs-btn bs-btn-light justify-self-start"
                      disabled={
                        busy ||
                        (coverageLevel === "lga" && !lgaId) ||
                        (coverageLevel === "locality" && !localityId)
                      }
                    >
                      Add coverage area
                    </button>
                  </form>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
                <h3 className="text-sm font-semibold">Delivery slots</h3>
                {slotSaved ? (
                  <p className="mt-2 rounded-xl border border-[#b9d8c6] bg-[#edf7f1] p-3 text-xs text-[#1f6b4a]">
                    {slotSaved}
                  </p>
                ) : null}
                {selectedZone.slots.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--bs-muted)]">No slots yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2 text-xs">
                    {selectedZone.slots.map((slot) => (
                      <li
                        key={slot.id}
                        className="flex justify-between gap-3 rounded-lg bg-white px-3 py-2"
                      >
                        <span>
                          {DAYS[slot.dayOfWeek ?? slot.day_of_week ?? 0]} ·{" "}
                          {(slot.startTime ?? slot.start_time ?? "").slice(0, 5)}–
                          {(slot.endTime ?? slot.end_time ?? "").slice(0, 5)}
                        </span>
                        <span className="text-[var(--bs-muted)]">
                          {slot.capacity ? `${slot.capacity} orders` : "Unlimited"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={addSlot} className="mt-4 grid gap-3">
                  <fieldset>
                    <legend className="bs-label">Days</legend>
                    <p className="mt-1 text-xs text-[var(--bs-muted)]">
                      Select every day that should use the same start, end, cut-off and capacity.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {DAYS.map((day, index) => (
                        <label
                          key={day}
                          className={`flex min-h-11 items-center gap-2 rounded-full border px-3 text-xs ${
                            slotDays.includes(index)
                              ? "border-[#1f6b4a] bg-[#edf7f1] text-[#1f6b4a]"
                              : "border-[var(--bs-line)] bg-white"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4"
                            checked={slotDays.includes(index)}
                            onChange={() => toggleSlotDay(index)}
                          />
                          {day}
                        </label>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="bs-btn bs-btn-light text-xs"
                        onClick={() => setSlotDays([0, 1, 2, 3, 4, 5, 6])}
                      >
                        Select all days
                      </button>
                      <button
                        type="button"
                        className="bs-btn bs-btn-light text-xs"
                        onClick={() => setSlotDays([1, 2, 3, 4, 5])}
                      >
                        Weekdays
                      </button>
                      <button
                        type="button"
                        className="bs-btn bs-btn-light text-xs"
                        onClick={() => setSlotDays([])}
                      >
                        Clear days
                      </button>
                    </div>
                  </fieldset>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="slot-capacity" className="bs-label">
                        Capacity
                      </label>
                      <input
                        id="slot-capacity"
                        type="number"
                        min="1"
                        className="bs-input"
                        value={slotCapacity}
                        onChange={(event) => setSlotCapacity(event.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="slot-cutoff" className="bs-label">
                        Cut-off (minutes before)
                      </label>
                      <input
                        id="slot-cutoff"
                        type="number"
                        min="0"
                        className="bs-input"
                        value={slotCutoff}
                        onChange={(event) => setSlotCutoff(event.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="slot-start" className="bs-label">
                        Start
                      </label>
                      <input
                        id="slot-start"
                        type="time"
                        className="bs-input"
                        value={slotStart}
                        onChange={(event) => setSlotStart(event.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="slot-end" className="bs-label">
                        End
                      </label>
                      <input
                        id="slot-end"
                        type="time"
                        className="bs-input"
                        value={slotEnd}
                        onChange={(event) => setSlotEnd(event.target.value)}
                      />
                    </div>
                  </div>
                  <button type="submit" className="bs-btn bs-btn-light justify-self-start" disabled={busy}>
                    {slotDays.length > 1 ? `Add slots for ${slotDays.length} days` : "Add slot"}
                  </button>
                </form>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="bs-card p-5 sm:p-6" id="collection-points">
        <p className="bs-kicker">Collection</p>
        <h2 className="bs-display mt-1 text-2xl">A place to pick up.</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
          Add the kitchen or counter where customers can collect orders. Collection also requires
          the storefront-level collection capability to be enabled by a BOMI administrator or
          platform operator; adding a point alone does not switch collection on.
        </p>
        {pointSaved ? (
          <p className="mt-4 rounded-xl border border-[#b9d8c6] bg-[#edf7f1] p-3 text-sm text-[#1f6b4a]">
            {pointSaved}
          </p>
        ) : null}
        {collectionPointsUnavailable ? (
          <p className="mt-4 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
            Saved collection points could not be loaded. Refresh after the API is updated.
          </p>
        ) : savedPoints.length > 0 ? (
          <ul className="mt-4 grid gap-2">
            {savedPoints.map((point) => (
              <li
                key={point.id}
                className="rounded-xl border border-[#b9d8c6] bg-[#edf7f1] px-3 py-2 text-sm text-[#1f6b4a]"
              >
                <strong>{point.name}</strong>
                <span className="mt-1 block text-xs">{point.addressLine}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
            No collection points are saved yet. A successful save will appear in this list.
          </p>
        )}
        <form onSubmit={addCollectionPoint} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="point-name" className="bs-label">
              Collection point name
            </label>
            <input
              id="point-name"
              className="bs-input"
              value={pointName}
              onChange={(event) => setPointName(event.target.value)}
              placeholder="Approved collection point name"
            />
          </div>
          <div>
            <label htmlFor="point-address" className="bs-label">
              Address
            </label>
            <input
              id="point-address"
              className="bs-input"
              value={pointAddress}
              onChange={(event) => setPointAddress(event.target.value)}
              placeholder="Approved collection address"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="bs-btn bs-btn-primary" disabled={busy}>
              Add collection point
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
