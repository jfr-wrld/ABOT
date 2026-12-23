import { expect, test } from "@playwright/test";
import { addExercise, freshStart, logSet, showPill, startEmptyWorkout, scrollUntil } from "./helpers";

test.beforeEach(async ({ page }) => {
  await freshStart(page);
});

test("pause stops the workout clock and resume carries on", async ({ page }) => {
  await startEmptyWorkout(page);
  const duration = page.getByRole("button", { name: /^Duration/ });
  await duration.click();
  await page.getByRole("dialog").getByRole("button", { name: "Pause workout timer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Paused", { exact: true }).first()).toBeVisible();
  const frozen = await duration.textContent();
  await page.waitForTimeout(2200);
  await expect(duration).toHaveText(frozen!);

  await duration.click();
  await page.getByRole("dialog").getByRole("button", { name: "Resume workout timer" }).click();
  await expect(page.getByText("Paused", { exact: true })).toHaveCount(0);
  await expect(duration).not.toHaveText(frozen!, { timeout: 4000 });
});

test("exercises can be reordered from the exercise menu", async ({ page }) => {
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await addExercise(page, "Squat (Barbell)");
  await page.getByRole("button", { name: "Options for Squat (Barbell)" }).click();
  await page.getByRole("button", { name: "Reorder exercises" }).click();
  const sheet = page.getByRole("dialog", { name: "Reorder exercises" });
  await sheet.getByRole("button", { name: "Move Squat (Barbell) up" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  const headings = page.locator("main section h2");
  await expect(headings.first()).toHaveText("Squat (Barbell)");
});

test("replace swaps the movement and keeps what was typed", async ({ page }) => {
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByLabel(/^Set 1 weight in /).fill("60");
  await page.getByLabel("Set 1 reps").fill("8");
  await page.getByRole("button", { name: "Options for Bench Press (Barbell)" }).click();
  await page.getByRole("button", { name: "Replace exercise" }).click();
  const picker = page.getByRole("dialog", { name: "Replace Bench Press (Barbell)" });
  await picker.getByLabel("Search exercises").fill("Bench Press (Dumbbell)");
  await picker.getByRole("button", { name: /^Bench Press \(Dumbbell\)/ }).click();
  await expect(page.getByRole("heading", { name: "Bench Press (Dumbbell)", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bench Press (Barbell)", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Set 1 reps")).toHaveValue("8");
  await logSet(page, 1, "60", "8");
});

test("the library is grouped by muscle, each exercise with a bundled photo", async ({ page }) => {
  await page.goto("/exercises");
  await expect(page.getByRole("button", { name: "Body map" })).toHaveCount(0);
  const chest = page.getByRole("region", { name: /^Chest/ });
  const legs = page.getByRole("region", { name: /^Quads/ });
  await expect(chest.getByRole("link", { name: /^Bench Press \(Barbell\)/ })).toBeVisible();
  await scrollUntil(page, legs.getByRole("link", { name: /^Squat \(Barbell\)/ }));
  await expect(legs.getByRole("link", { name: /^Squat \(Barbell\)/ })).toBeVisible();
  await expect(chest.getByRole("link", { name: /^Squat/ })).toHaveCount(0);

  // The photo ships with the app: same origin, and it really decodes.
  const img = chest.getByRole("link", { name: /^Bench Press \(Barbell\)/ }).locator("[data-thumb] img");
  await expect(img).toHaveAttribute("src", "/illustrations/bench-press-thumb.webp");
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(128);
  // The corner badge names the equipment with the same icon as the equipment filter.
  await expect(chest.getByRole("link", { name: /^Bench Press \(Barbell\)/ }).locator("[data-equipment]")).toHaveAttribute(
    "data-equipment",
    "barbell",
  );

  await page.goto("/workout");
  // An empty start opens straight on the picker.
  await page.getByRole("button", { name: "Start an empty workout" }).click();
  await expect(page.getByRole("dialog").locator("[data-thumb] img").first()).toBeVisible();
});

test("the muscle filter counts groups drawn as one shape together", async ({ page }) => {
  await page.goto("/exercises");
  await showPill(page, "Quads");
  // Each choice carries a picture: the muscle lit on the figure, the equipment drawn.
  await expect(page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Quads" }).locator("svg g[fill='var(--color-accent)']").first()).toBeVisible();
  await page.mouse.wheel(0, -400);
  await page.getByRole("button", { name: /^Sort and filter/ }).click();
  await expect(page.getByRole("dialog", { name: "Sort & filter" }).getByRole("radio", { name: "Barbell", exact: true }).locator("svg:not(.lucide)")).toBeVisible();
  await page.keyboard.press("Escape");
  await scrollUntil(page, page.getByRole("link", { name: /^Squat \(Barbell\)/ }));
  await expect(page.getByRole("link", { name: /^Squat \(Barbell\)/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Bench Press \(Barbell\)/ })).toHaveCount(0);
});

test("each exercise in the logger shows its photo and equipment icon", async ({ page }) => {
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  const card = page.locator("section").filter({ has: page.getByRole("heading", { name: "Bench Press (Barbell)", exact: true }) });
  await expect(card.locator("[data-thumb] img")).toHaveAttribute("src", "/illustrations/bench-press-thumb.webp");
  await expect(card.locator("[data-equipment]")).toHaveAttribute("data-equipment", "barbell");
  await expect(card.getByText("Chest · Barbell")).toBeVisible();
});

test("the rest timer sits just above the dock, within thumb reach", async ({ page }) => {
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await logSet(page, 1, "60", "5");
  const timer = page.getByRole("timer");
  await expect(timer).toBeVisible();
  const t = (await timer.boundingBox())!;
  const dock = (await page.getByRole("navigation", { name: "Primary" }).boundingBox())!;
  expect(t.y + t.height).toBeLessThanOrEqual(dock.y + 12);
  expect(dock.y - (t.y + t.height)).toBeLessThan(40);
});

test("compact logger keeps load guidance accessible and clears the rest timer", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  const weight = page.getByRole("button", { name: "Weight", exact: true });
  await weight.click();
  await expect(page.getByText(/including the bar and all plates/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await logSet(page, 1, "60", "5");
  const timer = page.getByRole("timer");
  await expect(timer).toBeVisible();
  const main = (await page.getByRole("main").boundingBox())!;
  expect(main.y + main.height).toBeLessThanOrEqual((await timer.boundingBox())!.y);
});
