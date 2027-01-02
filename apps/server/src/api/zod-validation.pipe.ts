import type { ArgumentMetadata, PipeTransform } from "@nestjs/common";
import type { z } from "zod";
import { ApiException } from "./api-exception";

export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: z.ZodTypeAny) {}

  transform(value: unknown, _metadata: ArgumentMetadata): unknown {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issue = result.error.issues[0];
      const message = issue?.message ?? "";
      if (message === "notification_setting_invalid") {
        throw new ApiException(
          400,
          "notification_setting_invalid",
          "At least one delivery channel must be enabled before notifications can be enabled.",
        );
      }
      const path = issue?.path?.length ? humanizeFieldPath(issue.path) : "";
      const detail = (issue?.message ?? "").trim() || "One or more fields are invalid.";
      const fieldMessage = path ? `${path}: ${detail}` : detail;
      throw new ApiException(400, "validation_failed", `Request validation failed — ${fieldMessage}`);
    }
    return result.data;
  }
}

function humanizeFieldPath(path: readonly (string | number | symbol)[]): string {
  return path
    .map((part) =>
      String(part)
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean)
    .join(" → ");
}
