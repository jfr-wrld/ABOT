import { expect, test } from "@playwright/test";
import { finishedSession, seedDb } from "./seed-db";
import { waitForSavedRow, addExercise, expectNoHorizontalOverflow, finishWorkout, freshStart, logSet, startEmptyWorkout } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await freshStart(page);
});

async function benchSession(page: import("@playwright/test").Page, kg: string, reps: string, sets = 2) {
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  for (let i = 1; i <= sets; i++) {
    await logSet(page, i, kg, reps);
    await page.getByRole("button", { name: "Skip rest" }).click();
  }
  await finishWorkout(page);
}

test("the Coach Pill suggests one more rep after a clean session, and APPLY fills the sets left", async ({ page }) => {
  await benchSession(page, "80", "8");

  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  const pill = page.getByRole("group", { name: "Coach: Volume target" });
  await expect(pill).toContainText("80 kg × 9");
  await expect(pill).toContainText("+1 rep");
  await pill.getByRole("button", { name: "Why this target?" }).click();
  const reason = page.getByRole("dialog", { name: "Why this target?" });
  await expect(reason).toContainText("Last top sets · 80 kg × 8, 8");
  await expect(reason).toContainText("Top sets matched in reps");
  await expect(reason).toContainText("Limited confidence");
  await expect(reason).toContainText("Updates 3 remaining work sets.");
  await page.keyboard.press("Escape");
  await expect(reason).toBeHidden();
  await expectNoHorizontalOverflow(page);
  await pill.getByRole("button", { name: "Apply 80 kg × 9 to the sets left" }).click();
  for (const n of [1, 2, 3]) {
    await expect(page.getByLabel(new RegExp(`^Set ${n} weight in `))).toHaveValue("80");
    await expect(page.getByLabel(`Set ${n} reps`)).toHaveValue("9");
  }
  // The sets now hold the target, so the pill steps aside.
  await expect(pill).toHaveCount(0);
});

test("Swap: the dumbbell profile offers the dumbbell press at about 41% per hand and keeps the sets", async ({ page }) => {
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByLabel(/^Set 1 weight in /).fill("80");
  await page.getByRole("button", { name: "Swap Bench Press (Barbell) for another exercise" }).click();
  const sheet = page.getByRole("dialog", { name: "Swap Bench Press (Barbell)" });
  await sheet.getByRole("button", { name: "Dumbbell / Home" }).click();
  const row = sheet.getByRole("button", { name: /^Bench Press \(Dumbbell\)/ });
  await expect(row).toContainText(/\d+% match/i);
  await expect(row).toContainText("32.5 kg / hand");
  await row.click();
  await expect(page.getByRole("heading", { name: "Bench Press (Dumbbell)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bench Press (Barbell)" })).toHaveCount(0);
  for (const n of [1, 2, 3]) await expect(page.getByLabel(new RegExp(`^Set ${n} weight in `))).toHaveValue("32.5");
});

test("the balance radar reads push-heavy training and says what to add", async ({ page }) => {
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  for (const n of [1, 2, 3, 4, 5, 6]) {
    await logSet(page, n, "60", "8");
    await page.getByRole("button", { name: "Skip rest" }).click();
  }
  await finishWorkout(page);

  await page.goto("/progress/muscles");
  const card = page.getByRole("region", { name: "Muscle balance" });
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByRole("status")).toContainText(/Balance score: \d+\/100 · (Optimal|Balanced|Imbalanced|Critical)/);
  await expect(card.getByRole("status")).toContainText("Skip-leg-day pattern");
  await expect(card.getByRole("img", { name: /^Balance radar\. Push 6/ })).toBeVisible();
  await card.getByRole("button", { name: "90 days" }).click();
  await expect(card.getByRole("status")).toContainText("Balance score");
  await expectNoHorizontalOverflow(page);
});

