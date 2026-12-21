import { createHash } from "node:crypto";
import { readLocalSession } from "../../../lib/session.server";
import { requestBackend } from "../../../lib/api.server";

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

interface UploadIntent {
  upload?: { url: string; headers?: Record<string, string> };
  metadata?: {
    bucket: string;
    objectKey: string;
    publicPath: string;
    contentType: string;
    byteSize: number;
  };
  message?: string;
}

export async function POST(request: Request) {
  const session = await readLocalSession();
  if (!session) return json(401, "unauthenticated", "Sign in first.");
  if (request.headers.get("x-bomi-request") !== "1") {
    return json(403, "csrf_refused", "Missing operational request marker.");
  }
  if (!sameOrigin(request)) return json(403, "origin_refused", "Request origin is not allowed.");

  const form = await request.formData();
  const businessId = String(form.get("businessId") ?? "");
  const altText = String(form.get("altText") ?? "").trim();
  const rightsNote = String(form.get("rightsNote") ?? "").trim();
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1) {
    return json(400, "validation_failed", "Choose an image file to upload.");
  }
  if (file.size > MAX_BYTES) {
    return json(400, "validation_failed", "Images must be 25 MB or smaller.");
  }
  const contentType = ALLOWED_TYPES.has(file.type) ? file.type : "image/jpeg";
  const bytes = Buffer.from(await file.arrayBuffer());
  const checksumSha256 = createHash("sha256").update(bytes).digest("hex");

  const intent = await requestBackend<UploadIntent>(
    session.token,
    session.tenantId,
    "/api/v1/commerce/media/upload-intent",
    {
      method: "POST",
      body: {
        businessId,
        fileName: file.name.slice(0, 180) || "upload.jpg",
        contentType,
        byteSize: bytes.byteLength,
        checksumSha256,
      },
    },
  );
  if (!intent.ok) return json(intent.status, intent.code, intent.message);
  if (!intent.data.upload?.url || !intent.data.metadata) {
    return json(503, "public_media_not_configured", "Product-media upload could not be prepared.");
  }

  const putHeaders = new Headers(intent.data.upload.headers ?? {});
  if (!putHeaders.has("content-type")) putHeaders.set("content-type", contentType);
  const putResponse = await fetch(intent.data.upload.url, {
    method: "PUT",
    headers: putHeaders,
    body: bytes,
    redirect: "manual",
  });
  if (!putResponse.ok) {
    return json(502, "upload_failed", "The image upload did not complete.");
  }

  const media = await requestBackend<{ id: string }>(
    session.token,
    session.tenantId,
    "/api/v1/commerce/media",
    {
      method: "POST",
      body: {
        businessId,
        bucket: intent.data.metadata.bucket,
        objectKey: intent.data.metadata.objectKey,
        publicPath: intent.data.metadata.publicPath,
        contentType: intent.data.metadata.contentType,
        byteSize: intent.data.metadata.byteSize,
        altText: altText || file.name,
        rightsNote: rightsNote || null,
        visibility: "public",
      },
    },
  );
  if (!media.ok) return json(media.status, media.code, media.message);
  return Response.json(media.data, { status: 200 });
}

function json(status: number, code: string, message: string) {
  return Response.json({ code, message, status }, { status });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const host = (
      request.headers.get("x-forwarded-host") ??
      request.headers.get("host") ??
      new URL(request.url).host
    )
      .split(",")[0]
      .trim();
    const protocol =
      request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ??
      new URL(request.url).protocol.replace(":", "");
    return new URL(origin).origin === new URL(`${protocol}://${host}`).origin;
  } catch {
    return false;
  }
}
