import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, freshStart, startEmptyWorkout, waitForSavedRow } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
});

async function createRoutine(page: import("@playwright/test").Page, name: string, folder = "") {
  await page.goto("/routines");
  await page.getByRole("button", { name: "New routine" }).click();
  await page.getByLabel("Name").fill(name);
  if (folder) await page.getByLabel(/^Folder/).fill(folder);
  await page.getByRole("button", { name: "Create and add exercises" }).click();
  await page.waitForURL(/\/routines\/edit\?id=/);
}

test("empty name shows an inline error", async ({ page }) => {
  await page.goto("/routines");
  // A device with no routines opens on the templates; the empty state is one tab away.
  await expect(page.getByRole("tab", { name: "Templates" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "My Routines" }).click();
  await expect(page.getByText("No routines yet.")).toBeVisible();
  await page.getByRole("button", { name: "New routine" }).click();
  await page.getByRole("button", { name: "Create and add exercises" }).click();
  await expect(page.getByText("Give the routine a name")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("creates a routine with targets and starts it", async ({ page }) => {
  await createRoutine(page, "Push A", "Push / Pull / Legs");
  await expect(page.getByText("No exercises yet. Add the first one below.")).toBeVisible();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByLabel("Search exercises").fill("Bench Press (Barbell)");
  await page.getByRole("dialog").getByRole("button", { name: /^Bench Press \(Barbell\)/ }).click();
  await page.getByLabel("Set 1 target weight in kg").fill("60");
  await page.getByLabel("Set 1 target reps").fill("8");
  await expectNoHorizontalOverflow(page);

  await page.getByRole("link", { name: "Workout", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Push / Pull / Legs" })).toBeVisible();
  await expect(page.getByText("1 exercise · 3 sets")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Start Push A" }).click();
  await page.waitForURL("**/workout");
  await expect(page.getByLabel("Workout name")).toHaveValue("Push A");
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("60");
  await expect(page.getByLabel("Set 1 reps")).toHaveValue("8");
  await expect(page.getByRole("button", { name: /^Mark Set \d done$/ })).toHaveCount(3);
});

test("duplicates and deletes a routine", async ({ page }) => {
  await createRoutine(page, "Legs");
  await page.goto("/routines");
  // Edit, duplicate and delete sit behind the card's "···" menu.
  await page.getByRole("button", { name: "More for Legs", exact: true }).click();
  await expect(page.getByRole("link", { name: "Edit Legs", exact: true })).toHaveAttribute("href", /^\/routines\/edit\?id=.+$/);
  await page.getByRole("button", { name: "Duplicate Legs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Legs (copy)" })).toBeVisible();
  await page.getByRole("button", { name: "More for Legs (copy)" }).click();
  await page.getByRole("button", { name: "Delete Legs (copy)" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Legs (copy)" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 3, name: "Legs", exact: true })).toBeVisible();
});

test("a routine without exercises cannot be started", async ({ page }) => {
  await createRoutine(page, "Empty");
  await page.goto("/routines");
  await expect(page.getByRole("button", { name: "Start Empty" })).toBeDisabled();
});

test("blocks starting a routine while a workout is active", async ({ page }) => {
  await createRoutine(page, "Pull");
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByLabel("Search exercises").fill("Pull Up");
  await page.getByRole("dialog").getByRole("button", { name: /^Pull Up/ }).click();
  await waitForSavedRow(page, "routines", "Pull", { exercises: expect.arrayContaining([expect.anything()]) });
  await startEmptyWorkout(page);
  await page.goto("/routines");
  await page.getByRole("button", { name: "Start Pull" }).click();
  await expect(page.getByRole("heading", { name: "A workout is already in progress" })).toBeVisible();
  await page.getByRole("button", { name: "Go to current workout" }).click();
  await page.waitForURL("**/workout");
});

test("the routine editor builds a superset that carries into the workout", async ({ page }) => {
  await createRoutine(page, "Arms", "");
  for (const name of ["Bicep Curl (Barbell)", "Triceps Pushdown (Cable)", "Lateral Raise (Dumbbell)"]) {
    await page.getByRole("button", { name: "Add exercise" }).click();
    await page.getByLabel("Search exercises").fill(name);
    await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }).click();
  }
  await page.getByRole("button", { name: "Superset Bicep Curl (Barbell) with" }).click();
  await page.getByRole("dialog", { name: "Superset Bicep Curl (Barbell) with" }).getByRole("button", { name: /Triceps Pushdown/ }).click();
  await expect(page.getByRole("dialog", { name: "Superset Bicep Curl (Barbell) with" })).toBeHidden();
  await expect(page.getByText(/^Superset \/\/ A[12]$/)).toHaveCount(2);

  await page.reload();
  await expect(page.getByText(/^Superset \/\/ A[12]$/)).toHaveCount(2);

  await page.goto("/routines");
  await page.getByRole("tab", { name: "My Routines" }).click();
  // The card counts the superset, shows each lift as a photo with sets x reps, and the muscles.
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Arms" }) });
  await expect(card).toContainText("3 exercises · 9 sets · 1 superset");
  await card.getByText("See exercises").click();
  const lifts = card.getByRole("list", { name: "Exercises" });
  for (const name of ["Bicep Curl (Barbell)", "Triceps Pushdown (Cable)", "Lateral Raise (Dumbbell)"]) await expect(lifts).toContainText(name);
  await expect(lifts).toContainText("Superset3 sets");
  // Opened, the card names its lifts, one a line, with no photo strip.
  await expect(lifts.getByRole("listitem")).toHaveCount(3);
  await expect(card.locator("[data-thumb]")).toHaveCount(0);
  await expect(card.getByRole("list", { name: "Muscles worked" })).toBeVisible();
  await page.getByRole("button", { name: "Start Arms" }).click();
  await page.waitForURL("**/workout");
  await expect(page.getByText(/^Superset \/\/ A[12]$/)).toHaveCount(2);
});

test("removing one of a two-exercise superset in the editor dissolves it", async ({ page }) => {
  await createRoutine(page, "Pair", "");
  for (const name of ["Bicep Curl (Barbell)", "Triceps Pushdown (Cable)"]) {
    await page.getByRole("button", { name: "Add exercise" }).click();
    await page.getByLabel("Search exercises").fill(name);
    await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }).click();
  }
  await page.getByRole("button", { name: "Superset Bicep Curl (Barbell) with" }).click();
  await page.getByRole("dialog", { name: "Superset Bicep Curl (Barbell) with" }).getByRole("button", { name: /Triceps Pushdown/ }).click();
  await expect(page.getByText(/^Superset \/\/ A[12]$/)).toHaveCount(2);
  await page.getByRole("button", { name: "Remove Triceps Pushdown (Cable) from superset" }).click();
  await expect(page.getByText(/^Superset \/\/ A[12]$/)).toHaveCount(0);
});

test("the Workout tab leads with today's routine and says when each was last done", async ({ page }) => {
  await page.goto("/workout");
  await page.getByRole("tab", { name: "Templates" }).click();
  await page.getByRole("button", { name: /^Save to My Routines: Push A/ }).first().click();
  await page.getByRole("button", { name: /^Save to My Routines: Pull A/ }).first().click();
  await waitForSavedRow(page, "routines", "Push A: Strength");
  await waitForSavedRow(page, "routines", "Pull A: Width");
  await page.goto("/workout");
  await page.getByRole("tab", { name: "My Routines" }).click();
  const today = page.getByRole("region", { name: /Push A|Pull A/ }).first();
  await expect(today).toContainText("Not done yet");
  await today.getByRole("button", { name: /^Start today: / }).click();
  await page.waitForURL("**/workout");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: /Mark \d+ remaining sets? done/ }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.waitForURL("**/workout/summary**");
  await page.goto("/workout");
  // Done today: the card moves on to the next routine, and the done one says so.
  await expect(page.getByText("Last done today").first()).toBeVisible();
  await expect(page.getByText(/^Next after /)).toBeVisible();
});

test("choose a time budget, preview priorities and resume the timed routine", async ({ page }) => {
  await page.goto("/routines");
  await page.getByRole("button", { name: "Choose duration for Push A: Strength" }).click();
  const preview = page.getByRole("dialog", { name: "Choose duration" });
  const chooseTime = (name: string) => preview.getByRole("button", { name, exact: true }).click();
  await expect(preview.getByRole("button", { name: "30 min", pressed: true })).toBeVisible();
  await chooseTime("45 min");
  await chooseTime("Full");
  await expect(preview.getByText("Skip today")).toHaveCount(0);
  await chooseTime("20 min");
  await expect(preview.getByText("Skip today").first()).toBeVisible();
  const last = preview.getByRole("radio").last();
  await last.check();
  await expect(last).toBeChecked();
  await expectNoHorizontalOverflow(page);
  await chooseTime("Start workout");
  await page.waitForURL("**/workout");
  const clock = page.getByRole("progressbar", { name: "Workout time" });
  await expect(clock).toHaveAttribute("max", "1200");
  await expect(page.getByRole("heading", { name: /Lateral Raise/ }).first()).toBeVisible();
  await page.reload();
  await expect(clock).toHaveAttribute("max", "1200");
  await expectNoHorizontalOverflow(page);
});

test("routine controls are opaque on direct entry with reduced motion", async ({ page }) => {
  await page.goto("/routines");
  const create = page.getByRole("button", { name: "New routine" });
  await expect(create).toBeVisible();
  await expect.poll(() => create.evaluate((el) => el.checkVisibility({ opacityProperty: true }))).toBe(true);
});

test("shortened deload keeps the time budget on reload", async ({ page }) => {
  await page.goto("/routines");
  await page.getByRole("button", { name: "Choose duration for Push A: Strength" }).click();
  const preview = page.getByRole("dialog", { name: "Choose duration" });
  await preview.getByText("Adjust this session").click();
  for (const name of ["−50%", "15 min", "Start workout"]) {
    await preview.getByRole("button", { name, exact: true }).click();
  }
  await page.waitForURL("**/workout");
  const clock = page.getByRole("progressbar", { name: "Workout time" });
  await expect(clock).toHaveAttribute("max", "900");
  await page.reload();
  await expect(clock).toHaveAttribute("max", "900");
});
