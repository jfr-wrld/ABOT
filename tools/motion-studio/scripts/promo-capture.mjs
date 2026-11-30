#!/usr/bin/env node
/**
 * Screens for the promo composition (src/promo): real ABOT screens on the sample data at 3x
 * (1080 px wide), the logger at 0 to 3 sets ticked, and the boxes (meta.json) of the parts the
 * video points at or lifts out of the phone. Written to public/promo/ (git-ignored).
 *
 *   npm run dev                       (in the repo root, another terminal)
 *   node scripts/promo-capture.mjs [http://localhost:3000]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { loadSampleData, pretendPhoneShare } from "../../../scripts/sample-data.mjs";

const BASE = process.argv[2] || process.env.ABOT_URL || "http://localhost:3000";
const DIR = join(import.meta.dirname, "../public/promo");
const S = 3;
mkdirSync(join(DIR, "themes"), { recursive: true });

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: S, colorScheme: "dark" });
await pretendPhoneShare(ctx);
const page = await ctx.newPage();
const settle = (ms = 1800) => page.waitForTimeout(ms);
const meta = { scale: S, width: 360 * S, height: 760 * S, boxes: {} };
const shot = async (name) => {
  await page.screenshot({ path: join(DIR, `${name}.png`) });
  console.log(`  ${name}`);
};
const save = (name, b) => {
  if (b) meta.boxes[name] = { x: b.x * S, y: b.y * S, w: b.width * S, h: b.height * S };
  else console.warn(`  no box for ${name}`);
};
const box = async (name, locator) => save(name, await locator.boundingBox().catch(() => null));
const union = async (name, locators) => {
  const bs = (await Promise.all(locators.map((l) => l.boundingBox().catch(() => null)))).filter(Boolean);
  if (!bs.length) return save(name, null);
  const x = Math.min(...bs.map((b) => b.x));
  const y = Math.min(...bs.map((b) => b.y));
  save(name, { x, y, width: Math.max(...bs.map((b) => b.x + b.width)) - x, height: Math.max(...bs.map((b) => b.y + b.height)) - y });
};

await loadSampleData(page, BASE, join(DIR, "sample-backup.json"));
// Close the web-only "Get the app" strip once (it then stays away for 14 days): the film shows the app.
await page.goto(BASE + "/");
await settle(2500);
await page.getByRole("region", { name: "ABOT app" }).getByRole("button").last().click().catch(() => console.warn("  no get-app strip"));
await settle(500);

await page.goto(BASE + "/");
await settle(3500);
await shot("home");
await box("themeToggle", page.getByRole("button", { name: /theme|light mode|dark mode/i }).first());
await box("streakBtn", page.getByRole("button", { name: /-week streak$/ }));

await page.goto(BASE + "/profile");
await settle();
await shot("progress");

// The week streak and three of its share cards.
await page.goto(BASE + "/");
await settle(2000);
await page.getByRole("button", { name: /-week streak$/ }).click();
await settle(3200);
await shot("streak");
await page.getByRole("button", { name: "Share", exact: true }).click();
await settle(2200);
await shot("streak-share");
const studio = page.getByRole("dialog", { name: "Share your streak" });
const themes = studio.getByRole("list", { name: "Themes" }).getByRole("button");
const count = Math.min(await themes.count(), 12);
for (let i = 0; i < count; i++) {
  await themes.nth(i).click();
  await settle(500);
  const data = await studio.locator("canvas[role=img]").evaluate((c) => c.toDataURL("image/png"));
  writeFileSync(join(DIR, "themes", `${String(i).padStart(2, "0")}.png`), Buffer.from(data.split(",")[1], "base64"));
}
console.log(`  ${count} streak themes`);

await page.emulateMedia({ colorScheme: "light" });
await page.goto(BASE + "/");
await settle(2500);
await shot("home-light");
await page.goto(BASE + "/profile");
await settle();
await shot("progress-light");
await page.emulateMedia({ colorScheme: "dark" });

// The logger from the Push routine: before any set, then one, two, three sets ticked.
await page.goto(BASE + "/routines");
await settle();
await page.getByRole("button", { name: "Start Push Day" }).click();
await page.waitForURL(/\/workout/);
await settle(2500);
for (const n of [1, 2, 3]) await box(`tick${n}`, page.getByRole("button", { name: `Mark Set ${n} done` }).first());
await union("setRows", [1, 2, 3].map((n) => page.getByRole("button", { name: `Mark Set ${n} done` }).first().locator("xpath=ancestor::li[1]")));
await shot("logger-0");
for (const n of [1, 2, 3]) {
  await page.getByRole("button", { name: `Mark Set ${n} done` }).first().click();
  await settle(1500);
  if (n === 3) {
    await shot("logger-rest");
    await box("bar", page.getByRole("timer"));
  }
  await page.getByRole("button", { name: "Skip rest" }).click().catch(() => {});
  await settle(700);
  await shot(`logger-${n}`);
}

writeFileSync(join(DIR, "meta.json"), JSON.stringify(meta, null, 2));
await browser.close();
console.log("done");
