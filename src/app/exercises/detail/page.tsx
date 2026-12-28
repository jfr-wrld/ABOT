"use client";

import { availableAtHome } from "@/lib/home-workout";
import { isTimed, setText } from "@/lib/set-metrics";
import { isoTime } from "@/lib/safe-date";
import { setNumbers } from "@/lib/sets";
import { useMemo, useState } from "react";
import Link from "next/link";
import { BackLink } from "@/components/navigation/BackLink";
import { useSearchParams, useRouter } from "next/navigation";
import { CalendarClock, ChevronLeft, Dumbbell, Play, Plus, Repeat, Trophy, Pencil, Trash2 } from "@/components/icons";
import { m as motion } from "framer-motion";
import { RangeTabs } from "@/components/progress/RangeTabs";
import { RANGES } from "@/store/useProgressRange";
import { rangeStart } from "@/lib/progress";
import { ExerciseProgress } from "@/components/exercise/ExerciseProgress";
import { Select } from "@/components/ui/Select";
import { useLocationStore } from "@/store/useLocationStore";
import { useAllExercises, useExerciseStore, useExtendedLibrary } from "@/store/useExerciseStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { HydrationGate } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { EquipmentIcon } from "@/components/icons/EquipmentIcon";
import { MuscleIcon } from "@/components/icons/MuscleIcon";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ExerciseForm } from "@/components/exercises/ExerciseForm";
import { SmartExerciseMedia } from "@/components/exercise/SmartExerciseMedia";
import { Alternatives } from "@/components/exercise/Alternatives";
import { ExerciseGuide } from "@/components/exercise/ExerciseGuide";
import { RecordsSummary } from "@/components/exercise/RecordsSummary";
import { IncompleteSetRow } from "@/components/workout/IncompleteSetRow";
import { SetTypeChip } from "@/components/workout/SetTypeChip";
import { formatWeight } from "@/lib/units";
import { EQUIPMENT_LABELS, type Exercise } from "@/types/workout";
import { Tabs, tabPanelProps } from "@/components/ui/Tabs";
import { MuscleMap } from "@/components/anatomy/MuscleMap";
import { PhotoLoop } from "@/components/exercise/PhotoLoop";
import { CountFromZero, Rise, useEntrance } from "@/components/motion/Entrance";
import { relativeDay } from "@/lib/home";
import { useNow } from "@/lib/useNow";
import { useActionBarSpace } from "@/components/layout/useActionBarSpace";
import { estimate1RM, isWorkingSet, legacyAssistance, setLoadKg } from "@/lib/calc";
import type { WeightUnit, WorkoutSession, WorkoutSet } from "@/types/workout";
import { historyPath } from "@/lib/routes";
import { useT } from "@/i18n";
import { FavoriteButton } from "@/components/exercise/FavoriteButton";
import { muscleNames } from "@/components/exercise/MuscleTags";

type DetailTab = "summary" | "history" | "howto";
const DETAIL_TABS: { value: DetailTab; label: string }[] = [
  { value: "summary", label: "Summary" },
  { value: "history", label: "History" },
  { value: "howto", label: "How to" },
];

export default function ExerciseDetailPage() {
  return (
    <HydrationGate>
      <Detail />
    </HydrationGate>
  );
}

/** Add one batch at a time so long histories open quickly. */
const HISTORY_SHOWN = 10;

