#!/usr/bin/env node
/**
 * Review stills of the promo at given seconds, as one contact sheet:
 *   node scripts/promo-stills.mjs out.png 3.5 7 14.5 ...
 * Set REMOTION_BROWSER to a Chrome headless shell when Remotion cannot download its own.
 */
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [out, ...times] = process.argv.slice(2);
const root = join(import.meta.dirname, "..");
process.chdir(root);
const serveUrl = await bundle({ entryPoint: join(root, "src/index.ts"), webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, alias: { ...(c.resolve?.alias ?? {}), "@": join(root, "../../src") } } }), publicDir: join(root, "public"), rootDir: root });
const browserExecutable = process.env.REMOTION_BROWSER || null;
const composition = await selectComposition({ serveUrl, id: "abot-promo", browserExecutable });
const dir = mkdtempSync(join(tmpdir(), "promo-stills-"));
const files = [];
for (const s of times) {
  const f = join(dir, `${s}.png`);
  await renderStill({ serveUrl, composition, frame: Math.round(Number(s) * 60), output: f, scale: 0.4, browserExecutable });
  files.push(f);
  console.log("still", s);
}
const cols = Math.min(6, files.length);
const rows = Math.ceil(files.length / cols);
while (files.length < cols * rows) files.push(files[files.length - 1]);
const layout = files.map((_, i) => `${(i % cols) === 0 ? "0" : Array.from({ length: i % cols }, (_, j) => `w${j}`).join("+")}_${Math.floor(i / cols) === 0 ? "0" : Array.from({ length: Math.floor(i / cols) }, (_, j) => `h${j}`).join("+")}`).join("|");
execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex", `xstack=inputs=${files.length}:layout=${layout}`, out]);
console.log(out);
