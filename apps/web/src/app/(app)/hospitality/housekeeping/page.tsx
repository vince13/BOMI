import { loadHospWorkspace } from "../../../../lib/hosp-workspace.server";
import { HospPageIntro } from "../../../../components/hosp/HospPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function HospitalityHousekeepingPage() {
  const ws = await loadHospWorkspace();
  return (
    <main>
      <HospPageIntro
        title="Housekeeping"
        description="Each observation is a new row — rooms have no status column. Later observations do not rewrite earlier ones."
      />
      <DataTable
        title="Observations"
        result={ws.display.housekeeping}
        columns={[
          { key: "room_label", label: "Room" },
          { key: "kind", label: "Status" },
          { key: "created_at", label: "Recorded" },
        ]}
      />
      {ws.recordHousekeeping ? (
        <ApiForm
          title="Record housekeeping observation"
          endpoint="/api/bomi/hospitality/housekeeping"
          nodes={ws.nodes}
          fields={[
            {
              name: "roomId",
              label: "Room",
              required: true,
              type: "remoteEntity",
              remoteListKind: "hosp-rooms",
            },
            {
              name: "kind",
              label: "Observation",
              required: true,
              type: "select",
              options: ["dirty", "in_progress", "inspected"],
            },
          ]}
          submitLabel="Record observation"
        />
      ) : null}
    </main>
  );
}