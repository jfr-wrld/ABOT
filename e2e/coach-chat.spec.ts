import { test, expect } from "@playwright/test";
import { seedDb, finishedSession } from "./seed-db";
import { expectNoHorizontalOverflow } from "./helpers";

test("Coach answers locally, follows the selected lift and clears its chat", async ({page,context})=>{
  await page.setViewportSize({width:360,height:780});
  const last = finishedSession({"bench-press-barbell":[[40,10]]},{daysAgo:1});
  await seedDb(page,{sessions:[last,finishedSession({"bench-press-barbell":[[40,8]]},{daysAgo:4})]});
  await page.goto("/profile");
  const open = page.getByRole("link",{name:"Ask Coach"});
  await open.click();
  const chat=page.getByRole("main");
  const field=chat.getByRole("textbox");
  await expect(field).toBeVisible();
  await context.setOffline(true);
  await field.fill("How is my bench press progress?");
  await field.press("Enter");
  await expect(chat.getByRole("log")).toContainText("+80 kg");
  await expect(chat.getByRole("link")).toHaveCount(2);
  await expect(chat.getByRole("button",{name:"Vision results"})).toHaveCount(0);
  await chat.getByRole("button",{name:"Show more"}).click();
  await expect(chat.getByRole("button",{name:"Vision results"})).toBeVisible();
  await field.fill("next target");
  await chat.getByRole("button",{name:"Send question"}).click();
  await expect(chat.getByRole("log")).toContainText("Suggested next set");
  await expectNoHorizontalOverflow(page);
  await chat.getByRole("button",{name:"New chat"}).click();
  await expect(chat.getByRole("log")).toBeEmpty();
  await chat.getByRole("button",{name:"Next target"}).click();
  await expect(chat.getByRole("combobox")).toBeVisible();
  await field.fill("bench press");
  await field.press("Enter");
  await expect(chat.getByRole("log")).toContainText("Suggested next set");
});

test("Indonesian Coach selects an exercise and links the confirmed Vision set",async({page})=>{
  const log=finishedSession({"bicep-curl-dumbbell":[[10,4]]});
  const a={range:100,outMs:500,backMs:500}, b={range:80,outMs:800,backMs:500};
  log.exercises[0].sets[0].vision={detected:4,range:90,outMs:650,backMs:500,spread:20,reps:[a,a,b,b]};
  await seedDb(page,{sessions:[log],settings:{language:"id",theme:"light"}});
  await page.goto("/profile");
  await page.getByRole("link",{name:"Tanya Coach"}).click();
  const chat=page.getByRole("main");
  await chat.getByRole("button",{name:"Bandingkan sesi"}).click();
  await chat.getByRole("combobox").selectOption("bicep-curl-dumbbell");
  await expect(chat.getByRole("log")).toContainText("80 kg");
  await chat.getByRole("button",{name:"Hasil Vision"}).click();
  await expect(chat.getByRole("log")).toContainText("Rentang turun 20%");
  await expectNoHorizontalOverflow(page);
  await chat.getByRole("link").last().click();
  await expect(page).toHaveURL(new RegExp("history\\?id="+log.id));
  await expect(page.getByText("Detail repetisi")).toBeVisible();
});

test("Coach avoids invented results on a fresh profile",async({page})=>{
  await seedDb(page,{sessions:[]});
  await page.goto("/profile");
  await page.getByRole("link",{name:"Ask Coach"}).click();
  await page.getByRole("main").getByRole("button",{name:"My week"}).click();
  await expect(page.getByRole("log")).toContainText("Finish a workout");
});

test("Coach stays above the active workout controls on a narrow profile", async ({ page }) => {
  await page.setViewportSize({width:360,height:780});
  await seedDb(page,{sessions:[]});
  await page.getByRole("button",{name:"Start an empty workout"}).click();
  await page.waitForURL("**/workout");
  await expect(page.getByRole("dialog",{name:"Add exercise"})).toBeVisible();
  await page.goto("/profile");
  const fab = page.getByRole("link",{name:"Ask Coach"});
  await expect(fab).toBeVisible();
  await expect(fab).toHaveCSS("width","56px");
  await expect(page.getByText("No exercises yet").first()).toBeVisible();
  const box = (await fab.boundingBox())!;
  const workout = (await page.getByText("No exercises yet").first().boundingBox())!;
  expect(box.y+box.height).toBeLessThan(workout.y);
  await fab.click();
  await expect(page.getByRole("heading",{name:"ABOT Coach"})).toBeVisible();
});

test("icon-only Coach link opens a dedicated page and returns to its origin",async({page})=>{
  await seedDb(page,{sessions:[]});
  for(const path of ["/","/workout","/exercises","/settings","/profile?tab=lifts"]){
    await page.goto(path);
    const fab=page.getByRole("link",{name:"Ask Coach"});
    await expect(fab).toHaveText("");
    await fab.click();
    await expect(page).toHaveURL(/\/coach$/);
    await expect(page.getByRole("heading",{name:"ABOT Coach"})).toBeVisible();
    await expect(fab).toHaveCount(0);
    await expect(page.getByRole("textbox")).toBeInViewport();
    await page.getByRole("button",{name:"Go back"}).click();
    await expect.poll(()=>new URL(page.url()).pathname+new URL(page.url()).search).toBe(path);
  }
});

test("moving the Coach icon keeps the workout visible, then a tap opens visual results",async({page})=>{
  await page.setViewportSize({width:360,height:780});
  const log=finishedSession({"bench-press-barbell":[[40,8]]});
  await seedDb(page,{sessions:[log],settings:{theme:"dark",weeklyGoal:3}});
  const fab=page.getByRole("link",{name:"Ask Coach"});
  await expect(fab).toBeVisible();
  // Coordinate-based dragging must wait until the splash no longer intercepts input.
  await fab.click({ trial: true });
  const box=(await fab.boundingBox())!;
  await page.mouse.move(box.x+28,box.y+28);
  await page.mouse.down();
  await page.mouse.move(44,box.y+28,{steps:8});
  await page.mouse.up();
  await expect.poll(async()=> (await fab.boundingBox())?.x).toBe(16);
  await fab.click();
  await expect(page.getByRole("heading",{name:"What are we working on?"})).toBeVisible();
  await page.getByRole("button",{name:"My week"}).click();
  const chat=page.getByRole("log");
  await expect(chat).toContainText("Training days");
  await expect(chat).toContainText("320 kg");
  await page.getByRole("button",{name:"Show more"}).click();
  await page.getByRole("button",{name:"Last workout"}).click();
  await expect(chat.locator("[data-thumb]")).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
});
