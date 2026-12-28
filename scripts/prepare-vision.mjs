import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const root = "node_modules/@mediapipe/tasks-vision";
const model = readFileSync("public/vision/pose_landmarker_lite.task");
if (createHash("sha256").update(model).digest("hex") !== "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a") {
  throw new Error("Unexpected Pose Landmarker model");
}
mkdirSync("public/vision/runtime", { recursive: true });
for (const file of ["LICENSE", "NOTICE", "vision_bundle.js", "wasm/vision_wasm_internal.js", "wasm/vision_wasm_internal.wasm"]) {
  copyFileSync(root + "/" + file, "public/vision/runtime/" + file.split("/").pop());
}
