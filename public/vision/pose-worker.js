/* global Vision, importScripts */
// A classic worker keeps synchronous inference off the UI thread. Limit the
// runtime to local assets even in Capacitor, which has no HTTP CSP headers.
const local = (url) => {
  const target = new URL(url instanceof Request ? url.url : url, self.location.href);
  if (target.origin !== self.location.origin || !target.pathname.startsWith("/vision/")) {
    throw new Error("Non-local Vision request blocked");
  }
  return target.href;
};
const fetchAsset = self.fetch.bind(self);
self.fetch = async (url, options) => fetchAsset(local(url), options);
const open = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method, url, ...args) {
  return open.call(this, method, local(url), ...args);
};
let pose;
self.onmessage = async ({ data }) => {
  try {
    if (data.init) {
      importScripts("/vision/runtime/vision_bundle.js");
      const files = await Vision.FilesetResolver.forVisionTasks("/vision/runtime");
      pose = await Vision.PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/vision/pose_landmarker_lite.task", delegate: "CPU" },
        runningMode: "VIDEO", numPoses: 1, minPoseDetectionConfidence: 0.6,
        minPosePresenceConfidence: 0.6, minTrackingConfidence: 0.6,
      });
      self.postMessage({ ready: true });
    } else {
      const result = pose.detectForVideo(data.frame, data.time);
      self.postMessage({ points: result.landmarks[0] ?? [], time: data.time });
    }
  } catch (error) {
    self.postMessage({ failed: true, reason: String(error) });
  } finally {
    data.frame?.close();
  }
};
