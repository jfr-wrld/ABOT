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
  await expect(page.getByLabel("Set 2 weight in kg")).toHaveValue("");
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
