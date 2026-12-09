import { loadHospWorkspace } from "../../../../lib/hosp-workspace.server";
import { HospPageIntro } from "../../../../components/hosp/HospPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function HospitalityReservationsPage() {
  const ws = await loadHospWorkspace();
  return (
    <main>
      <HospPageIntro
        title="Reservations"
        description="One room per date span with a fixed quoted amount. Cancellations keep the reservation row; overlapping bookings are refused by the database."
      />
      <DataTable
        title="Guests"
        result={ws.guests}
        columns={[{ key: "display_name", label: "Guest" }, { key: "scope_type", label: "Scope" }]}
      />
      <DataTable
        title="Reservations"
        result={ws.display.reservations}
        columns={[
          { key: "guest_label", label: "Guest" },
          { key: "room_label", label: "Room" },
          { key: "arrives_on", label: "Arrives" },
          { key: "departs_on", label: "Departs" },
          { key: "quoted_amount", label: "Quote" },
          { key: "currency_code", label: "Currency" },
        ]}
      />
      <DataTable
        title="Cancellations"
        result={ws.cancellations}
        columns={[
          { key: "reservation_id", label: "Reservation ref" },
          { key: "reason", label: "Reason" },
        ]}
      />
      {ws.recordGuest ? (
        <ApiForm
          title="Register guest"
          endpoint="/api/bomi/hospitality/guests"
          nodes={ws.nodes}
          fields={[{ name: "displayName", label: "Display name", required: true }]}
          submitLabel="Add guest"
        />
      ) : null}
      {ws.recordReservation ? (
        <>
          <ApiForm
            title="Create reservation"
            endpoint="/api/bomi/hospitality/reservations"
            nodes={ws.nodes}
            fields={[
              {
                name: "guestId",
                label: "Guest",
                required: true,
                type: "remoteEntity",
                remoteListKind: "hosp-guests",
              },
              {
                name: "roomId",
                label: "Room",
                required: true,
                type: "remoteEntity",
                remoteListKind: "hosp-rooms",
              },
              { name: "arrivesOn", label: "Arrival date (YYYY-MM-DD)", required: true },
              { name: "departsOn", label: "Departure date (YYYY-MM-DD)", required: true },
              {
                name: "guestCount",
                label: "Guest count",
                required: true,
                type: "number",
                min: "1",
                step: "1",
              },
              {
                name: "quotedAmount",
                label: "Quoted amount",
                required: true,
                type: "number",
                min: "0.0001",
                step: "0.0001",
              },
              { name: "currencyCode", label: "Currency (ISO)", required: true },
              { name: "sourceLabel", label: "Booking source label", required: true },
            ]}
            submitLabel="Create reservation"
            testId="form-hosp-reservation"
          />
          <ApiForm
            title="Cancel reservation"
            endpoint="/api/bomi/hospitality/reservation-cancellations"
            nodes={ws.nodes}
            fields={[
              {
                name: "reservationId",
                label: "Reservation",
                required: true,
                type: "remoteEntity",
                remoteListKind: "hosp-reservations",
              },
              { name: "reason", label: "Cancellation reason", required: true },
            ]}
            submitLabel="Record cancellation"
          />
        </>
      ) : null}
      {ws.recordGuest ? (
        <ApiForm
          title="Guest request or complaint"
          endpoint="/api/bomi/hospitality/guest-requests"
          nodes={ws.nodes}
          fields={[
            {
              name: "guestId",
              label: "Guest",
              required: true,
              type: "remoteEntity",
              remoteListKind: "hosp-guests",
            },
            {
              name: "reservationId",
              label: "Reservation (optional)",
              type: "remoteEntity",
              remoteListKind: "hosp-reservations",
            },
            {
              name: "kind",
              label: "Kind",
              required: true,
              type: "select",
              options: ["request", "complaint"],
            },
            { name: "description", label: "Description", required: true, type: "textarea" },
          ]}
          submitLabel="Record"
        />
      ) : null}
    </main>
  );
}