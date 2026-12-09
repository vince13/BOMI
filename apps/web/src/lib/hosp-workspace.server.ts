import { apiGet, type ApiResult } from "./api.server";
import { canAny, listNodes, listPermissions } from "./organisation.server";
import { enrichRowLabels, labelMap } from "./display-rows";
import type { JsonRecord } from "./records";

export async function loadHospWorkspace() {
  const [
    nodes,
    permissionsResult,
    categories,
    rooms,
    guests,
    reservations,
    cancellations,
    stays,
    departures,
    settlements,
    housekeeping,
    guestRequests,
    accounts,
  ] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/room-categories"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/rooms"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/guests"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/reservations"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/reservation-cancellations"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/stays"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/departures"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/stay-settlements"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/housekeeping"),
    apiGet<JsonRecord[]>("/api/v1/operational/hosp/guest-requests"),
    apiGet<JsonRecord[]>("/api/v1/operational/finance/ledger-accounts"),
  ]);

  const p = permissionsResult.ok ? permissionsResult.data : [];
  const categoryMap = categories.ok ? labelMap(categories.data, "id", ["name"]) : new Map();
  const roomMap = rooms.ok ? labelMap(rooms.data, "id", ["room_number"]) : new Map();
  const guestMap = guests.ok ? labelMap(guests.data, "id", ["display_name"]) : new Map();
  const reservationMap = reservations.ok
    ? labelMap(reservations.data, "id", ["source_label"])
    : new Map();
  const stayMap = stays.ok
    ? labelMap(
        enrichRowLabels(stays.data, [
          { sourceKey: "reservation_id", targetKey: "reservation_label", lookup: reservationMap },
        ]),
        "id",
        ["reservation_label"],
      )
    : new Map();

  const manageRooms = canAny(p, "hospitality.manage_rooms", nodes);
  const recordReservation = canAny(p, "hospitality.record_reservation", nodes);
  const recordStay = canAny(p, "hospitality.record_stay", nodes);
  const recordHousekeeping = canAny(p, "hospitality.record_housekeeping", nodes);
  const recordGuest = canAny(p, "hospitality.record_guest", nodes);
  const settlementAllowed = recordStay && canAny(p, "finance.post", nodes);

  const cancelledIds = new Set(
    cancellations.ok ? cancellations.data.map((r) => String(r.reservation_id)) : [],
  );
  const settledDepartureIds = new Set(
    settlements.ok ? settlements.data.map((r) => String(r.departure_id)) : [],
  );

  const departureOpts =
    departures.ok && stays.ok
      ? departures.data
          .filter((d) => !settledDepartureIds.has(String(d.id)))
          .map((d) => {
            const stay = stays.data.find((s) => String(s.id) === String(d.stay_id));
            const resLabel = stay
              ? reservationMap.get(String(stay.reservation_id)) ?? String(stay.reservation_id).slice(0, 8)
              : String(d.stay_id).slice(0, 8);
            return {
              id: String(d.id),
              label: `Departure — ${resLabel}`,
              detail: `Stay ${String(d.stay_id).slice(0, 8)}…`,
            };
          })
      : [];

  return {
    nodes,
    permissionsResult,
    categories,
    rooms,
    guests,
    reservations,
    cancellations,
    stays,
    departures,
    settlements,
    housekeeping,
    guestRequests,
    accounts,
    manageRooms,
    recordReservation,
    recordStay,
    recordHousekeeping,
    recordGuest,
    settlementAllowed,
    departureOpts,
    accountOpts: accounts.ok ? accounts.data : [],
    display: {
      rooms: rooms.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(rooms.data, [
              { sourceKey: "category_id", targetKey: "category_label", lookup: categoryMap },
            ]),
          }
        : rooms,
      reservations: reservations.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(reservations.data, [
              { sourceKey: "guest_id", targetKey: "guest_label", lookup: guestMap },
              { sourceKey: "room_id", targetKey: "room_label", lookup: roomMap },
            ]),
          }
        : reservations,
      stays: stays.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(stays.data, [
              { sourceKey: "reservation_id", targetKey: "reservation_label", lookup: reservationMap },
            ]),
          }
        : stays,
      departures: departures.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(departures.data, [
              { sourceKey: "stay_id", targetKey: "stay_label", lookup: stayMap },
            ]),
          }
        : departures,
      housekeeping: housekeeping.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(housekeeping.data, [
              { sourceKey: "room_id", targetKey: "room_label", lookup: roomMap },
            ]),
          }
        : housekeeping,
      guestRequests: guestRequests.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(guestRequests.data, [
              { sourceKey: "guest_id", targetKey: "guest_label", lookup: guestMap },
              { sourceKey: "reservation_id", targetKey: "reservation_label", lookup: reservationMap },
            ]),
          }
        : guestRequests,
    },
    stats: {
      roomCount: rooms.ok ? rooms.data.length : 0,
      activeReservationCount: reservations.ok
        ? reservations.data.filter((r) => !cancelledIds.has(String(r.id))).length
        : 0,
      inHouseCount: stays.ok ? stays.data.length : 0,
      pendingDepartureCount: departures.ok
        ? departures.data.filter((d) => !settledDepartureIds.has(String(d.id))).length
        : 0,
    },
  };
}