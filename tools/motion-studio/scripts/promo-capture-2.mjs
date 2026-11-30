#!/usr/bin/env node
/** Second pass for the promo: the program library, phase setup and a finished workout's summary. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { loadSampleData, pretendPhoneShare } from "../../../scripts/sample-data.mjs";
const BASE = process.argv[2] || "http://localhost:3000";
const DIR = join(import.meta.dirname, "../public/promo");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 3, colorScheme: "dark" });
await pretendPhoneShare(ctx);
const page = await ctx.newPage();
const settle = (ms = 1800) => page.waitForTimeout(ms);
const labels = () => page.evaluate(() => [...document.querySelectorAll("button,a,[role=tab]")].map((b) => b.getAttribute("aria-label") || b.textContent.trim()).filter(Boolean).slice(0, 60).join(" | "));
await loadSampleData(page, BASE, join(DIR, "sample-backup.json"));
// Close the web-only "Get the app" strip once (it then stays away for 14 days): the film shows the app.
await page.goto(BASE + "/");
await settle(2500);
await page.getByRole("region", { name: "ABOT app" }).getByRole("button").last().click().catch(() => console.warn("  no get-app strip"));
await settle(500);

await page.goto(BASE + "/routines");
await settle(2500);
await page.getByRole("tab", { name: "Templates" }).click();
await settle(1500);
await page.screenshot({ path: join(DIR, "templates.png") });
await page.screenshot({ path: join(DIR, "templates-full.png"), fullPage: true });
console.log("TEMPLATES:", await labels());

await page.goto(BASE + "/phase/setup");
await settle(2500);
await page.screenshot({ path: join(DIR, "phase-setup.png") });
await page.screenshot({ path: join(DIR, "phase-setup-full.png"), fullPage: true });
console.log("SETUP:", await labels());

for (const [name, path] of [["summary", "/workout/summary?id=w-pw"], ["history", "/history?id=w-pw"]]) {
  await page.goto(BASE + path);
  await settle(3000);
  await page.screenshot({ path: join(DIR, `${name}.png`) });
  console.log(name.toUpperCase() + ":", await labels());
}
const btn = page.getByRole("button", { name: /Share story|Share to IG Story/ }).first();
const b = await btn.boundingBox();
console.log("SHAREBOX", JSON.stringify(b));
await btn.click();
await settle(3000);
await page.screenshot({ path: join(DIR, "studio.png") });
await browser.close();
