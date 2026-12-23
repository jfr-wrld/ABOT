import { expect, test } from "@playwright/test";
import { addExercise, expectNoHorizontalOverflow, finishWorkout, freshStart, logSet, startEmptyWorkout } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
});

test("optional catalog: free-exercise-db photos offline, Atlas machines with the muscle map", async ({ page, context }) => {
  await page.goto("/exercises");
  const search = page.getByLabel("Search exercises");
  await expect(page.getByRole("button", { name: "Preview", exact: true })).toBeEnabled();
  await search.fill("zercher");
  await expect(page.getByText("No exercise matches these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await page.getByLabel("Search catalog").fill("zercher");
  await expect(page.getByText("Zercher Squats", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Zercher Squats/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
  await expect(page.getByText("956 exercises", { exact: true })).toBeVisible();

  // The bundled photo loads once while the test server is reachable (offline in the browser cuts
  // it off too, so a first load offline races the image error), then still shows offline.
  await search.fill("zercher");
  const zercher = page.getByRole("link", { name: /^Zercher Squats/ });
  const photo = zercher.locator('[data-thumb="photo"] img[src^="/illustrations/zercher-squat-"]');
  await expect(photo).toHaveJSProperty("complete", true);
  await context.setOffline(true);
  await search.fill("");
  await search.fill("zercher");
  await expect(zercher.locator('[data-thumb="photo"]')).toBeVisible();

  await search.fill("adductor ball squeeze");
  const unmapped = page.getByRole("link", { name: /^Adductor Ball Squeeze/ });
  await expect(unmapped.locator('[data-thumb="icon"]')).toBeVisible();
  await expect(unmapped).toContainText("No photo");
  // Offline in the browser also cuts the dev server off, so open the page online.
  await context.setOffline(false);
  await unmapped.click();
  await page.waitForURL(/\/exercises\/detail/);
  await expect(page.getByRole("heading", { level: 1, name: /Adductor Ball Squeeze/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Primary: / }).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("a logged library exercise stays in history under its name", async ({ page }) => {
  await page.goto("/exercises");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await page.getByLabel("Search catalog").fill("zercher");
  await expect(page.getByText("Zercher Squats", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
  await startEmptyWorkout(page);
  await addExercise(page, "Zercher Squats");
  await logSet(page, 1, "60", "5");
  await finishWorkout(page);
  await page.goto("/exercises");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("button", { name: "Preview", exact: true })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole("button", { name: "Preview", exact: true })).toBeEnabled();
  await page.getByLabel("Search exercises").fill("zercher");
  await expect(page.getByText("No exercise matches these filters.")).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: /300 kg/ }).click();
  await expect(page.getByRole("link", { name: "Zercher Squats" })).toBeVisible();
});

test("preview includes old photos and no-photo rows without installing either", async ({ page }) => {
  await page.goto("/exercises");
  await expect(page.getByText("208 exercises", { exact: true })).toBeVisible();
  const search = page.getByLabel("Search exercises");
  for (const name of ["Iso Row", "Adductor Ball Squeeze"]) {
    await search.fill(name);
    await expect(page.getByText("No exercise matches these filters.")).toBeVisible();
  }
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Optional catalog" });
  await expect(sheet.getByLabel("Search catalog")).toHaveValue("Adductor Ball Squeeze");
  await expect(sheet.getByText("Adductor Ball Squeeze", { exact: true })).toBeVisible();
  await sheet.getByLabel("Search catalog").clear();
  await expect(sheet.getByText("Pack size · 953 exercises", { exact: true })).toBeVisible();
  await sheet.getByLabel("Search catalog").fill("Iso Row");
  await expect(sheet.getByText("Iso Row (Machine)", { exact: true })).toBeVisible();
  await sheet.getByLabel("Search catalog").fill("Adductor Ball Squeeze");
  await expect(sheet.getByText(/· No photo/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await page.reload();
  await expect(page.getByText("208 exercises", { exact: true })).toBeVisible();
});
