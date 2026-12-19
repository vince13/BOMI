import { ApiException } from "../../../api/api-exception";

export function rethrowWorkforceDbError(error: unknown, fallbackMessage: string): never {
  const record =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code : "";
  if (code === "23505") {
    throw new ApiException(
      409,
      "workforce_duplicate_name",
      "A record with this name already exists at this scope.",
    );
  }
  if (code === "42501") {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  throw new ApiException(400, "validation_failed", fallbackMessage);
}