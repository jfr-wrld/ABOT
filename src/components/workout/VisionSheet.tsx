"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Minus, Plus, ShieldCheck, Timer, VolumeOn } from "@/components/icons";
import { illustrationFrames } from "@/lib/exercise-photo";
import { analyze, MAX_SECONDS, recordSet, type Clip, type Report } from "@/lib/vision/recording";
import { VisionCoach } from "./VisionCoach";
import { VisionReplay } from "./VisionReplay";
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
    case "record": return t("Recording failed. Try Live or log manually.");
    case "analysis": return t("Analysis interrupted. Retry or enter reps manually.");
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
  const [stage, setStage] = useState<"setup" | "live" | "analyzing" | "review">("setup");
  const available = typeof MediaRecorder !== "undefined";
  const [record, setRecord] = useState(available);
  const [elapsed, setElapsed] = useState<number>();
  const [clip, setClip] = useState<(Clip & { url: string })>();
  const url = useRef<string | undefined>(undefined);
  const recording = useRef<ReturnType<typeof recordSet> | undefined>(undefined);
  const [report, setReport] = useState<Report>();
  const [progress, setProgress] = useState(0);
  const playback = useRef<HTMLVideoElement>(null);
  const [back, setBack] = useState(false);
  const [voice, setVoice] = useState(false);
  const [voiceMissing, setVoiceMissing] = useState(false);
  const [reading, setReading] = useState<Reading>();
  const [issue, setIssue] = useState<Issue>();
  const [draft, setDraft] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const result = record ? report?.result : reading?.result;
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); }, []);
  function discardClip() {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = undefined;
    setClip(undefined);
    setReport(current => current && { ...current, samples: [], markers: [] });
  }
  function analyzeClip() {
    setIssue(undefined);
    setProgress(0);
    setDraft("");
    setReport(undefined);
    setStage("analyzing");
  }
  useEffect(() => {
    if (stage !== "analyzing" || !playback.current || !clip) return;
    let stop: (() => void) | undefined;
    function fail() {
      stop?.();
      setIssue("analysis");
      setStage("review");
    }
    try {
      stop = analyze(playback.current, id, setProgress, next => {
        setReport(next);
        setDraft(String(next.result?.detected ?? 0));
        setStage("review");
      }, fail);
    } catch { queueMicrotask(fail); }
    const unsubscribe = onAppPause(fail);
    window.addEventListener("pagehide", fail);
    return () => {
      stop?.();
      unsubscribe();
      window.removeEventListener("pagehide", fail);
    };
  }, [stage, clip, id]);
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
      recording.current?.discard();
    }
    function begin(stream: MediaStream) {
      try {
        recording.current = recordSet(stream, setElapsed, captured => {
          url.current = URL.createObjectURL(captured.blob);
          setClip({ ...captured, url: url.current });
          analyzeClip();
        }, () => fail("record"));
      } catch { fail("record"); }
    }
    const stop = openCamera(video.current, canvas.current, id, back ? "environment" : "user", next => {
      const now = performance.now();
      if (record) {
        if (speaker && next.countdown && lastSpoken !== next.countdown) {
          const line = new SpeechSynthesisUtterance(String(next.countdown));
          line.voice = speaker;
          speechSynthesis.speak(line);
          lastSpoken = next.countdown;
        }
        setReading(next);
        return;
      }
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
    }, fail, record ? begin : undefined);
    function pause() {
      recording.current?.discard();
      stop();
      fail("paused");
    }
    const unsubscribe = onAppPause(pause);
    window.addEventListener("pagehide", pause);
    return () => {
      unsubscribe();
      window.removeEventListener("pagehide", pause);
      stop();
      recording.current?.discard();
      recording.current = undefined;
      if (speaker) window.speechSynthesis.cancel();
    };
  }, [stage, id, back, t, voice, record]);

  function start() {
    setElapsed(undefined);
    setReport(undefined);
    setDraft("");
    setReading(undefined);
    setIssue(undefined);
    setStage("live");
  }
  const illustration = illustrationFrames({ id, media: {} })?.[0];
  const count = Number(draft) || 0;
  const valid = /^[1-9]\d{0,2}$/.test(draft);
  return <Sheet open title="ABOT Vision · Beta" onClose={close}
    footer={stage === "setup" ? <Button className="w-full" variant="primary" onClick={start}><Camera size={20} aria-hidden="true" />{t("Start camera")}</Button>
      : stage === "analyzing" ? <Button className="w-full" onClick={() => setStage("review")}>{t("Stop analysis")}</Button>
      : stage === "live" && record ? <Button className="w-full" variant="primary"
        onClick={() => elapsed == null ? setStage("setup") : recording.current?.finish()}>
        {elapsed == null ? t("Cancel") : t("Stop and analyze")}</Button>
      : stage === "live" ? <Button className="w-full" variant="primary" onClick={() => {
        setDraft(String(result?.detected ?? 0));
        setStage("review");
      }}>{t("Review reps")}</Button>
      : <div className="flex gap-2">
        <Button onClick={() => { discardClip(); setStage("setup"); }}>{t("Try again")}</Button>
        <Button className="flex-1" variant="primary" disabled={!valid} onClick={() => {
          apply(Number(draft), Number(draft) === result?.detected ? result : undefined);
        }}>{t("Use reps")}</Button>
      </div>}>
    <div className="flex items-center gap-3">
      {stage === "setup" && illustration &&
        <span aria-hidden="true" className="size-20 shrink-0 rounded-xl bg-white bg-contain bg-center bg-no-repeat"
          style={{ backgroundImage: `url("${illustration}")` }} />}
      <div>
        <p className="font-bold">{title}</p>
        {stage === "setup" && <p className="mt-1 text-sm text-text-muted">{guidance(id,t)}</p>}
      </div>
    </div>
    {stage === "setup" && <>
      {available && <div className="mt-3 flex gap-1 rounded-2xl bg-well p-1">
        {[true, false].map(value => <button type="button" key={String(value)} aria-pressed={record === value}
          onClick={() => setRecord(value)} className="min-h-11 flex-1 rounded-xl px-2 text-sm font-bold aria-pressed:bg-surface aria-pressed:text-accent-text">
          {value ? t("Record & analyze") : t("Live")}
        </button>)}
      </div>}
      {record && <p className="mt-3 text-sm">{t("After a 3-second countdown, record up to 2 minutes without audio. Analysis runs on this device.")}</p>}
      <p className="my-4 flex items-center gap-3 text-sm"><Timer size={20} aria-hidden="true" className="shrink-0" />{t("Keep the phone steady and hold your starting position for one second.")}</p>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-well p-1">
        {[false,true].map(rear => <button key={String(rear)} type="button" aria-pressed={back === rear}
          className={`flex min-h-11 items-center justify-center gap-1 rounded-xl px-1 text-sm font-semibold ${back === rear ? "raised" : "text-text-muted"}`}
          onClick={()=>setBack(rear)}>
          {back === rear && <Check size={16} aria-hidden="true" />}
          {rear ? t("Rear camera") : t("Front camera")}
        </button>)}
      </div>
      <label className="my-2 flex min-h-12 items-center gap-3 text-sm font-semibold">
        <VolumeOn size={20} aria-hidden="true" />{t("Spoken feedback")}
        <input type="checkbox" className="peer sr-only" checked={voice} onChange={e => {
          const missing = e.target.checked && !localVoice(t.lang);
          setVoiceMissing(missing);
          setVoice(e.target.checked && !missing);
        }} />
        <span aria-hidden="true" className="ml-auto flex h-7 w-12 items-center rounded-full bg-ink/20 p-1 peer-checked:justify-end peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-text">
          <span className={`size-5 rounded-full shadow ${voice ? "bg-on-accent" : "bg-surface"}`} />
        </span>
      </label>
      {voiceMissing && <p role="status" className="text-sm">{t("No offline voice for this language.")}</p>}
      <details className="border-t border-line text-xs text-text-muted">
        <summary className="min-h-11 cursor-pointer py-3"><ShieldCheck className="mr-1 inline" size={16} aria-hidden="true" />{record ? t("Temporary video · No upload") : t("On device · No video saved")}</summary>
        <p>{record ? t("Closing review clears the temporary video.") : t("Video stays on this device and is not recorded. Only approved set results are saved.")}</p>
        <p className="mt-2">{t("Estimates depend on camera angle. Vision cannot verify that a movement is safe.")}</p>
      </details>
    </>}
    {stage === "live" && <>
      <div className={`relative mt-3 overflow-hidden rounded-card bg-black ${back ? "" : "-scale-x-100"}`}>
        <video ref={video} muted playsInline className="h-[min(40dvh,420px)] w-full object-contain" />
        <canvas aria-hidden="true" ref={canvas} className="pointer-events-none absolute inset-0 size-full object-contain" />
      </div>
      {elapsed != null ? <div role="status" className="num my-3 flex items-center gap-2 text-lg font-bold">
        <span className="size-3 rounded-full bg-failure" />{t("Recording")} · {elapsed} / {MAX_SECONDS} s
      </div> : reading?.countdown ? <p role="status" className="num py-2 text-center text-5xl font-bold">{reading.countdown}</p> : <>
      {reading?.calibration != null ? <div className="my-2">
        <p className="flex justify-between text-sm font-semibold">{t("Camera setup")}
          {result && <span>{t.n(result.detected, "{n} rep", "{n} reps")}</span>}
        </p>
        <progress aria-label={t("Camera setup")} className="block mt-2 h-2 w-full accent-accent" value={reading.calibration} max={1} />
      </div> : <div className="num my-2 flex items-center justify-between gap-2 font-bold">
        <span className="text-3xl tracking-tight">{t.n(result?.detected ?? 0, "{n} rep", "{n} reps")}</span>
        {reading?.angle != null && <span className="text-text-muted">{label} {reading.angle}°</span>}
      </div>}
      <p role="status" className="min-h-12 text-base font-semibold">{reading ? cueText(reading.cue, t) : t("Starting camera and pose detection…")}</p>
      </>}
    </>}
    {stage === "analyzing" && clip && <>
      <video ref={playback} src={clip.url} muted playsInline disableRemotePlayback className="mt-3 h-[min(36dvh,380px)] w-full rounded-card bg-black object-contain" />
      <p role="status" className="my-3 text-sm font-semibold">{t("Analyzing movement…")} {Math.min(99, Math.floor(100 * progress / clip.seconds))}%</p>
      <progress aria-label={t("Analyzing movement…")} className="w-full accent-accent" value={progress} max={clip.seconds} />
    </>}
    {stage === "review" && <>
      {clip && <VisionReplay clip={clip} url={clip.url} report={report} remove={discardClip}
        retry={analyzeClip} describe={cue => cueText(cue,t)} />}
      {clip && report && count === result?.detected && <VisionCoach report={report} exercise={id} url={clip.url} />}
      {issue && <p role="alert" className="mt-3 text-sm">{issueText(issue, t)}</p>}
      <div className="my-3 flex items-center justify-between gap-2">
        <label htmlFor="vision-count" className="text-sm font-semibold">{t("Reps to use")}</label>
        <div className="flex items-center gap-2">
          <button type="button" className="raised grid size-11 place-items-center rounded-full disabled:opacity-40" aria-label={t("Subtract one rep")}
            disabled={count <= 1} onClick={()=>setDraft(String(count-1))}><Minus size={18} aria-hidden="true" /></button>
          <input id="vision-count" className="num h-14 w-[4.5rem] rounded-xl bg-well text-center text-3xl font-bold"
            inputMode="numeric" value={draft} onFocus={e=>e.target.select()}
            onChange={e=>{if (/^\d{0,3}$/.test(e.target.value)) setDraft(e.target.value);}} />
          <button type="button" className="raised grid size-11 place-items-center rounded-full disabled:opacity-40" aria-label={t("Add one rep")}
            disabled={count >= 999} onClick={()=>setDraft(String(count+1))}><Plus size={18} aria-hidden="true" /></button>
        </div>
      </div>
      {result && count !== result.detected && <button type="button" className="min-h-11 text-sm font-semibold underline"
        onClick={()=>setDraft(String(result.detected))}>{t("Restore detected count ({n})",{n:result.detected})}</button>}
      {result && count === result.detected && <div className="panel my-3 space-y-3 p-3 text-sm">
        <dl className="grid grid-cols-2 gap-3">
          <div><dt className="text-xs text-text-muted">{label} · {t("Average range")}</dt><dd className="num text-xl font-bold">{result.range}°</dd></div>
          <div><dt className="text-xs text-text-muted">{t("Out and back")}</dt><dd className="num text-xl font-bold">{(result.outMs / 1000).toFixed(1)}s / {(result.backMs / 1000).toFixed(1)}s</dd></div>
        </dl>
        <VisionDetails result={result} review />
      </div>}
      {!result && !issue && !count && <p className="my-3 text-sm">{t("No complete reps detected.")}</p>}
      <p className="mt-3 text-sm text-text-muted">{result && Number(draft) !== result.detected
        ? t("Changing reps keeps only your count.") : t("Check the set before marking it done.")}</p>
    </>}
  </Sheet>;
}
