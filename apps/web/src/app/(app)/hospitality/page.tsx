import { loadHospWorkspace } from "../../../lib/hosp-workspace.server";
import { HospPageIntro } from "../../../components/hosp/HospPageIntro";
import { FbStatGrid } from "../../../components/fb/FbStatGrid";
import { ContentSection } from "../../../components/ContentSection";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { Callout } from "../../../components/Callout";
import { DataTable } from "../../../components/DataTable";

export const dynamic = "force-dynamic";

export default async function HospitalityOverviewPage() {
  const ws = await loadHospWorkspace();
  const quick = [
    ws.manageRooms
      ? { href: "/hospitality/accommodation", label: "Rooms & categories", desc: "Physical rooms and categories." }
      : null,
    ws.recordReservation
      ? { href: "/hospitality/reservations", label: "Guests & reservations", desc: "Bookings and guest profiles." }
      : null,
    ws.recordStay
      ? { href: "/hospitality/front-desk", label: "Check-in & settlement", desc: "Stays and ledger settlement." }
      : null,
    ws.recordHousekeeping
      ? { href: "/hospitality/housekeeping", label: "Housekeeping", desc: "Room status and observations." }
      : null,
  ].filter(Boolean) as { href: string; label: string; desc: string }[];

  return (
    <main>
      <HospPageIntro
        title="Operational overview"
        description="Accommodation from accepted records: rooms, reservations, stays, and settlements. Advanced rate plans and channels remain deferred."
      />
      <FbStatGrid
        items={[
          { label: "Physical rooms", value: ws.stats.roomCount },
          { label: "Active reservations", value: ws.stats.activeReservationCount },
          { label: "Checked-in stays", value: ws.stats.inHouseCount },
          { label: "Departures awaiting settlement", value: ws.stats.pendingDepartureCount },
        ]}
      />
      {quick.length > 0 ? (
        <ContentSection title="Where to go next" className="mt-8">
          <div className="grid gap-3 sm:grid-cols-2">
            {quick.map((item) => (
              <QuickActionLink
                key={item.href}
                href={item.href}
                label={item.label}
                description={item.desc}
              />
            ))}
          </div>
        </ContentSection>
      ) : (
        <div className="mt-8">
          <Callout tone="warn" title="No write access visible">
            Ask an administrator for hospitality operational grants.
          </Callout>
        </div>
      )}
      <ContentSection title="Recent activity" className="mt-8">
        <DataTable
          title="Reservations"
          className="mt-0"
          result={ws.display.reservations}
          columns={[
            { key: "guest_label", label: "Guest" },
            { key: "status", label: "Status" },
            { key: "check_in_date", label: "Check-in" },
          ]}
          empty="No reservations visible."
        />
      </ContentSection>
    </main>
  );
}