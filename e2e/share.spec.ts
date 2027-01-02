import { finishedSession, seedDb } from "./seed-db";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { addExercise, expectNoHorizontalOverflow, freshStart, logSet, startEmptyWorkout, reachSummary, waitForSavedSetting } from "./helpers";

const LAYOUTS = ["Clean", "Headline", "Top Set", "Sidebar", "Lineup", "Grid", "Thermal Matrix", "Medal"];

/** Logs one bench set and finishes; the app lands on the new summary page. */
async function finishOneSet(page: Page) {
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await logSet(page, 1, "60", "8");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await reachSummary(page);
}

async function openStudio(page: Page) {
  await page.getByRole("button", { name: "Share to IG Story" }).click();
  const dialog = page.getByRole("dialog", { name: "Share to Instagram Story" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: /story card/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Download High-Res PNG" })).toBeEnabled();
  return dialog;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await freshStart(page);
});

test("finishing shows the summary with a way to share and a way home", async ({ page }) => {
  await finishOneSet(page);
  await expect(page.getByRole("heading", { level: 1, name: "Workout saved" })).toBeVisible();
  await expect(page.getByText("480 kg").first()).toBeAttached();
  // A first-ever bench is a baseline, not a record: there was nothing to beat.
  await expect(page.getByRole("heading", { name: "1 new lift" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /personal record/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share to IG Story" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "See every set" }).click();
  await page.waitForURL(/\/history\?id=/);
  await expect(page.getByRole("button", { name: "Share story" })).toBeVisible();
});

test("the studio switches between every layout and downloads a 1080 x 1920 PNG", async ({ page }) => {
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await expectNoHorizontalOverflow(page);

  for (const name of LAYOUTS) {
    const button = dialog.getByRole("button", { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByRole("img", { name: new RegExp(`^${name} story card`) })).toBeVisible();
    await dialog.getByRole("button", { name: "Full screen preview" }).click();
    await expect(dialog.getByRole("tablist")).toBeHidden();
    await expect(dialog.locator("canvas").first()).toHaveCSS("height", "640px");
    if (name === "Clean") await page.keyboard.press("Escape");
    else await dialog.getByRole("button", { name: "Exit full screen" }).click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await expect(dialog.getByRole("button", { pressed: true })).toHaveCount(1);

  const size = await dialog.getByRole("img", { name: /story card/ }).evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  expect(size).toEqual([1080, 1920]);

  await expect(dialog.getByRole("button", { name: "Download High-Res PNG" })).toBeEnabled();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download High-Res PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^abot-story-\d{4}-\d{2}-\d{2}-medal\.png$/);
  const file = await download.path();
  const { readFileSync } = await import("node:fs");
  const head = readFileSync(file).subarray(16, 24);
  expect([head.readUInt32BE(0), head.readUInt32BE(4)]).toEqual([1080, 1920]);
  await expect(dialog.getByText(/Saved abot-story-/)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Clean puts its few lines where the lifter chooses, and only Clean has the Text tab", async ({ page }) => {
  await finishOneSet(page);
  const dialog = await openStudio(page);
  // The default layout, free for everyone.
  await expect(dialog.getByRole("button", { name: "Clean", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("img", { name: /^Clean story card/ })).toBeVisible();

  await dialog.getByRole("tab", { name: "Text" }).click();
  const card = dialog.getByRole("img", { name: /story card/ });
  const drawn = () => card.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const rows = dialog.getByRole("radiogroup", { name: "Vertical position" });
  const cols = dialog.getByRole("radiogroup", { name: "Horizontal position" });
  // Bottom left to start; row and column together make nine spots.
  await expect(rows.getByRole("radio", { name: "Bottom" })).toHaveAttribute("aria-checked", "true");
  await expect(cols.getByRole("radio", { name: "Left" })).toHaveAttribute("aria-checked", "true");
  let before = await drawn();
  await rows.getByRole("radio", { name: "Top" }).click();
  await cols.getByRole("radio", { name: "Right" }).click();
  await expect(rows.getByRole("radio", { name: "Top" })).toHaveAttribute("aria-checked", "true");
  // Arrow keys move along a group, as in any radio group.
  await page.keyboard.press("ArrowLeft");
  await expect(cols.getByRole("radio", { name: "Center" })).toHaveAttribute("aria-checked", "true");
  await expect.poll(drawn).not.toBe(before);

  // Above the text: the muscles worked, or what the volume equals; each with its own size.
  const above = dialog.getByRole("radiogroup", { name: "Above the text" });
  await expect(above.getByRole("radio", { name: "Text" })).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByLabel("Picture")).toHaveCount(0);
  for (const name of ["Muscles", "Radar", "Compare"]) {
    before = await drawn();
    await above.getByRole("radio", { name }).click();
    await expect(above.getByRole("radio", { name })).toHaveAttribute("aria-checked", "true");
    await expect.poll(drawn).not.toBe(before);
  }
  before = await drawn();
  await dialog.getByLabel("Picture").fill("1.4");
  await expect.poll(drawn).not.toBe(before);
  before = await drawn();
  await dialog.getByLabel("Text", { exact: true }).fill("0.8");
  await expect.poll(drawn).not.toBe(before);
  await expectNoHorizontalOverflow(page);

  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Download High-Res PNG" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^abot-story-\d{4}-\d{2}-\d{2}-clean\.png$/);

  // Another layout places its own text: the tab goes.
  await dialog.getByRole("tab", { name: "Layout" }).click();
  await dialog.getByRole("button", { name: "Headline", exact: true }).click();
  await expect(dialog.getByRole("tab", { name: "Text" })).toHaveCount(0);
});

test("a background photo brings the overlay and grayscale controls", async ({ page }) => {
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await expect(dialog.getByLabel("Darken photo")).toHaveCount(0);
  await dialog.locator('input[type="file"]').setInputFiles(path.join(__dirname, "fixtures", "frame0.jpg"));

  const slider = dialog.getByLabel("Darken photo");
  await expect(slider).toHaveAttribute("min", "0");
  await expect(slider).toHaveAttribute("max", "0.9");
  await slider.fill("0.8");
  await expect(dialog.getByText("80%")).toBeVisible();

  const gray = dialog.getByRole("switch", { name: /Grayscale photo/ });
  await expect(gray).toHaveAttribute("aria-checked", "false");
  await gray.click();
  await expect(gray).toHaveAttribute("aria-checked", "true");

  await dialog.getByRole("button", { name: "Remove background photo" }).click();
  await expect(slider).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Gallery", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Camera", exact: true })).toBeVisible();
});

test("background photo framing follows drag, zoom, rotation and reset into the exported PNG", async ({ page }, testInfo) => {
  await finishOneSet(page);
  const dialog = await openStudio(page);
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 800;
    const ctx = c.getContext("2d")!;
    ["red", "lime", "blue"].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(i * 400, 0, 400, 800);
    });
    return c.toDataURL().split(",")[1];
  });
  const file = { name: "bands.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") };
  const input = dialog.locator('input[type="file"]');
  await input.setInputFiles(file);
  const zoom = dialog.getByRole("slider", { name: "Zoom" });
  await expect(zoom).toHaveValue("1");
  await dialog.getByLabel("Darken photo").fill("0");
  const preview = dialog.getByRole("img", { name: /story card/ });
  const pixel = () => preview.evaluate((el: HTMLCanvasElement) =>
    Array.from(el.getContext("2d")!.getImageData(540, 360, 1, 1).data));
  await expect.poll(pixel).toEqual([0, 255, 0, 255]);
  const bounds = (await preview.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + bounds.width * 0.75, y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(pixel).toEqual([255, 0, 0, 255]);
  await zoom.fill("2");
  await expect(dialog.getByText("2.00×")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await dialog.screenshot({ path: testInfo.outputPath("photo-controls.png") });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download High-Res PNG" }).click(),
  ]);
  const stream = await download.createReadStream();
  const bytes = [];
  for await (const chunk of stream) bytes.push(chunk);
  const exported = await page.evaluate(async encoded => {
    const img = new Image();
    img.src = "data:image/png;base64," + encoded;
    await img.decode();
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.drawImage(img, -540, -360);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  }, Buffer.concat(bytes).toString("base64"));
  expect(exported).toEqual([255, 0, 0, 255]);
  await dialog.getByRole("button", { name: "Rotate photo left" }).click();
  await expect.poll(pixel).toEqual([0, 0, 255, 255]);
  await dialog.getByRole("button", { name: "Reset", exact: true }).click();
  await expect.poll(pixel).toEqual([0, 255, 0, 255]);
  await expect(zoom).toHaveValue("1");
  await zoom.fill("4");
  await input.setInputFiles(file);
  await expect(zoom).toHaveValue("1");
});

