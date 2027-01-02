import { createTracker, type Movement, type Point, type Cue, type VisionResult } from "./tracker";
import { duration } from "./analysis";

export const MAX_SECONDS = 120;
export const MAX_BYTES = 20 * 1024 * 1024;
export type Clip = { blob: Blob; seconds: number };
export type Sample = { ms: number; points: Point[]; cue: Cue; angle?: number };
export type Marker = { ms: number; endMs?: number; cue: Cue; rep?: number };
export type Report = { samples: Sample[]; markers: Marker[]; result?: VisionResult };

export function recordSet(stream: MediaStream, tick: (seconds: number) => void,
  done: (clip: Clip) => void, failed: () => void) {
  const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 900000 });
  const chunks: Blob[] = [];
  let bytes = 0, cancelled = false;
  const start = performance.now();
  const elapsed = () => (performance.now() - start) / 1000;
  function finish() {
    if (recorder.state === "recording") recorder.stop();
  }
  recorder.ondataavailable = ({ data }) => {
    bytes += data.size;
    if (bytes > MAX_BYTES) return failed();
    if (data.size) chunks.push(data);
    if (bytes > MAX_BYTES * 0.9) finish();
  };
  recorder.onerror = failed;
  recorder.onstop = () => {
    if (cancelled) return;
    if (!bytes || bytes > MAX_BYTES) return failed();
    const type = (recorder.mimeType || chunks[0].type).split(";")[0];
    done({ blob: new Blob(chunks, { type }), seconds: elapsed() });
  };
  recorder.start(1000);
  tick(0);
  const timer = setInterval(() => {
    const seconds = elapsed();
    tick(Math.floor(seconds));
    if (seconds >= MAX_SECONDS) finish();
  }, 250);
  return { finish, discard() {
    cancelled = true;
    clearInterval(timer);
    recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
    finish();
    chunks.length = 0;
  } };
}

// The starting position was calibrated before recording. Use media time, never
// worker latency or playback speed, to measure a repetition.
export function reportBuilder(id: Movement) {
  const track = createTracker(id);
  const report: Report = { samples: [], markers: [] };
  let lastWarning = -Infinity;
  return { report, add(points: Point[], aspect: number, ms: number) {
    const { cue, angle, result } = track(points, aspect, ms);
    report.samples.push({ ms, points, cue, angle });
    if (result && result.detected !== report.result?.detected) {
      const rep = result.reps!.at(-1)!;
      report.markers.push({ ms: Math.max(0, ms - duration(rep) - 200), endMs: ms, cue: "steady", rep: result.detected });
      report.result = result;
    }
    if (["partial","fast","level","line"].includes(cue) && ms - lastWarning > 800) {
      report.markers.push({ ms: Math.max(0, ms - 600), cue });
      lastWarning = ms;
    }
  }};
}

export function sampleAt(samples: Sample[], ms: number) {
  let lo = 0, hi = samples.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (samples[mid].ms <= ms) lo = mid + 1;
    else hi = mid;
  }
  const frame = samples[lo - 1];
  return frame && ms - frame.ms < 200 ? frame : undefined;
}

// Decode locally with one frame in flight. Slow down on devices that cannot
// keep up instead of queuing frames or measuring reps against wall time.
export function analyze(video: HTMLVideoElement, id: Movement, progress: (seconds: number) => void,
  done: (report: Report) => void, failed: () => void) {
  const builder = reportBuilder(id);
  const worker = new Worker("/vision/pose-worker.js");
  let disposed = false, raf = 0, last = -Infinity, sent = 0, costAverage = 0;
  let watchdog = setTimeout(fail, 45000);
  function stop() {
    disposed = true;
    clearTimeout(watchdog);
    cancelAnimationFrame(raf);
    worker.terminate();
    video.pause();
    video.onerror = null;
  }
  function fail() {
    if (disposed) return;
    stop();
    failed();
  }
  async function capture() {
    if (disposed) return;
    const time = video.currentTime * 1000;
    if (video.ended) {
      stop();
      if (builder.report.samples.length) done(builder.report);
      else failed();
      return;
    }
    if (video.readyState < 2 || time <= 0 || time - last < 60) {
      raf = requestAnimationFrame(capture);
      return;
    }
    try {
      last = time;
      sent = performance.now();
      const frame = await createImageBitmap(video);
      if (disposed) { frame.close(); return; }
      worker.postMessage({ frame, time }, [frame]);
    } catch { fail(); }
  }
  video.onerror = worker.onerror = fail;
  worker.onmessage = ({ data }) => {
    if (disposed) return;
    clearTimeout(watchdog);
    watchdog = setTimeout(fail, 12000);
    if (data.failed) return fail();
    if (data.ready) {
      video.play().then(capture).catch(fail);
      return;
    }
    builder.add(data.points, video.videoWidth / video.videoHeight, last);
    const cost = performance.now() - sent;
    // Ignore first-frame model warmup and smooth transient scheduling delays.
    if (builder.report.samples.length > 1) {
      costAverage = costAverage ? costAverage * 0.8 + cost * 0.2 : cost;
      const rate = Math.min(1, Math.max(0.25, 70 / costAverage));
      if (Math.abs(rate - video.playbackRate) > 0.1) video.playbackRate = rate;
    }
    progress(last / 1000);
    raf = requestAnimationFrame(capture);
  };
  worker.postMessage({ init: true });
  return stop;
}
