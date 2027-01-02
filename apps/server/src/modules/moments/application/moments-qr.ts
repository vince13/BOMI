import { createHash, randomBytes } from "node:crypto";
import QRCode from "qrcode";

export const MOMENTS_UPLOAD_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export function generateMomentsUploadToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashMomentsToken(token) };
}

export function hashMomentsToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function momentsUploadUrl(token: string): string {
  const base =
    process.env.MOMENTS_PUBLIC_BASE_URL?.trim() ||
    process.env.BOMI_WEB_PUBLIC_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "http://localhost:3100";
  return `${base.replace(/\/+$/, "")}/moments/upload/${encodeURIComponent(token)}`;
}

export async function generateMomentsQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 320,
  });
}

export function generateMomentsShareToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashMomentsToken(token) };
}

export function momentsShareUrl(token: string): string {
  const base =
    process.env.MOMENTS_PUBLIC_BASE_URL?.trim() ||
    process.env.BOMI_WEB_PUBLIC_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "http://localhost:3100";
  return `${base.replace(/\/+$/, "")}/moments/share/${encodeURIComponent(token)}`;
}
