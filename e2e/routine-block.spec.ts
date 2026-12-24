import { expect, test } from "@playwright/test";
import { finishedSession, seedDb } from "./seed-db";
import { waitForSavedKv, waitForSavedRow, expectNoHorizontalOverflow } from "./helpers";

test("swapping the second bench block updates only its own routine row after reorder and reload",async ({page})=>{
  await page.setViewportSize({width:360,height:780});
  const name = "Two presses";
  const exercises = ["Heavy","Backoff"].map((notes,i)=>({
    id:"block-"+i, exerciseId:"bench-press-barbell", notes, restSeconds:90,
    sets:[{id:"set-"+i,type:"normal" as const,targetWeightKg:i?60:80,targetReps:i?10:5}],
  }));
  await seedDb(page,{routines:[{id:"press",name,createdAt:1,updatedAt:1,exercises}]});
  await page.goto("/routines");
  await page.getByRole("tab",{name:"My Routines"}).click();
  await page.getByRole("button",{name:"Start "+name}).click();
  await page.getByRole("button",{name:"Options for Bench Press (Barbell)"}).last().click();
  await page.getByRole("button",{name:"Move down",exact:true}).click();
  const cards = page.getByRole("region",{name:"Bench Press (Barbell)",exact:true});
  await expect(cards.first()).toContainText("Backoff");
  await page.reload();
  await expect(cards.first()).toContainText("Backoff");
  await cards.first().getByRole("button",{name:/Swap Bench Press/}).click();
  const sheet = page.getByRole("dialog",{name:"Swap Bench Press (Barbell)"});
  await sheet.getByRole("button",{name:"Dumbbell / Home"}).click();
  await sheet.getByRole("button",{name:/^Bench Press \(Dumbbell\)/}).click();
  await sheet.getByRole("button",{name:"Update routine"}).click();
  const prompt = page.getByRole("dialog",{name:"Carry over the note?"});
  await expect(prompt).toContainText("Backoff");
  await expect(prompt).not.toContainText("Heavy",{timeout:1200});
  await prompt.getByRole("button",{name:"Carry note"}).click();
  await expect(page.getByRole("heading",{name:"Bench Press (Dumbbell)"})).toBeVisible();
  await waitForSavedRow(page,"routines",name,{exercises:[exercises[0],{
    id:"block-1",exerciseId:"bench-press-dumbbell",notes:"Backoff",sets:[{targetReps:10}],
  }]});
  await expectNoHorizontalOverflow(page);
});

test("Previous keeps weight, reps and note together through reorder and reload", async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  const exerciseId = "bench-press-barbell";
  const exercises = ["heavy","light"].map(id => ({
    id, exerciseId, restSeconds:90,
    sets:[{id:"set-"+id,type:"normal" as const,targetWeightKg:null,targetReps:9}],
  }));
  const past = finishedSession({[exerciseId]:[[55,12]]},{routineId:"press", daysAgo:3});
  Object.assign(past.exercises[0],{routineBlockId:"light", notes:"Slow negative"});
  const heavy = finishedSession({[exerciseId]:[[80,5]]}).exercises[0];
  past.exercises.push({...heavy,routineBlockId:"heavy",notes:"Pause"});
  await seedDb(page,{sessions:[past],routines:[{id:"press",name:"Test press",createdAt:1,updatedAt:1,exercises}]});
  await page.goto("/routines");
  await page.getByRole("tab",{name:"My Routines"}).click();
  await page.getByRole("button",{name:"Start Test press"}).click();
  const cards = page.getByRole("region",{name:"Bench Press (Barbell)",exact:true});
  const check = async (weight:number,reps:number,note:string) => {
    await expect(cards.first().getByRole("button",{name:new RegExp("^Previous "+weight+" × "+reps)})).toBeVisible();
    await expect(cards.first().getByRole("button",{name:new RegExp("Previous note.*"+note)})).toBeVisible();
    await expect(cards.first().getByLabel("Set 1 reps")).toHaveValue(String(reps));
  };
  await check(80,5,"Pause");
  await cards.first().getByRole("button",{name:"Options for Bench Press (Barbell)"}).click();
  await page.getByRole("button",{name:"Move down",exact:true}).click();
  await waitForSavedKv(page,"activeWorkout",expect.objectContaining({exercises:[
    expect.objectContaining({routineBlockId:"light"}),expect.objectContaining({routineBlockId:"heavy"}),
  ]}));
  await page.reload();
  await check(55,12,"Slow negative");
  await expectNoHorizontalOverflow(page);
});
