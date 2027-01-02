import type { Metadata } from "next";
import { GuestUploadExperience } from "../../../../components/app-hub/GuestUploadExperience";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Share a moment — BOMI Moments",
  robots: { index: false, follow: false },
};

export default async function MomentsGuestUploadPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <GuestUploadExperience token={token} />;
}
