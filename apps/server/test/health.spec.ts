import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createServer } from "../src/main";

describe("BOMI API foundation", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("reports process health without business figures", async () => {
    const response = await request(app.getHttpServer()).get("/health").expect(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "bomi-server",
      packageId: "BOMI-IMPL-001",
    });
  });

  it("publishes an OpenAPI document", async () => {
    const response = await request(app.getHttpServer()).get("/docs-json").expect(200);
    expect(response.body.info.title).toBe("BOMI API");
    expect(response.body.paths["/health"]).toBeDefined();
  });
});