test("the background can come from the camera or the gallery", async ({ page }) => {
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await dialog.getByRole("tab", { name: /^Photo/ }).click();
  const [camera] = await Promise.all([page.waitForEvent("filechooser"), dialog.getByRole("button", { name: "Camera", exact: true }).click()]);
  // The app's WebView opens the camera only for an input that asks to capture.
  expect(await camera.element().getAttribute("capture")).toBe("environment");
  const [gallery] = await Promise.all([page.waitForEvent("filechooser"), dialog.getByRole("button", { name: "Gallery", exact: true }).click()]);
  expect(await gallery.element().getAttribute("capture")).toBeNull();
  await gallery.setFiles(path.join(__dirname, "fixtures", "frame0.jpg"));
  await expect(dialog.getByLabel("Darken photo")).toBeVisible();
});

test("a file that is not an image is refused with a message", async ({ page }) => {
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a photo") });
  await expect(dialog.getByRole("alert")).toHaveText("Pick a photo (JPEG, PNG or WebP).");
});

test("share hands a PNG to the system share sheet", async ({ page }) => {
  await page.addInitScript(() => {
    const calls: { name: string; type: string; title?: string; text?: string }[] = [];
    (window as unknown as { __shares: typeof calls }).__shares = calls;
    Object.defineProperty(navigator, "canShare", { value: (d: ShareData) => Boolean(d.files?.length), configurable: true });
    Object.defineProperty(navigator, "share", {
      value: async (d: ShareData) => {
        const f = d.files?.[0];
        calls.push({ name: f?.name ?? "", type: f?.type ?? "", title: d.title, text: d.text });
      },
      configurable: true,
    });
  });
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await dialog.getByRole("button", { name: "Thermal Matrix", exact: true }).click();
  const share = dialog.getByRole("button", { name: "Share to Instagram / System Share" });
  await expect(share).toBeEnabled();
  await share.click();
  await expect(dialog.getByText("Sent to the share sheet.")).toBeVisible();
  const calls = await page.evaluate(() => (window as unknown as { __shares: unknown[] }).__shares);
  expect(calls).toEqual([
    {
      name: expect.stringMatching(/-thermal-matrix\.png$/),
      type: "image/png",
      title: "ABOT Workout Story",
      text: "Crushed today's workout with ABOT ⚡",
    },
  ]);
});

