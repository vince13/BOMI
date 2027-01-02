#!/usr/bin/env node
/**
 * WP05 local browser verification for BOMI-hosted Moments share, guest consent and
 * privacy/removal pages. Uses a mock BOMI API and the built production BOMI web server.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "../apps/web/node_modules/@playwright/test/index.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const shareToken = "wp05-web-share-token-0000000000000000000001";
const uploadToken = "wp05-web-upload-token-000000000000000000001";
const imageBytes = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/AP/EABQQAQAAAAAAAAAAAAAAAAAAABD/2gAIAQEAAQUCkP/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQMBAT8BkP/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8BkP/EABQQAQAAAAAAAAAAAAAAAAAAABD/2gAIAQEABj8CkP/aAAgBAQABPyGQ/9oADAMBAAIAAwAAABD/xAAUEQEAAAAAAAAAAAAAAAAAAAAQ/9oACAEDAQE/EJD/xAAUEQEAAAAAAAAAAAAAAAAAAAAQ/9oACAECAQE/EJD/xAAUEAEAAAAAAAAAAAAAAAAAAAAQ/9oACAEBAAE/EJD/2Q==",
  "base64",
);

const media = [
  {
    reference: "MOM-A1A1A1A1A1",
    contentType: "image/jpeg",
    width: 80,
    height: 60,
    byteSize: imageBytes.length,
    uploadedAt: "2027-01-03T19:00:00.000Z",
    thumbnailUrl: `/api/v1/moments/public/shares/${shareToken}/media/MOM-A1A1A1A1A1/content?derivative=thumbnail`,
    contentUrl: `/api/v1/moments/public/shares/${shareToken}/media/MOM-A1A1A1A1A1/content?derivative=original`,
  },
];

const mock = createServer((req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const url = (req.url ?? "/").split("?")[0];
    const sendJson = (status, body) => {
      res.writeHead(status, { "content-type": "application/json", "cache-control": "private, no-store" });
      res.end(JSON.stringify(body));
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": req.headers.origin ?? "*",
        "access-control-allow-methods": "PUT, OPTIONS",
        "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "content-type",
      });
      res.end();
      return;
    }
    if (req.method === "PUT" && url.startsWith("/mock-upload/")) {
      res.writeHead(200, {
        etag: '"mock-etag"',
        "access-control-allow-origin": req.headers.origin ?? "*",
      });
      res.end();
      return;
    }
    if (url === `/api/v1/moments/public/upload/${uploadToken}/sessions` && req.method === "POST") {
      const sessionId = `00000000-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, "0")}`;
      return sendJson(201, {
        uploadSessionId: sessionId,
        completed: false,
        duplicate: false,
        expiresAt: "2027-01-03T23:59:00.000Z",
        upload: {
          url: `http://${req.headers.host}/mock-upload/${sessionId}`,
          method: "PUT",
          headers: { "content-type": "image/jpeg" },
          expiresInSeconds: 300,
        },
      });
    }
    if (url.startsWith(`/api/v1/moments/public/upload/${uploadToken}/sessions/`) && url.endsWith("/complete") && req.method === "POST") {
      return sendJson(200, { success: true, duplicate: false, status: "pending_moderation" });
    }
    if (url === `/api/v1/moments/public/shares/${shareToken}` && req.method === "GET") {
      return sendJson(200, {
        eventSlug: "alpha-gala",
        purpose: "gallery_download",
        canDownload: true,
        expiresAt: "2027-01-05T00:00:00.000Z",
        event: {
          name: "Alpha Gala",
          celebrantOrOrganizer: "Vincent",
          eventDate: "2027-01-03",
          startTime: "18:00",
          endTime: "22:00",
          description: "A private celebration gallery.",
          categoryLabel: "Birthday",
        },
        media: [
          {
            ...media[0],
            thumbnailUrl: `/api/v1/moments/public/shares/${shareToken}/media/MOM-A1A1A1A1A1/content?derivative=thumbnail`,
            contentUrl: `/api/v1/moments/public/shares/${shareToken}/media/MOM-A1A1A1A1A1/content?derivative=original`,
          },
        ],
      });
    }
    if (url.startsWith(`/api/v1/moments/public/shares/${shareToken}/media/`)) {
      res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "private, no-store" });
      res.end(imageBytes);
      return;
    }
    if (url === `/api/v1/moments/public/upload/${uploadToken}` && req.method === "GET") {
      return sendJson(200, {
        eventName: "Alpha Gala",
        celebrantOrOrganizer: "Vincent",
        eventDate: "2027-01-03",
        startTime: "18:00",
        endTime: "22:00",
        categoryLabel: "Birthday",
        expiresAt: "2027-01-05T00:00:00.000Z",
        uploadMaxBytes: 2 * 1024 * 1024,
        allowedImageTypes: ["image/jpeg", "image/png"],
        retentionDays: 30,
        consentNoticeVersion: "2027-01-02.v1",
        consentNoticeTitle: "Before you share your photo",
        consentNoticeText:
          "I have read the privacy notice and agree to share this photo with the event organiser through BOMI Moments.",
        removalRequestUrl: "/moments/remove",
        eventSlug: "alpha-gala",
      });
    }
    if (url === "/api/v1/moments/public/removal-requests" && req.method === "POST") {
      return sendJson(202, { reference: "REM-ABC123DEF0", createdAt: "2027-01-03T20:00:00.000Z" });
    }
    return sendJson(404, { code: "not_found", message: "Not found" });
  });
});

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {
      /* keep waiting */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`BOMI web did not become ready at ${url}`);
}

