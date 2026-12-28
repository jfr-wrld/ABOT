import { expect, test } from "@playwright/test";
import { freshStart, expectNoHorizontalOverflow } from "./helpers";

test("switches home equipment before starting and preserves the filter on reload", async ({ page }) => {
  await freshStart(page);
  await page.goto("/routines");
  await page.getByRole("button", { name: "Home workout", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Home workout" });
  await expect(dialog.getByText("Push Up", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Flat bench" }).click();
  await expect(dialog.getByText(/Incline Push Up/i)).toBeVisible();
  await dialog.getByRole("button", { name: "Dumbbells" }).click();
  await expect(dialog.getByText("Bench Press (Dumbbell)", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Flat bench" }).click();
  await expect(dialog.getByText(/Floor Press/)).toBeVisible();
  await dialog.getByRole("button", { name: "Start workout" }).click();
  await page.waitForURL("**/workout");
  await expect(page.getByText(/Floor Press/).first()).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await page.getByLabel("Search exercises").fill("Bench Press");
  await expect(page.getByText("No exercise matches")).toBeVisible();
  await page.getByLabel("Search exercises").fill("Floor Press");
  await expect(page.getByRole("dialog").getByText(/Floor Press/).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("empty home workout excludes gym equipment in the picker and exercise detail", async ({ page }) => {
  await freshStart(page);
  await page.goto("/workout");
  await page.getByRole("button", { name: "Home workout", exact: true }).click();
  await page.getByRole("button", { name: "Start empty", exact: true }).click();
  await page.getByLabel("Search exercises").fill("Pull Up");
  await expect(page.getByText("No exercise matches")).toBeVisible();
  await page.goto("/exercises/detail?id=bench-press-barbell");
  await expect(page.getByRole("button", { name: "Outside home setup" })).toBeDisabled();
  await page.goto("/exercises/detail?id=push-up");
  await expect(page.getByRole("button", { name: "Add to workout" })).toBeEnabled();
});

test("wall support is opt-in and survives reload without a catalog download", async ({ page }) => {
  await freshStart(page);
  await page.goto("/workout");
  await page.getByRole("button", { name: "Home workout", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Home workout" });
  await expect(sheet.getByText("32 exercises available")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Sturdy chair" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Wall", exact: true }).click();
  await expect(sheet.getByText("33 exercises available")).toBeVisible();
  await sheet.getByRole("button", { name: "Start empty" }).click();
  await page.getByLabel("Search exercises").fill("Wall Sit");
  await page.getByRole("button", { name: /^Wall Sit/ }).first().click();
  await expect(page.getByRole("heading", { name: "Wall Sit", exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await expect(page.getByText(/Without bench · Bodyweight · Wall/)).toBeVisible();
  await page.getByLabel("Search exercises").fill("Seal Row");
  await expect(page.getByText("No exercise matches")).toBeVisible();
});

test("chair exercises require both the catalog and chair selection", async ({ page }) => {
  await freshStart(page);
  await page.goto("/exercises");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
  await page.goto("/workout");
  await page.getByRole("button", { name: "Home workout", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Home workout" });
  await expect(sheet.getByText("169 exercises available")).toBeVisible();
  await sheet.getByRole("button", { name: "Sturdy chair" }).click();
  await expect(sheet.getByText("176 exercises available")).toBeVisible();
  await sheet.getByRole("button", { name: "Start empty" }).click();
  await page.getByLabel("Search exercises").fill("Chair Lower Back Stretch");
  await expect(page.getByText("Chair Lower Back Stretch", { exact: true })).toBeVisible();
});
