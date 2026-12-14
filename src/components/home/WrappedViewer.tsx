"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useReducedMotionConfig } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play, VolumeOff, VolumeOn, X } from "@/components/icons";
import { muscleLabel } from "@/components/exercise/MuscleTags";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useT } from "@/i18n";
import { countSets, formatDuration, sessionDurationSec, sessionVolume } from "@/lib/calc";
import { formatVolume } from "@/lib/units";
import { wrappedFrequency, type StoryData } from "@/lib/story-data";
import { loadStoryFonts, renderWrappedSlides, STORY_HEIGHT, STORY_WIDTH, type StoryFonts } from "@/lib/story-exporter";
import { WrappedEdition, useWrappedScore } from "@/components/share/WrappedEdition";
import { insightCard } from "@/lib/wrapped-copy";
import { COUNT_IN, SAMPLE_RATE, timeline, slideAt, settledTime } from "@/lib/wrapped-audio";
import type { Exercise, WorkoutSession } from "@/types/workout";

type Year = { card: StoryData; sessions: WorkoutSession[]; byId: Record<string, Exercise> };
const control = "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10";
const primary = "min-h-11 rounded-full bg-accent-solid px-4 text-sm font-bold text-black";

export function WrappedViewer({ card, sessions, byId, audio, onClose, onShare }: Year & {
  audio: RefObject<AudioContext | null>;
  onClose: () => void;
  onShare: (full: boolean) => void;
}) {
  const t = useT();
  const reduce = useReducedMotionConfig();
  const accent = useSettingsStore(s => s.accentColor);
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const [fonts, setFonts] = useState<StoryFonts>();
  const [slide, setSlide] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [log, setLog] = useState(false);
  const [sound, setSound] = useState(true);
  const [full, setFull] = useState(true);
  const score = useWrappedScore(full);
  const { seconds, starts, order } = timeline(full);
  const total = order.length;
  const [seek, setSeek] = useState(0);
  const intro = slide < 0;
  const done = slide === total;
  const playing = !paused && !log && !done;
  const current = Math.min(slide, total - 1);
  const titles = [t("Workouts"), t("Duration"), t("Total volume"), card.wrapped?.favorite ? t("Most frequent exercise") : t("Sets"), t("Top training day"), t("Top muscle group"), t("Personal records"), t("Year in review")];

  const category = order[current];
  const extra = insightCard(card, category);
  const title = extra?.title ?? titles[category] ?? card.title;

  function go(next: number) {
    elapsed.current = next < 0 ? 0 : starts[next] ?? seconds;
    setSeek(n => n + 1);
    setLog(false);
    setPaused(false);
    setSlide(Math.max(-1, Math.min(next, total)));
  }

  useEffect(() => {
    dialog.current?.showModal();
    void loadStoryFonts().then(setFonts);
    const hide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!fonts || !ctx || !score) return;
    const ac = audio.current;
    // resume() may still be pending when fonts and music finish loading. Queue the
    // score now so both the first frame and the music advance on the same clock.
    const clock = playing && sound && ac && ac.state !== "closed" ? ac : null;
    const now = () => clock ? clock.currentTime : performance.now() / 1000;
    const start = now() - elapsed.current;
    const source = clock?.createBufferSource();
    if (source && clock) {
      source.buffer = clock.createBuffer(1, score.length, SAMPLE_RATE);
      source.buffer.getChannelData(0).set(score);
      source.connect(clock.destination);
      source.start(0, elapsed.current);
    }
    let frame = 0;
    let last = slideAt(elapsed.current, full);
    const paint = () => {
      const time = playing ? Math.min(seconds, now() - start) : elapsed.current;
      const index = slideAt(time, full);
      if (time >= seconds) setSlide(total);
      else if (last !== index) setSlide(index);
      last = index;
      elapsed.current = time;
      const settled = index >= 0 && (reduce || !playing);
      renderWrappedSlides(ctx, card, { preset: "wrapped", photo: null, grayscale: false, overlay: 0.55, accent },
        fonts, settled ? settledTime(index, full) : reduce && full && time < COUNT_IN ? 8 : time, full);
      if (playing && time < seconds) frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(frame);
      source?.stop();
      source?.disconnect();
    };
  }, [accent, audio, card, fonts, playing, reduce, score, seek, sound, seconds, total, full]);

  return (
    <dialog ref={dialog} aria-label={card.title} onClose={onClose}
      onCancel={e => { if (log) { e.preventDefault(); setLog(false); } }}
      onPointerDownCapture={() => {
        if (sound && audio.current?.state === "suspended") void audio.current.resume().catch(() => {});
      }}
      onKeyDown={e => {
        if (log || e.target instanceof HTMLSelectElement) return;
        if (e.key === "ArrowRight" && !done) go(slide + 1);
        if (e.key === "ArrowLeft" && slide > 0) go(slide - 1);
      }}
      className="force-dark m-0 h-dvh max-h-dvh w-full max-w-none bg-black p-0 text-white backdrop:bg-black">
      <div className="relative flex h-full w-full flex-col">
        <header className="absolute inset-x-0 top-0 z-10 flex items-center gap-1 bg-gradient-to-b from-black/85 to-transparent px-2 pt-[env(safe-area-inset-top)] pb-2">
          <span aria-live="polite" className="mr-auto pl-2 text-xs font-semibold tabular-nums">
            {intro ? t("Countdown") : t("Slide {n} of {total}", { n: current + 1, total })}
          </span>
          {!log && !done && <WrappedEdition full={full} select={value => { setFull(value); go(-1); }} />}
          <button type="button" className={control} aria-label={t("Music and effects")} aria-pressed={sound}
            onClick={() => { if (!sound) void audio.current?.resume().catch(() => {}); setSound(!sound); }}>
            {sound ? <VolumeOn size={18} /> : <VolumeOff size={18} />}
          </button>
          <button type="button" className={control} aria-label={t("Close")} onClick={onClose}><X size={20} /></button>
        </header>
        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          {(!fonts || !score) && <span role="status" className="absolute text-sm">{t("Loading ABOT")}</span>}
          <canvas ref={canvas} role="img" aria-label={intro ? t("Countdown") : title} width={STORY_WIDTH} height={STORY_HEIGHT}
            className="h-full w-full object-contain" />
          {!log && (
            <div className="absolute inset-0 flex" aria-hidden="true">
              <button type="button" tabIndex={-1} className="w-1/4" disabled={slide <= 0} aria-label={t("Previous slide")} onClick={() => go(slide - 1)} />
              <button type="button" tabIndex={-1} className="flex-1" aria-label={t("Open training log")} onClick={() => intro ? go(0) : setLog(true)} />
              <button type="button" tabIndex={-1} className="w-1/4" disabled={done} aria-label={slide === total - 1 ? t("Finish story") : t("Next slide")} onClick={() => go(slide + 1)} />
            </div>
          )}
          {log && <TrainingLog card={card} byId={byId} sessions={sessions} title={title} index={category} />}
        </div>
        <footer className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-black/90 to-transparent pt-4 pb-[max(8px,env(safe-area-inset-bottom))]">
          {log ? <button type="button" className={primary} onClick={() => setLog(false)}>{t("Back to story")}</button>
            : done ? <>
              <button type="button" className="min-h-11 px-3 text-sm font-semibold" onClick={() => go(-1)}>{t("Watch again")}</button>
              <button type="button" className={primary} onClick={() => onShare(full)}>{t("Share story")}</button>
            </> : <>
              <button type="button" disabled={slide <= 0} className={control + " disabled:opacity-30"} aria-label={t("Previous slide")} onClick={() => go(slide - 1)}><ChevronLeft size={18} /></button>
              <button type="button" className={control} aria-label={paused ? t("Play slideshow") : t("Pause slideshow")} onClick={() => setPaused(!paused)}>
                {paused ? <Play size={18} /> : <Pause size={18} />}
              </button>
              <button type="button" className={primary} onClick={() => intro ? go(0) : setLog(true)}>{intro ? t("Skip intro") : t("Open training log")}</button>
              <button type="button" className={control} aria-label={slide === total - 1 ? t("Finish story") : t("Next slide")} onClick={() => go(slide + 1)}><ChevronRight size={18} /></button>
            </>}
        </footer>
      </div>
    </dialog>
  );
}

