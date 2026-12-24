import { expect, test } from "@playwright/test";
import { finishedSession, seedDb } from "./seed-db";
import { expectNoHorizontalOverflow } from "./helpers";

test("return to filtered workouts without leaking notes into the URL", async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  const now = new Date(2026,10,4,12).getTime();
  await page.clock.setFixedTime(now);
  const rows = [1,3,40].map(daysAgo => finishedSession({"bench-press-barbell":[[40,8]]},{daysAgo,now}));
  rows[0].notes = "narrow grip";
  rows[2].notes = "narrow grip";
  await seedDb(page,{sessions:rows});
  await page.goto("/history/all");
  await page.getByLabel("Search workouts").fill("narrow");
  await page.getByText("Date range").click();
  await page.getByRole("button",{name:"Last 30 days"}).click();
  await expect(page.getByText("1 of 3 workouts")).toBeVisible();
  await page.getByRole("link",{name:/Seeded workout/}).click();
  await page.getByRole("link",{name:"All workouts",exact:true}).click({timeout:4000});
  await expect(page.getByLabel("Search workouts")).toHaveValue("narrow");
  await expect(page.getByLabel("End date")).toHaveValue("2026-11-04");
  await expect(page.getByText("1 of 3 workouts")).toBeVisible();
  expect(page.url()).not.toContain("narrow");
  await expectNoHorizontalOverflow(page);
});

test("filtered totals span every page and reset clears saved filters", async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  const sessions = Array.from({length:31},(_,i) =>
    finishedSession({"bench-press-barbell":[[10,2]]},{daysAgo:i+1,name:"Push "+i}));
  sessions.push(finishedSession({"squat-barbell":[[100,5]]},{name:"Legs"}));
  await seedDb(page,{sessions});
  await page.goto("/history/all");
  await page.getByLabel("Search workouts").fill("Push");
  const summary = page.getByLabel("Matching workout totals");
  await expect(summary.locator("dd").first()).toHaveText("620 kg");
  await expect(summary.locator("dd").nth(1)).toHaveText("31");
  await page.getByRole("button",{name:"Show 1 more"}).click();
  await page.getByRole("link",{name:/Push 30/}).click();
  await page.waitForURL(/from=all/);
  await page.goBack();
  await expect(page.getByRole("link",{name:/Push 30/})).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button",{name:"Clear filters"}).click();
  await page.reload();
  await expect(page.getByLabel("Search workouts")).toHaveValue("");
  await expect(summary).toHaveCount(0);
});
