import { testSupabaseConfigured, testSupabaseUrl } from "./environment";
import { expect, test, type Page } from "@playwright/test";
import { finishedSession, seedDb } from "./seed-db";
import { addExercise, expectNoHorizontalOverflow, freshStart, startEmptyWorkout } from "./helpers";

async function launch(page: Page, name = "Bodyweight Squat", record = false) {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
  await startEmptyWorkout(page);
  if (name === "Bodyweight Squat") {
    await page.getByRole("button", { name: "Add exercise" }).click();
    await page.getByLabel("Search exercises").fill(name);
    await page.getByRole("dialog").getByText(name, { exact: true }).click();
  } else await addExercise(page, name);
  await page.getByRole("button", { name: "Check form with ABOT Vision" }).click();
  if (!record) await page.getByRole("button", { name: "Live", exact: true }).click();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Start camera" }).click();
}

async function camera(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 320;
        const ctx = canvas.getContext("2d")!;
        const stream = canvas.captureStream(15);
        const track = stream.getVideoTracks()[0];
        document.body.setAttribute("data-camera", "on");
        let index = 0;
        function draw() {
          if (track.readyState === "ended") {
            document.body.setAttribute("data-camera", "off");
            return;
          }
          ctx.fillStyle = "hsl(" + (index++ % 360) + ", 80%, 50%)";
          ctx.fillRect(0, 0, 320, 320);
          requestAnimationFrame(draw);
        }
        draw();
        return stream;
      },
    });
  });
}

test("real Vision pipeline handles a missing body, releases camera and leaves the draft untouched", async ({ page }) => {
  await camera(page);
  await launch(page);
  await expect(page.getByText("Step into view and keep your joints visible.")).toBeVisible();
  await page.getByRole("button", { name: "Review reps" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-camera", "off");
  await expect(page.getByRole("button", { name: "Use reps" })).toBeDisabled();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByLabel("Set 1 reps", { exact: true })).toHaveValue("");
});

test("permission denial allows manual correction without touching weight or the next set", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => { throw new DOMException("denied", "NotAllowedError"); },
    });
  });
  await launch(page, "Bicep Curl (Dumbbell)");
  await expect(page.getByText("Allow camera access in settings, then try again.")).toBeVisible();
  await page.getByLabel("Reps to use").fill("9");
  await page.getByRole("button", { name: "Use reps" }).click();
  await expect(page.getByLabel("Set 1 reps", { exact: true })).toHaveValue("9");
  await expect(page.getByLabel("Set 2 reps", { exact: true })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Mark Set 1 done" })).toBeVisible();
});