function Detail() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const router = useRouter();
  // A library exercise opened by link may not be loaded yet.
  useExtendedLibrary();
  const { byId } = useAllExercises();
  const { updateCustom, removeCustom } = useExerciseStore();
  const extendedTried = useExerciseStore((s) => s.extendedTried);
  const sessions = useWorkoutStore((s) => s.sessions);
  const { weightUnit, firstDayOfWeek } = useSettingsStore();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // The open tab lives in the address, so Back from a past workout returns to History.
  const asked = params.get("tab");
  const tab: DetailTab = DETAIL_TABS.some((d) => d.value === asked) ? (asked as DetailTab) : "summary";
  // Keep the range and expanded list when coming back from a workout.
  function updateView(changes: Record<string, string | null>) {
    const query = new URLSearchParams(params.toString());
    for (const [key,value] of Object.entries(changes)) {
      if (value === null) query.delete(key);
      else query.set(key, value);
    }
    router.replace("/exercises/detail?" + query.toString(), { scroll: false });
  }
  const setTab = (next: DetailTab) => updateView({tab: next === "summary" ? null : next});
  const weeks = RANGES.find(n => String(n) === params.get("weeks")) ?? 0;
  const t = useT();
  const exercise = byId[id];
  const now = useNow(60_000);
  const gyms = useLocationStore(s => s.locations);
  const active = useWorkoutStore(s => s.active);
  const chosen = params.get("gym");
  const sessionsHere = useMemo(() => sessions.filter(s => s.status === "completed" && s.startedAt <= now &&
    s.exercises.some(e=>e.exerciseId === id)).sort((a,b)=>b.startedAt-a.startedAt), [sessions,id,now]);
  const gymIds = new Set(gyms.map(g=>g.id));
  for (const session of sessionsHere) gymIds.add(session.locationId ?? "");
  if (active) gymIds.add(active.locationId ?? "");
  const initial = active ? active.locationId : gyms.find(g=>g.isDefault)?.id ?? sessionsHere[0]?.locationId ?? (sessionsHere.length ? undefined : gyms[0]?.id);
  const selected = chosen !== null && gymIds.has(chosen) ? chosen : initial ?? "";
  const machine = exercise?.isMachineDependent;
  const gym = machine && selected ? selected : undefined;
  const done = useMemo(() => machine ? sessionsHere.filter(s=>s.locationId === gym) : sessionsHere, [sessionsHere,machine,gym]);

  if (!exercise) {
    // The larger library loads a moment after the page: a link to one of its exercises waits for it.
    if (!extendedTried && /^(fedb|atlas)-/.test(id)) {
      return (
        <main>
          <p role="status" className="px-4 pt-8 text-center text-sm text-text-muted">
            {t("Loading the exercise library")}
          </p>
        </main>
      );
    }
    return (
      <main>
        <PageHeader title={t("Exercise not found")} back={{ href: "/exercises", label: t("Exercises") }} />
        <p className="px-4 pt-4 text-sm text-text-muted">{t("No exercise with this id is in your library.")}</p>
      </main>
    );
  }

  const from = weeks ? rangeStart(weeks, now, firstDayOfWeek) : -Infinity;
  const history = weeks ? done.filter(session => session.startedAt >= from) : done;
  const page = Number(params.get("page"));
  const batches = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const recent = history.slice(0, batches * HISTORY_SHOWN);
  const range = done.length > 0 && <RangeTabs<number> id="exercise-range" label={t("Range")}
    options={[...RANGES.map(n => ({value:n, label:t("{n} wk", {n})})), {value:0, label:t("All")}]}
    value={weeks} onChange={n => updateView({weeks:n ? String(n) : null, page:null})} />;

  return (
    <main className="flex flex-1 flex-col">
      <Hero
        exercise={exercise}
        actions={
          <div className="-mr-2 flex gap-1">
            {/* Over the photo, so the star sits on the same dark disc as the other actions. */}
            <FavoriteButton id={exercise.id} name={exercise.name} tone="overlay" />
            {exercise.isCustom && (
              <>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                aria-label={t("Edit exercise")}
                className="glass-btn flex size-11 items-center justify-center rounded-full text-white"
              >
                <Pencil aria-hidden="true" size={18} />
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                aria-label={t("Delete exercise")}
                className="glass-btn flex size-11 items-center justify-center rounded-full text-white hover:text-failure"
              >
                <Trash2 aria-hidden="true" size={18} />
              </button>
              </>
            )}
          </div>
        }
      />

      {machine && gymIds.size > 0 && <div className="px-4 pt-3">
        <Select className="w-full" aria-label={t("Gym")} value={selected} onChange={gym => updateView({gym, page:null})}
          options={[...gymIds].map((value,i) => ({value,label:value ? gyms.find(g=>g.id===value)?.name ?? t("Gym")+" "+(i+1) : t("No gym")}))} />
      </div>}
      {done.length > 0 && (
        <div className="px-4 pt-4">
          <Rise order={1}>
            <QuickStats exercise={exercise} done={done} unit={weightUnit} />
          </Rise>
        </div>
      )}

      <div className="flex flex-col gap-3 px-4 pt-3">
        <Tabs id="ex-detail" label={t("Exercise details")} tabs={DETAIL_TABS.map((d) => ({ ...d, label: t(d.label) }))} value={tab} onChange={setTab} />

        {tab === "summary" && (
          <div {...tabPanelProps("ex-detail", "summary")} className="flex flex-col gap-3 outline-none">
            <MusclesWorked exercise={exercise} />
            <ExerciseProgress range={range} from={from} key={id + ":" + selected} exercise={exercise} done={done} gym={gym} unit={weightUnit} now={now} />
            {!isTimed(exercise.logType) && <RecordsSummary exercise={exercise} locationId={gym} scopedSessions={done} />}
            <Alternatives key={exercise.id} exercise={exercise} />
          </div>
        )}

        {tab === "history" && (
          <section {...tabPanelProps("ex-detail", "history")} aria-label={t("History")} className="outline-none">
            {range}
            {recent.length === 0 ? (
              <p className="mt-2 panel px-4 py-6 text-center text-sm text-text-muted">
                {done.length ? t("No workouts in this range.") : t("Not logged yet.")}
              </p>
            ) : (
              <>
                <ul className="mt-2 flex flex-col gap-2">
                  {recent.map((s, i) => (
                    <Rise key={s.id} order={i % HISTORY_SHOWN} step={0.03}>
                      <HistoryCard session={s} exercise={exercise} unit={weightUnit} />
                    </Rise>
                  ))}
                </ul>
                {recent.length < history.length && (
                  <Button className="mt-3 min-h-11 w-full" onClick={() => updateView({page:String(batches + 1)})}>
                    {t("Show more")} · {recent.length}/{history.length}
                  </Button>
                )}
              </>
            )}
          </section>
        )}

        {tab === "howto" && (
          <div {...tabPanelProps("ex-detail", "howto")} className="flex flex-col gap-3 outline-none">
            <SmartExerciseMedia exercise={exercise} videoOnly />
            <ExerciseGuide exercise={exercise} showInstructions />
          </div>
        )}
      </div>

      {/* Room for the action bar, so the last block scrolls clear of it. */}
      <div className="h-24" aria-hidden="true" />
      <TrainBar exercise={exercise} gym={gyms.some(g => g.id === gym) ? gym : undefined} />

      {editOpen && (
        <ExerciseForm
          open={editOpen}
          initial={exercise}
          onClose={() => setEditOpen(false)}
          onSave={(data) => {
            updateCustom(exercise.id, data);
            setEditOpen(false);
          }}
        />
      )}

      <Sheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t("Delete {name}?", { name: exercise.name })}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setDeleteOpen(false)}>{t("Keep it")}</Button>
            <Button
              variant="danger"
              onClick={() => {
                removeCustom(exercise.id);
                router.push("/exercises");
              }}
            >
              {t("Delete")}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-text-muted">
          {t(
            "Past workouts keep their sets but will show “Removed exercise” for this one. Routines using it keep a dead reference until you edit them.",
          )}
        </p>
      </Sheet>
    </main>
  );
}

