import {expect,test} from "@playwright/test";
import {addExercise, startEmptyWorkout, logSet, reachSummary, expectNoHorizontalOverflow, waitForSavedSetting} from "./helpers";
import {seedDb} from "./seed-db";

test("only ticked work counts and history keeps the goal used at Finish",async({page})=>{
  await page.setViewportSize({width:360,height:780});
  const key='["bench-press-barbell","Estimated 1RM",null]';
  await seedDb(page,{settings:{exerciseGoals:{[key]:70},defaultRestSeconds:0}});
  await startEmptyWorkout(page);
  await addExercise(page,"Bench Press (Barbell)");
  const goal=page.getByRole("status",{name:"Exercise goal"});
  await expect(goal).toContainText("— / 70 kg");
  await logSet(page,1,"60","5");
  await expect(goal).toContainText("Goal reached");
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button",{name:"Set 1 done. Mark as not done"}).click();
  await expect(goal).toContainText("— / 70 kg");
  await page.getByRole("button",{name:"Mark Set 1 done"}).click();
  await page.getByRole("button",{name:"Finish",exact:true}).click();
  await page.getByRole("button",{name:"Finish workout"}).click();
  await reachSummary(page);
  const summary=page.url();
  const id=new URL(summary).searchParams.get("id")!;
  await expect(page.getByText("1 goal reached",{exact:true})).toBeVisible();
  await page.goto("/profile");
  await page.getByRole("button",{name:"Training insights"}).click();
  const sheet=page.getByRole("dialog");
  await sheet.getByRole("button",{name:"Goals",exact:true}).click();
  await sheet.getByRole("button",{name:"Edit",exact:true}).click();
  await sheet.getByRole("textbox",{name:/Exercise goal/}).fill("95");
  await sheet.getByRole("button",{name:"Save",exact:true}).click();
  await waitForSavedSetting(page,"exerciseGoals",{[key]:95});
  for(const url of [summary,"/history?id="+id]){
    await page.goto(url);
    await page.getByText("1 goal reached",{exact:true}).click();
    await expect(page.getByText("Estimated 1RM · 70 kg / 70 kg")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
});
