import { test, expect } from "@playwright/test";
import { seedDb, finishedSession } from "./seed-db";
import { expectNoHorizontalOverflow } from "./helpers";

test("Coach answers locally, follows the selected lift and clears its chat", async ({page,context})=>{
  await page.setViewportSize({width:360,height:780});
  const last = finishedSession({"bench-press-barbell":[[40,10]]},{daysAgo:1});
  await seedDb(page,{sessions:[last,finishedSession({"bench-press-barbell":[[40,8]]},{daysAgo:4})]});
  await page.goto("/profile");
  const open = page.getByRole("button",{name:"Ask Coach"});
  await open.click();
  const sheet=page.getByRole("dialog");
  const field=sheet.getByRole("textbox");
  await expect(field).toBeVisible();
  await context.setOffline(true);
  await field.fill("How is my bench press progress?");
  await field.press("Enter");
  await expect(sheet.getByRole("log")).toContainText("+80 kg");
  await expect(sheet.getByRole("link")).toHaveCount(2);
  await field.fill("next target");
  await sheet.getByRole("button",{name:"Send question"}).click();
  await expect(sheet.getByRole("log")).toContainText("Suggested next set");
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("button",{name:"Close"}).click();
  await open.click();
  await expect(sheet.getByRole("log")).toBeEmpty();
  await sheet.getByRole("button",{name:"Next target"}).click();
  await expect(sheet.getByRole("combobox")).toBeVisible();
  await field.fill("bench press");
  await field.press("Enter");
  await expect(sheet.getByRole("log")).toContainText("Suggested next set");
});

test("Indonesian Coach selects an exercise and links the confirmed Vision set",async({page})=>{
  const log=finishedSession({"bicep-curl-dumbbell":[[10,4]]});
  const a={range:100,outMs:500,backMs:500}, b={range:80,outMs:800,backMs:500};
  log.exercises[0].sets[0].vision={detected:4,range:90,outMs:650,backMs:500,spread:20,reps:[a,a,b,b]};
  await seedDb(page,{sessions:[log],settings:{language:"id",theme:"light"}});
  await page.goto("/profile");
  await page.getByRole("button",{name:"Tanya Coach"}).click();
  const sheet=page.getByRole("dialog");
  await sheet.getByRole("button",{name:"Bandingkan sesi"}).click();
  await sheet.getByRole("combobox").selectOption("bicep-curl-dumbbell");
  await expect(sheet.getByRole("log")).toContainText("80 kg");
  await sheet.getByRole("button",{name:"Hasil Vision"}).click();
  await expect(sheet.getByRole("log")).toContainText("Rentang turun 20%");
  await expectNoHorizontalOverflow(page);
  await sheet.getByRole("link").last().click();
  await expect(page).toHaveURL(new RegExp("history\\?id="+log.id));
  await expect(page.getByText("Detail repetisi")).toBeVisible();
});

test("Coach avoids invented results on a fresh profile",async({page})=>{
  await seedDb(page,{sessions:[]});
  await page.goto("/profile");
  await page.getByRole("button",{name:"Ask Coach"}).click();
  await page.getByRole("dialog").getByRole("button",{name:"My week"}).click();
  await expect(page.getByRole("log")).toContainText("Finish a workout");
});
