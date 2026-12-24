import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";
import { finishedSession, seedDb } from "./seed-db";

for (const id of [false, true]) test("matching history and overlaps in " + (id ? "Indonesian" : "English"), async ({ page }) => {
  await page.setViewportSize(id ? { width: 360, height: 780 } : { width: 412, height: 880 });
  const sessions = [1, 3, 5].map(daysAgo => {
    const session = finishedSession({
      "bench-press-barbell": [[60, 8], [60, 8]],
      "bench-press-dumbbell": [[20, 10], [20, 10]],
    }, { daysAgo, routineId: "push" });
    session.pausedMs = daysAgo * 60000;
    return session;
  });
  const routine = {
    name: "Push A", id: "push", createdAt: 1, updatedAt: 1,
    exercises: sessions[0].exercises.map(e => ({
      id: e.id, exerciseId: e.exerciseId, restSeconds: e.restSeconds,
      sets: e.sets.map(s => ({ id: s.id, type: s.type, targetWeightKg: null, targetReps: 8 })),
    })),
  };
  await seedDb(page, { sessions, routines: [routine], settings: { language: id ? "id" : "en", theme: id ? "dark" : "light" } });
  await page.goto("/routines");
  const title = id ? "Tinjau rencana latihan" : "Review training plan";
  await expect(page.getByRole("article", { name: "Push A" })).toContainText("42");
  await page.getByRole("button", { name: title }).click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toContainText(id ? "4 set kerja" : "4 work sets");
  await expect(sheet).toContainText(id ? "Median dari 3" : "Median of 3");
  await expect(sheet).toContainText(id ? "Gerakan serupa" : "Similar exercises");
  await expect(sheet).toContainText("Bench Press (Barbell) · Bench Press (Dumbbell)");
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await page.reload();
  await expect(page.getByRole("article", { name: "Push A" })).toContainText("42");
});