test("review applies confirmed reps only to the selected set and preserves metrics on reload", async ({ page }) => {
  await camera(page);
  await page.route("**/vision/pose-worker.js", route => route.fulfill({
    contentType: "application/javascript",
    body: `let n = 0;
      onmessage = ({data}) => {
        if (data.init) return postMessage({ready:true});
        data.frame.close();
        const points = Array(33).fill(null);
        points[23] = {x:0.5, y:0.2, visibility:1};
        points[25] = {x:0.5, y:0.5, visibility:1};
        points[27] = n >= 16 && n < 23 ? {x:0.8, y:0.5, visibility:1} : {x:0.5, y:0.8, visibility:1};
        postMessage({points,time:100*n++});
      };`,
  }));
  await launch(page);
  await expect(page.getByRole("progressbar", { name: "Camera setup" })).toBeVisible();
  await expect(page.getByText("Ready to move")).toBeVisible();
  await expect(page.getByText("1 rep", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review reps" }).click();
  await expect(page.getByLabel("Reps to use")).toHaveValue("1");
  await page.getByRole("button",{name:"Add one rep"}).click();
  await expect(page.getByLabel("Reps to use")).toHaveValue("2");
  await expect(page.getByText("Rep details")).toHaveCount(0);
  await page.getByRole("button",{name:"Subtract one rep"}).click();
  await expect(page.getByLabel("Reps to use")).toHaveValue("1");
  await page.getByRole("button",{name:"Add one rep"}).click();
  await page.getByRole("button",{name:"Restore detected count (1)"}).click();
  await expect(page.getByLabel("Reps to use")).toHaveValue("1");
  await page.getByText("Rep details").click();
  await expect(page.getByRole("dialog").locator("tbody tr")).toHaveCount(1);
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Use reps" }).click();
  await expect(page.getByLabel("Set 1 reps", { exact: true })).toHaveValue("1");
  await page.getByRole("button", { name: "Mark Set 1 done" }).click();
  await expect(page.getByText(/Vision · .*°/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Vision · .*°/)).toBeVisible();
  await expect(page.getByLabel("Set 2 reps", { exact: true })).toHaveValue("");
});

test("leaving the page stops the camera and returning requires another explicit start", async ({ page }) => {
  await camera(page);
  await launch(page);
  const body = page.locator("body");
  await expect(body).toHaveAttribute("data-camera", "on");
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(body).toHaveAttribute("data-camera", "off");
  await expect(page.getByText("Camera stopped while the app was in the background.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Start camera" })).toBeVisible();
  await expect(body).toHaveAttribute("data-camera", "off");
  await page.getByRole("button", { name: "Start camera" }).click();
  await expect(body).toHaveAttribute("data-camera", "on");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(body).toHaveAttribute("data-camera", "off");
});

test("Indonesian light mode explains camera placement on a larger phone", async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await camera(page);
  await seedDb(page, { settings: { language: "id", theme: "light" } });
  await page.getByRole("button", { name: "Mulai latihan kosong" }).click();
  await page.getByLabel("Cari gerakan").fill("Bodyweight Squat");
  await page.getByRole("dialog").getByText("Bodyweight Squat", { exact: true }).click();
  await page.getByRole("button", { name: "Cek gerakan dengan ABOT Vision" }).click();
  await expect(page.getByText(/Letakkan ponsel di tempat stabil/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Mulai kamera" }).click();
  await expect(page.getByRole("progressbar", { name: "Kalibrasi kamera" })).toBeVisible();
  await expect(page.getByText(/Masuk ke bingkai kamera/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

for (const [name, guidance] of [
  ["Squat (Barbell)", "Stand tall"],
  ["Front Squat (Barbell)", "Stand tall"],
  ["Goblet Squat", "Stand tall"],
  ["Diamond Push Up", "Keep shoulders"],
  ["Hammer Curl (Dumbbell)", "Curl both arms"],
  ["EZ Bar Curl", "Curl both arms"],
  ["Bicep Curl (Barbell)", "Curl both arms"],
  ["Pull Up", "Start hanging"],
  ["Chin Up", "Start hanging"],
  ["Shoulder Press (Dumbbell)", "Start with elbows bent"],
]) {
  test(name + " opens Vision with matching camera instructions", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await freshStart(page);
    await startEmptyWorkout(page);
    await page.getByRole("button", { name: "Add exercise" }).click();
    await page.getByLabel("Search exercises").fill(name);
    await page.getByRole("dialog").getByText(name, { exact: true }).click();
    await page.getByRole("button", { name: "Check form with ABOT Vision" }).click();
    await expect(page.getByRole("dialog").getByText(guidance)).toBeVisible();
    await expect(page.getByRole("button", { name: "Start camera" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
}

test("history preserves Vision detail on reload and drops it after a rep correction", async ({ page }) => {
  await page.setViewportSize({width:360,height:780});
  const log = finishedSession({"bicep-curl-dumbbell":[[10,4]]});
  const first = { range:100, outMs:600, backMs:400 };
  const last = { range:80, outMs:800, backMs:500 };
  log.exercises[0].sets[0].vision = { detected:4, range:90, spread:20, outMs:700, backMs:450,
    reps:[first,first,last,last] };
  const prior = finishedSession({"bicep-curl-dumbbell":[[10,1]]},{daysAgo:5});
  prior.exercises[0].sets[0].vision = {detected:1,range:100,spread:0,outMs:600,backMs:400,reps:[first]};
  await seedDb(page,{sessions:[log,prior]});
  await page.goto("/history?id="+log.id);
  await page.getByText("Vision history").click();
  await expect(page.getByText("1 rep · 100° · 1.0 s/rep")).toBeVisible();
  await expect(page.getByText("Rep details")).toBeVisible();
  await page.reload();
  await page.getByText("Rep details").click();
  await expect(page.getByText(/30% longer.*20% less range/)).toBeVisible();
  await expect(page.locator("details figure rect")).toHaveCount(4);
  await expect(page.locator("details tbody tr")).toHaveCount(4);
  await expect(page.locator("details tbody tr").last()).toContainText("80°");
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: /^(More|Options|Workout options)/ }).first().click();
  await page.getByRole("button", { name: "Edit workout" }).click();
  await page.getByLabel("Set 1 reps").fill("5");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/\/history\?id=/);
  await expect(page.getByText("Bicep Curl (Dumbbell)").first()).toBeVisible();
  await expect(page.getByText("Rep details")).toHaveCount(0);
});

async function recordSquat(page: Page) {
  await camera(page);
  // Deterministic landmarks, real camera stream, MediaRecorder, playback and tracker.
  await page.route("**/vision/pose-worker.js", route => route.fulfill({
    contentType: "application/javascript",
    body: `let first;
      onmessage = ({data}) => {
        if (data.init) return postMessage({ready:true});
        data.frame.close();
        first ??= data.time;
        const elapsed = data.time - first;
        const points = Array(33).fill(null);
        points[23] = {x:0.5,y:0.2,visibility:1};
        points[25] = {x:0.5,y:0.5,visibility:1};
        points[27] = elapsed >= 400 && elapsed < 1150 ? {x:0.8,y:0.5,visibility:1} : {x:0.5,y:0.8,visibility:1};
        postMessage({points,time:data.time});
      };`,
  }));
  await launch(page, "Bodyweight Squat", true);
  await expect(page.getByRole("dialog").getByText("2",{exact:true})).toBeVisible();
  await expect(page.getByText(/Recording ·/)).toBeVisible();
}

test("local recording analyzes after stop, replays, exports and discards without losing reps", async ({page}) => {
  test.setTimeout(60000);
  await recordSquat(page);
  await expect(page.getByText(/Recording · 2 /)).toBeVisible();
  await page.getByRole("button",{name:"Stop and analyze"}).click();
  await expect(page.locator("body")).toHaveAttribute("data-camera","off");
  await expect(page.getByLabel("Reps to use")).toHaveValue("1");
  await page.getByRole("button",{name:"0.5×"}).click();
  await page.getByRole("button",{name:/Rep 1 ·/}).click();
  await expect(page.getByRole("dialog").locator("video")).toHaveJSProperty("playbackRate",0.5);
  await expect.poll(()=>page.getByRole("dialog").locator("canvas").evaluate((el:HTMLCanvasElement)=>
    el.getContext("2d")!.getImageData(0,0,el.width,el.height).data.some(v=>v>0))).toBe(true);
  await expectNoHorizontalOverflow(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Save original"}).click();
  expect((await download).suggestedFilename()).toMatch(/^abot-vision-.*\.(webm|mp4)$/);
  await page.getByRole("button",{name:"Analyze again"}).click();
  await expect(page.getByLabel("Reps to use")).toHaveValue("1");
  await page.getByRole("button",{name:"Discard clip"}).click();
  await expect(page.getByRole("dialog").locator("video")).toHaveCount(0);
  await page.getByRole("button",{name:"Use reps"}).click();
  await expect(page.getByLabel("Set 1 reps",{exact:true})).toHaveValue("1");
  await expect(page.getByLabel("Set 2 reps",{exact:true})).toHaveValue("");
});

test("backgrounding during recording discards the clip and releases camera",async({page})=>{
  await recordSquat(page);
  await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
  await expect(page.locator("body")).toHaveAttribute("data-camera","off");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("background");
  await expect(page.getByRole("button",{name:"Save original"})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Use reps"})).toBeDisabled();
});

test("a device without recording keeps the Live camera option", async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(window,"MediaRecorder",{value:undefined}));
  await camera(page);
  await launch(page,"Bodyweight Squat",true);
  await expect(page.getByRole("button",{name:"Review reps"})).toBeVisible();
  await expect(page.getByText("Step into view and keep your joints visible.")).toBeVisible();
  await page.getByRole("button",{name:"Review reps"}).click();
  await expect(page.locator("body")).toHaveAttribute("data-camera","off");
});

test("bundled model analyzes a blank recording locally without inventing reps", async ({page}) => {
  test.setTimeout(60000);
  await recordSquat(page);
  // Use the real bundled model for the recording, after simulated calibration.
  await page.unroute("**/vision/pose-worker.js");
  await expect(page.getByText(/Recording · 1 /)).toBeVisible();
  await page.getByRole("button",{name:"Stop and analyze"}).click();
  await expect(page.getByText("No complete reps detected.")).toBeVisible({timeout:30000});
  await expect(page.getByRole("button",{name:"Use reps"})).toBeDisabled();
  const clip = await page.getByRole("dialog").locator("video").getAttribute("src");
  expect(clip).toMatch(/^blob:/);
  await page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
  await expect.poll(()=>page.evaluate(async url => {
    try { await fetch(url); return true; } catch { return false; }
  },clip!)).toBe(false);
  await expect(page.getByLabel("Set 1 reps",{exact:true})).toHaveValue("");
});

test("AI review sends only three approved images, handles limits and preserves local results",async({page})=>{
  test.skip(!testSupabaseConfigured, "requires a configured Supabase origin intercepted by Playwright");
  test.setTimeout(65000);
  const origin = new URL(testSupabaseUrl!);
  const calls: Record<string,unknown>[] = [];
  await page.route(origin.origin+"/**", async route=>{
    const req = route.request();
    if (req.url().endsWith("/functions/v1/vision-review") && req.method()==="POST") {
      calls.push(req.postDataJSON());
      if (calls.length===1) return route.fulfill({status:429,json:{}});
      return route.fulfill({json:{observation:"Test observation",cue:"Test cue"}});
    }
    if(req.url().includes("/rpc/upsert_if_newer")) return route.fulfill({json:[{accepted:[],rejected:[]}]});
    return route.fulfill({json:[]});
  });
  await page.addInitScript(key=>{
    if(location.pathname!=="/") return;
    localStorage.setItem(key,JSON.stringify({
      access_token:"test-access-token",token_type:"bearer",expires_in:3600,
      expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:"test-refresh-token",
      user:{id:"00000000-0000-0000-0000-0000000000aa",email:"test@example.com",aud:"authenticated",
        role:"authenticated",app_metadata:{provider:"google"},user_metadata:{},created_at:new Date().toISOString()},
    }));
  },"sb-"+origin.hostname.split(".")[0]+"-auth-token");
  await recordSquat(page);
  await expect(page.getByText(/Recording · 2 /)).toBeVisible();
  await page.getByRole("button",{name:"Stop and analyze"}).click();
  await page.getByRole("button",{name:"Preview images locally"}).click();
  await expect(page.getByRole("img",{name:/Frame \d/})).toHaveCount(3);
  expect(calls).toHaveLength(0);
  await page.getByRole("region",{name:"AI Coach"}).getByText("Cancel").click();
  await expect(page.getByRole("img",{name:/Frame \d/})).toHaveCount(0);
  await page.getByRole("button",{name:"Preview images locally"}).click();
  await expect(page.getByText(/Mistral.*Z\.ai/)).toBeVisible();
  const send = page.getByRole("button",{name:"Send 3 images"});
  await send.click();
  await expect(page.getByText("AI is busy. Try again later.")).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(Object.keys(calls[0]).sort()).toEqual(["consent","exercise","frames","lang"]);
  expect(calls[0].frames).toHaveLength(3);
  expect(new Set(calls[0].frames as string[]).size).toBe(3);
  expect(calls[0].consent).toBe("mistral-zai-v1");
  await send.click();
  await expect(page.getByText("Test observation")).toBeVisible();
  await expect(page.getByText("Test cue")).toBeVisible();
  await expect(page.getByLabel("Reps to use")).toHaveValue("1");
  await expectNoHorizontalOverflow(page);
  expect(calls).toHaveLength(2);
});
