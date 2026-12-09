import Link from "next/link";
import { loadHospWorkspace } from "../../../lib/hosp-workspace.server";
import { HospPageIntro } from "../../../components/hosp/HospPageIntro";
import { FbStatGrid } from "../../../components/fb/FbStatGrid";
import { DataTable } from "../../../components/DataTable";

export const dynamic = "force-dynamic";

export default async function HospitalityOverviewPage() {
  const ws = await loadHospWorkspace();
  const quick = [
    ws.manageRooms ? { href: "/hospitality/accommodation", label: "Rooms & categories" } : null,
    ws.recordReservation
      ? { href: "/hospitality/reservations", label: "Guests & reservations" }
      : null,
    ws.recordStay ? { href: "/hospitality/front-desk", label: "Check-in & settlement" } : null,
    ws.recordHousekeeping ? { href: "/hospitality/housekeeping", label: "Housekeeping" } : null,
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <main>
      <HospPageIntro
        title="Operational overview"
        description="Accommodation health from accepted IMPL-012 records: physical rooms (no status column), reservations with fixed quotes, stays, departures, and ledger settlements. Rate plans, channels, and folio refunds remain deferred."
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
        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {quick.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block rounded-xl border border-[var(--bomi-border)] bg-white/80 p-5 shadow-sm transition hover:border-[var(--bomi-copper)]"
              >
                <span className="font-semibold">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
          No hospitality write permissions are visible at your scopes. Ask an administrator for
          hospitality.read and operational grants.
        </p>
      )}
      <DataTable
        title="Upcoming reservations"
        result={ws.display.reservations}
        columns={[
          { key: "guest_label", label: "Guest" },
          { key: "room_label", label: "Room" },
          { key: "arrives_on", label: "Arrives" },
          { key: "departs_on", label: "Departs" },
          { key: "quoted_amount", label: "Quote" },
          { key: "currency_code", label: "Currency" },
        ]}
        empty="No reservations are visible yet."
        testId="hosp-overview-reservations"
      />
    </main>
  );
}