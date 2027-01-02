import { z } from "zod";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";

describe("ZodValidationPipe", () => {
  it("returns the first field path and actionable validation message", () => {
    const schema = z
      .object({
        name: z.string().min(1, "Event name is required."),
        publicSlug: z
          .string()
          .regex(/^[a-z0-9-]{2,80}$/, "Use lowercase letters, numbers and dashes only."),
      })
      .strict();
    const pipe = new ZodValidationPipe(schema);
    try {
      pipe.transform({ name: "Birthday", publicSlug: "Birthday Party!" }, { type: "body" });
      throw new Error("Expected validation failure");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiException);
      const apiError = error as ApiException;
      expect(apiError.status).toBe(400);
      expect(apiError.code).toBe("validation_failed");
      expect(apiError.message).toContain("public slug");
      expect(apiError.message).toContain("Use lowercase letters, numbers and dashes only.");
      expect(apiError.message).not.toBe("Request validation failed.");
    }
  });

  it("preserves a friendly root-level refinement message", () => {
    const schema = z
      .object({ startTime: z.string().optional(), endTime: z.string().optional() })
      .refine((value) => !value.startTime || !value.endTime || value.endTime >= value.startTime, {
        message: "Event end time must be after the start time.",
      });
    const pipe = new ZodValidationPipe(schema);
    expect(() =>
      pipe.transform({ startTime: "18:00", endTime: "17:00" }, { type: "body" }),
    ).toThrow("Event end time must be after the start time.");
  });
});
