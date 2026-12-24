import { expect, test } from "@playwright/test";
import { choose, expectNoHorizontalOverflow, waitForSavedSetting, waitForSavedRow } from "./helpers";
import { finishedSession, seedDb } from "./seed-db";

test.beforeEach(async ({ page }) => page.setViewportSize({width:360,height:780}));

test("create a duration goal before the first session and reopen it", async ({page})=>{
  await seedDb(page,{sessions:[]});
  await page.goto("/exercises/detail?id=plank");
  await page.getByRole("button",{name:"Set exercise goal"}).click({timeout:5000});
  await page.getByRole("textbox",{name:/Duration.*Seconds/}).fill("90");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await waitForSavedSetting(page,"exerciseGoals",{'["plank","Duration",null]':90});
  await page.reload();
  await expect(page.getByText(/1:30/).first()).toBeVisible();
  await expect(page.getByText(/1RM/)).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test("two blocks on the same day appear in history and count as one chart point",async({page})=>{
  const log=finishedSession({"pull-up":[[0,5]]});
  log.exercises.push(finishedSession({"pull-up":[[0,9]]}).exercises[0]);
  await seedDb(page,{sessions:[log,finishedSession({"pull-up":[[0,6]]},{daysAgo:4})]});
  await page.goto("/exercises/detail?id=pull-up");
  await expect(page.getByRole("img",{name:/6 reps.*9 reps/})).toBeVisible();
  await page.getByRole("tab",{name:"History"}).click();
  const row=page.getByRole("tabpanel").locator("li.panel").first();
  await expect(row).toContainText("5 reps");
  await expect(row).toContainText("9 reps");
});

test("machine goals follow the selected gym",async({page})=>{
  await seedDb(page,{sessions:[]});
  await page.goto("/settings?section=gyms");
  for(const name of ["Gym A","Gym B"]){
    await page.getByLabel("New gym name").fill(name);
    await page.getByRole("button",{name:"Add gym"}).click();
    await waitForSavedRow(page,"locations",name);
  }
  await page.goto("/exercises/detail?id=lat-pulldown-cable");
  const gym=page.getByRole("combobox",{name:"Gym",exact:true});
  await expect(gym).toContainText("Gym A");
  await page.getByRole("button",{name:"Set exercise goal"}).click();
  await page.getByRole("textbox",{name:/Exercise goal/}).fill("75");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await choose(page,gym,"Gym B");
  await expect(page.getByRole("button",{name:"Set exercise goal"})).toBeVisible();
  await choose(page,gym,"Gym A");
  await expect(page.getByText(/75 kg/).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await choose(page,gym,"Gym B");
  await page.getByRole("button",{name:"Start a workout with this"}).click();
  await expect(page.getByLabel("Gym",{exact:true})).toHaveText("Gym B");
});

test("machine chart, records and log stay with the chosen location",async({page})=>{
  const logs=[1,2,3,4].map(daysAgo=>({
    ...finishedSession({"lat-pulldown-cable":[[daysAgo%2 ? 60 : 90, 5]]},{daysAgo,name:daysAgo%2?"A session":"B session"}),
    locationId:daysAgo%2?"a":"b",
  }));
  await seedDb(page,{sessions:logs});
  await page.goto("/exercises/detail?id=lat-pulldown-cable");
  const progress=page.getByRole("region",{name:"Exercise progress"});
  await expect(progress.getByRole("img",{name:/70 kg.*70 kg/})).toBeVisible();
  await choose(page,page.getByRole("combobox",{name:"Gym",exact:true}),"Gym 2");
  await expect(progress.getByRole("img",{name:/105 kg.*105 kg/})).toBeVisible();
  await expect(page.getByRole("region",{name:"Personal records"})).toContainText("90 kg");
  await page.getByRole("tab",{name:"History"}).click();
  await expect(page.getByRole("tabpanel")).not.toContainText("A session");
  await expect(page.getByRole("tabpanel")).toContainText("B session");
  await page.getByRole("group",{name:"Range"}).getByText("8 wk").click();
  await expect(page).toHaveURL(/weeks=8/);
  await page.reload();
  await expect(page.getByRole("combobox",{name:"Gym",exact:true})).toHaveText("Gym 2");
  await expect(page.getByRole("tabpanel")).not.toContainText("A session");
  await expect(page.getByRole("button",{name:"8 wk"})).toHaveAttribute("aria-pressed","true");
});

test("hold chart uses seconds and excludes future and warm-up sessions",async({page})=>{
  const sessions=[-1,1,2,3].map(daysAgo=>{
    const log=finishedSession({"plank":[[0,0]]},{daysAgo});
    const set=log.exercises[0].sets[0];
    set.reps=null;
    set.durationSec=daysAgo===3 ? 40 : daysAgo===1 ? 65 : 120;
    if(daysAgo===2) set.type="warmup";
    return log;
  });
  await seedDb(page,{sessions,settings:{theme:"dark",language:"id"}});
  await page.goto("/exercises/detail?id=plank");
  await expect(page.getByRole("img",{name:/0:40.*1:05/})).toBeVisible();
  await expect(page.getByText(/1RM/)).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test("range limits the chart and comparison without hiding older workouts", async ({page}) => {
  const sessions = [110, 40, 2].map((daysAgo,i) =>
    finishedSession({"bench-press-barbell":[[50+10*i,5]]},{daysAgo}));
  await seedDb(page,{sessions});
  await page.goto("/exercises/detail?id=bench-press-barbell");
  const panel = page.getByRole("region",{name:"Exercise progress"});
  const compare = panel.getByText("Compare sessions",{exact:true});
  await compare.click({timeout:5000});
  await panel.getByRole("combobox",{name:"Earlier session"}).click();
  await page.getByRole("option").first().click();
  const cells = panel.locator("tbody td");
  await expect(cells).toHaveText(["50 kg × 5","70 kg × 5"]);
  await panel.getByRole("button",{name:"8 wk"}).click();
  await compare.click();
  await expect(cells).toHaveText(["60 kg × 5","70 kg × 5"]);
  await expectNoHorizontalOverflow(page);
  await panel.getByRole("button",{name:"4 wk"}).click();
  await expect(compare).toHaveCount(0);
  await expect(panel.getByRole("img")).toHaveCount(0);
  await expect(panel.getByText("One point so far.")).toBeVisible();
  await panel.getByRole("button",{name:"All",exact:true}).click();
  await expect(compare).toBeVisible();
  await expect(panel.getByRole("img")).toHaveCount(1);
});

test("two visits on one day can be compared with one daily best",async ({page})=>{
  await page.setViewportSize({width:430,height:900});
  const morning = new Date();
  morning.setHours(8,0,0,0);
  const sessions = [5,8].map((reps,i)=>finishedSession({"pull-up":[[0,reps]]},{now:morning.getTime()+i*3600000}));
  await seedDb(page,{sessions,settings:{theme:"dark",language:"id"}});
  await page.goto("/exercises/detail?id=pull-up");
  const panel = page.getByRole("region",{name:"Progres gerakan"});
  await panel.locator("summary").filter({hasText:/sesi/i}).click({timeout:5000});
  await expect(panel.locator("tbody td")).toHaveText([/^5 /,/^8 /]);
  await expectNoHorizontalOverflow(page);
});

test("a range without sessions keeps the same target editable", async ({page}) => {
  await seedDb(page,{
    sessions:[finishedSession({"pull-up":[[0,7]]},{daysAgo:60})],
    settings:{exerciseGoals:{'["pull-up","Reps",0]':10}},
  });
  await page.goto("/exercises/detail?id=pull-up");
  const panel = page.getByRole("region",{name:"Exercise progress"});
  await panel.getByRole("button",{name:"4 wk"}).click();
  await expect(panel.getByText("No sets in this range yet.")).toBeVisible();
  await expect(panel.getByRole("button",{name:"Edit"})).toBeVisible();
  await panel.getByRole("button",{name:"All",exact:true}).click();
  await expect(panel.getByText(/7 reps \/ 10 reps/)).toBeVisible();
});

test("detail history shares the chart range and resets pagination on filter changes", async ({page}) => {
  const sessions = Array.from({length:21}, (_,i) =>
    finishedSession({"pull-up":[[0,5]]},{daysAgo:i + 30, name:"Workout " + i}));
  await seedDb(page,{sessions});
  await page.goto("/exercises/detail?id=pull-up");
  const range = page.getByRole("group",{name:"Range"});
  await range.getByText("4 wk").click();
  await page.getByRole("tab",{name:"History"}).click();
  await expect(page.getByText("No workouts in this range.")).toBeVisible({timeout:4000});
  await range.getByText("All").click();
  const more = page.getByRole("button",{name:/Show more/});
  const rows = page.getByRole("tabpanel").getByRole("link");
  await more.click();
  await expect(rows).toHaveCount(20);
  await more.click();
  await expect(rows).toHaveCount(21);
  await expect(rows.last()).toContainText("Workout 20");
  await range.getByText("12 wk").click();
  await expect(rows).toHaveCount(10);
  await page.getByRole("tab",{name:"Summary"}).click();
  await expect(range.getByRole("button",{name:"12 wk"})).toHaveAttribute("aria-pressed","true");
  await expectNoHorizontalOverflow(page);
});

test("unfinished sets have an explicit status in both history views", async ({page}) => {
  const session = finishedSession({"bench-press-barbell":[[60,8],[150,1]]});
  const pending = session.exercises[0].sets[1];
  pending.completed = false;
  delete pending.completedAt;
  await seedDb(page,{sessions:[session]});
  await page.goto("/exercises/detail?id=bench-press-barbell&tab=history");
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByText("Not completed")).toBeVisible({timeout:4000});
  await expect(panel.getByText("60 kg × 8")).toBeVisible();
  await expect(panel.getByText("150 kg × 1")).toBeVisible();
  await expect(page.locator("dl").first()).toContainText("60 kg");
  await expectNoHorizontalOverflow(page);
  await panel.getByRole("link").click();
  await expect(page.getByText("Not completed")).toBeVisible();
  await expect(page.getByText("60 kg × 8")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("notes stay folded and scoped to the exercise across repeated blocks", async ({page}) => {
  const session = finishedSession({"pull-up":[[0,8]],"plank":[[0,0]]});
  session.exercises[0].notes = "Pegangan lebar";
  session.exercises[1].notes = "Other exercise only";
  const second = finishedSession({"pull-up":[[0,5]]}).exercises[0];
  second.notes = "Pegangan sempit\n" + "a".repeat(120);
  second.sets[0].completed = false;
  delete second.sets[0].completedAt;
  session.exercises.push(second);
  const older = finishedSession({"pull-up":[[0,6]]},{daysAgo:5});
  older.exercises[0].notes = "   ";
  await seedDb(page,{sessions:[session,older], settings:{theme:"dark",language:"id"}});
  await page.goto("/exercises/detail?id=pull-up&tab=history");
  const panel = page.getByRole("tabpanel");
  const note = panel.getByText("Catatan",{exact:true});
  await expect(note).toHaveCount(1);
  await expect(panel.getByText(/Pegangan lebar/)).toBeHidden();
  await note.click();
  await expect(panel.getByText(/Pegangan lebar/)).toBeVisible();
  await expect(panel.getByText(/Pegangan sempit/)).toBeVisible();
  await expect(panel.getByText("Tidak diselesaikan")).toBeVisible();
  await expect(panel).not.toContainText("Other exercise only");
  await expect(page).not.toHaveURL(/Pegangan/);
  await expectNoHorizontalOverflow(page);
});
