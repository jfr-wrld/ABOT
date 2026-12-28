import { test, expect } from "@playwright/test";

test("bundled MediaPipe runs on device and returns a result for a blank frame", async ({ page }) => {
  await page.goto("/manifest.webmanifest");
  const result = await page.evaluate(async () => {
    const worker = new Worker("/vision/pose-worker.js");
    try {
      return await new Promise<string>((resolve) => {
        worker.onerror = e => resolve(e.message);
        worker.onmessage = async ({ data }) => {
          if (data.failed) return resolve(data.reason);
          if (data.ready) {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 256;
            canvas.getContext("2d")!.fillRect(0, 0, 256, 256);
            const frame = await createImageBitmap(canvas);
            worker.postMessage({ frame, time: 100 }, [frame]);
          } else resolve(JSON.stringify(data.points));
        };
        worker.postMessage({ init: true });
      });
    } finally {
      worker.terminate();
    }
  });
  expect(result).toBe("[]");
});

test("real model detects a body in a bundled exercise illustration", async ({ page }) => {
  await page.goto("/sw.js");
  const count = await page.evaluate(async () => {
    const worker = new Worker("/vision/pose-worker.js");
    try {
      const blob = await (await fetch("/illustrations/bodyweight-squat-start.webp")).blob();
      const frame = await createImageBitmap(blob);
      return await new Promise<number>((resolve) => {
        worker.onmessage = ({ data }) => {
          if (data.ready) worker.postMessage({ frame, time: 100 }, [frame]);
          else resolve(data.points?.length ?? -1);
        };
        worker.postMessage({ init: true });
      });
    } finally { worker.terminate(); }
  });
  expect(count).toBe(33);
});
