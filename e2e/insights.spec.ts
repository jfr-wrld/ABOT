import { expect, test } from "@playwright/test";
import { choose, expectNoHorizontalOverflow, freshStart, waitForSavedSetting } from "./helpers";
import { finishedSession, seedDb } from "./seed-db";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
});

test("review a steady lift, records, weekly muscle volume and monthly totals", async ({ page }) => {
  await seedDb(page, { sessions: [28, 21, 14, 7, 1].map((daysAgo, i) =>
    finishedSession({ "bench-press-barbell": [[i ? 70 : 60, 5]] }, { daysAgo })) });
  await page.goto("/profile");
  await page.getByRole("button", { name: "Training insights" }).click();
  const sheet = page.getByRole("dialog", { name: "Training insights" });
  await expect(sheet.getByText(/Possible plateau/)).toBeVisible();
  await sheet.getByText("5 training days").click();
  await expect(sheet.locator("details").getByRole("link")).toHaveCount(5);
  await sheet.getByRole("button", { name: "PR timeline" }).click();
  await expect(sheet.getByRole("link").first()).toContainText("Bench Press");
  await sheet.getByRole("button", { name: "Muscle volume" }).click();
  await expect(sheet.getByRole("table")).toContainText("Chest");
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button", { name: "Monthly recap" }).click();
  await expect(sheet.getByRole("link", { name: "Training calendar" })).toBeVisible();
});

test("save and clear the latest recovery check-in", async ({ page }) => {
  await freshStart(page);
  await page.goto("/");
  const tile = page.getByRole("button", { name: /^Muscle recovery:/ });
  await tile.click();
  const sheet = page.getByRole("dialog", { name: "Muscle recovery" });
  for (const name of ["Check in", "Poor", "Low", "Mild", "Save check-in"]) {
    await sheet.getByRole("button", { name, exact: true }).click();
  }
  await waitForSavedSetting(page, "checkIn.energy", 1);
  await page.reload();
  await tile.click();
  await expect(sheet.getByText(/Consider a rest day/)).toBeVisible();
  await sheet.getByRole("button", { name: "Clear check-in" }).click();
  await waitForSavedSetting(page, "checkIn", null);
});

test("weekly goal and Home preferences persist", async ({ page }) => {
  await freshStart(page);
  await page.goto("/settings?section=general");
  await page.getByRole("switch", { name: "Reduce motion" }).click();
  await page.getByRole("switch", { name: "Recent workouts" }).click();
  await choose(page, page.getByLabel("Weekly challenge"), "1 training day");
  await waitForSavedSetting(page, "weeklyGoal", 1);
  await waitForSavedSetting(page, "showRecent", false);
  await waitForSavedSetting(page, "reduceMotion", true);
  await page.goto("/");
  await expect(page.getByRole("progressbar", { name: "Training days" })).toHaveAttribute("max", "1");
});
