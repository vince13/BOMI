import { redirect } from "next/navigation";

export default async function StoreOrderPage({
  params,
}: {
  params: Promise<{ slug: string; reference: string }>;
}) {
  const { slug, reference } = await params;
  redirect(
    `/store/${encodeURIComponent(slug)}?view=tracking&reference=${encodeURIComponent(reference)}`,
  );
}
