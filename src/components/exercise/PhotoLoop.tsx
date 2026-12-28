"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "@/components/icons";
import { useReducedMotionConfig } from "framer-motion";
import type { Exercise } from "@/types/workout";
import { useExerciseFrames } from "./useExerciseFrames";
import { isImageUrl, isOwnPhoto, bundledThumb, ownPhotos } from "@/lib/exercise-photo";
import { MuscleMap } from "@/components/anatomy/MuscleMap";
import { useT } from "@/i18n";
import { useAppActive } from "@/lib/native/app-active";
import { EquipmentIcon } from "@/components/icons/EquipmentIcon";

const FRAME_MS = 900;

/**
 * Local illustration poses or legacy photos crossfade like a GIF so the movement
 * reads at a glance. Tap the pause button to hold a frame. Falls back to the photo bundled with
 * the app (offline, one frame), then to the equipment icon, so the box is never empty.
 * The loop teaches the movement, so it plays with Lite effects too; only the phone's own
 * reduce-motion setting starts it paused.
 */
export function PhotoLoop({ exercise, className = "" }: { exercise: Exercise; className?: string }) {
  const reduce = useReducedMotionConfig() === true;
  const t = useT();
  const { urls, illustrated, failed, onError } = useExerciseFrames(exercise);
  const frames = illustrated ? urls : urls.filter(isImageUrl).slice(0, 2);
  const [online, setOnline] = useState(true);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(!reduce);
  // The lifter's own photos are stored with the exercise, so they play without a connection.
  const sequence = frames.length > 1 && (illustrated || online || frames.every(isOwnPhoto)) && !failed;
  const frame = step % Math.max(1, frames.length);
  const moving = sequence && playing;

  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // Frames only swap while ABOT is in the foreground.
  const appActive = useAppActive();
  useEffect(() => {
    if (!moving || !appActive) return;
    const timer = setInterval(() => setStep((f) => (f + 1) % frames.length), FRAME_MS);
    return () => clearInterval(timer);
  }, [moving, appActive, frames.length]);

  // One frame: the bundled photo, or the lifter's only (start) photo.
  const bundled = ownPhotos(exercise)[0] ?? bundledThumb(exercise);

  return (
    <div className={`force-dark relative overflow-hidden bg-black ${className}`}>
      {sequence || illustrated ? (
        frames.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- dataset photos, static app without the image optimizer
          <img
            key={src}
            src={illustrated && !moving && frame !== i ? undefined : src}
            decoding="async"
            alt={frames.length === 1 ? exercise.name : i === 1 && frames.length === 3 ? t("{name}, middle position", { name: exercise.name }) : i === 0 ? t("{name}, start position", { name: exercise.name }) : t("{name}, end position", { name: exercise.name })}
            width={640}
            height={480}
            onError={onError}
            className={`absolute inset-0 size-full ${illustrated ? "object-contain pb-8" : "object-cover"} transition-opacity duration-300 motion-reduce:transition-none ${
              frame === i ? "opacity-100" : "opacity-0"
            }`}
          />
        ))
      ) : bundled ? (
        // eslint-disable-next-line @next/next/no-img-element -- bundled 128 px photo
        <img src={bundled} alt={t("{name}, start position", { name: exercise.name })} className="absolute inset-0 size-full object-cover" />
      ) : (
        // No photo of this one (the newer machines from Open Exercise Atlas): the muscles it works,
        // with its tool in the corner, the same picture every exercise has under Anatomy.
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="h-full max-h-full" style={{ aspectRatio: "1448 / 1360" }}>
            <MuscleMap primary={exercise.primaryMuscles} secondary={exercise.secondaryMuscles} width={420} />
          </div>
          <span className="absolute bottom-3 right-3 flex size-10 items-center justify-center rounded-lg bg-black/70 text-accent">
            <EquipmentIcon equipment={exercise.equipment} size={22} />
          </span>
        </div>
      )}

      {sequence && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-8">
          <span className="flex items-center gap-2" aria-live="off">
            <span aria-hidden="true" className="flex gap-1">
              {frames.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-[width,background-color] ${frame === i ? "w-4 bg-accent" : "w-1.5 bg-ink/40"}`} />
              ))}
            </span>
            <span data-testid="hero-phase" className="field-label !text-text">
              {frame === 0 ? t("Start") : frame === frames.length - 1 ? t("End") : t("Middle")}
            </span>
          </span>
          <div className="flex items-center gap-1">
            {frames.map((src, i) => {
              const label = i === 0 ? t("Start") : i === frames.length - 1 ? t("End") : t("Middle");
              return <button key={src} type="button" aria-label={t("Show {position}", { position: label })}
                aria-pressed={!playing && frame === i} className="glass-btn min-h-11 min-w-11 rounded-full text-sm font-semibold text-white"
                onClick={() => { setPlaying(false); setStep(i); }}>{i + 1}</button>;
            })}
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? t("Pause photos") : t("Play photos")}
            className="flex size-11 items-center justify-center rounded-full glass-btn text-white"
          >
            {playing ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />}
          </button>
        </div>
      )}
    </div>
  );
}

