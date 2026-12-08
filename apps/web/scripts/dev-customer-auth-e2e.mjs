import { createServer } from "node:http";
import { spawn } from "node:child_process";

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherTenant = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const user = "55555555-5555-4555-8555-555555555555";
const accessToken = "customer-e2e-access-token";

const supabase = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1:4501");
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
    res.end(
      JSON.stringify({
        access_token: accessToken,
        refresh_token: "refresh",
        expires_in: 3600,
      }),
    );
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ msg: "not found" }));
});

const backend = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1:4497");
  for await (const _chunk of req) {
    /* drain */
  }
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/api/v1/tenants" && req.method === "GET") {
    if (req.headers.authorization !== `Bearer ${accessToken}`) {
      res.statusCode = 401;
      res.end(JSON.stringify({ code: "unauthenticated", message: "Authentication is required." }));
      return;
    }
    res.end(
      JSON.stringify([
        { tenantId: tenant, legalName: "Assurance Legal Ltd" },
        { tenantId: otherTenant, legalName: "Second Organisation Ltd" },
      ]),
    );
    return;
  }
  if (url.pathname === "/api/v1/auth/session" && req.method === "GET") {
    const tenantHeader = req.headers["x-tenant-id"];
    if (tenantHeader !== tenant) {
      res.statusCode = 403;
      res.end(JSON.stringify({ code: "tenant_not_authorised", message: "Forbidden" }));
      return;
    }
    res.end(JSON.stringify({ userAccountId: user, tenantId: tenant }));
    return;
  }
  if (url.pathname === "/api/v1/operational/effective-permissions") {
    res.end("[]");
    return;
  }
  if (url.pathname.startsWith("/api/v1/")) {
    res.end("[]");
    return;
  }
  res.statusCode = 404;
  res.end("{}");
});

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.listen(port, "127.0.0.1", () => resolve());
    server.on("error", reject);
  });
}

await listen(supabase, 4501);
await listen(backend, 4497);

const next = spawn(
  "node",
  ["node_modules/next/dist/bin/next", "dev", "--port", "3103"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      BOMI_API_URL: "http://127.0.0.1:4497",
      BOMI_CUSTOMER_AUTH_ENABLED: "true",
      SUPABASE_URL: "http://127.0.0.1:4501",
      SUPABASE_ANON_KEY: "customer-e2e-anon",
    },
  },
);

function shutdown(code) {
  next.kill("SIGTERM");
  backend.close();
  supabase.close();
  process.exit(code ?? 0);
}

next.on("exit", (code) => shutdown(code ?? 0));
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));