import { createCalibratedTracker, visible, type Movement, type Point, type Reading } from "./tracker";

const bones = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];

function draw(canvas: HTMLCanvasElement, points: Point[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = Math.max(3, width / 130);
  ctx.strokeStyle = "#5ce6d5";
  ctx.fillStyle = "white";
  for (const [a, b] of bones) {
    const start = points[a], end = points[b];
    if (!visible(start) || !visible(end)) continue;
    ctx.beginPath();
    ctx.moveTo(start.x * width, start.y * height);
    ctx.lineTo(end.x * width, end.y * height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(end.x * width, end.y * height, ctx.lineWidth, 0, 2 * Math.PI);
    ctx.fill();
  }
}

export type Issue = "denied" | "camera" | "model" | "paused";

export function openCamera(video: HTMLVideoElement, canvas: HTMLCanvasElement, movement: Movement,
  facingMode: "user" | "environment", onReading: (reading: Reading) => void, onError: (issue: Issue) => void) {
  let stopped = false;
  let worker: Worker | undefined;
  let stream: MediaStream | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let watchdog: ReturnType<typeof setTimeout>;
  let lastVideoTime = -1;
  const track = createCalibratedTracker(movement);
  function stop() {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(watchdog);
    worker?.terminate();
    stream?.getTracks().forEach(t => t.stop());
    video.srcObject = null;
  }
  function fail(issue: Issue) {
    if (stopped) return;
    stop();
    onError(issue);
  }
  // Never queue frames while inference is busy. Limit capture to about 12 fps.
  async function capture() {
    if (stopped) return;
    if (video.readyState < 2 || lastVideoTime === video.currentTime) {
      timer = setTimeout(capture, 80);
      return;
    }
    lastVideoTime = video.currentTime;
    const time = performance.now();
    try {
      const frame = await createImageBitmap(video);
      if (stopped) { frame.close(); return; }
      if (canvas.width !== frame.width || canvas.height !== frame.height) {
        canvas.width = frame.width;
        canvas.height = frame.height;
      }
      worker!.postMessage({ frame, time }, [frame]);
    } catch { fail("camera"); }
  }
  async function start() {
    try {
      const input = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
        audio: false,
      });
      if (stopped) { input.getTracks().forEach(t => t.stop()); return; }
      stream = input;
      input.getVideoTracks()[0]?.addEventListener("ended", () => fail("camera"));
      video.srcObject = input;
      watchdog = setTimeout(() => fail("camera"), 12000);
      await video.play();
    } catch (err) {
      fail(err instanceof DOMException && err.name === "NotAllowedError" ? "denied" : "camera");
      return;
    }
    if (stopped) return;
    clearTimeout(watchdog);
    try {
      worker = new Worker("/vision/pose-worker.js");
      worker.onerror = () => fail("model");
      worker.onmessage = ({ data }) => {
        if (stopped) return;
        if (data.failed) { fail("model"); return; }
        clearTimeout(watchdog);
        watchdog = setTimeout(() => fail("model"), 12000);
        if (data.ready) { void capture(); return; }
        draw(canvas, data.points);
        onReading(track(data.points, canvas.width / canvas.height, data.time));
        timer = setTimeout(capture, Math.max(0, 84 - (performance.now() - data.time)));
      };
      watchdog = setTimeout(() => fail("model"), 45000);
      worker.postMessage({ init: true });
    } catch { fail("model"); }
  }
  void start();
  return stop;
}
