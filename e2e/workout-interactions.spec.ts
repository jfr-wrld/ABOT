import { expect, test } from "@playwright/test";
import { addExercise, expectNoHorizontalOverflow, freshStart, logSet, startEmptyWorkout } from "./helpers";

test.use({hasTouch:false,isMobile:false});

test("exercise photos open details without losing the active workout",async({page})=>{
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page,"Bench Press (Barbell)");
  await page.getByLabel("Set 1 weight in kg").fill("60");
  await page.getByLabel("Set 1 reps").fill("8");
  await page.getByRole("link",{name:"View details for Bench Press (Barbell)"}).click();
  await expect(page).toHaveURL(/\/exercises\/detail\?id=bench-press-barbell/);
  await page.goBack();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("60");
  await expect(page.getByLabel("Set 1 reps")).toHaveValue("8");
  await addExercise(page,"Squat (Barbell)");
  await page.getByRole("link",{name:"View details for Bench Press (Barbell)"}).click();
  await expect(page).toHaveURL(/\/exercises\/detail\?id=bench-press-barbell/);
});

test("drag reorders exercises without selecting text and saves the order",async({page})=>{
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page,"Bench Press (Barbell)");
  await addExercise(page,"Squat (Barbell)");
  await page.getByRole("button",{name:"Options for Squat (Barbell)"}).click();
  await page.getByRole("button",{name:"Reorder exercises",exact:true}).click();
  const sheet=page.getByRole("dialog",{name:"Reorder exercises"});
  const title=await sheet.getByText("Bench Press (Barbell)",{exact:true}).boundingBox();
  expect(title).not.toBeNull();
  await page.mouse.move(title!.x+2,title!.y+title!.height/2);
  await page.mouse.down();
  await page.mouse.move(title!.x+title!.width-2,title!.y+title!.height/2,{steps:10});
  await page.mouse.up();
  expect(await page.evaluate(()=>window.getSelection()?.toString()??"")).toBe("");
  const rows=sheet.getByRole("listitem");
  const first=await rows.nth(0).boundingBox();
  const second=await rows.nth(1).boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  await page.mouse.move(first!.x+16,first!.y+first!.height/2);
  await page.mouse.down();
  await page.mouse.move(second!.x+16,second!.y+second!.height-4,{steps:20});
  await page.mouse.up();
  await expect(rows.first()).toContainText("Squat (Barbell)");
  expect(await page.evaluate(()=>window.getSelection()?.toString()??"")).toBe("");
  await sheet.getByRole("button",{name:"Done",exact:true}).click();
  await expect(page.getByRole("region",{name:/^(Squat|Bench Press) \(Barbell\)$/}).first()).toHaveAccessibleName("Squat (Barbell)");
  await page.reload();
  await expect(page.getByRole("region",{name:/^(Squat|Bench Press) \(Barbell\)$/}).first()).toHaveAccessibleName("Squat (Barbell)");
});


test("completed exercise photo opens details and the card still expands", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Dumbbell)");
  for (const n of [1, 2, 3]) {
    await logSet(page, n, "20", "10");
    await page.getByRole("button", { name: "Skip rest", exact: true }).click();
  }
  await addExercise(page, "Squat (Barbell)");
  const card = page.getByRole("region", { name: "Bench Press (Dumbbell)", exact: true });
  await expect(card.getByRole("button", { expanded: false })).toBeVisible();
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/\/exercises\/detail\?id=bench-press-dumbbell/);
  await page.goBack();
  await card.getByRole("button", { expanded: false }).click();
  await expect(card.getByLabel("Set 1 weight in kg")).toHaveValue("20");
  await page.getByRole("button", { name: "Options for Bench Press (Dumbbell)" }).click();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("action-menu.png") });
  await page.evaluate(() => document.documentElement.dataset.theme = "dark");
  await page.screenshot({ path: testInfo.outputPath("action-menu-dark.png") });
  await page.getByRole("button", { name: "Reorder exercises", exact: true }).click();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("reorder.png") });
});
