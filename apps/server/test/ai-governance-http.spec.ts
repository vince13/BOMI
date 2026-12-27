import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createServer } from "../src/main";

const secret = "ai-governance-http-test-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const subject = "44444444-4444-4444-8444-444444444444";
const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const scopeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const recordId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function token(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

describe("AI platform governance HTTP boundary", () => {
  let app: INestApplication;
  const oldEnv = { ...process.env };

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    delete process.env.DATABASE_URL;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env = oldEnv;
  });

  it("rejects unauthenticated governance requests before any database work", async () => {
    const server = app.getHttpServer();
    for (const path of [
      "/api/v1/ai/provider-connection-tests",
      "/api/v1/ai/default-models",
      "/api/v1/ai/usage-budgets",
      "/api/v1/ai/analysis-schedules",
      "/api/v1/ai/usage",
    ]) {
      await request(server).get(path).expect(401);
    }
    await request(server)
      .post(`/api/v1/ai/provider-connections/${recordId}/test`)
      .send({ modelId: recordId })
      .expect(401);
    await request(server).post("/api/v1/ai/default-models").send({ modelId: recordId }).expect(401);
    await request(server)
      .post("/api/v1/ai/usage-budgets")
      .send({
        name: "Limit",
        monthlyLimitUsd: 25,
        warningThresholdPercent: 80,
        enforcementMode: "monitor",
        scopeType: "business",
        scopeId,
      })
      .expect(401);
    await request(server)
      .post(`/api/v1/ai/usage-budgets/${recordId}`)
      .send({
        status: "active",
        monthlyLimitUsd: 25,
        warningThresholdPercent: 80,
        enforcementMode: "monitor",
      })
      .expect(401);
    await request(server)
      .post("/api/v1/ai/analysis-schedules")
      .send({
        name: "Weekly review",
        taskKey: "inventory",
        modelId: recordId,
        parameters: { periodDays: 30, maxRecords: 25 },
        cadence: "weekly",
        scopeType: "business",
        scopeId,
      })
      .expect(401);
    await request(server)
      .post(`/api/v1/ai/analysis-schedules/${recordId}/status`)
      .send({ status: "paused" })
      .expect(401);
    await request(server)
      .post(`/api/v1/ai/analysis-schedules/${recordId}/run`)
      .send({})
      .expect(401);
    await request(server)
      .post(`/api/v1/ai/task-runs/${recordId}/workflow`)
      .send({ findingIndex: 0 })
      .expect(401);
  });

  it("validates governance request bodies and UUID params before permission or database work", async () => {
    const server = app.getHttpServer();
    const auth = (req: request.Test) =>
      req.set("authorization", `Bearer ${token()}`).set("x-tenant-id", tenant);

    await auth(
      request(server).post("/api/v1/ai/provider-connections/not-a-uuid/test").send({
        modelId: recordId,
      }),
    ).expect(400);
    await auth(
      request(server).post(`/api/v1/ai/provider-connections/${recordId}/test`).send({}),
    ).expect(400);
    await auth(
      request(server)
        .post(`/api/v1/ai/provider-connections/${recordId}/test`)
        .send({ modelId: "not-a-uuid" }),
    ).expect(400);
    await auth(request(server).post("/api/v1/ai/default-models").send({ modelId: "bad" })).expect(
      400,
    );
    await auth(
      request(server).post("/api/v1/ai/default-models").send({ modelId: recordId, extra: true }),
    ).expect(400);
    await auth(
      request(server).post("/api/v1/ai/usage-budgets").send({
        name: "",
        monthlyLimitUsd: 25,
        warningThresholdPercent: 80,
        enforcementMode: "monitor",
        scopeType: "business",
        scopeId,
      }),
    ).expect(400);
    await auth(
      request(server).post("/api/v1/ai/usage-budgets").send({
        name: "Limit",
        monthlyLimitUsd: -1,
        warningThresholdPercent: 80,
        enforcementMode: "monitor",
        scopeType: "business",
        scopeId,
      }),
    ).expect(400);
    await auth(
      request(server).post("/api/v1/ai/usage-budgets").send({
        name: "Limit",
        monthlyLimitUsd: 25,
        warningThresholdPercent: 101,
        enforcementMode: "monitor",
        scopeType: "business",
        scopeId,
      }),
    ).expect(400);
    await auth(
      request(server).post("/api/v1/ai/usage-budgets").send({
        name: "Limit",
        monthlyLimitUsd: 25,
        warningThresholdPercent: 80,
        enforcementMode: "not_a_mode",
        scopeType: "business",
        scopeId,
      }),
    ).expect(400);
    await auth(
      request(server).post(`/api/v1/ai/usage-budgets/${recordId}`).send({
        status: "deleted",
        monthlyLimitUsd: 25,
        warningThresholdPercent: 80,
        enforcementMode: "monitor",
      }),
    ).expect(400);
    await auth(
      request(server)
        .post("/api/v1/ai/analysis-schedules")
        .send({
          name: "Bad schedule",
          taskKey: "unknown",
          modelId: recordId,
          parameters: { periodDays: 30, maxRecords: 25 },
          cadence: "daily",
          scopeType: "business",
          scopeId,
        }),
    ).expect(400);
    await auth(
      request(server)
        .post("/api/v1/ai/analysis-schedules")
        .send({
          name: "Bad cadence",
          taskKey: "inventory",
          modelId: recordId,
          parameters: { periodDays: 30, maxRecords: 25 },
          cadence: "hourly",
          scopeType: "business",
          scopeId,
        }),
    ).expect(400);
    await auth(
      request(server)
        .post("/api/v1/ai/analysis-schedules")
        .send({
          name: "Bad params",
          taskKey: "inventory",
          modelId: recordId,
          parameters: { periodDays: 0, maxRecords: 25 },
          cadence: "daily",
          scopeType: "business",
          scopeId,
        }),
    ).expect(400);
    await auth(
      request(server).post(`/api/v1/ai/analysis-schedules/${recordId}/status`).send({
        status: "deleted",
      }),
    ).expect(400);
    await auth(
      request(server)
        .post(`/api/v1/ai/analysis-schedules/${recordId}/run`)
        .send({ scheduledFor: "not-a-date" }),
    ).expect(400);
    await auth(
      request(server).post(`/api/v1/ai/analysis-schedules/${recordId}/run`).send({ extra: 1 }),
    ).expect(400);
    await auth(
      request(server).post(`/api/v1/ai/task-runs/${recordId}/workflow`).send({
        findingIndex: -1,
      }),
    ).expect(400);
    await auth(
      request(server).post(`/api/v1/ai/task-runs/${recordId}/workflow`).send({
        findingIndex: 0,
        extra: true,
      }),
    ).expect(400);
    await auth(
      request(server).post(`/api/v1/ai/task-runs/${recordId}/workflow`).send({
        findingIndex: 0,
        title: "",
      }),
    ).expect(400);
  });
});
