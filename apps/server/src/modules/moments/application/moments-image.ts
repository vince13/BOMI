import sharp from "sharp";
import { ApiException } from "../../../api/api-exception";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_INPUT_PIXELS = 40_000_000;
const THUMBNAIL_MAX_DIMENSION = 480;

export interface ValidatedMomentsImage {
  contentType: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
  thumbnail: {
    bytes: Buffer;
    contentType: "image/jpeg";
    width: number | null;
    height: number | null;
  };
}

function normalizeContentType(value: string): string {
  return value.trim().toLowerCase().split(";")[0] ?? "";
}

/**
 * Validates image bytes by decoding them with sharp (not trusting the client MIME alone)
 * and produces a bounded private thumbnail derivative.
 */
export async function validateAndDeriveMomentsImage(
  bytes: Buffer,
  expectedContentType: string,
): Promise<ValidatedMomentsImage> {
  const expected = normalizeContentType(expectedContentType);
  if (!(ALLOWED_TYPES as readonly string[]).includes(expected)) {
    throw new ApiException(400, "upload_invalid_type", "This image type is not supported.");
  }
  try {
    const metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();
    const formatType =
      metadata.format === "jpeg"
        ? "image/jpeg"
        : metadata.format === "png"
          ? "image/png"
          : metadata.format === "webp"
            ? "image/webp"
            : null;
    if (!formatType || formatType !== expected) {
      throw new ApiException(
        400,
        "upload_invalid_type",
        "The uploaded file content does not match the declared image type.",
      );
    }
    if (metadata.pages && metadata.pages > 1) {
      throw new ApiException(400, "upload_invalid_type", "Animated images are not supported.");
    }
    if (!metadata.width || !metadata.height || metadata.width < 1 || metadata.height < 1) {
      throw new ApiException(400, "upload_invalid_type", "The uploaded image has no valid dimensions.");
    }
    const thumbBytes = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .rotate()
      .resize({
        width: THUMBNAIL_MAX_DIMENSION,
        height: THUMBNAIL_MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 78 })
      .toBuffer();
    const thumbMeta = await sharp(thumbBytes).metadata();
    return {
      contentType: formatType,
      width: metadata.width,
      height: metadata.height,
      thumbnail: {
        bytes: thumbBytes,
        contentType: "image/jpeg",
        width: thumbMeta.width ?? null,
        height: thumbMeta.height ?? null,
      },
    };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    throw new ApiException(400, "upload_invalid_type", "The uploaded file is not a valid supported image.");
  }
}
