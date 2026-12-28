import { redirect } from "next/navigation";
import { activeSessionWithRefresh } from "../../lib/session-active.server";

/** Authenticated pages without the operational shell (e.g. print layouts). */
export default async function BareAuthLayout({ children }: { children: React.ReactNode }) {
  const session = await activeSessionWithRefresh();
  if (!session) {
    redirect("/login?reason=session");
  }
  return children;
}