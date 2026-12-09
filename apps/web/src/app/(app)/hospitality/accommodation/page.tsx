import { loadHospWorkspace } from "../../../../lib/hosp-workspace.server";
import { HospPageIntro } from "../../../../components/hosp/HospPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function HospitalityAccommodationPage() {
  const ws = await loadHospWorkspace();
  return (
    <main>
      <HospPageIntro
        title="Rooms"
        description="Room categories are not physical rooms and do not set prices. Each physical room has a number and occupancy only — housekeeping and blocks are separate records."
      />
      <DataTable
        title="Categories"
        result={ws.categories}
        columns={[{ key: "name", label: "Category" }, { key: "scope_type", label: "Scope" }]}
      />
      <DataTable
        title="Physical rooms"
        result={ws.display.rooms}
        columns={[
          { key: "category_label", label: "Category" },
          { key: "room_number", label: "Room" },
          { key: "occupancy", label: "Occupancy" },
        ]}
        testId="hosp-rooms-table"
      />
      {ws.manageRooms ? (
        <>
          <ApiForm
            title="Add room category"
            endpoint="/api/bomi/hospitality/room-categories"
            nodes={ws.nodes}
            fields={[{ name: "name", label: "Category name", required: true }]}
            submitLabel="Add category"
          />
          <ApiForm
            title="Add physical room"
            endpoint="/api/bomi/hospitality/rooms"
            nodes={ws.nodes}
            fields={[
              {
                name: "categoryId",
                label: "Category",
                required: true,
                type: "remoteEntity",
                remoteListKind: "hosp-room-categories",
              },
              { name: "roomNumber", label: "Room number", required: true },
              {
                name: "occupancy",
                label: "Maximum occupancy",
                required: true,
                type: "number",
                min: "1",
                step: "1",
              },
            ]}
            submitLabel="Add room"
          />
        </>
      ) : null}
    </main>
  );
}