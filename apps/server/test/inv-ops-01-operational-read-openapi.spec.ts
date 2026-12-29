import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createServer } from "../src/main";

describe("INV-OPS-01 operational read routes", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createServer();
    await app.init();
  });

  afterAll(async () => app.close());

  it("registers INV-OPS summary GET routes in OpenAPI", async () => {
    const response = await request(app.getHttpServer()).get("/docs-json").expect(200);
    const paths = response.body.paths as Record<string, { get?: unknown }>;
    expect(paths["/api/v1/operational/inventory/operational-summary"]?.get).toBeDefined();
    expect(paths["/api/v1/operational/inventory/count-variances"]?.get).toBeDefined();
    expect(paths["/api/v1/operational/procurement/purchase-order-status"]?.get).toBeDefined();
    expect(paths["/api/v1/operational/procurement/purchase-order-documents"]?.get).toBeDefined();
    expect(
      paths["/api/v1/operational/procurement/purchase-order-document-lines"]?.get,
    ).toBeDefined();
  });
});