export function representativeAvailabilityLabel(
  bomAvailability: string | null | undefined,
  attributes: Record<string, unknown> | undefined,
): string {
  const source =
    typeof attributes?.websiteAvailability === "string" ? attributes.websiteAvailability.trim() : "";
  if (/^limited$/i.test(source) && (!bomAvailability || bomAvailability === "in_stock")) {
    return "limited";
  }
  return (bomAvailability ?? "").replaceAll("_", " ");
}

export function sourceLimitedAvailability(attributes: Record<string, unknown> | undefined): boolean {
  return (
    typeof attributes?.websiteAvailability === "string" &&
    /^limited$/i.test(attributes.websiteAvailability.trim())
  );
}