let nextProcess;
let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

try {
  await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
  const mockPort = mock.address().port;
  const nextPort = await freePort();
  const base = `http://127.0.0.1:${nextPort}`;
  nextProcess = spawn(
    process.execPath,
    [path.join(root, "apps/web/node_modules/next/dist/bin/next"), "start", "-p", String(nextPort), "-H", "127.0.0.1"],
    {
      cwd: path.join(root, "apps/web"),
      stdio: "ignore",
      env: {
        ...process.env,
        NODE_ENV: "production",
        BOMI_API_URL: `http://127.0.0.1:${mockPort}`,
        NEXT_PUBLIC_SITE_URL: base,
        NEXT_PUBLIC_SITE_INDEXABLE: "false",
      },
    },
  );
  await waitForServer(`${base}/login`);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    await check("restricted share page renders and offers authorised downloads on mobile/desktop", async () => {
      for (const viewport of [
        { name: "mobile", width: 390, height: 844 },
        { name: "desktop", width: 1440, height: 900 },
      ]) {
        const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${base}/moments/share/${shareToken}`, { waitUntil: "networkidle" });
        await page.getByRole("heading", { level: 1, name: "Alpha Gala" }).waitFor();
        const body = (await page.locator("body").textContent()) ?? "";
        assert(body.includes("Private share"), `${viewport.name}: private share notice`);
        assert(body.includes("Download approved gallery (ZIP)"), `${viewport.name}: bulk download action`);
        assert((await page.locator("a", { hasText: "Download" }).count()) >= 2, `${viewport.name}: individual download action`);
        const href = await page.getByRole("link", { name: "Privacy & removal requests" }).getAttribute("href");
        assert(href === "/moments/remove?event=alpha-gala", `${viewport.name}: removal link`);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        );
        assert(!overflow, `${viewport.name}: share page horizontal overflow`);
        assert(errors.length === 0, `${viewport.name}: page errors: ${errors.join("; ")}`);
        await page.close();
      }
    });

    await check("guest upload page presents versioned consent and requires explicit acceptance", async () => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${base}/moments/upload/${uploadToken}`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { level: 1, name: "Alpha Gala" }).waitFor();
      const body = (await page.locator("body").textContent()) ?? "";
      assert(body.includes("Take a photo") && body.includes("Choose photos"), "mobile capture and multi-photo file options");
      const captureBg = await page.getByRole("button", { name: "Take a photo" }).evaluate((el) => getComputedStyle(el).backgroundColor);
      const chooseBorder = await page.getByRole("button", { name: "Choose photos" }).evaluate((el) => getComputedStyle(el).borderColor);
      assert(captureBg !== "rgba(0, 0, 0, 0)" && captureBg !== "rgb(255, 255, 255)" && captureBg !== "rgb(255, 253, 249)", `primary button has visible background (got ${captureBg})`);
      assert(chooseBorder !== "rgba(0, 0, 0, 0)" && chooseBorder !== "rgb(255, 255, 255)", `secondary button has visible border (got ${chooseBorder})`);
      await page.locator('input[type="file"]:not([capture])').setInputFiles({
        name: "guest-photo.jpg",
        mimeType: "image/jpeg",
        buffer: imageBytes,
      });
      const confirm = page.getByRole("button", { name: "Share 1 photo" });
      await confirm.waitFor();
      assert(await confirm.isDisabled(), "share disabled before consent");
      const text = (await page.locator("body").textContent()) ?? "";
      assert(text.includes("Before you share your photo"), "consent notice title shown");
      assert(text.includes("2027-01-02.v1"), "consent version shown");
      const checkbox = page.getByRole("checkbox");
      await checkbox.check();
      assert(await confirm.isEnabled(), "share enabled after consent");
      const removalHref = await page.getByRole("link", { name: "Privacy & removal requests" }).first().getAttribute("href");
      assert(removalHref === "/moments/remove?event=alpha-gala", "upload page removal link");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      assert(!overflow, "upload page horizontal overflow");
      assert(errors.length === 0, `page errors: ${errors.join("; ")}`);
      await page.close();
    });

    await check("guest upload supports multiple photos, batch sharing and remembers consent", async () => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${base}/moments/upload/${uploadToken}`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { level: 1, name: "Alpha Gala" }).waitFor();
      await page.locator('input[type="file"]:not([capture])').setInputFiles([
        { name: "photo-one.jpg", mimeType: "image/jpeg", buffer: imageBytes },
        { name: "photo-two.jpg", mimeType: "image/jpeg", buffer: imageBytes },
      ]);
      const shareTwo = page.getByRole("button", { name: "Share 2 photos" });
      await shareTwo.waitFor();
      assert(await shareTwo.isDisabled(), "batch share disabled before consent");
      assert((await page.getByRole("checkbox").count()) === 1, "consent checkbox shown once");
      await page.getByRole("checkbox").check();
      await shareTwo.click();
      await page.getByRole("heading", { name: "2 photos sent for review" }).waitFor({ timeout: 60000 });
      await page.getByRole("button", { name: "Share more photos" }).click();
      await page.locator('input[type="file"]:not([capture])').setInputFiles({
        name: "photo-three.jpg",
        mimeType: "image/jpeg",
        buffer: imageBytes,
      });
      const shareOne = page.getByRole("button", { name: "Share 1 photo" });
      await shareOne.waitFor();
      assert(await shareOne.isEnabled(), "subsequent share enabled without re-consenting");
      assert((await page.getByRole("checkbox").count()) === 0, "consent checkbox not shown again");
      assert((await page.locator("body").textContent())?.includes("Privacy notice accepted on this device"), "remembered consent message");
      assert(errors.length === 0, `page errors: ${errors.join("; ")}`);
      await page.close();
    });

    await check("privacy and removal request page explains notice and submits a request", async () => {
      const page = await browser.newPage({ viewport: { width: 820, height: 1180 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${base}/moments/remove?event=alpha-gala&ref=MOM-A1A1A1A1A1`, { waitUntil: "networkidle" });
      const text = (await page.locator("body").textContent()) ?? "";
      assert(text.includes("2027-01-02.v1"), "privacy notice version");
      assert(text.includes("does not automatically delete"), "removal request explanation");
      assert(text.includes("Retention"), "retention explanation");
      await page.getByLabel(/What should the organiser know/).fill("Please remove this photo from the gallery.");
      await page.getByRole("button", { name: "Submit removal request" }).click();
      await page.getByRole("heading", { name: "Request received" }).waitFor();
      const success = (await page.locator("body").textContent()) ?? "";
      assert(success.includes("REM-ABC123DEF0"), "request reference shown");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      assert(!overflow, "removal page horizontal overflow");
      assert(errors.length === 0, `page errors: ${errors.join("; ")}`);
      await page.close();
    });
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(error);
  failures += 1;
} finally {
  if (nextProcess) {
    nextProcess.kill("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (!nextProcess.killed) nextProcess.kill("SIGKILL");
  }
  await new Promise((resolve) => mock.close(resolve));
}

if (failures > 0) {
  console.error(`\n${failures} BOMI Moments web governance check(s) failed.`);
  process.exit(1);
}
console.log("\nAll BOMI Moments web governance checks passed.");
