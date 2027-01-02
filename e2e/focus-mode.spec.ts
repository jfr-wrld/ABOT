import { test, expect } from "@playwright/test";
import { addExercise, startEmptyWorkout, logSet, expectNoHorizontalOverflow } from "./helpers";
import { seedDb, finishedSession } from "./seed-db";

test("focus keeps the next checkmark above rest and restores navigation without changing the set", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await seedDb(page, { sessions: [finishedSession({ "bench-press-barbell": [[70, 8], [65, 10]] })] });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  const focus = page.getByRole("button", { name: "Focus", exact: true });
  const nav = page.getByRole("navigation", { name: "Primary" });
  await focus.click();
  await expect(nav).toBeHidden();
  const coach = page.getByRole("link", { name: "Ask Coach" });
  await expect(coach).toBeInViewport();
  await expect(coach).toHaveAttribute("href", "/coach");
  await logSet(page, 1, "70", "8");
  await expect(page.getByRole("button", { name: "Skip rest" })).toBeVisible();
  const next = page.getByRole("button", { name: "Mark Set 2 done" });
  for (const height of [780, 520]) {
    await page.setViewportSize({ width: 360, height });
    if (height === 520) await next.scrollIntoViewIfNeeded();
    await expect.poll(() => next.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })).toBe(true);
    await expectNoHorizontalOverflow(page);
  }
  await next.click({ trial: true });
  await focus.click();
  await expect(nav).toBeVisible();
  await expect(coach).toBeInViewport();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("70");
});

test("progress compares heaviest sets for the chosen period and links to the logged session", async ({ page }) => {
  const now = new Date(2026, 5, 17, 12).getTime();
  await page.clock.setFixedTime(now);
  const bench = (kg: number, daysAgo: number) =>
    finishedSession({ "bench-press-barbell": [[kg, 8]] }, { now, daysAgo });
  await seedDb(page, { sessions: [bench(70, 1), bench(65, 60), bench(95, 54)] });
  await page.goto("/profile");
  const section = page.getByRole("region", { name: "Heaviest sets" });
  await expect(section).toContainText("65 kg × 8");
  await expect(section).toContainText("70 kg × 8");
  await section.getByRole("link").click();
  await expect(page).toHaveURL(/history\/?\?id=/);
});

test("Wrapped precedes the calendar and session, including after dismissal", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const now = new Date(2026, 11, 15, 12);
  await page.clock.setFixedTime(now);
  await seedDb(page, { sessions: [finishedSession({ "squat-barbell": [[80, 6]] }, { now: now.getTime() })] });
  const banner = page.getByRole("button", { name: "Dismiss ABOT Wrapped" });
  const date = page.getByRole("link", { name: "Set up week" }).first();
  const start = page.getByRole("button", { name: "Start an empty workout" });
  await expect(banner).toBeVisible();
  const top = () => date.evaluate(el => el.getBoundingClientRect().top);
  const before = await top();
  expect((await banner.boundingBox())!.y).toBeLessThan(before);
  expect((await start.boundingBox())!.y).toBeGreaterThan(before);
  await banner.click();
  await expect(banner).toBeHidden();
  await expect.poll(top).toBeLessThan(before);
  await expect(start).toBeInViewport();
});
