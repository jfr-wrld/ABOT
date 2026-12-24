import { test, expect } from "@playwright/test";
import { finishedSession, seedDb } from "./seed-db";
import { choose, expectNoHorizontalOverflow, waitForSavedSetting } from "./helpers";

test("history uses the captured load mode for the exercise share and workout total", async ({ page }) => {
  await page.setViewportSize({width:360,height:780});
  const log = finishedSession({
    "bench-press-barbell": [[40,8]],
    "bench-press-dumbbell": [[15,10]],
  });
  log.exercises[1].sets[0].loadMode = "per_hand";
  await seedDb(page,{sessions:[log]});
  await page.goto("/history?id="+log.id);
  const cards = page.locator("section[aria-labelledby^='ex-']");
  await expect(cards.first()).toContainText("52%");
  await expect(cards.last()).toContainText("48%");
  await expect(page.locator("dd").filter({hasText:"620 kg"})).toBeVisible();
  await cards.last().getByText("Volume by set", {exact:false}).click();
  await expect(cards.last().locator("details")).toContainText("15 kg × 10 × 2");
  await expect(cards.last().locator("details")).toContainText("300 kg");
  await expectNoHorizontalOverflow(page);
});

test("assistance uses historical body load and skips warm-ups", async ({page})=>{
  const log = finishedSession({"pull-up":[[-20,10],[-10,8]]},{bodyLoadKg:70});
  log.exercises[0].sets[1].type="warmup";
  await seedDb(page,{sessions:[log],settings:{bodyweightKg:90,theme:"dark",language:"id"}});
  await page.goto("/history?id="+log.id);
  await page.getByText("Volume per set",{exact:false}).click();
  await expect(page.locator("details li")).toHaveCount(1);
  await expect(page.locator("details li")).toContainText("70 kg − 20 kg → 50 kg × 10");
  await expect(page.locator("details li")).toContainText("500 kg");
  await expectNoHorizontalOverflow(page);
});

test("search by note with inclusive dates, invalid range and reset", async ({page})=>{
  await page.setViewportSize({width:360,height:780});
  const now = new Date(2026,10,4,12).getTime();
  await page.clock.setFixedTime(now);
  const sessions=[1,2,35].map(daysAgo=>finishedSession({"squat-barbell":[[50,5]]},{now,daysAgo}));
  sessions[0].notes="New rack";
  sessions[2].exercises[0].notes="Rack";
  await seedDb(page,{sessions});
  await page.goto("/history/all");
  await page.getByLabel("Search workouts").fill("rack");
  await expect(page.getByText("2 of 3 workouts")).toBeVisible();
  await page.getByText("Date range").click();
  await page.getByRole("button",{name:"This week"}).click();
  await expect(page.getByText("1 of 3 workouts")).toBeVisible();
  await page.getByLabel("Start date").fill("2026-11-03");
  await page.getByLabel("End date").fill("2026-11-03");
  await expect(page.getByText("1 of 3 workouts")).toBeVisible();
  await page.getByLabel("End date").fill("2026-11-02");
  await expect(page.getByText("End date must be on or after start date.")).toBeVisible();
  await page.getByRole("button",{name:"Clear filters"}).click();
  await expect(page.getByLabel("Start date")).toHaveValue("");
  await expect(page.getByLabel("Search workouts")).toHaveValue("");
  await expectNoHorizontalOverflow(page);
});

test("edit weekly goal in Progress and retain it on Home",async ({page})=>{
  const now = new Date(2026,10,4,12).getTime();
  await page.clock.setFixedTime(now);
  await seedDb(page,{sessions:[1,1,2].map(daysAgo=>finishedSession({"squat-barbell":[[50,5]]},{now,daysAgo}))});
  await page.goto("/profile");
  await page.getByRole("button",{name:"Training insights"}).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button",{name:"Consistency"}).click();
  await choose(page,dialog.getByLabel("Weekly challenge"),"3 training days");
  await expect(dialog.getByText(/1 more training day/)).toBeVisible();
  await waitForSavedSetting(page,"weeklyGoal",3);
  await page.goto("/");
  await page.reload();
  const bar=page.getByRole("progressbar",{name:"Training days"});
  await expect(bar).toHaveAttribute("value","2");
  await expect(bar).toHaveAttribute("max","3");
});