test("browsers without file sharing get a disabled share button and the reason", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true });
  });
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await expect(dialog.getByRole("button", { name: "Share to Instagram / System Share" })).toBeDisabled();
  await expect(dialog.getByText(/cannot hand images to other apps/)).toBeVisible();
});

test("the studio opens and exports with the network cut", async ({ page, context }) => {
  await finishOneSet(page);
  await context.setOffline(true);
  const dialog = await openStudio(page);
  await dialog.getByRole("button", { name: "Lineup", exact: true }).click();
  // A new layout remakes the PNG; the button is disabled until it is ready.
  await expect(dialog.getByRole("button", { name: "Download High-Res PNG" })).toBeEnabled();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download High-Res PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/-lineup\.png$/);
  await context.setOffline(false);
});

test("an unknown summary id says the workout is not here", async ({ page }) => {
  await page.goto("/workout/summary?id=does-not-exist");
  await expect(page.getByRole("heading", { name: "Workout not found" })).toBeVisible();
});

test("a heavier repeat celebrates the record and compares with last time", async ({ page }) => {
  await finishOneSet(page);
  await page.getByRole("link", { name: "Back to Home" }).click();
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)");
  await logSet(page, 1, "70", "8");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await reachSummary(page);
  await expect(page.getByRole("heading", { name: "1 personal record" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /new lift/ })).toHaveCount(0);
  const compare = page.getByRole("region", { name: /Volume vs last/ });
  await expect(compare).toContainText("+17%");
  await expectNoHorizontalOverflow(page);
});