/** A small map of the worked muscles with a legend: which part of the body this trains, at a glance. */
function MusclesWorked({ exercise }: { exercise: Exercise }) {
  const t = useT();
  const names = (ms: Exercise["primaryMuscles"]) => muscleNames(ms, t, ", ");
  return (
    <section aria-labelledby="muscles-heading" className="panel flex items-center gap-3 p-3">
      <div className="w-36 shrink-0">
        <MuscleMap primary={exercise.primaryMuscles} secondary={exercise.secondaryMuscles} width={144} />
      </div>
      <div className="min-w-0">
        <h2 id="muscles-heading" className="field-label">
          {t("Muscles worked")}
        </h2>
        <p className="mt-2 flex items-start gap-2 text-sm">
          <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" />
          <span>
            <span className="text-text-muted">{t("Primary muscle")} </span>
            {names(exercise.primaryMuscles) || t("Not set")}
          </span>
        </p>
        {exercise.secondaryMuscles.length > 0 && (
          <p className="mt-1 flex items-start gap-2 text-sm">
            <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-accent/40" />
            <span>
              <span className="text-text-muted">{t("Secondary muscles")} </span>
              {names(exercise.secondaryMuscles)}
            </span>
          </p>
        )}
      </div>
    </section>
  );
}


/**
 * The top of the page: the exercise's own start and end photos alternating like a GIF across the
 * full width, with the back pill over them; then the name, and the muscle and gear with icons.
 */
