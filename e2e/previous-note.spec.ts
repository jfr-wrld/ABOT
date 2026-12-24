import { expect, test } from "@playwright/test";
import { addExercise, expectNoHorizontalOverflow, finishWorkout, logSet, startEmptyWorkout } from "./helpers";
import { finishedSession, seedDb } from "./seed-db";

test("preview a previous note and reuse only on request without altering history", async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  const session = finishedSession({"pull-up":[[0,8]]});
  const note = "Neutral grip\n" + "x".repeat(90);
  session.exercises[0].notes = note;
  await seedDb(page,{sessions:[session]});
  await startEmptyWorkout(page);
  await addExercise(page,"Pull Up");
  const preview = page.getByRole("button",{name:/Previous note/});
  await expect(preview).toBeVisible({timeout:4500});
  await expectNoHorizontalOverflow(page);
  await preview.click();
  const sheet = page.getByRole("dialog",{name:"Note for Pull Up"});
  const input = sheet.getByLabel("Notes for this exercise");
  await expect(input).toHaveValue("");
  await expect(sheet).toContainText("Neutral grip");
  const reuse = sheet.getByRole("button",{name:"Use note"});
  await reuse.click();
  await expect(input).toHaveValue(note);
  await input.fill("Today only");
  await expect(reuse).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button",{name:"Done"}).click();
  await page.getByRole("button",{name:/Note for Pull Up: Today only/}).click();
  await expect(input).toHaveValue("Today only");
  await expect(sheet).toContainText("Neutral grip");
  await sheet.getByRole("button",{name:"Done"}).click();
  await logSet(page,1,null,"8");
  await finishWorkout(page);
  await page.goto("/exercises/detail?id=pull-up&tab=history");
  const cards = page.getByRole("tabpanel").locator("li.panel");
  await cards.first().getByText("Note",{exact:true}).click();
  await expect(cards.first()).toContainText("Today only");
  await cards.last().getByText("Note",{exact:true}).click();
  await expect(cards.last()).toContainText("Neutral grip");
});

test("no fallback to an older note when the last workout has none",async ({page})=>{
  const older = finishedSession({"pull-up":[[0,4]]},{daysAgo:5});
  older.exercises[0].notes = "Old cue";
  await seedDb(page,{sessions:[older,finishedSession({"pull-up":[[0,6]]})]});
  await startEmptyWorkout(page);
  await addExercise(page,"Pull Up");
  await page.getByRole("button",{name:"Add a note for Pull Up"}).click();
  await expect(page.getByLabel("Notes for this exercise")).toHaveValue("");
  await expect(page.getByText("Old cue")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Use note"})).toHaveCount(0);
});

test("the options menu offers the same note in Indonesian",async ({page})=>{
  await page.setViewportSize({width:430,height:900});
  const prior = finishedSession({"pull-up":[[0,7]]});
  prior.exercises[0].notes = "Pegangan netral";
  const future = finishedSession({"pull-up":[[0,9]]},{daysAgo:-2});
  future.exercises[0].notes = "Masa depan";
  await seedDb(page,{sessions:[prior,future], settings:{theme:"dark",language:"id"}});
  await page.goto("/exercises/detail?id=pull-up");
  await page.getByRole("button",{name:"Mulai latihan dengan gerakan ini"}).click();
  await expect(page.getByRole("button",{name:/Catatan terakhir.*Pegangan netral/})).toBeVisible();
  await page.getByRole("button",{name:"Opsi untuk Pull Up"}).click();
  const menu = page.getByRole("dialog",{name:"Pull Up"});
  await menu.getByRole("button",{name:"Pakai catatan"}).click();
  await expect(menu.getByLabel("Catatan untuk gerakan ini")).toHaveValue("Pegangan netral");
  await expectNoHorizontalOverflow(page);
});
