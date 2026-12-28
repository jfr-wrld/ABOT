import { expect, test } from "@playwright/test";
import { addExercise, expectNoHorizontalOverflow, freshStart, startEmptyWorkout, waitForSavedKv, waitForSavedRow } from "./helpers";
import { finishedSession, seedDb } from "./seed-db";

test("keypad compares matching sets, preserves the next set and cancels edits", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await seedDb(page, { sessions: [finishedSession({ "bench-press-barbell": [[70, 8], [65, 10]] })] });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByRole("button", { name: "Focus", exact: true }).click();
  const open = page.getByRole("button", { name: "Keypad" });
  await open.click();
  const dialog = page.getByRole("dialog");
  const key = (name: string) => dialog.getByRole("button", { name, exact: true }).click();
  await key("Next");
  await key("1");
  await key("0");
  await expectNoHorizontalOverflow(page);
  await key("Complete set");
  await expect(page.getByText(/vs last time.*\+2 reps.*\+140 kg volume/)).toBeVisible();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("70");
  await open.click();
  await expect(dialog.getByText("65", { exact: true })).toBeVisible();
  await key("7");
  await key(".");
  await key("5");
  await key("Close");
  await expect(page.getByLabel("Set 2 weight in kg")).toHaveValue("65");
  await open.click();
  await key("Complete set");
  await expect(page.getByLabel("Set 2 weight in kg")).toHaveValue("65");
  await expect(page.getByLabel("Set 2 reps")).toHaveValue("10");
});

