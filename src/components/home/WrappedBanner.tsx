"use client";

import { useSettingsStore } from "@/store/useSettingsStore";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { m as motion, useReducedMotionConfig } from "framer-motion";
import { Play, X } from "@/components/icons";
import { useT } from "@/i18n";
import { buildWrapped, isWrappedSeason, type StoryData } from "@/lib/story-data";
import type { Exercise, WeightUnit, WorkoutSession } from "@/types/workout";

const Viewer = dynamic(() => import("./WrappedViewer").then(m => m.WrappedViewer), { ssr: false });
const Studio = dynamic(() => import("@/components/share/StoryCardStudio").then(m => m.StoryCardStudio), { ssr: false });

export function WrappedBanner({ sessions, now, byId, unit }: {
  sessions: WorkoutSession[];
  now: number;
  byId: Record<string, Exercise>;
  unit: WeightUnit;
}) {
  const t = useT();
  const reduce = useReducedMotionConfig();
  const [card, setCard] = useState<StoryData | null>(null);
  const [full, setFull] = useState(false);
  const [sharing, setSharing] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => () => { void audio.current?.close(); }, []);

  function openYear() {
    // Unlock sound on the banner tap, before the viewer chunk and fonts arrive.
    try {
      if (!audio.current || audio.current.state === "closed") audio.current = new AudioContext();
      const ac = audio.current;
      void ac.resume().catch(() => {});
      // Start a silent sample in the tap itself for browsers that require a user gesture.
      const unlock = ac.createBufferSource();
      unlock.buffer = ac.createBuffer(1, 1, ac.sampleRate);
      unlock.connect(ac.destination);
      unlock.start();
    } catch {
      audio.current = null;
    }
    setCard(buildWrapped(sessions, year, now, byId, unit, useSettingsStore.getState().firstDayOfWeek));
  }

  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem("abot.home.wrapped.dismissed");
    } catch {
      return null;
    }
  });
  const year = new Date(now).getFullYear();
  if (!isWrappedSeason(now) || dismissed === String(year)) return null;
  const start = new Date(year, 0, 1).getTime();
  if (!sessions.some(s => s.status === "completed" && s.startedAt >= start && s.startedAt <= now)) return null;

  const moving = !reduce && !card;

  function dismiss() {
    setDismissed(String(year));
    try {
      localStorage.setItem("abot.home.wrapped.dismissed", String(year));
    } catch {
      // The banner still closes when storage is unavailable.
    }
  }

  return (
    <>
      <div className="relative isolate overflow-hidden rounded-card border border-line bg-surface text-text">
        <motion.div aria-hidden="true"
          className="pointer-events-none absolute -right-6 top-1/2 -z-10 grid size-32 -translate-y-1/2 place-items-center rounded-full border-[7px] border-ink/15 bg-surface-2 shadow-md"
          initial={{ rotate: -20 }} animate={moving ? { rotate: [-20, 4, -20] } : { rotate: -20 }}
          transition={moving ? { duration: 5, ease: "easeInOut", repeat: Infinity } : { duration: 0 }}>
          <div className="absolute inset-1 rounded-full border-2 border-accent" />
          <span className="absolute left-4 top-6 h-2 w-7 -rotate-45 rounded-full bg-bg ring-1 ring-line-hover" />
          <span className="size-9 rounded-full border-[6px] border-line-strong bg-bg ring-4 ring-ink/10" />
          <span className="absolute bottom-6 left-4 h-2 w-7 rotate-45 rounded-full bg-bg ring-1 ring-line-hover" />
        </motion.div>
        <motion.div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-ink/10 to-transparent"
          initial={{ x: "-150%" }} animate={reduce || card ? { x: "-150%" } : { x: ["-150%", "400%", "400%"] }}
          transition={moving ? { times: [0, 0.38, 1], duration: 4.5, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }} />
        <button type="button" onClick={openYear}
          className="flex w-full flex-col items-start gap-2 py-4 pl-4 pr-24 text-left focus-visible:outline-offset-[-4px]">
          <span className="text-xl font-extrabold leading-tight tracking-tight">ABOT <span className="text-accent">Wrapped</span> {year}</span>
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Play size={15} aria-hidden="true" className="text-accent" />
            {t("Watch your year")}
          </span>
        </button>
        <button type="button" onClick={dismiss} aria-label={t("Dismiss ABOT Wrapped")}
          className="absolute right-0 top-0 grid size-11 place-items-center">
          <span className="rounded-full bg-surface p-1 text-text shadow-sm ring-1 ring-line"><X size={18} aria-hidden="true" /></span>
        </button>
      </div>
      {card && !sharing && (
        <Viewer card={card} sessions={sessions} byId={byId} audio={audio}
          onClose={() => { void audio.current?.suspend(); setCard(null); }}
          onShare={edition => { setFull(edition); void audio.current?.suspend(); setSharing(true); }} />
      )}
      {card && sharing && <Studio open initialFull={full} startWithSlides data={card} onClose={() => { setSharing(false); setCard(null); }} />}
    </>
  );
}
