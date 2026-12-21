import { recruitmentBucketConfiguration } from "./recruitment-storage";

describe("recruitment storage bucket selection", () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it("refuses the public commerce media bucket for CVs", () => {
    process.env.R2_ACCOUNT_ID = "account";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_BUCKET = "public-media";
    process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "public-media";
    delete process.env.RECRUITMENT_R2_BUCKET;
    expect(recruitmentBucketConfiguration()).toEqual({
      bucket: "",
      dedicated: false,
      r2Configured: false,
    });
  });

  it("prefers a dedicated recruitment bucket when configured", () => {
    process.env.R2_ACCOUNT_ID = "account";
    process.env.R2_ACCESS_KEY_ID = "key";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_BUCKET = "bomi-evidence";
    process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "public-media";
    process.env.RECRUITMENT_R2_BUCKET = "bomi-recruitment-private";
    expect(recruitmentBucketConfiguration()).toEqual({
      bucket: "bomi-recruitment-private",
      dedicated: true,
      r2Configured: true,
    });
  });
});