test("Coach offers the closest lighter bar without changing completed sets", async ({ page }) => {
  await benchSession(page, "42.5", "8");
  await page.goto("/settings?section=gyms");
  await page.getByLabel("New gym name").fill("Iron Barn");
  await page.getByRole("button", { name: "Add gym" }).click();
  await page.getByRole("button", { name: "1.25 kg", exact: true, pressed: true }).click();
  // startEmptyWorkout performs a full navigation. Wait for the edited gym to reach IndexedDB.
  await waitForSavedRow(page, "locations", "Iron Barn", { plateInventoryKg: [25, 20, 15, 10, 5, 2.5] });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await logSet(page, 1, "35", "8");
  await page.getByRole("button", { name: "Skip rest" }).click();
  await page.getByRole("button", { name: "Check plates" }).click();
  const sheet = page.getByRole("dialog", { name: "Why this target?" });
  await expect(sheet).toContainText("Per side · 1 × 10 kg");
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button", { name: "Use 40 kg × 9" }).click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("35");
  await expect(page.getByLabel("Set 2 weight in kg")).toHaveValue("40");
  await expect(page.getByLabel("Set 3 reps")).toHaveValue("9");
});

test("Coach shows three comparable days and applies only to remaining sets", async ({ page }) => {
  const sessions = [2, 5, 8].map(daysAgo => {
    const session = finishedSession({ "bench-press-barbell": [[80, 8], [80, 8]] }, { daysAgo });
    for (const set of session.exercises[0].sets) set.rpe = 8;
    return session;
  });
  await seedDb(page, { sessions });
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await logSet(page, 1, "75", "6");
  await page.getByRole("button", { name: "Skip rest" }).click();
  await page.getByRole("button", { name: "Why this target?" }).click();
  const sheet = page.getByRole("dialog", { name: "Why this target?" });
  await expect(sheet).toContainText("High confidence");
  await expect(sheet.getByRole("listitem")).toHaveCount(3);
  await expect(sheet.getByText("Avg RPE 8")).toHaveCount(3);
  await expect(sheet).toContainText("Updates 2 remaining work sets.");
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button", { name: "Use 80 kg × 9" }).click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("75");
  await expect(page.getByLabel("Set 1 reps")).toHaveValue("6");
  for (const n of [2, 3]) {
    await expect(page.getByLabel(`Set ${n} weight in kg`)).toHaveValue("80");
    await expect(page.getByLabel(`Set ${n} reps`)).toHaveValue("9");
  }
});

test("Coach uses only the selected routine block for evidence and Apply",async ({page})=>{
  const exerciseId = "bench-press-barbell";
  const exercises = ["heavy","light"].map((id,i)=>({
    id,exerciseId,restSeconds:90,
    sets:[{id:"set-"+id,type:"normal" as const,targetWeightKg:i?55:80,targetReps:i?10:5}],
  }));
  const sessions = [2,4,7].map(daysAgo=>{
    const log = finishedSession({[exerciseId]:[[80,5]]},{routineId:"press",daysAgo});
    const heavy = log.exercises[0];
    heavy.routineBlockId = "heavy";
    heavy.sets[0].rpe = 8;
    const light = finishedSession({[exerciseId]:[[55,10]]},{daysAgo}).exercises[0];
    light.routineBlockId = "light";
    light.sets[0].rpe = 8;
    log.exercises.push(light);
    if (daysAgo === 2) log.exercises.reverse();
    return log;
  });
  await seedDb(page,{sessions,routines:[{id:"press",name:"Block coach",createdAt:1,updatedAt:1,exercises}]});
  await page.goto("/routines");
  await page.getByRole("tab",{name:"My Routines"}).click();
  await page.getByRole("button",{name:"Start Block coach"}).click();
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await expect(button("Apply 80 kg × 6 to the sets left")).toBeVisible();
  await button("Open Bench Press (Barbell)").click();
  await button("Why this target?").click();
  const sheet = page.getByRole("dialog",{name:"Why this target?"});
  await expect(sheet).toContainText("This block only");
  await expect(sheet.getByRole("listitem")).toHaveCount(3);
  await expect(sheet.getByText(/55 kg × 10/)).toHaveCount(3);
  await expect(sheet).not.toContainText("80 kg");
  await expect(sheet).toContainText("High confidence");
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button",{name:"Use 55 kg × 11"}).click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("55");
  await expect(page.getByLabel("Set 1 reps")).toHaveValue("11");
  await button("Open Bench Press (Barbell)").click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("80");
  await expect(page.getByLabel("Set 1 reps")).toHaveValue("5");
});
