import { expect, test } from "@playwright/test";
import { addExercise, freshStart, logSet, startEmptyWorkout, waitForSavedKv } from "./helpers";
import { finishedSession, seedDb } from "./seed-db";

test("workout shortcuts follow each historical set and reset at the next exercise", async ({ page }) => {
  await seedDb(page, { sessions: [finishedSession({
    "bench-press-barbell": [[40, 12], [50, 10], [60, 8]],
    "squat-barbell": [[70, 12], [80, 10], [90, 6]],
  })] });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await addExercise(page, "Squat (Barbell)");
  await page.goto("/exercises");
  const bar = page.getByRole("button", { name: /^Workout running/ });
  for (const value of ["40 kg × 12", "50 kg × 10", "60 kg × 8", "70 kg × 12"]) {
    await expect(bar).toHaveAccessibleName(new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"));
    await bar.click();
    await page.getByRole("group", { name: "Workout shortcuts" }).getByRole("button", { name: "Done set" }).click();
    await page.getByRole("button", { name: "Skip rest" }).click();
  }
  await expect(bar).toHaveAccessibleName(/Squat \(Barbell\), Set 2 of 3 · last 80 kg × 10$/);
  await page.goto("/workout");
  await expect(page.getByLabel("Set 1 weight").last()).toHaveValue("70");
  await expect(page.getByLabel("Set 1 reps").last()).toHaveValue("12");
});

test("the workout bar names the set and opens into shortcuts", async ({ page }) => {
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await logSet(page, 1, "60", "8");
  await page.getByRole("button", { name: "Skip rest" }).click();
  await waitForSavedKv(page, "restTimer", null);

  // Home's workout card names the set itself, so the bar steps aside there (outside rest).
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Workout in progress/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Workout running/ })).toHaveCount(0);

  await page.goto("/exercises");
  const bar = page.getByRole("button", { name: /^Workout running/ });
  await expect(bar).toHaveAccessibleName(/Bench Press \(Barbell\), Set 2 of 3 · last 60 kg × 8$/);
  await expect(bar).toContainText("1/3 sets");

  await bar.click();
  const shortcuts = page.getByRole("group", { name: "Workout shortcuts" });
  await shortcuts.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: /^Workout paused/ })).toBeVisible();
  await shortcuts.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("button", { name: /^Workout running/ })).toBeVisible();

  await shortcuts.getByRole("button", { name: "Add set" }).click();
  await expect(bar).toContainText("1/4 sets");

  // Ticks set 2 with the numbers the bar showed, and rest starts.
  await shortcuts.getByRole("button", { name: "Done set" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: "Skip rest" }).click();
  await expect(page.getByRole("button", { name: /^Workout running/ })).toContainText("2/4 sets");

  await page.getByRole("button", { name: /^Workout running/ }).click();
  await page.getByRole("link", { name: "Open the workout in progress" }).click();
  await page.waitForURL("**/workout");
  await expect(page.getByLabel("Set 2 reps").first()).toHaveValue("8");
  await expect(page.getByRole("group", { name: "Workout shortcuts" })).toHaveCount(0);
});