test("the story carries the username from the profile", async ({ page }) => {
  await page.goto("/profile/edit");
  await page.getByLabel(/^Username/).fill("@Jafar Lifts!");
  await expect(page.getByLabel(/^Username/)).toHaveValue("JafarLifts");
  await waitForSavedSetting(page, "profileHandle", "JafarLifts");
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await expect(dialog.getByRole("img", { name: /@JafarLifts\.$/ })).toBeVisible();
  await expect(dialog.getByText("@JafarLifts", { exact: false }).first()).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
});

test("Video makes the card in motion as a short MP4, saved and shared from the studio", async ({ page }) => {
  test.setTimeout(120_000);
  await finishOneSet(page);
  const dialog = await openStudio(page);
  await dialog.getByRole("radio", { name: "Video" }).click();
  await expect(dialog.getByRole("radio", { name: "Video" })).toHaveAttribute("aria-checked", "true");
  await dialog.getByRole("button", { name: "Make video" }).click();
  await expect(dialog.getByRole("progressbar", { name: "Making video" })).toBeVisible();
  // Made frame by frame: 7 seconds at 30 fps.
  await expect(dialog.getByRole("button", { name: /^(Share|Save) video$/ })).toBeVisible({ timeout: 90_000 });
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Save video" }).first().click()]);
  expect(download.suggestedFilename()).toMatch(/^abot-story-\d{4}-\d{2}-\d{2}-clean\.(mp4|webm)$/);
  const bytes = await (await import("node:fs/promises")).readFile((await download.path())!);
  expect(bytes.length).toBeGreaterThan(20_000);
  if (download.suggestedFilename().endsWith(".mp4")) expect(bytes.subarray(4, 8).toString("latin1")).toBe("ftyp");
  // A different layout drops the video: it shows another card.
  await dialog.getByRole("button", { name: "Thermal Matrix", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Make video" })).toBeVisible();
});

test("Wrapped opens from Profile and exports the selected year as photo and video", async ({ page }, testInfo) => {
  test.setTimeout(210_000);
  await page.clock.setFixedTime(new Date(2026, 11, 25, 12));
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Progress", exact: true }).or(page.getByText("Nothing to chart yet.", { exact: false })).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /View Wrapped/ })).toHaveCount(0);
  const year = 2026;
  const sessions = [9, 12, 8, 11, 15, 10, 13, 9, 14, 18, 12, 10].flatMap((count, month) =>
    Array.from({ length: count }, (_, day) => finishedSession({
      "bench-press-barbell": [[60 + month, 8], [65 + month, 6], [70 + month, 5]],
      "squat-barbell": [[90, 8], [95, 6], [100 + month, 5]],
    }, { now: new Date(year, month, day + 1, 12).getTime(), daysAgo: 0 })),
  );
  sessions.push(finishedSession({}, { now: new Date(year - 1, 5, 1).getTime() }));
  await seedDb(page, { sessions });
  await page.goto("/profile");
  const select = page.getByRole("combobox", { name: "Wrapped year" });
  await select.click();
  await page.getByRole("option", { name: String(year - 1) }).click();
  await expect(select).toContainText(String(year - 1));
  await select.click();
  await page.getByRole("option", { name: String(year) }).click();
  await page.getByRole("button", { name: /View Wrapped/ }).click();
  const dialog = page.getByRole("dialog", { name: "Share to Instagram Story" });
  await expect(dialog.getByRole("img", { name: new RegExp("Wrapped story card.*" + year) })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  for (const layout of ["Wrapped", "Folio", "Orbit", "Bloom"]) {
    await dialog.getByRole("button", { name: layout, exact: true }).click();
    await expect(dialog.getByRole("img", { name: new RegExp(layout + " story card") })).toBeVisible();
    await dialog.getByRole("button", { name: "Full screen preview" }).click();
    await expect(dialog.getByRole("list", { name: "Layouts" })).toBeHidden();
    await dialog.getByRole("button", { name: "Exit full screen" }).click();
    const base = `abot-wrapped-${year}` + (layout === "Wrapped" ? "" : "-" + layout.toLowerCase());
    const [photo] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Download High-Res PNG" }).click(),
    ]);
    expect(photo.suggestedFilename()).toBe(base + ".png");
    await photo.saveAs(testInfo.outputPath(layout + ".png"));
  }
  await dialog.getByRole("button", { name: "Slideshow", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Play slideshow" })).toBeEnabled();
  await dialog.getByRole("img").first().screenshot({ path: testInfo.outputPath("plate.png") });
  for (const format of ["Video", "Image"]) {
    await dialog.getByRole("radio", { name: format }).click();
    await dialog.getByRole("button", { name: "Full screen preview" }).click();
    await dialog.getByRole("button", { name: "Exit full screen" }).click();
    const thumbs = dialog.getByRole("list", { name: "Layouts" }).locator("canvas");
    await expect.poll(() => thumbs.evaluateAll(nodes => nodes.length > 0 && nodes.every(node => {
      const canvas = node as HTMLCanvasElement;
      return canvas.getContext("2d")!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] > 0;
    }))).toBe(true);
    if (format === "Video") await dialog.getByRole("button", { name: "Slideshow", exact: true }).click();
  }
  await dialog.getByRole("button", { name: "Photo First" }).click();
  await dialog.getByRole("tab", { name: /^Photo/ }).click();
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    dialog.getByRole("button", { name: "Gallery", exact: true }).click(),
  ]);
  await picker.setFiles(path.join(__dirname, "../public/thumbs/deadlift-barbell.webp"));
  const slider = dialog.getByLabel("Darken photo");
  await expect(slider).toBeVisible();
  const preview = dialog.getByRole("img", { name: /141 workouts/ });
  const sample = () => preview.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d")!;
    return [650, 1800].map(y => Array.from(ctx.getImageData(540, y, 1, 1).data));
  });
  await slider.fill("0");
  const download = dialog.getByRole("button", { name: "Download High-Res PNG" });
  await expect(download).toBeEnabled();
  const original = await sample();
  await slider.fill("0.55");
  await expect(download).toBeEnabled();
  const shaded = await sample();
  expect(shaded[0]).toEqual(original[0]);
  expect(shaded[1]).not.toEqual(original[1]);
  const [photo] = await Promise.all([page.waitForEvent("download"), download.click()]);
  expect(photo.suggestedFilename()).toBe(`abot-wrapped-${year}-photo-first.png`);
  await photo.saveAs(testInfo.outputPath("Photo-First.png"));
  await dialog.getByRole("tab", { name: /^Layout/ }).click();
  await dialog.getByRole("radio", { name: "Video" }).click();
  for (const layout of ["Photo First", "Bloom", "Orbit", "Folio"]) {
    await dialog.getByRole("button", { name: layout, exact: true }).click();
    await dialog.getByRole("button", { name: "Make video" }).click();
    const save = dialog.getByRole("button", { name: "Save video" }).first();
    await expect(save).toBeEnabled({ timeout: 90_000 });
    const [video] = await Promise.all([page.waitForEvent("download"), save.click()]);
    expect(video.suggestedFilename()).toMatch(new RegExp(`^abot-wrapped-${year}-${layout.toLowerCase().replace(" ", "-")}[.](mp4|webm)$`));
    await video.saveAs(testInfo.outputPath(video.suggestedFilename()));
  }
  await dialog.getByRole("button", { name: "Slideshow", exact: true }).click();
  await expect(dialog.getByRole("checkbox", { name: "Music and effects" })).toBeChecked();
  await dialog.getByRole("button", { name: "Play slideshow" }).click();
  await dialog.getByRole("button", { name: "Full screen preview" }).click();
  await expect(dialog.getByText(/Slide 2 of 14/)).toBeVisible();
  await dialog.getByRole("button", { name: "Pause slideshow" }).click();
  const progress = dialog.getByRole("slider", { name: "Slideshow" });
  const paused = await progress.inputValue();
  await dialog.screenshot({ path: testInfo.outputPath("fullscreen.png") });
  await page.keyboard.press("Escape");
  await expect(progress).toHaveValue(paused);
  await expectNoHorizontalOverflow(page);
  await dialog.getByRole("button", { name: "Make video" }).click();
  const saveSlides = dialog.getByRole("button", { name: "Save video" }).first();
  await expect(saveSlides).toBeEnabled({ timeout: 90_000 });
  const [slides] = await Promise.all([page.waitForEvent("download"), saveSlides.click()]);
  expect(slides.suggestedFilename()).toMatch(/-slideshow[.](mp4|webm)$/);
  await slides.saveAs(testInfo.outputPath(slides.suggestedFilename()));
  await dialog.getByRole("combobox", { name: "Slideshow duration" }).selectOption("full");
  await dialog.getByRole("button", { name: "Full screen preview" }).click();
  const seek = dialog.getByRole("slider", { name: "Slideshow" });
  await expect(seek).toHaveAttribute("max", "61");
  // Check the chapter drawn after seeking, not just the time shown by the controls.
  for (const [second, color] of [["16", "87,201,255"], ["22", "255,98,57"], ["37", "255,203,68"]]) {
    await seek.fill(second);
    await expect.poll(() => dialog.locator("canvas").first().evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext("2d")!.getImageData(32, 320, 1, 1).data.slice(0, 3).join(",")
    )).toBe(color);
  }
  await dialog.getByRole("button", { name: "Exit full screen" }).click();
  await expect(seek).toHaveValue("37");
  await dialog.getByRole("button", { name: "Make video" }).click();
  await expect(saveSlides).toBeEnabled({ timeout: 120_000 });
  const [full] = await Promise.all([page.waitForEvent("download"), saveSlides.click()]);
  expect(full.suggestedFilename()).toMatch(/-full-slideshow[.](mp4|webm)$/);
  await full.saveAs(testInfo.outputPath(full.suggestedFilename()));
});