test("a gym saves the empty bar, never the plates, through reload", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
  await page.goto("/settings?section=gyms");
  await page.getByLabel("New gym name").fill("Iron Gym");
  await page.getByRole("button", { name: "Add gym" }).click();
  await waitForSavedRow(page, "locations", "Iron Gym");
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  const open = page.getByRole("button", { name: "Weight", exact: true });
  await open.click();
  const base = page.getByLabel("Empty bar (kg)");
  await expect(base).toHaveValue("");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "15", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "15", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Add 15 kg", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Use 45 kg for set 1" })).toBeVisible();
  await dialog.getByRole("button", { name: "Undo" }).click();
  await expect(dialog.getByText("No plates")).toBeVisible();
  await dialog.getByRole("button", { name: "Add 15 kg", exact: true }).click();
  await dialog.getByRole("button", { name: "Add 2.5 kg", exact: true }).click();
  await page.getByRole("button", { name: "Save starting weight · Iron Gym" }).click();
  await waitForSavedRow(page, "locations", "Iron Gym", { startingKg: { "bench-press-barbell": 15 }, barWeightKg: 20 });
  await page.getByRole("button", { name: "Use 50 kg for set 1" }).click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("50");
  await page.reload();
  await open.click();
  await expect(dialog.getByRole("button", { name: "15", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByText("No plates", { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("assisted keypad subtracts load and starts the chosen adaptive rest", async ({ page }) => {
  await seedDb(page, { settings: { bodyweightKg: 70, showRpe: true } });
  await startEmptyWorkout(page);
  await addExercise(page, "Pull Up");
  await page.getByRole("button", { name: "Options for Pull Up" }).click();
  await page.getByLabel("Add 30s after failure or RPE 9–10").check();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Assisted", exact: true }).click();
  await page.getByLabel("Set 1 RPE, 6 to 10").fill("9");
  await page.getByRole("button", { name: "Keypad" }).click();
  for (const name of ["2", "0", "Next", "8", "Complete set"]) {
    await dialog.getByRole("button", { name, exact: true }).click();
  }
  await expect(page.locator("dd").nth(1)).toHaveText("400 kg");
  await waitForSavedKv(page, "restTimer", expect.objectContaining({ totalSec: 120 }));
});

test("assistance never becomes added load on a fresh pull-up", async ({ page }) => {
  await seedDb(page, { settings: { bodyweightKg: 70 }, sessions: [
    finishedSession({ "pull-up": [[-20, 10], [-15, 8]] }, { bodyLoadKg: 70 }),
  ] });
  await startEmptyWorkout(page);
  await addExercise(page, "Pull Up");
  await page.getByRole("button", { name: "Added", exact: true }).click();
  await page.getByRole("button", { name: "Mark Set 1 done", exact: true }).click();
  await expect(page.locator("dd").nth(1)).toHaveText("700 kg");
  await page.getByRole("button", { name: "Assisted", exact: true }).click();
  await page.getByRole("button", { name: "Keypad" }).click();
  await page.getByRole("button", { name: "Complete set" }).click();
  await expect(page.locator("dd").nth(1)).toHaveText("1,140 kg");
});

test("changing plate mode preserves taps and undo", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByRole("button", { name: "Weight", exact: true }).click();
  const sheet = page.getByRole("dialog");
  const key = (name: string) => sheet.getByRole("button", { name, exact: true });
  for (const name of ["20", "Add 10 kg", "Both sides"]) await key(name).click();
  await expect(key("Use 40 kg for set 1")).toBeVisible();
  await expect(key("Undo")).toBeEnabled({timeout: 1500});
  await key("Add 5 kg").click();
  await key("Per side").click();
  await expect(key("Use 45 kg for set 1")).toBeVisible();
  await key("Undo").click();
  await key("Use 40 kg for set 1").click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("40");
});

test("clearing the keypad load requires an explicit zero or a replacement", async ({ page }) => {
  await seedDb(page, { sessions: [finishedSession({ "bench-press-barbell": [[70, 8]] })] });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByRole("button", { name: "Keypad" }).click();
  const key = (name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });
  await key("Backspace").click();
  await key("Backspace").click();
  await expect(key("Enter weight or 0")).toBeDisabled();
  await key("0").click();
  await key("Complete set").click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("0");
});

test("Next selects reps, Done logs once and reload keeps the draft on the next row", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  const weight = page.getByLabel("Set 1 weight in kg");
  const reps = page.getByLabel("Set 1 reps", { exact: true });
  await reps.fill("8");
  await weight.fill("62,5");
  await weight.press("Enter");
  await expect(reps).toBeFocused({ timeout: 2000 });
  await page.keyboard.type("10");
  await reps.press("Enter");
  await expect(page.locator("dd").nth(1)).toHaveText("625 kg");
  const draft = page.getByLabel("Set 2 weight in kg");
  await draft.fill("57.5");
  await page.reload();
  await expect(draft).toHaveValue("57.5");
  await expect(reps).toHaveValue("10");
  await expectNoHorizontalOverflow(page);
});

test("undo removal restores completed sets, draft and position after reload", async ({ page }) => {
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByLabel("Set 1 weight in kg").fill("50");
  await page.getByLabel("Set 1 reps", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Mark Set 1 done" }).click();
  await page.getByLabel("Set 2 weight in kg").fill("45");
  await page.getByRole("button", { name: "Options for Bench Press (Barbell)" }).click();
  for (const name of ["Remove exercise", "Remove"]) {
    await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
  }
  await expect(page.getByText("No exercises yet. Add one below.")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click({ timeout: 2000 });
  await expect(page.locator("dd").nth(1)).toHaveText("400 kg");
  await page.reload();
  await expect(page.getByLabel("Set 2 weight in kg")).toHaveValue("45");
  await expect(page.locator("dd").nth(1)).toHaveText("400 kg");
});

test("keypad draft survives closing the tab without starting rest or logging a set", async ({ page, context }) => {
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByRole("button", { name: "Keypad" }).click();
  for (const name of ["6", "0", "Next", "8", "Save draft"]) {
    await page.getByRole("dialog").getByRole("button", { name, exact: true }).click({ timeout: 2500 });
  }
  await waitForSavedKv(page, "activeWorkout", expect.objectContaining({
    exercises: [expect.objectContaining({ sets: expect.arrayContaining([
      expect.objectContaining({ weightKg: 60, reps: 8, completed: false }),
    ]) })],
  }));
  await page.close();
  const resumed = await context.newPage();
  await resumed.goto("/workout");
  await expect(resumed.getByLabel("Set 1 weight in kg")).toHaveValue("60");
  await expect(resumed.getByLabel("Set 1 reps", { exact: true })).toHaveValue("8");
  await expect(resumed.getByRole("button", { name: "Mark Set 1 done" })).toBeVisible();
  await expect(resumed.locator("dd").nth(1)).toHaveText("0 kg");
});

test("keyboard follows optional RPE and handles 10 digit by digit", async ({ page }) => {
  await seedDb(page, { settings: { showRpe: true } });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByLabel("Set 1 weight in kg").fill("60");
  const reps = page.getByLabel("Set 1 reps", { exact: true });
  await reps.fill("8");
  await reps.press("Enter");
  const rpe = page.getByLabel("Set 1 RPE, 6 to 10");
  await expect(rpe).toBeFocused();
  await rpe.pressSequentially("10");
  await expect(rpe).toHaveValue("10", { timeout: 1200 });
  await rpe.press("Enter");
  await expect(page.locator("dd").nth(1)).toHaveText("480 kg");
});

test("each working set follows its own history until edited", async ({ page }) => {
  await seedDb(page, { sessions: [finishedSession({ "bench-press-barbell": [[50, 12], [55, 10], [60, 8]] })] });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  const weight = (i: number) => page.getByLabel(`Set ${i} weight in kg`);
  const reps = (i: number) => page.getByLabel(`Set ${i} reps`, { exact: true });
  await expect(weight(1)).toHaveValue("50");
  await expect(reps(1)).toHaveValue("12");
  await weight(1).fill("52.5");
  await reps(1).fill("11");
  await expect(weight(2)).toHaveValue("55");
  await expect(reps(2)).toHaveValue("10");
  await page.getByRole("button", { name: "Mark Set 2 done" }).click();
  await expect(page.locator("dd").nth(1)).toHaveText("550 kg");
  await page.reload();
  await expect(weight(1)).toHaveValue("52.5");
  await expect(reps(1)).toHaveValue("11");
  await expect(weight(3)).toHaveValue("60");
  await expect(reps(3)).toHaveValue("8");
});
