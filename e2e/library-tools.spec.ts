import { expect, test } from "@playwright/test";
import { choose, expectNoHorizontalOverflow, freshStart, waitForSavedRow } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
});

test("a partial pack keeps the illustrated library and only the chosen extras after reload", async ({ page }) => {
  await page.goto("/exercises");
  await page.getByRole("button", { name: "Preview" }).click();
  const sheet = page.getByRole("dialog");
  await choose(page, sheet.getByLabel("Primary muscle"), "Quads");
  await choose(page, sheet.getByLabel("Equipment"), "Barbell");
  await sheet.getByLabel("Search catalog").fill("zercher");
  await expect(sheet.getByText("Zercher Squats")).toBeVisible();
  await sheet.getByRole("button", { name: "Download" }).click();
  await expect(page.getByRole("button", { name: "Change pack" })).toBeVisible();
  await page.reload();
  const search = page.getByLabel("Search exercises");
  await search.fill("zercher");
  await expect(page.getByRole("link", { name: /^Zercher Squats/ })).toBeVisible();
  await search.fill("Adductor Ball Squeeze");
  await expect(page.getByText("No exercise matches these filters.")).toBeVisible();
  await search.fill("Bench Press (Dumbbell)");
  await expect(page.getByRole("link", { name: /^Bench Press \(Dumbbell\)/ })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("gym equipment filters exercises and persists without hiding records", async ({ page }) => {
  await page.goto("/settings?section=gyms");
  await page.getByLabel("New gym name").fill("Flat");
  await page.getByRole("button", { name: "Add gym" }).click();
  await waitForSavedRow(page, "locations", "Flat");
  await page.goto("/exercises");
  await page.getByRole("button", { name: /^Sort and filter/ }).click();
  const sheet = page.getByRole("dialog");
  await choose(page, sheet.getByLabel("Gym", { exact: true }), "Flat");
  await sheet.getByRole("button", { name: "Dumbbell", exact: true }).click();
  await waitForSavedRow(page, "locations", "Flat", { availableEquipment: ["dumbbell"] });
  await sheet.getByRole("button", { name: /^Show \d+ exercises/ }).click();
  await page.reload();
  await page.getByLabel("Search exercises").fill("bench press");
  await expect(page.getByRole("link", { name: /^Bench Press \(Dumbbell\)/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Bench Press \(Barbell\)/ })).toHaveCount(0);
});

test("compare alternatives, inspect each pose and check how to log", async ({ page }) => {
  await page.goto("/exercises/detail?id=bench-press-barbell");
  await page.getByRole("button", { name: "Show End" }).click();
  await expect(page.getByTestId("hero-phase")).toHaveText("End");
  await page.getByRole("button", { name: "Compare exercises" }).first().click();
  await expect(page.getByText(/including the bar and all plates/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("tab", { name: "How to" }).click();
  await expect(page.getByRole("heading", { name: "How to log weight" })).toBeVisible();
});
