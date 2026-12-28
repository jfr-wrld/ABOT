"use client";

import { useEffect, useRef, useState } from "react";
import { VisionDetails } from "./VisionDetails";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useT, type T } from "@/i18n";
import { onAppPause } from "@/lib/native/app-active";
import { openCamera, type Issue } from "@/lib/vision/camera";
import { movements, type Movement, type Reading, type VisionResult, type Cue } from "@/lib/vision/tracker";

function cueText(cue: Cue, t: T) {
  switch (cue) {
    case "side": return t("Turn sideways to the camera.");
    case "front": return t("Face the camera with both shoulders visible.");
    case "center": return t("Move toward the center of the frame.");
    case "hold": return t("Hold still for one second.");
    case "start": return t("Get into the starting position.");
    case "frame": return t("Step into view and keep your joints visible.");
    case "ready": return t("Ready to move");
    case "moving": return t("Tracking movement");
    case "return": return t("Return to the starting position.");
    case "partial": return t("Partial movement, not counted.");
    case "fast": return t("Too fast to count reliably.");
    case "steady": return t("Rep counted");
    case "line": return t("Check your hip alignment.");
    case "level": return t("Check left and right arm positions.");
  }
}

function issueText(issue: Issue, t: T) {
  switch (issue) {
    case "denied": return t("Allow camera access in settings, then try again.");
    case "camera": return t("Camera unavailable. Close other camera apps or log manually.");
    case "model": return t("Vision could not load. Check your connection and browser support.");
    case "paused": return t("Camera stopped while the app was in the background.");
  }
}

function guidance(id: Movement, t: T) {
  switch (movements[id].kind) {
    case "push": return t("Side view. Keep shoulders, elbows, hips and feet in frame.");
    case "squat": return t("Side view. Stand tall with hips, knees and ankles visible.");
    case "lunge": return t("Side view. Start standing. Each return to standing counts once.");
    case "curl": return t("Face the camera. Curl both arms together from arms down.");
    case "pull": return t("Face the camera. Start hanging with arms extended. Keep both hands and elbows visible.");
    case "press": return t("Face the camera. Start with elbows bent and weights at shoulder height. Keep both hands in view overhead.");
    case "raise": return t("Face the camera. Start with arms down. Keep both elbows in frame.");
  }
}

function localVoice(lang: string) {
  return window.speechSynthesis?.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith(lang));
}

