import { execFileSync, spawnSync } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-isolation-pg";
const network = "bomi-isolation";
const hostPort = 54329;
const nodeImage = "node:22-alpine";
const testScript = path.join(root, "scripts/database/tenant-isolation.mjs");

function docker(args, options = {}) {
  return execFileSync("docker", args, { stdio: options.stdio ?? "pipe", encoding: "utf8" });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const finish = (open) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(500);
    socket.on("connect", () => finish(true));
    socket.on("timeout", () => finish(false));
    socket.on("error", () => finish(false));
  });
}

function runTest(env) {
  const child = spawnSync(process.execPath, [testScript], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  return child.status ?? 1;
}

function runTestInNodeContainer(databaseUrl) {
  console.log("Host port was refused. Running the Node harness in a separate container on the database network.");
  const child = spawnSync(
    "docker",
    [
      "run",
      "--rm",
      "--network",
      network,
      "-v",
      `${root}:/app`,
      "-w",
      "/app",
      "-e",
      `DATABASE_ADMIN_URL=${databaseUrl}`,
      nodeImage,
      "node",
      "scripts/database/tenant-isolation.mjs",
    ],
    { cwd: root, stdio: "inherit" },
  );
  return child.status ?? 1;
}

async function waitForDatabase() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" });
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("Postgres did not become ready");
}

function stopContainer() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    // The container may already be gone.
  }
}

function ensureNetwork() {
  try {
    docker(["network", "create", network], { stdio: "ignore" });
  } catch {
    // The network already exists.
  }
}

async function main() {
  if (process.env.DATABASE_ADMIN_URL) {
    console.log("Using the supplied DATABASE_ADMIN_URL. Docker is not started.");
    process.exit(runTest({}));
  }

  stopContainer();
  ensureNetwork();
  docker([
    "run",
    "-d",
    "--name",
    container,
    "--network",
    network,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-e",
    "POSTGRES_USER=postgres",
    "-e",
    "POSTGRES_DB=postgres",
    "-p",
    `127.0.0.1:${hostPort}:5432`,
    "postgres:16-alpine",
  ]);

  let status = 1;
  try {
    await waitForDatabase();
    const hostUrl = `postgresql://postgres:postgres@127.0.0.1:${hostPort}/postgres`;
    if (await portOpen(hostPort)) {
      console.log(`Connection mode: host port ${hostPort}`);
      status = runTest({ DATABASE_ADMIN_URL: hostUrl });
    } else {
      console.log("Connection mode: node container");
      status = runTestInNodeContainer(`postgresql://postgres:postgres@${container}:5432/postgres`);
    }
  } finally {
    stopContainer();
  }
  process.exit(status);
}

main().catch((error) => {
  stopContainer();
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
