import { loadHospWorkspace } from "../../../../lib/hosp-workspace.server";
import { ledgerAccountsToOptions } from "../../../../lib/entity-options";
import { HospPageIntro } from "../../../../components/hosp/HospPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";
import { JournalForm } from "../../../../components/JournalForm";

export const dynamic = "force-dynamic";

export default async function HospitalityFrontDeskPage() {
  const ws = await loadHospWorkspace();
  const accountOpts = ws.accounts.ok ? ledgerAccountsToOptions(ws.accounts.data) : [];

  return (
    <main>
      <HospPageIntro
        title="Front desk"
        description="Check-in and check-out do not post journals. Settlement uses the shared ledger and must match the reservation quote and currency."
      />
      <DataTable
        title="Stays (check-in)"
        result={ws.display.stays}
        columns={[
          { key: "reservation_label", label: "Reservation" },
          { key: "created_at", label: "Checked in" },
        ]}
      />
      <DataTable
        title="Departures (check-out)"
        result={ws.display.departures}
        columns={[
          { key: "stay_label", label: "Stay" },
          { key: "created_at", label: "Checked out" },
        ]}
      />
      <DataTable
        title="Stay settlements"
        result={ws.settlements}
        columns={[
          { key: "departure_id", label: "Departure ref" },
          { key: "journal_id", label: "Journal ref" },
        ]}
      />
      {ws.recordStay ? (
        <>
          <ApiForm
            title="Check in"
            endpoint="/api/bomi/hospitality/stays"
            nodes={ws.nodes}
            fields={[
              {
                name: "reservationId",
                label: "Reservation",
                required: true,
                type: "remoteEntity",
                remoteListKind: "hosp-reservations",
              },
            ]}
            submitLabel="Record check-in"
          />
          <ApiForm
            title="Check out"
            endpoint="/api/bomi/hospitality/departures"
            nodes={ws.nodes}
            fields={[
              {
                name: "stayId",
                label: "Stay",
                required: true,
                type: "remoteEntity",
                remoteListKind: "hosp-stays",
              },
            ]}
            submitLabel="Record check-out"
          />
        </>
      ) : null}
      {ws.settlementAllowed ? (
        <JournalForm
          title="Settle departure (shared ledger)"
          endpoint="/api/bomi/hospitality/settlements"
          nodes={ws.nodes}
          ordered
          orderedIdField="departureId"
          orderedEntityLabel="Departure"
          orderedOrderOptions={ws.departureOpts}
          ledgerAccountOptions={accountOpts}
        />
      ) : null}
    </main>
  );
}