export default function VisionSheet({ id, title, close, apply }: {
  id: Movement; title: string; close: () => void; apply: (reps: number, metrics?: VisionResult) => void;
}) {
  const t = useT();
  const [stage, setStage] = useState<"setup" | "live" | "review">("setup");
  const [back, setBack] = useState(false);
  const [voice, setVoice] = useState(false);
  const [voiceMissing, setVoiceMissing] = useState(false);
  const [reading, setReading] = useState<Reading>();
  const [issue, setIssue] = useState<Issue>();
  const [draft, setDraft] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const result = reading?.result;
  const joint = movements[id].joint;
  const label = joint === "knee" ? t("Knee") : joint === "elbow" ? t("Elbow") : t("Shoulder");

  useEffect(() => {
    if (stage !== "live" || !video.current || !canvas.current) return;
    let lastRep = 0, holdUntil = 0, lastSpoken = -Infinity;
    let lastCue: Cue | undefined;
    let calibrating = true;
    const speaker = voice && localVoice(t.lang);
    function fail(reason: Issue) {
      setIssue(reason);
      setStage("review");
      setDraft(String(lastRep));
    }
    const stop = openCamera(video.current, canvas.current, id, back ? "environment" : "user", next => {
      const now = performance.now();
      const count = next.result?.detected ?? 0;
      const counted = count > lastRep;
      const warning = ["line", "level", "partial", "fast"].includes(next.cue);
      const ready = calibrating && next.calibration == null && next.cue === "ready";
      calibrating = next.calibration != null;
      if (speaker && (ready || counted || (warning && now - lastSpoken > 4000)) && !speechSynthesis.speaking) {
        const line = new SpeechSynthesisUtterance(counted ? String(count) : cueText(next.cue, t));
        line.voice = speaker;
        line.lang = speaker.lang;
        speechSynthesis.speak(line);
        lastSpoken = now;
      }
      lastRep = count;
      if (calibrating || ready || counted || warning || next.cue === "frame" || now >= holdUntil) {
        lastCue = next.cue;
        holdUntil = now + (warning || counted ? 850 : 0);
      }
      setReading({ ...next, cue: lastCue ?? next.cue });
    }, fail);
    function pause() {
      stop();
      fail("paused");
    }
    const unsubscribe = onAppPause(pause);
    window.addEventListener("pagehide", pause);
    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", pause);
      stop();
      if (speaker) window.speechSynthesis.cancel();
    };
  }, [stage, id, back, t, voice]);

  function start() {
    setReading(undefined);
    setIssue(undefined);
    setStage("live");
  }
  const valid = /^[1-9]\d{0,2}$/.test(draft);
  return <Sheet open title="ABOT Vision · Beta" onClose={close}
    footer={stage === "setup" ? <Button className="w-full" variant="primary" onClick={start}>{t("Start camera")}</Button>
      : stage === "live" ? <Button className="w-full" variant="primary" onClick={() => {
        setDraft(String(result?.detected ?? 0));
        setStage("review");
      }}>{t("Review reps")}</Button>
      : <div className="flex gap-2">
        <Button onClick={() => setStage("setup")}>{t("Try again")}</Button>
        <Button className="flex-1" variant="primary" disabled={!valid} onClick={() => {
          apply(Number(draft), Number(draft) === result?.detected ? result : undefined);
        }}>{t("Use reps")}</Button>
      </div>}>
    <p className="font-semibold">{title}</p>
    {stage === "setup" && <>
      <p className="mt-3 text-sm">{guidance(id, t)}</p>
      <p className="mt-2 text-sm text-text-muted">{t("Keep the phone steady and hold your starting position for one second.")}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button aria-pressed={!back} variant={!back ? "primary" : "secondary"} onClick={() => setBack(false)}>{t("Front camera")}</Button>
        <Button aria-pressed={back} variant={back ? "primary" : "secondary"} onClick={() => setBack(true)}>{t("Rear camera")}</Button>
      </div>
      <label className="mt-2 flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-5" checked={voice} onChange={e => {
          const missing = e.target.checked && !localVoice(t.lang);
          setVoiceMissing(missing);
          setVoice(e.target.checked && !missing);
        }} />{t("Spoken feedback")}
      </label>
      {voiceMissing && <p role="status" className="text-sm">{t("No offline voice for this language.")}</p>}
      <p className="mt-3 text-sm text-text-muted">{t("Video stays on this device and is not recorded. Only approved set results are saved.")}</p>
      <p className="mt-2 text-xs text-text-muted">{t("Estimates depend on camera angle. Vision cannot verify that a movement is safe.")}</p>
    </>}
    {stage === "live" && <>
      <div className={`relative mt-3 overflow-hidden rounded-card bg-black ${back ? "" : "-scale-x-100"}`}>
        <video ref={video} muted playsInline className="max-h-[43dvh] w-full object-contain" />
        <canvas aria-hidden="true" ref={canvas} className="pointer-events-none absolute inset-0 size-full object-contain" />
      </div>
      {reading?.calibration != null ? <div className="my-2">
        <p className="flex justify-between text-sm font-semibold">{t("Camera setup")}
          {result && <span>{t.n(result.detected, "{n} rep", "{n} reps")}</span>}
        </p>
        <progress aria-label={t("Camera setup")} className="block mt-2 h-2 w-full accent-accent" value={reading.calibration} max={1} />
      </div> : <div className="num my-2 flex justify-between text-lg font-bold">
        <span>{t.n(result?.detected ?? 0, "{n} rep", "{n} reps")}</span>
        {reading?.angle != null && <span>{label} {reading.angle}°</span>}
      </div>}
      <p role="status" className="min-h-11 text-sm">{reading ? cueText(reading.cue, t) : t("Starting camera and pose detection…")}</p>
    </>}
    {stage === "review" && <>
      {issue && <p role="alert" className="mt-3 text-sm">{issueText(issue, t)}</p>}
      {result ? <div className="panel my-3 space-y-2 p-3 text-sm">
        <p>{t("Detected reps")} <strong>{result.detected}</strong></p>
        <p>{label} · {t("Average range")} <strong>{result.range}°</strong></p>
        <p>{t("Out and back")} <strong>{(result.outMs / 1000).toFixed(1)}s / {(result.backMs / 1000).toFixed(1)}s</strong></p>
        <VisionDetails result={result} review />
      </div> : !issue && <p className="my-3 text-sm">{t("No complete reps detected.")}</p>}
      <label className="mt-3 flex items-center justify-between text-sm font-semibold">{t("Reps to use")}
        <input className="num h-12 w-24 rounded-xl bg-well text-center text-xl" inputMode="numeric" value={draft}
          onChange={e => { if (/^\d{0,3}$/.test(e.target.value)) setDraft(e.target.value); }} />
      </label>
      <p className="mt-3 text-sm text-text-muted">{result && Number(draft) !== result.detected
        ? t("Changing reps keeps only your count.") : t("Check the set before marking it done.")}</p>
    </>}
  </Sheet>;
}
