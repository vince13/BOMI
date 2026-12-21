import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiException } from "../../../api/api-exception";

const TOKEN_TTL_SECONDS = 300;

export function localRecruitmentObjectDir(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  const dir = process.env.BOMI_RECRUITMENT_LOCAL_OBJECT_DIR?.trim() ?? "";
  return dir || null;
}

function signingKey(): string {
  const key =
    process.env.BOMI_RECRUITMENT_LOCAL_OBJECT_SIGNING_KEY?.trim() ||
    process.env.STOREFRONT_CREDENTIAL_KEY?.trim() ||
    "";
  if (!key) {
    throw new ApiException(
      503,
      "r2_not_configured",
      "Private CV storage is not configured on this environment.",
    );
  }
  return key;
}

function resolveObjectPath(objectKey: string): string {
  const root = localRecruitmentObjectDir();
  if (!root) {
    throw new ApiException(503, "r2_not_configured", "Private CV storage is not configured on this environment.");
  }
  if (objectKey.includes("..") || objectKey.includes("\\") || objectKey.startsWith("/")) {
    throw new ApiException(400, "validation_failed", "Object key is not a safe relative path.");
  }
  return path.join(root, objectKey);
}

export async function putLocalRecruitmentObject(input: {
  objectKey: string;
  bytes: Buffer;
}): Promise<void> {
  const filePath = resolveObjectPath(input.objectKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, input.bytes);
}

export async function readLocalRecruitmentObject(objectKey: string): Promise<Buffer> {
  try {
    return await readFile(resolveObjectPath(objectKey));
  } catch {
    throw new ApiException(404, "not_found", "Document was not found.");
  }
}

export async function deleteLocalRecruitmentObject(objectKey: string): Promise<void> {
  await rm(resolveObjectPath(objectKey), { force: true });
}

function signPayload(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload, "utf8").digest("hex");
}

export function createLocalRecruitmentDownload(input: {
  objectKey: string;
  expiresInSeconds?: number;
  baseUrl: string;
}): { url: string; expiresInSeconds: number } {
  const expiresInSeconds = input.expiresInSeconds ?? TOKEN_TTL_SECONDS;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const payload = `${input.objectKey}\n${expiresAt}`;
  const token = Buffer.from(`${payload}\n${signPayload(payload)}`, "utf8").toString("base64url");
  return {
    url: `${input.baseUrl.replace(/\/+$/, "")}/api/v1/recruitment/local-objects/${token}`,
    expiresInSeconds,
  };
}

export function readLocalRecruitmentDownloadToken(token: string): { objectKey: string } {
  let decoded = "";
  try {
    decoded = Buffer.from(token, "base64url").toString("utf8");
  } catch {
    throw new ApiException(403, "permission_denied", "Document access is not permitted.");
  }
  const [objectKey, expiresAtRaw, signature] = decoded.split("\n");
  const expiresAt = Number(expiresAtRaw);
  if (!objectKey || !signature || !Number.isFinite(expiresAt)) {
    throw new ApiException(403, "permission_denied", "Document access is not permitted.");
  }
  const expected = signPayload(`${objectKey}\n${expiresAt}`);
  const left = Buffer.from(signature, "hex");
  const right = Buffer.from(expected, "hex");
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new ApiException(403, "permission_denied", "Document access is not permitted.");
  }
  if (expiresAt <= Math.floor(Date.now() / 1000)) {
    throw new ApiException(403, "download_expired", "Document access has expired.");
  }
  return { objectKey };
}
