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

  it("reports configuration readiness without opening a database connection", async () => {
    const response = await request(app.getHttpServer()).get("/health/ready").expect(200);
    expect(response.body.service).toBe("bomi-server");
    expect(response.body.checks).toMatchObject({
      r2_credentials: expect.stringMatching(/^(ok|not_configured)$/),
      otel_exporter: expect.stringMatching(/^(ok|not_configured)$/),
      recruitment_public_ingress: expect.stringMatching(/^(enabled|disabled)$/),
      recruitment_test_ingress: expect.stringMatching(/^(enabled|disabled)$/),
      recruitment_cv_storage: expect.stringMatching(/^(ok|not_configured)$/),
      recruitment_cv_bucket: expect.stringMatching(/^(dedicated|shared_private|not_configured)$/),
    });
    expect(response.body.kind).toBe("configuration");
    expect(["ok", "degraded"]).toContain(response.body.status);
  });

  it("does not probe dependencies unless explicitly enabled", async () => {
    const previous = process.env.BOMI_DEPENDENCY_PROBE;
    delete process.env.BOMI_DEPENDENCY_PROBE;
    const response = await request(app.getHttpServer()).get("/health/dependencies").expect(200);
    expect(response.body.kind).toBe("dependency");
    expect(response.body.status).toBe("not_probed");
    if (previous === undefined) delete process.env.BOMI_DEPENDENCY_PROBE;
    else process.env.BOMI_DEPENDENCY_PROBE = previous;
  });

  it("publishes an OpenAPI document", async () => {
    const response = await request(app.getHttpServer()).get("/docs-json").expect(200);
    expect(response.body.info.title).toBe("BOMI API");
    expect(response.body.paths["/health"]).toBeDefined();
  });
});
