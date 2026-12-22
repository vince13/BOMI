/** Preserve the other register tab when switching Active / Archived on items or locations. */
export function inventoryRegisterHref(
  current: { itemsArchived: boolean; locationsArchived: boolean },
  param: "items" | "locations",
  view: "active" | "archive",
): string {
  const itemsArchived = param === "items" ? view === "archive" : current.itemsArchived;
  const locationsArchived = param === "locations" ? view === "archive" : current.locationsArchived;
  const parts: string[] = [];
  if (itemsArchived) parts.push("items=archive");
  if (locationsArchived) parts.push("locations=archive");
  return parts.length ? `/inventory?${parts.join("&")}` : "/inventory";
}