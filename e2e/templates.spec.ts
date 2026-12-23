import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, freshStart } from "./helpers";

import { finishedSession, seedDb } from "./seed-db";

test.beforeEach(async ({ page }) => {
  await freshStart(page);
  await page.goto("/routines");
});

test("the vault lists templates and filters them by split", async ({ page }) => {
  const list = page.getByRole("list", { name: "Templates" });
  await expect(list.getByRole("article")).toHaveCount(20);
  await page.getByRole("button", { name: "Calisthenics" }).click();
  await expect(list.getByRole("article")).toHaveCount(3);
  const card = list.getByRole("article", { name: "Bodyweight upper" });
  await expect(card).toContainText("6 exercises");
  await expect(card).toContainText("Pike Push Up");
  // The lifts fold under "See exercises".
  await expect(card.getByRole("list", { name: "Exercises" })).toBeHidden();
  await card.getByText("See exercises").click();
  await expect(card.getByRole("list", { name: "Exercises" }).getByRole("listitem")).toHaveCount(6);
  await page.getByRole("button", { name: "Full Body", exact: true }).click();
  await expect(list.getByRole("article", { name: "Full Body Day 1" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("Start Workout loads the template with its target reps", async ({ page }) => {
  await page.getByRole("button", { name: "Start workout: Full Body Day 1" }).click();
  await page.waitForURL("**/workout");
  await expect(page.getByRole("heading", { name: "Squat (Barbell)", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hanging Leg Raise", exact: true })).toBeVisible();
  await expect(page.getByLabel("Set 1 reps").first()).toHaveValue("6");
});

test("a template's superset carries into the workout", async ({ page }) => {
  await page.getByRole("button", { name: "Specialized" }).click();
  await page.getByRole("button", { name: "Start workout: Shoulders and arms" }).click();
  await page.waitForURL("**/workout");
  await expect(page.getByText(/^Superset \/\/ A[12]$/)).toHaveCount(2);
});

test("Save to My Routines makes an editable copy", async ({ page }) => {
  await page.getByRole("button", { name: "Save to My Routines: Push A: Strength" }).click();
  await expect(page.getByRole("link", { name: "Saved, edit" })).toBeVisible();
  await page.getByRole("tab", { name: "My Routines" }).click();
  await expect(page.getByRole("heading", { name: "Push / Pull / Legs" })).toBeVisible();
  // The routine card itself; the same name also heads the "today" card above the tabs.
  const mine = page.getByRole("tabpanel", { name: "My Routines" });
  await expect(mine.getByRole("heading", { name: "Push A: Strength" })).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "My Routines" }).click();
  await expect(mine.getByRole("heading", { name: "Push A: Strength" })).toBeVisible();
});

test("template reps follow the last workout per set and allow edits", async ({ page }) => {
  await seedDb(page, { sessions: [finishedSession({ "squat-barbell": [[80, 12], [80, 9], [80, 7]] })] });
  await page.goto("/routines");
  await page.getByRole("button", { name: "Start workout: Full Body Day 1" }).click();
  for (const [i, reps] of [12, 9, 7].entries()) {
    await expect(page.getByLabel(`Set ${i + 1} reps`, { exact: true }).first()).toHaveValue(String(reps));
  }
  const second = page.getByLabel("Set 2 reps", { exact: true }).first();
  await second.fill("8");
  await second.blur();
  await expect(second).toHaveValue("8");
});
