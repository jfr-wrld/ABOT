import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";
import { seedDb } from "./seed-db";

test("a long Indonesian note stays readable and can be left behind", async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  await seedDb(page,{settings:{theme:"dark",language:"id"}});
  await page.goto("/exercises/detail?id=bench-press-barbell");
  await page.getByRole("button",{name:"Mulai latihan dengan gerakan ini"}).click();
  await page.getByRole("button",{name:/Tambah catatan untuk Bench Press/}).click();
  const note = page.getByRole("dialog",{name:/Catatan untuk Bench Press/});
  await note.getByLabel("Catatan untuk gerakan ini").fill("Jeda dua detik\n"+"a".repeat(200));
  await note.getByRole("button",{name:"Selesai"}).click();
  await page.getByRole("button",{name:"Opsi untuk Bench Press (Barbell)"}).click();
  await page.getByRole("button",{name:"Ganti gerakan"}).click();
  await page.getByRole("region",{name:"Mirip dengan Bench Press (Barbell)"}).getByRole("button",{name:/^Bench Press \(Dumbbell\)/}).click();
  const prompt = page.getByRole("dialog",{name:"Bawa catatan ke gerakan baru?"});
  await expect(prompt).toContainText("Jeda dua detik");
  await expectNoHorizontalOverflow(page);
  await prompt.getByRole("button",{name:"Tanpa catatan"}).click();
  await expect(page.getByRole("button",{name:"Tambah catatan untuk Bench Press (Dumbbell)"})).toBeVisible();
});
