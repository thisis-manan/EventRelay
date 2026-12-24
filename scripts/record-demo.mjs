#!/usr/bin/env node
/**
 * Record docs/demo/eventrelay-demo.webm. Prerequisites: npm run dev, Mongo up,
 * Playwright chromium (npx playwright install chromium).
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const base = "http://localhost:5173";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "docs/demo");
const authPath = "/tmp/eventrelay-demo-auth.json";
const email = `demo-${Date.now()}@example.com`;
const password = "password123";
const pause = (page, ms = 1400) => page.waitForTimeout(ms);

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });

// Log in once; demo video starts on the desk (no login screen).
const bootstrap = await browser.newContext();
const loginPage = await bootstrap.newPage();
await loginPage.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
await loginPage.getByRole("button", { name: "Need an account?" }).click();
await loginPage.getByLabel("Email").fill(email);
await loginPage.getByLabel("Password").fill(password);
await loginPage.getByRole("button", { name: "Create account" }).click();
await loginPage.getByRole("heading", { name: "Save this API key" }).waitFor();
await loginPage.getByRole("button", { name: "Open desk" }).click();
await loginPage.getByRole("heading", { name: "Deliveries" }).waitFor();
await bootstrap.storageState({ path: authPath });
await bootstrap.close();

const context = await browser.newContext({
  storageState: authPath,
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: outDir, size: { width: 1280, height: 800 } }
});
const page = await context.newPage();

async function settled() {
  await page.locator(".loading-line").first().waitFor({ state: "hidden", timeout: 15000 }).catch(() => {});
  await pause(page, 400);
}

try {
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Deliveries" }).waitFor();
  await settled();

  await page.getByRole("link", { name: "Endpoints" }).click();
  await page.getByRole("heading", { name: "Endpoints" }).waitFor();
  await settled();
  await page.getByRole("button", { name: "Create endpoint" }).click();
  await page.getByText("Endpoint saved").waitFor();
  await settled();

  await page.getByRole("button", { name: "Test endpoint" }).click();
  await page.locator(".stamp.succeeded").waitFor({ timeout: 15000 });
  await settled();

  await page.getByRole("link", { name: "Endpoints" }).click();
  await page.getByRole("button", { name: "Fail" }).waitFor();
  await settled();
  await page.getByRole("button", { name: "Fail" }).click();
  await page.getByText("/demo/receiver/fail/").waitFor();
  await settled();

  await page.getByRole("link", { name: "Events" }).click();
  await page.getByRole("heading", { name: "Events", exact: true }).waitFor();
  await settled();
  await page.getByRole("button", { name: "Send event" }).click();
  await page.getByText("Event published").waitFor();
  await settled();
  await page.locator("table a").first().click();
  await page.getByRole("heading", { name: "demo.ping" }).waitFor();
  await settled();
  await page.locator("table a").first().click();
  await page.locator(".stamp.dead").waitFor({ timeout: 60000 });
  await settled();

  await page.getByRole("link", { name: "Endpoints" }).click();
  await page.getByRole("button", { name: "Success" }).waitFor();
  await settled();
  await page.getByRole("button", { name: "Success" }).click();
  await page.getByText("/demo/receiver/success/").waitFor();
  await settled();

  await page.getByRole("link", { name: "Overview" }).click();
  await page.locator(".stamp.dead").waitFor();
  await settled();
  await page.locator("table a").first().click();
  await page.getByRole("button", { name: "Replay delivery" }).waitFor();
  await settled();
  await page.getByRole("button", { name: "Replay delivery" }).click();
  await page.getByText("Replay of").waitFor({ timeout: 15000 });
  await page.locator(".stamp.succeeded").waitFor({ timeout: 15000 });
  await settled();

  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("heading", { name: "Deliveries" }).waitFor();
  await pause(page, 2200);
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (video) {
    const recorded = await video.path();
    const dest = path.join(outDir, "eventrelay-demo.webm");
    fs.renameSync(recorded, dest);
    console.log(dest);
  }
}