test("Home opens the latest Wrapped and remembers closing its banner for the year", async ({ page }, testInfo) => {
  const banner = page.getByRole("button", { name: /^ABOT Wrapped [0-9]/ });
  await expect(banner).toHaveCount(0);
  const year = 2026;
  await page.clock.setFixedTime(new Date(year, 11, 25, 12));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await seedDb(page, { sessions: [finishedSession({ "deadlift-barbell": [[80, 5]] }, { now: new Date(year, 10, 2).getTime() })] });
  await expect(banner).toContainText(String(year));
  await expectNoHorizontalOverflow(page);
  await expect(page.getByRole("status", { name: "Loading ABOT" })).toHaveCount(0);
  const panel = banner.locator("..");
  const plate = panel.locator('[aria-hidden="true"]').first();
  const rotation = () => plate.evaluate(el => getComputedStyle(el).transform);
  const initial = await rotation();
  await expect.poll(rotation).not.toBe(initial);
  for (const theme of ["light", "dark"]) {
    const toggle = page.getByRole("button", { name: `Switch to ${theme} mode` });
    if (await toggle.isVisible()) await toggle.click();
    await expect(panel).toHaveCSS("background-color", theme === "light" ? "rgb(255, 255, 255)" : "rgb(18, 18, 21)");
    await panel.screenshot({ path: testInfo.outputPath(`banner-${theme}.png`) });
  }
  // Hold audio suspended until after the viewer has loaded, then sample the real score.
  await page.evaluate(() => {
    const resume = AudioContext.prototype.resume;
    const start = AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.resume = function () {
      AudioContext.prototype.resume = resume;
      const pending = this.suspend();
      window.addEventListener("release-audio", () => pending.then(() => resume.call(this)), { once: true });
      return pending;
    };
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration === 61) {
        const analyser = this.context.createAnalyser();
        this.connect(analyser);
        Object.assign(window, { analyser });
      }
      return start.apply(this, args);
    };
  });
  await banner.click();
  const viewer = page.getByRole("dialog", { name: `ABOT Wrapped ${year}` });
  await expect(viewer.getByRole("button", { name: "Share story" })).toHaveCount(0);
  await expect(viewer.getByText("Countdown")).toBeVisible();
  await expect(viewer.getByText("Loading ABOT")).toBeHidden();
  await page.waitForFunction(() => "analyser" in window);
  await page.evaluate(() => window.dispatchEvent(new Event("release-audio")));
  await expect.poll(() => page.evaluate(() => {
    const analyser = (window as Window & { analyser?: AnalyserNode }).analyser;
    if (!analyser) return false;
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    return samples.some(n => Math.abs(n) > 0.001);
  })).toBe(true);
  await expect(viewer.getByRole("combobox", { name: "Slideshow duration" })).toHaveValue("full");
  await viewer.getByRole("button", { name: "Skip intro" }).click();
  await expect(viewer.getByText("Slide 1 of 14")).toBeVisible();
  await viewer.getByRole("button", { name: "Next slide" }).click();
  await viewer.getByRole("button", { name: "Next slide" }).click();
  await viewer.getByRole("button", { name: "Open training log" }).click();
  await expect(viewer.getByText("Longest weekly streak")).toBeVisible();
  await viewer.getByRole("button", { name: "Back to story" }).click();
  await viewer.getByRole("combobox", { name: "Slideshow duration" }).selectOption("quick");
  await expect(viewer.getByText("Slide 2 of 14")).toBeVisible();
  await viewer.getByRole("button", { name: "Pause slideshow" }).click();
  await viewer.screenshot({ path: testInfo.outputPath("viewer.png") });
  await viewer.getByRole("button", { name: "Previous slide" }).click();
  for (const value of [
    "1 set", "45m 00s", "Longest weekly streak", "400 kg", "Monday", "Deadlift (Barbell)",
    "Top muscle group", "Heaviest external load", "No new records this year", "Longest workout",
    "Most active month", "The Starter", "November",
  ]) {
    const box = await viewer.locator("canvas").boundingBox();
    if (!box) throw new Error("Wrapped canvas is missing");
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(viewer.getByText(value, { exact: true }).first()).toBeVisible();
    if (value === "November") await viewer.screenshot({ path: testInfo.outputPath("journal.png") });
    await viewer.getByRole("button", { name: "Back to story" }).click();
    await expect(viewer.getByRole("button", { name: "Share story" })).toHaveCount(0);
    await viewer.getByRole("button", { name: "Next slide" }).click();
  }
  await expect(viewer.getByRole("button", { name: "Watch again" })).toBeVisible();
  await viewer.screenshot({ path: testInfo.outputPath("end.png") });
  await viewer.getByRole("button", { name: "Share story" }).click();
  const studio = page.getByRole("dialog", { name: "Share to Instagram Story" });
  await expect(studio.getByRole("button", { name: "Play slideshow" })).toBeEnabled();
  await studio.getByRole("button", { name: "Close", exact: true }).click();
  await banner.click();
  await expect(viewer.getByRole("combobox", { name: "Slideshow duration" })).toHaveValue("full");
  await viewer.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Dismiss ABOT Wrapped" }).click();
  await expect(banner).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "ABOT", exact: true })).toBeVisible();
  await expect(banner).toHaveCount(0);
  await page.goto("/profile");
  await expect(page.getByRole("button", { name: /View Wrapped/ })).toBeVisible();
});

test("Wrapped appears only in December and expires on New Year's Day", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 10, 30, 23, 59, 30) });
  await seedDb(page, { sessions: [finishedSession({ "deadlift-barbell": [[80, 5]] }, { now: new Date(2026, 9, 1).getTime() })] });
  const banner = page.getByRole("button", { name: "Dismiss ABOT Wrapped" });
  await expect(page.getByRole("heading", { name: "ABOT", exact: true })).toBeVisible();
  await expect(banner).toHaveCount(0);
  await page.clock.fastForward(61000);
  await expect(banner).toBeVisible();
  await page.clock.setSystemTime(new Date(2026, 11, 31, 23, 59, 30));
  await page.clock.fastForward(61000);
  await expect(banner).toHaveCount(0);
  await page.goto("/profile");
  await expect(page.getByRole("tabpanel", { name: "Progress", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /View Wrapped/ })).toHaveCount(0);
});