function Hero({ exercise, actions }: { exercise: Exercise; actions?: React.ReactNode }) {
  const t = useT();
  return (
    <header>
      {/* Only the photo stays dark in light mode; the name below it follows the page's theme. */}
      <div className="force-dark relative">
        {/* At most 40% of the screen, so the stats and tabs start on the first screen. */}
        <PhotoLoop key={exercise.id} exercise={exercise} className="aspect-[4/3] max-h-[40vh] w-full" />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-4 pb-6 pt-3">
        <BackLink
          href="/exercises"
          className="glass-btn -ml-2 inline-flex min-h-11 items-center gap-1 rounded-full pl-1.5 pr-3 text-sm font-semibold text-white"
        >
          <ChevronLeft aria-hidden="true" size={18} />
          {t("Exercises")}
        </BackLink>
        {actions}
        </div>
      </div>
      <Rise order={0} className="px-4 pt-4">
        <h1 className="text-2xl font-bold leading-tight tracking-tight">{exercise.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
          <span className="inline-flex items-center gap-1.5 text-text">
            <MuscleIcon muscle={exercise.primaryMuscles[0]} size={24} />
            {muscleNames(exercise.primaryMuscles, t)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-accent">
              <EquipmentIcon equipment={exercise.equipment} size={20} />
            </span>
            {t(EQUIPMENT_LABELS[exercise.equipment])}
          </span>
          {exercise.secondaryMuscles.length > 0 && (
            <span className="text-xs">{t("also {muscles}", { muscles: muscleNames(exercise.secondaryMuscles, t, ", ") })}</span>
          )}
        </div>
      </Rise>
    </header>
  );
}


/**
 * Four figures at a glance, counting up: best, heaviest, how often, how recently. Every finished
 * workout counts (`done`, newest first), so they agree with the records below.
 */
function QuickStats({ exercise, done, unit }: { exercise: Exercise; done: WorkoutSession[]; unit: WeightUnit }) {
  let bestE1rm = 0;
  let heaviest = 0;
  let mostReps = 0;
  for (const s of done) {
    for (const ex of s.exercises) {
      if (ex.exerciseId !== exercise.id) continue;
      for (const set of ex.sets) {
        if (!isWorkingSet(set)) continue;
        mostReps = Math.max(mostReps, set.reps ?? 0);
        const load = legacyAssistance(set, exercise) ? null : setLoadKg(set);
        if (load) {
          heaviest = Math.max(heaviest, load);
          bestE1rm = Math.max(bestE1rm, estimate1RM(load, set.reps!));
        }
      }
    }
  }
  const last = done[0]?.startedAt;
  const now = useNow(60_000);
  const t = useT();
  const tiles = [
    exercise.isBodyweight || exercise.logType === "reps_only"
      ? { icon: <Trophy size={16} />, label: t("Most reps"), value: mostReps, format: (n: number) => String(Math.round(n)), pr: mostReps > 0 }
      : { icon: <Trophy size={16} />, label: t("Best e1RM"), value: bestE1rm, format: (n: number) => (bestE1rm ? formatWeight(n, unit) : "–"), pr: bestE1rm > 0 },
    { icon: <Dumbbell size={16} />, label: t("Heaviest"), value: heaviest, format: (n: number) => (heaviest ? formatWeight(n, unit) : "–") },
    { icon: <Repeat size={16} />, label: t("Workouts"), value: done.length, format: (n: number) => String(Math.round(n)) },
  ].slice(isTimed(exercise.logType) ? 2 : 0);
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line">
      {tiles.map((tile) => (
        <div key={tile.label} className="flex items-center gap-2 bg-surface px-3 py-2">
          <span
            aria-hidden="true"
            className={`hidden size-6 shrink-0 items-center justify-center rounded-lg min-[360px]:flex ${tile.pr ? "bg-pr/10 text-pr" : "bg-surface-2 text-text-muted"}`}
          >
            {tile.icon}
          </span>
          <div className="min-w-0">
            <dt className="field-label">{tile.label}</dt>
            <dd className={`num truncate text-base font-bold tabular-nums min-[360px]:text-lg ${tile.pr ? "text-pr" : ""}`}>
              <CountFromZero value={tile.value} format={tile.format} />
            </dd>
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2 bg-surface px-3 py-2">
        <span aria-hidden="true" className="hidden size-6 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-text-muted min-[360px]:flex">
          <CalendarClock size={16} />
        </span>
        <div className="min-w-0">
          <dt className="field-label">{t("Last done")}</dt>
          <dd className="num truncate text-base font-bold min-[360px]:text-lg">{last ? relativeDay(last, now, t) : t("Never")}</dd>
        </div>
      </div>
    </dl>
  );
}

/** One past workout with this lift: when, and each set with a bar for its load. */
function HistoryCard({ session, exercise, unit }: { session: WorkoutSession; exercise: Exercise; unit: WeightUnit }) {
  const controls = useEntrance();
  const t = useT();
  const now = useNow(60_000);
  const blocks = session.exercises.filter(e => e.exerciseId === exercise.id);
  const sets = blocks.flatMap(block => block.sets);
  const nums = setNumbers(sets);
  // The bar measures what the lift is measured in: load, else reps, time or distance.
  const measure = (s: WorkoutSet) =>
    exercise.logType === "duration"
      ? (s.durationSec ?? 0)
      : exercise.logType === "distance_duration"
        ? (s.distanceM ?? 0)
        : exercise.logType === "reps_only" || exercise.isBodyweight
          ? (s.reps ?? 0)
          : (s.weightKg ?? 0);
  const max = Math.max(...sets.filter(set => set.completed).map(measure), 0);
  return (
    <li className="panel p-3">
      <Link href={historyPath(session.id)} className="-mx-1 -mt-1 flex min-h-11 items-center justify-between gap-2 rounded-ctl px-1 hover:underline">
        <span className="truncate text-sm font-semibold">{session.name}</span>
        <time dateTime={isoTime(session.startedAt)} className="num shrink-0 text-xs text-text-muted">
          {relativeDay(session.startedAt, now, t)}
        </time>
      </Link>
      <ol className="mt-2 flex flex-col gap-1">
        {sets.map((st, i) => {
          const num = nums[i] ?? null;
          const text = setText(st, exercise.logType, unit, { isBodyweight: exercise.isBodyweight && (!exercise.defaultAssisted || st.loadMode !== undefined || st.bodyLoadKg !== undefined), reps: (n) => t.n(n, "{n} rep", "{n} reps") });
          if (!st.completed) return <IncompleteSetRow key={st.id} set={st} number={num} text={text} />;
          const fill = max > 0 ? measure(st) / max : 0;
          return (
            <li key={st.id} className="num flex items-center gap-3 text-sm">
              <SetTypeChip type={st.type} number={num} />
              <span className="w-28 shrink-0">
                {text}
              </span>
              <span aria-hidden="true" className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-track">
                <motion.span
                  className="block h-full origin-left rounded-full bg-accent/60"
                  style={{ scaleX: 0 }}
                  animate={controls}
                  variants={{
                    still: { scaleX: fill },
                    show: { scaleX: fill, transition: { duration: 0.6, delay: 0.15 + i * 0.05, ease: [0.22, 1, 0.36, 1] } },
                  }}
                />
              </span>
              {st.rpe !== null && <span className="shrink-0 text-xs text-text-muted">{t("RPE {n}", { n: st.rpe })}</span>}
            </li>
          );
        })}
      </ol>
      {blocks.some(block => block.notes?.trim()) && (
        <details className="mt-2 border-t border-line">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t("Note")}</summary>
          {blocks.map((block, index) => block.notes?.trim() && (
            <p key={block.id} className="mb-2 whitespace-pre-wrap wrap-anywhere text-sm">
              {blocks.length > 1 && <strong className="num">{index + 1} · </strong>}
              {block.notes.trim()}
            </p>
          ))}
        </details>
      )}
    </li>
  );
}

/**
 * Within thumb reach: add this lift to the workout that is running, or start one with it.
 * After adding, the bar says so for a moment instead of jumping away.
 */
function TrainBar({ exercise, gym }: { exercise: Exercise; gym?: string }) {
  const router = useRouter();
  const active = useWorkoutStore((s) => s.active);
  const { startEmpty, addExercise } = useWorkoutStore.getState();
  const rest = useSettingsStore((s) => s.defaultRestSeconds);
  const inWorkout = active?.exercises.some((e) => e.exerciseId === exercise.id) ?? false;
  const [added, setAdded] = useState(false);
  const t = useT();
  useActionBarSpace(76);
  const unavailable = active?.homeSetup && !exercise.isCustom && !availableAtHome(exercise, active.homeSetup);
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[640px] border-t border-line bg-bg/85 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
      {active ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Button
            variant="primary"
            disabled={inWorkout || unavailable}
            onClick={() => {
              addExercise(exercise.id, rest);
              setAdded(true);
            }}
            className="min-h-12 text-base"
          >
            {!unavailable && <Plus aria-hidden="true" size={18} />}
            {unavailable ? t("Outside home setup") : added || inWorkout ? t("In your workout") : t("Add to workout")}
          </Button>
          <Link
            href="/workout"
            aria-label={t("Open the workout in progress")}
            className="flex size-12 items-center justify-center rounded-xl border border-ink/[0.12] hover:border-ink/25"
          >
            <Play aria-hidden="true" size={18} />
          </Link>
        </div>
      ) : (
        <Button
          variant="primary"
          onClick={() => {
            if (useWorkoutStore.getState().active) return;
            startEmpty(rest);
            if (exercise.isMachineDependent) useWorkoutStore.getState().setLocation(gym);
            useWorkoutStore.getState().addExercise(exercise.id, rest);
            router.push("/workout");
          }}
          className="min-h-12 w-full text-base"
        >
          <Play aria-hidden="true" size={18} />
          {t("Start a workout with this")}
        </Button>
      )}
    </div>
  );
}
