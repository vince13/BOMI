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
      throw new ApiException(400, "validation_failed", "Request validation failed.");
    }
    return result.data;
  }
}
