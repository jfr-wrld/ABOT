"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { saveFile } from "@/lib/native/files";
import { draw } from "@/lib/vision/camera";
import { sampleAt, type Clip, type Report } from "@/lib/vision/recording";
import type { Cue } from "@/lib/vision/tracker";

export function VisionReplay({ clip, url, report, remove, retry, describe }: {
  clip: Clip; url: string; report?: Report; remove: () => void; retry: () => void;
  describe: (cue: Cue) => string;
}) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [speed, setSpeed] = useState(1);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [angle, setAngle] = useState<number>();
  const [unplayable, setUnplayable] = useState(false);
  useEffect(() => {
    const el = video.current!, overlay = canvas.current!;
    let raf = 0;
    function paint() {
      cancelAnimationFrame(raf);
      if (el.videoWidth && (overlay.width !== el.videoWidth || overlay.height !== el.videoHeight)) {
        overlay.width = el.videoWidth;
        overlay.height = el.videoHeight;
      }
      const sample = sampleAt(report?.samples ?? [], el.currentTime * 1000);
      draw(overlay, sample?.points ?? []);
      setAngle(sample?.angle);
      if (!el.paused && !el.ended) raf = requestAnimationFrame(paint);
    }
    const events = ["loadeddata","play","seeked","pause","ended"];
    events.forEach(event => el.addEventListener(event, paint));
    paint();
    return () => {
      cancelAnimationFrame(raf);
      events.forEach(event => el.removeEventListener(event, paint));
    };
  }, [report]);
  async function save() {
    setSaving("saving");
    try {
      await saveFile(clip.blob, "abot-vision-" + Date.now() + (clip.blob.type.includes("mp4") ? ".mp4" : ".webm"));
      setSaving("saved");
    } catch { setSaving("error"); }
  }
  return <div className="mt-3 space-y-2">
    <div className="relative overflow-hidden rounded-card bg-black">
      <video className="h-[min(36dvh,380px)] w-full object-contain" ref={video} src={url} controls muted playsInline
        disablePictureInPicture controlsList="nofullscreen nodownload noremoteplayback" disableRemotePlayback
        onError={() => setUnplayable(true)} onRateChange={e => setSpeed(e.currentTarget.playbackRate)} />
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-contain" />
      {angle != null && <span className="num pointer-events-none absolute left-2 top-2 rounded-lg bg-black/70 px-2 py-1 font-bold text-white">{angle}°</span>}
    </div>
    {unplayable && <p role="alert">{t("Replay unavailable.")}</p>}
    <div className="flex items-center gap-1 rounded-xl bg-well p-1">
      {[0.25,0.5,1].map(rate => <button key={rate} type="button" aria-pressed={speed === rate}
        className="min-h-11 flex-1 rounded-lg text-sm font-bold aria-pressed:bg-surface aria-pressed:text-accent-text"
        onClick={() => { if (video.current) video.current.playbackRate = rate; }}>{rate}×</button>)}
    </div>
    {!!report?.markers.length && <div className="flex gap-2 overflow-x-auto pb-1">
      {report.markers.map(({ ms, cue, rep }, i) => <button key={i} type="button"
        className="min-h-11 shrink-0 rounded-xl border border-line px-3 text-xs font-semibold"
        onClick={() => {
          const el = video.current!;
          el.currentTime = ms / 1000;
          void el.play().catch(() => setUnplayable(true));
        }}>{rep ? t("Rep {n}", { n: rep }) : describe(cue)} · {(ms / 1000).toFixed(1)}s</button>)}
    </div>}
    <div className="flex flex-wrap justify-between gap-1 text-xs font-semibold">
      <button type="button" disabled={saving === "saving" || saving === "saved"} className="min-h-11 text-accent-text" onClick={save}>
        {saving === "saved" ? t("Copy exported") : saving === "saving" ? t("Saving…") : t("Save original")}
      </button>
      <button type="button" className="min-h-11" onClick={retry}>{t("Analyze again")}</button>
      <button type="button" className="min-h-11 text-failure" onClick={remove}>{t("Discard clip")}</button>
    </div>
    {saving === "error" && <p role="alert">{t("Could not save video.")}</p>}
    <p className="text-xs text-text-muted">{t("Closing review clears the temporary video.")}</p>
  </div>;
}
