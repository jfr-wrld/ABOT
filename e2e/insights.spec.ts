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

test("filter exercise trends and compare the same elapsed part of each period", async ({ page }) => {
  const now = new Date(2026, 10, 4, 12).getTime();
  await page.clock.setFixedTime(now);
  await seedDb(page, { sessions: [1,2,57,54,-1].map(daysAgo => finishedSession({
    "bench-press-barbell": [[daysAgo === 1 ? 70 : 60, 5]],
    "squat-barbell": [[daysAgo === 1 ? 80 : 100, 5]],
  }, { daysAgo, now })) });
  await page.goto("/profile");
  await page.getByRole("button", { name: "Training insights" }).click();
  const sheet = page.getByRole("dialog", { name: "Training insights" });
  const filter = sheet.getByRole("combobox", { name: "Trend filter" });
  await choose(page, filter, "Declining (1)");
  await expect(sheet.getByRole("img", { name: /Squat/ })).toBeVisible();
  await expect(sheet.getByText("Declining -20%")).toBeVisible();
  await choose(page, filter, "Improving (1)");
  await expect(sheet.getByText("Improving +17%")).toBeVisible();
  await sheet.getByRole("button", { name: "Compare periods" }).click();
  await expect(sheet.getByRole("row", { name: /Workouts/ }).locator("td")).toHaveText(["1","2"]);
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button", { name: "Consistency" }).click();
  await expect(sheet.getByText("1 of 8 weeks active")).toBeVisible();
  await expect(sheet.getByText("2 / 7")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("compare sets, choose a different visit and open the source session", async ({ page }) => {
  const now = new Date(2026,10,4,12).getTime();
  await page.clock.setFixedTime(now);
  const sessions = [4,2,1].map((daysAgo,i) => finishedSession({
    "bench-press-barbell": i === 1 ? [[60,5],[55,8]] : [[50+10*i,5]],
  }, {daysAgo,now}));
  Object.assign(sessions[1].exercises[0].sets[1], { type:"dropset", rpe:9 });
  await seedDb(page,{sessions});
  await page.goto("/profile");
  await page.getByRole("button",{name:"Training insights"}).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText("Compare sessions",{exact:true}).click();
  const rows = sheet.locator("tbody tr");
  await expect(rows.first().locator("td")).toHaveText(["60 kg × 5","70 kg × 5"]);
  await expect(rows.last()).toContainText("Drop set · RPE 9");
  await expect(rows.last().locator("td").last()).toHaveText("—");
  await sheet.getByRole("combobox",{name:"Earlier session"}).click();
  await page.getByRole("option").first().click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator("td")).toHaveText(["50 kg × 5","70 kg × 5"]);
  await expect(sheet.getByText("Estimated 1RM · +40%")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("table").getByRole("link").first().click();
  await expect(page).toHaveURL(new RegExp(sessions[0].id));
});
