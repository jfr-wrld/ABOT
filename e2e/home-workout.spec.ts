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
