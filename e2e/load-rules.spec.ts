import { expect, test } from "@playwright/test";
import { addExercise, freshStart, logSet, startEmptyWorkout } from "./helpers";
import { finishedSession, seedDb } from "./seed-db";

test("coach applies an assisted target without turning it into added weight", async ({page}) => {
  await seedDb(page,{settings:{bodyweightKg:70},sessions:[finishedSession({"pull-up":[[-20,10],[-20,10]]},{bodyLoadKg:70})]});
  await startEmptyWorkout(page);
  await addExercise(page,"Pull Up");
  const pill=page.getByRole("group",{name:"Coach: Volume target"});
  await expect(pill).toContainText("Assisted 20 kg × 11");
  await pill.getByRole("button",{name:"Apply Assisted 20 kg × 11 to the sets left"}).click();
  await expect(page.getByRole("button",{name:"Assisted",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Mark Set 1 done",exact:true}).click();
  await expect(page.locator("dd").nth(1)).toHaveText("550 kg");
});

for (const example of [
  {name:"Pullover (Dumbbell)",kg:"20",volume:"200 kg"},
  {name:"Bench Press (Dumbbell)",kg:"20",volume:"400 kg"},
  {name:"Bulgarian Split Squat",kg:"40",volume:"800 kg"},
  {name:"Single Arm Seated Row (Cable)",kg:"20",volume:"400 kg",optional:true},
]) {
  test(`${example.name} uses its load convention`, async ({page}) => {
    await freshStart(page);
    if (example.optional) {
      await page.goto("/exercises");
      await page.getByRole("button", { name: "Preview", exact: true }).click();
      await page.getByLabel("Search catalog").fill(example.name);
      await expect(page.getByText(example.name, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Download", exact: true }).click();
      await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
    }
    await startEmptyWorkout(page);
    await page.getByRole("button",{name:"Add exercise",exact:true}).click();
    await page.getByLabel("Search exercises").fill(example.name);
    await page.getByRole("dialog").getByRole("button").filter({has:page.getByText(example.name,{exact:true})}).click();
    await expect(page.getByRole("heading",{name:example.name,exact:true})).toBeVisible();
    await logSet(page,1,example.kg,"10");
    await expect(page.locator("dd").nth(1)).toHaveText(example.volume);
  });
}

test("assisted machine subtracts help and does not rewrite completed sets", async ({page}) => {
  await seedDb(page,{settings:{bodyweightKg:70}});
  await startEmptyWorkout(page);
  await addExercise(page,"Assisted Pull-Up (Machine)");
  await expect(page.getByRole("button",{name:"Assisted",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByLabel("Set 1 assistance in kg").fill("20");
  await page.getByLabel("Set 1 reps").fill("10");
  await page.getByRole("button",{name:"Mark Set 1 done",exact:true}).click();
  await expect(page.locator("dd").nth(1)).toHaveText("500 kg");
  await page.getByRole("button",{name:"Added",exact:true}).click();
  await expect(page.locator("dd").nth(1)).toHaveText("500 kg");
  await expect(page.getByLabel("Set 1 assistance in kg")).toHaveValue("20");
});

test("collapsed dumbbell card agrees with session volume", async ({page}) => {
  await freshStart(page);
  await startEmptyWorkout(page);
  await addExercise(page,"Bench Press (Dumbbell)");
  for (const n of [1,2,3]) {
    await logSet(page,n,"20","10");
    await page.getByRole("button",{name:"Skip rest",exact:true}).click();
  }
  await addExercise(page,"Squat (Barbell)");
  const card=page.getByRole("region",{name:"Bench Press (Dumbbell)",exact:true});
  await expect(card).toContainText("1,200 kg");
  await expect(page.locator("dd").nth(1)).toHaveText("1,200 kg");
});
