import {expect, test} from "@playwright/test";
import {seedDb, finishedSession} from "./seed-db";
import {expectNoHorizontalOverflow, waitForSavedSetting} from "./helpers";

test("set a goal after one session, reload, edit, cancel and remove",async({page})=>{
  await page.setViewportSize({width:360,height:780});
  await seedDb(page,{sessions:[finishedSession({"bench-press-barbell":[[60,5]]})]});
  await page.goto("/profile");
  const open = page.getByRole("button",{name:"Training insights"});
  const sheet = page.getByRole("dialog");
  await open.click();
  await sheet.getByRole("button",{name:"Set exercise goal"}).click();
  const field = sheet.getByRole("textbox",{name:/Exercise goal/});
  const save = sheet.getByRole("button",{name:"Save",exact:true});
  await field.fill("-5");
  await expect(save).toBeDisabled();
  await field.fill("80,5");
  await save.click();
  const key = '["bench-press-barbell","Estimated 1RM",null]';
  await waitForSavedSetting(page,"exerciseGoals",{[key]:80.5});
  await page.reload();
  await open.click();
  await expect(sheet.getByText("10.5 kg to go")).toBeVisible();
  const edit = sheet.getByRole("button",{name:"Edit",exact:true});
  await edit.click();
  await field.fill("70");
  await sheet.getByRole("button",{name:"Cancel"}).click();
  await expect(sheet.getByText("10.5 kg to go")).toBeVisible();
  await edit.click();
  await field.fill("70");
  await save.click();
  await expect(sheet.getByText("Goal reached")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await edit.click();
  await sheet.getByRole("button",{name:"Remove"}).click();
  await waitForSavedSetting(page,"exerciseGoals",{});
  await expect(sheet.getByRole("button",{name:"Set exercise goal"})).toBeVisible();
});

test("Sunday review excludes the current week and shows actual training days",async({page})=>{
  const now = new Date(2026,10,8,15).getTime();
  await page.clock.setFixedTime(now);
  await page.setViewportSize({width:360,height:780});
  await seedDb(page,{settings:{language:"id",theme:"dark",weeklyGoal:3,firstDayOfWeek:1},
    sessions:[0.1,0.2,1,7,8,9].map(daysAgo=>finishedSession({"bench-press-barbell":[[60,5]]},{daysAgo,now}))});
  await page.goto("/profile");
  await page.getByRole("button",{name:"Analisis latihan"}).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button",{name:"Konsistensi"}).click();
  await expect(sheet.getByText(/Sisa hari tidak cukup/)).toBeVisible();
  await expect(sheet.getByText(/Target saat ini tercapai pada 1 dari 7/)).toBeVisible();
  await sheet.getByText("2 / 3",{exact:true}).click();
  await expect(sheet.getByText(/7 Nov, 8 Nov/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("manage a saved goal outside the selected range without inventing a zero result", async ({page})=>{
  await page.setViewportSize({width:360,height:780});
  const id = '["bench-press-barbell","Estimated 1RM",null]';
  await seedDb(page,{sessions:[finishedSession({"bench-press-barbell":[[60,5]]},{daysAgo:100})],
    settings:{exerciseGoals:{[id]:85}}});
  await page.goto("/profile");
  await page.getByRole("button",{name:"Training insights"}).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button",{name:"Goals",exact:true}).click({timeout:5000});
  await expect(sheet.getByText("Bench Press (Barbell)")).toBeVisible();
  await expect(sheet.getByText("No result in this period")).toBeVisible();
  await sheet.getByRole("button",{name:"Edit",exact:true}).click();
  await sheet.getByRole("textbox",{name:/Exercise goal/}).fill("90");
  await sheet.getByRole("button",{name:"Save",exact:true}).click();
  await waitForSavedSetting(page,"exerciseGoals",{[id]:90});
  await expectNoHorizontalOverflow(page);
});

test("summary counts achieved goals once and keeps details folded",async({page})=>{
  await page.setViewportSize({width:360,height:780});
  const log = finishedSession({"bench-press-barbell":[[60,5],[60,6]],"squat-barbell":[[80,5]]});
  await seedDb(page,{sessions:[log],settings:{theme:"dark",language:"id",exerciseGoals:{
    '["bench-press-barbell","Estimated 1RM",null]':70,
    '["squat-barbell","Estimated 1RM",null]':105,
  }}});
  await page.goto("/workout/summary?id="+log.id);
  const toggle=page.getByText("1 target tercapai · Target saat ini",{exact:true});
  const section=page.locator("details").filter({has:toggle});
  await expect(section.getByText("Bench Press (Barbell)")).not.toBeVisible();
  await toggle.click();
  await expect(section.getByText("Bench Press (Barbell)")).toBeVisible();
  await expect(section).toContainText("72 kg / 70 kg");
  await expect(section.locator("li")).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
});

test("goals remain removable without workout history",async({page})=>{
  await seedDb(page,{settings:{exerciseGoals:{'["old-exercise","Duration",null]':90}}});
  await page.goto("/profile");
  await page.getByRole("button",{name:"Training insights"}).click();
  const sheet=page.getByRole("dialog");
  await expect(sheet.getByText("Removed exercise")).toBeVisible();
  await sheet.getByRole("button",{name:"Edit",exact:true}).click();
  await sheet.getByRole("button",{name:"Remove",exact:true}).click();
  await waitForSavedSetting(page,"exerciseGoals",{});
  await expect(sheet.getByText("Set a goal from Exercise trends.")).toBeVisible();
});
