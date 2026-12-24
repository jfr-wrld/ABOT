import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalOverflow, freshStart, finishWorkout, logSet } from "./helpers";

/** Runs the plan steps from Home with the given days and place, saving without reminders. */
async function setUpWeek(page: Page, days: string, place: RegExp) {
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: days, exact: true }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: place }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Looks good" }).click();
  await page.getByRole("button", { name: "Save without reminders" }).click();
  await expect(page.getByRole("heading", { name: "Your week is set" })).toBeVisible();
}

test("Home sets up a week, then adjusting it replaces the old plan's workouts", async ({ page }) => {
  // Monday 16 November 2026.
  await page.clock.setFixedTime(new Date(2026, 10, 16, 9, 0));
  await freshStart(page);
  await page.getByRole("link", { name: "Set up week" }).click();
  await page.waitForURL("**/plan");
  await expect(page.getByRole("navigation", { name: "Primary" })).toHaveCount(0);
  await setUpWeek(page, "3", /^Gym/);
  await page.getByRole("button", { name: "Go to Home" }).click();

  const rail = page.getByRole("list", { name: "This week" });
  await expect(page.getByRole("link", { name: "Adjust your plan" }).first()).toContainText("3 days · 17:30");
  await expect(page.getByRole("heading", { name: "Full Body Day 1" })).toBeVisible();
  await expect(page.getByText("Today · 17:30")).toBeVisible();
  // Any day of the week opens in the hero.
  await rail.getByRole("button", { name: /Wednesday/ }).click();
  await expect(page.getByRole("heading", { name: "Full Body Day 2" })).toBeVisible();
  await rail.getByRole("button", { name: /Tuesday/ }).click();
  await expect(page.getByRole("heading", { name: "Rest day" })).toBeVisible();

  await page.getByRole("link", { name: "Adjust your plan" }).first().click();
  await expect(page.getByRole("button", { name: "2 years +" })).toBeVisible();
  await setUpWeek(page, "4", /^Gym/);
  await expect(page.getByText("3 old plan workouts replaced, 0 you edited kept.")).toBeVisible();
  await page.getByRole("button", { name: "Go to Home" }).click();
  await expect(page.getByRole("link", { name: "Adjust your plan" }).first()).toContainText("4 days · 17:30");
  await rail.getByRole("button", { name: /Thursday/ }).click();
  await expect(page.getByRole("heading", { name: "Upper B" })).toBeVisible();

  await page.goto("/routines");
  await expect(page.getByRole("heading", { name: "My plan · 4 days" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "My plan · 3 days" })).toHaveCount(0);
  await expect(page.getByText("Full Body Day 1")).toHaveCount(0);
});

test("a rest day says so and offers the next workout", async ({ page }) => {
  // Tuesday 17 November 2026: the default three days are Monday, Wednesday and Friday.
  await page.clock.setFixedTime(new Date(2026, 10, 17, 9, 0));
  await freshStart(page);
  await page.goto("/plan");
  await setUpWeek(page, "3", /^Gym/);
  await page.getByRole("button", { name: "Go to Home" }).click();
  await expect(page.getByRole("heading", { name: "Rest day" })).toBeVisible();
  await expect(page.getByText("Next: Full Body Day 2 · Tomorrow")).toBeVisible();
  await page.getByRole("button", { name: "Train anyway: Full Body Day 2" }).click();
  await page.waitForURL("**/workout");
});

test("training with no equipment builds bodyweight days", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await freshStart(page);
  await page.goto("/plan");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: /^No equipment/ }).click();
  await page.getByRole("button", { name: "Next" }).click();
  const week = page.getByRole("list", { name: "Your week" });
  await expect(week.getByText("Bodyweight upper")).toHaveCount(1);
  await expect(week.getByText("Bodyweight full body")).toBeVisible();
  await expect(week.getByText("Bodyweight lower and core")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await week.getByRole("button", { name: /Bodyweight lower and core/ }).click();
  await expect(week.getByText(/Barbell|Machine|Cable|Dumbbell/)).toHaveCount(0);
});

test("flexible week carries Wednesday to Friday and resolves the reminder after reload", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.clock.setFixedTime(new Date(2026, 10, 16, 9));
  await freshStart(page);
  await page.goto("/plan");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: /^Upper \/ Lower \/ Full Body/ }).click();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Looks good" }).click();
  await expect(page.getByRole("button", { name: "Fixed schedule" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Flexible schedule" }).click();
  await page.getByRole("button", { name: "Save without reminders" }).click();
  await page.getByRole("button", { name: "Go to Home" }).click();
  await page.getByRole("button", { name: "Start Upper A", exact: true }).click();
  await page.waitForURL("**/workout");
  await logSet(page, 1, "50", "6");
  await finishWorkout(page);
  await page.clock.setFixedTime(new Date(2026, 10, 20, 9));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lower A" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Follow today's schedule: Full Body Day 1" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.goto("/workout?start=abot-next-planned");
  await expect(page.getByLabel("Workout name")).toHaveValue("Lower A");
});

test("switching mode restores the original weekday without replacing routines", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 16, 8));
  await freshStart(page);
  await page.goto("/plan");
  await setUpWeek(page, "3", /^Gym/);
  await page.getByRole("button", { name: "Go to Home" }).click();
  const toggle = page.getByRole("switch", { name: "Flexible schedule" });
  await page.goto("/settings?section=notifications");
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.clock.setFixedTime(new Date(2026, 10, 18, 9));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Full Body Day 1" })).toBeVisible();
  await page.goto("/settings?section=notifications");
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Full Body Day 2" })).toBeVisible();
  await page.goto("/routines");
  await expect(page.getByRole("heading", { name: "My plan · 3 days" })).toHaveCount(1);
});

test("carry a missed Monday into Wednesday after confirmation", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.clock.setFixedTime(new Date(2026, 10, 16, 9));
  await freshStart(page);
  await page.goto("/plan");
  await setUpWeek(page, "3", /^Gym/);
  await page.getByRole("button", { name: "Go to Home" }).click();
  await page.clock.setFixedTime(new Date(2026, 10, 18, 9));
  await page.goto("/");
  const rail = page.getByRole("list", { name: "This week" });
  await rail.getByRole("button", { name: /Monday/ }).click();
  await page.getByRole("button", { name: "Make up this workout" }).click();
  await page.getByRole("button", { name: "Enable flexible schedule" }).click();
  await rail.getByRole("button", { name: /Wednesday/ }).click();
  const first = page.getByRole("heading", { name: "Full Body Day 1" });
  await expect(first).toBeVisible();
  await page.reload();
  await expect(first).toBeVisible();
});

test("weekly review uses the scheduled routines and switches to a single session", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
  await page.goto("/plan");
  await setUpWeek(page, "3", /^Gym/);
  await page.getByRole("button", { name: "Go to Home" }).click();
  await page.waitForURL("**/");
  await page.goto("/routines");
  await page.getByRole("button", { name: "Review training plan" }).click();
  const sheet = page.getByRole("dialog", { name: "Review training plan" });
  await expect(sheet).toContainText("3 planned sessions over seven days");
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("combobox", { name: "Plan to review" }).click();
  await page.getByRole("option", { name: "Full Body Day 1" }).click();
  await expect(sheet).toContainText("One session only.");
  await sheet.getByRole("link", { name: "Edit Full Body Day 1" }).click();
  await page.waitForURL(/\/routines\/edit\?id=/);
  await page.getByRole("button", { name: "Review training plan" }).click();
  await expect(sheet).toContainText("One session only.");
});
