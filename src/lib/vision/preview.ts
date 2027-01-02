import type { Report } from "./recording";
import { duration } from "./analysis";

export function lastRep(report: Report) {
  const rep = report.result?.reps?.at(-1);
  if (!rep || !report.result) return;
  const end = report.markers.find(m => m.rep === report.result!.detected)?.endMs;
  if (end == null) return;
  const start = Math.max(0, end - duration(rep));
  return { rep, number: report.result.detected, times: [Math.max(0,start-120), end-rep.backMs, end] };
}

// Decode a separate copy so preparing the preview never seeks the user's replay.
export async function previewFrames(url: string, times: number[], signal: AbortSignal) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  function wait(event: string, start: () => void) {
    return new Promise<void>((resolve, reject) => {
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", fail);
        video.removeEventListener(event, ready);
        video.removeEventListener("error", fail);
        if (ok) resolve(); else reject(new Error("preview"));
      };
      const ready = () => finish(true);
      const fail = () => finish(false);
      const timer = setTimeout(fail, 6000);
      if (signal.aborted) return fail();
      signal.addEventListener("abort", fail);
      video.addEventListener(event, ready);
      video.addEventListener("error", fail);
      try { start(); } catch { fail(); }
    });
  }
  try {
    await wait("loadeddata", () => { video.src = url; });
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 512 / Math.max(video.videoWidth,video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    const frames = [];
    for (const ms of times) {
      if (ms > 0) await wait("seeked", () => { video.currentTime = ms / 1000; });
      if (Math.abs(video.currentTime * 1000 - ms) > 150) throw new Error("seek");
      ctx.drawImage(video,0,0,canvas.width,canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg",0.75);
      if (!jpeg.startsWith("data:image/jpeg;base64,") || jpeg.length > 180000) throw new Error("size");
      frames.push(jpeg);
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