function TrainingLog({ card, sessions, byId, title, index }: Year & { title: string; index: number }) {
  const t = useT();
  const logged = sessions.filter(s => s.status === "completed" && s.startedAt >= card.startedAt && s.startedAt <= card.endedAt)
    .sort((a, b) => b.startedAt - a.startedAt);
  const extra = insightCard(card, index);
  const rows = extra ? extra.rows.map(([name, value], i) => [String(i), name, value])
    : index === 3 && card.wrapped?.favorite
    ? [...wrappedFrequency(logged, byId)].sort(([a, n], [b, m]) => m - n || a.localeCompare(b))
      .map(([id, n]) => [id, byId[id].name, t.n(n, "{n} workout", "{n} workouts")])
    : index === 4 ? (card.wrapped?.weekdays ?? []).map((n, i) => [String(i), new Date(2023, 0, 1 + i).toLocaleString(t.locale, { weekday: "long" }), t.n(n, "{n} workout", "{n} workouts")])
    : index === 5 ? card.muscles.map(m => [m.muscle, muscleLabel(m.muscle, t), t.n(m.sets, "{n} set", "{n} sets")])
    : index === 6 ? (card.wrapped?.records ?? []).map(r => [r.id, new Date(r.date).toLocaleDateString(t.locale) + " · " + logged.find(s => s.id === r.id)?.name, t.n(r.count, "{n} personal record", "{n} personal records")])
    : index === 7
      ? (card.wrapped?.months ?? []).map((n, i) => [String(i), new Date(2020, i, 1).toLocaleString(t.locale, { month: "long" }), t.n(n, "{n} workout", "{n} workouts")])
      : logged.map(s => [s.id, new Date(s.startedAt).toLocaleDateString(t.locale, { day: "numeric", month: "short" }) + " · " + s.name,
        index === 1 ? formatDuration(sessionDurationSec(s)) : index === 2 ? formatVolume(sessionVolume(s, byId), card.unit, t.locale)
          : t.n(countSets(s).completed, "{n} set", "{n} sets")]);
  return (
    <section className="absolute inset-x-0 top-[calc(48px+env(safe-area-inset-top))] bottom-[calc(60px+env(safe-area-inset-bottom))] mx-auto max-w-[520px] overflow-y-auto overscroll-contain rounded-xl bg-surface px-4">
      <header className="sticky top-0 bg-surface py-4">
        <p className="text-sm font-semibold text-accent">{card.title}</p>
        <h2 className="text-2xl font-bold">{title}</h2>
      </header>
      {!rows.length && <p>{index === 6 ? t("No new records this year") : t("No muscle data")}</p>}
      <ul>{rows.map(([id, name, value]) => (
        <li key={id} className="flex items-baseline justify-between gap-3 border-t border-line py-3 text-sm">
          <span className="min-w-0 break-words">{name}</span><strong className="shrink-0 tabular-nums">{value}</strong>
        </li>
      ))}</ul>
    </section>
  );
}
