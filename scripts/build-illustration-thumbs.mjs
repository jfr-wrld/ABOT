// Run from the repository root after adding CC0 poses. Keep full frames out of scrolling lists.
import { readdir } from "node:fs/promises";
import sharp from "sharp";

const root = "public/illustrations";
for (const name of await readdir(root)) {
  if (!/-(start|hold)\.webp$/.test(name)) continue;
  await sharp(`${root}/${name}`)
    .resize(128, 128, { fit: "cover", position: "centre" })
    .webp({ quality: 84 })
    .toFile(`${root}/${name.replace(/-(start|hold)\.webp$/, "-thumb.webp")}`);
}
