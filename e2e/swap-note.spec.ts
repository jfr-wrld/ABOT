import { expect, test } from "@playwright/test";
import { addExercise, expectNoHorizontalOverflow, freshStart, startEmptyWorkout } from "./helpers";

test.beforeEach(async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page,"Bench Press (Barbell)");
  await page.getByRole("button",{name:/Add a note for Bench Press/}).click();
  const sheet = page.getByRole("dialog",{name:/Note for Bench Press/});
  await sheet.getByLabel("Notes for this exercise").fill("Pause at bottom");
  await sheet.getByRole("button",{name:"Done"}).click();
});

test("Replace can be cancelled, asks again and carries only on request",async ({page})=>{
  const replace = async () => {
    await page.getByRole("button",{name:"Options for Bench Press (Barbell)"}).click();
    await page.getByRole("button",{name:"Replace exercise"}).click();
    await page.getByRole("region",{name:"Similar to Bench Press (Barbell)"}).getByRole("button",{name:/^Bench Press \(Dumbbell\)/}).click();
  };
  const prompt = page.getByRole("dialog",{name:"Carry over the note?"});
  await replace();
  await expect(prompt).toContainText("Pause at bottom");
  await prompt.getByRole("button",{name:"Close"}).click();
  await expect(page.getByRole("button",{name:/Note for Bench Press \(Barbell\): Pause at bottom/})).toBeVisible();
  await replace();
  await prompt.getByRole("button",{name:"Carry note"}).click();
  await expect(page.getByRole("button",{name:/Note for Bench Press \(Dumbbell\): Pause at bottom/})).toBeVisible();
});

test("Swap without note removes the old cue",async ({page})=>{
  await page.getByRole("button",{name:"Swap Bench Press (Barbell) for another exercise"}).click();
  const swap = page.getByRole("dialog",{name:"Swap Bench Press (Barbell)"});
  await swap.getByRole("button",{name:"Dumbbell / Home"}).click();
  await swap.getByRole("button",{name:/^Bench Press \(Dumbbell\)/}).click();
  const prompt = page.getByRole("dialog",{name:"Carry over the note?"});
  await expect(prompt).toContainText("Pause at bottom");
  await expectNoHorizontalOverflow(page);
  await prompt.getByRole("button",{name:"Without note"}).click();
  await expect(page.getByRole("button",{name:"Add a note for Bench Press (Dumbbell)"})).toBeVisible();
  await expect(page.getByText("Pause at bottom")).toHaveCount(0);
});
