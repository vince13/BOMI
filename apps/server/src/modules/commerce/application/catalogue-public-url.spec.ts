import { publicMediaUrl } from "./catalogue";

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PUBLIC_PATH = "commerce/aa000000-0000-4000-8000-000000000001.jpg";

describe("public commerce media URL", () => {
  const originalBase = process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL;

  afterEach(() => {
    if (originalBase === undefined) delete process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL;
    else process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL = originalBase;
  });

  it("includes the tenant prefix for managed public media keys", () => {
    process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL = "https://media.example.test/";
    expect(publicMediaUrl(TENANT, PUBLIC_PATH)).toBe(
      `https://media.example.test/${TENANT}/${PUBLIC_PATH}`,
    );
  });

  it("leaves external HTTPS URLs unchanged and fails closed without base URL", () => {
    process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL = "https://media.example.test";
    expect(publicMediaUrl(TENANT, "https://images.example.test/dish.jpg")).toBe(
      "https://images.example.test/dish.jpg",
    );
    delete process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL;
    expect(publicMediaUrl(TENANT, PUBLIC_PATH)).toBeNull();
  });
});
