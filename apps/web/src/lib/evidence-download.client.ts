export type DownloadIntent = { url: string; expiresInSeconds: number };

export class EvidenceDownloadError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function mapDownloadErrorMessage(code: string, fallback?: string): string {
  switch (code) {
    case "evidence_access_not_granted":
    case "permission_denied":
      return "You do not hold evidence.read at this scope. The download was refused.";
    case "r2_not_configured":
      return "Private object storage is not configured on the API service. Metadata may exist without retrievable bytes.";
    case "object_unavailable":
    case "not_found":
      return "The original file is missing or no longer available in storage.";
    case "presign_expired":
      return "The secure download link expired. Request a fresh link and try again.";
    case "unauthenticated":
      return "Sign in again to download evidence.";
    case "service_unavailable":
    case "request_failed":
      return "The download service is temporarily unavailable.";
    default:
      return fallback ?? "The download could not be completed.";
  }
}

export async function fetchEvidenceDownloadIntent(evidenceId: string): Promise<DownloadIntent> {
  const response = await fetch(
    `/api/bomi/evidence/objects/${encodeURIComponent(evidenceId)}/download-intent`,
    { credentials: "same-origin", cache: "no-store" },
  );
  const body = (await response.json().catch(() => ({}))) as {
    url?: string;
    expiresInSeconds?: number;
    code?: string;
    message?: string;
  };
  if (!response.ok || typeof body.url !== "string") {
    throw new EvidenceDownloadError(
      response.status,
      body.code ?? "request_failed",
      mapDownloadErrorMessage(body.code ?? "request_failed", body.message),
    );
  }
  return {
    url: body.url,
    expiresInSeconds: Number(body.expiresInSeconds ?? 300),
  };
}

export async function downloadFromPresignedUrl(url: string, fileName: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(url, { method: "GET", cache: "no-store" });
  } catch {
    throw new EvidenceDownloadError(
      503,
      "service_unavailable",
      mapDownloadErrorMessage("service_unavailable"),
    );
  }
  if (response.status === 403) {
    throw new EvidenceDownloadError(
      403,
      "presign_expired",
      mapDownloadErrorMessage("presign_expired"),
    );
  }
  if (!response.ok) {
    throw new EvidenceDownloadError(
      response.status,
      response.status === 404 ? "object_unavailable" : "object_unavailable",
      mapDownloadErrorMessage("object_unavailable"),
    );
  }
  const blob = await response.blob();
  const safeName = fileName.replace(/[^\w.\-()+ ]+/g, "_").slice(0, 180) || "evidence-download";
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = safeName;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function downloadEvidenceOriginal(
  evidenceId: string,
  fileName: string,
  attempt = 0,
): Promise<void> {
  const intent = await fetchEvidenceDownloadIntent(evidenceId);
  try {
    await downloadFromPresignedUrl(intent.url, fileName);
  } catch (error) {
    if (
      error instanceof EvidenceDownloadError &&
      error.code === "presign_expired" &&
      attempt < 1
    ) {
      return downloadEvidenceOriginal(evidenceId, fileName, attempt + 1);
    }
    throw error;
  }
}