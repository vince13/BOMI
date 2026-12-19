const PEOPLE_PATH = "/management/people";

/** Only allow in-app return paths (no open redirects). */
export function sanitizeManagementReturnPath(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("://")) return null;
  return trimmed;
}

export function withManagementReturn(
  href: string,
  returnPath: string = PEOPLE_PATH,
): string {
  const safe = sanitizeManagementReturnPath(returnPath) ?? PEOPLE_PATH;
  const hash = href.includes("#") ? href.slice(href.indexOf("#")) : "";
  const base = hash ? href.slice(0, href.indexOf("#")) : href;
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}return=${encodeURIComponent(safe)}${hash}`;
}

export const MANAGEMENT_WORKFORCE_ANCHORS = {
  members: "workforce-members",
  assignments: "workforce-assignments",
  assignmentReplace: "workforce-assignment-replace",
} as const;