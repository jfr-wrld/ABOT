#!/usr/bin/env node
/**
 * Third pass for the promo: Data & backup, and Appearance in Volt, Blue and Orange, with a new
 * app icon. For Backup & Sync to show its Google sign-in, start the dev server with cloud sync
 * named (any value; nothing is contacted until someone signs in):
 *   NEXT_PUBLIC_SUPABASE_URL=https://promo-demo.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=demo npm run dev
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { loadSampleData, pretendPhoneShare } from "../../../scripts/sample-data.mjs";
const BASE = process.argv[2] || "http://localhost:3000";
const DIR = join(import.meta.dirname, "../public/promo");
const S = 3;
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: S, colorScheme: "dark" });
await pretendPhoneShare(ctx);
const page = await ctx.newPage();
const settle = (ms = 1800) => page.waitForTimeout(ms);
const boxes = {};
const save = async (name, loc) => {
  const b = await loc.boundingBox().catch(() => null);
  if (b) boxes[name] = { x: b.x * S, y: b.y * S, w: b.width * S, h: b.height * S };
  else console.warn("no box", name);
};
await loadSampleData(page, BASE, join(DIR, "sample-backup.json"));
await page.goto(BASE + "/");
await settle(2500);
await page.getByRole("region", { name: "ABOT app" }).getByRole("button").last().click().catch(() => {});

await page.goto(BASE + "/settings?section=data");
await settle(2500);
await page.screenshot({ path: join(DIR, "data-sync.png") });
await save("dataSync", page.locator("section", { hasText: "Backup & Sync" }).first());
await save("dataExport", page.getByRole("button", { name: "Export backup" }));
await save("dataImport", page.locator("section", { hasText: "Import from Hevy or Strong" }).first());

await page.goto(BASE + "/settings?section=general");
await settle(2500);
const colours = page.getByRole("radiogroup", { name: "Primary colour" });
await colours.scrollIntoViewIfNeeded();
await page.mouse.wheel(0, -120);
await settle(800);
await page.screenshot({ path: join(DIR, "look-volt.png") });
await save("swBlue", colours.getByRole("radio", { name: "Blue" }));
await save("swOrange", colours.getByRole("radio", { name: "Orange" }));
const icons = page.getByRole("radiogroup", { name: "App icon" });
await save("icon2", icons.getByRole("radio").nth(1));
await colours.getByRole("radio", { name: "Blue" }).click();
await settle(900);
await page.screenshot({ path: join(DIR, "look-blue.png") });
await colours.getByRole("radio", { name: "Orange" }).click();
await settle(900);
await page.screenshot({ path: join(DIR, "look-orange.png") });
await icons.getByRole("radio").nth(1).click();
await settle(900);
await page.screenshot({ path: join(DIR, "look-orange-icon.png") });
await page.goto(BASE + "/");
await settle(2500);
await page.screenshot({ path: join(DIR, "home-orange.png") });
await page.emulateMedia({ colorScheme: "light" });
await page.reload();
await settle(2500);
await page.screenshot({ path: join(DIR, "home-orange-light.png") });
writeFileSync(join(DIR, "meta-3.json"), JSON.stringify(boxes, null, 2));
console.log(JSON.stringify(boxes));
await browser.close();
