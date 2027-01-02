"use client";

import dynamic from "next/dynamic";
import { Camera } from "@/components/icons";
import { supported } from "@/lib/vision/tracker";
import Link from "next/link";
import { setNumbers } from "@/lib/sets";
import { Select } from "@/components/ui/Select";
import { memo, useEffect, useRef, useState, type ComponentProps } from "react";
import { setGridColumns } from "./setGrid";
import { scrollToExercise } from "@/lib/scroll-to-exercise";
import { distanceUnit, setText } from "@/lib/set-metrics";
import { ArrowDown, ArrowLeftRight, ArrowUp, ArrowUpDown, BookOpen, Check, ChevronDown, ChevronUp, Flame, Link2, Link2Off, MoreHorizontal, Plus, Repeat, Timer, Trash2, ChevronRight } from "@/components/icons";
import { useLocationStore } from "@/store/useLocationStore";
import { gymSetup } from "@/lib/gym-equipment";
import { warmupSets } from "@/lib/warmup";
import { weightStep } from "@/lib/set-steps";
import { formatWeight } from "@/lib/units";
import type {
  Exercise,
  PRKind,
  SessionExercise,
  WeightUnit,
  WorkoutSet,
} from "@/types/workout";
import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from "@/types/workout";
import { ExerciseThumb } from "@/components/exercise/ExerciseThumb";
import { EquipmentIcon } from "@/components/icons/EquipmentIcon";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { loadGuide } from "@/lib/load-guide";
import { LoadSum } from "./LoadSum";
import { SetKeypad } from "./SetKeypad";
import { SetRow } from "./SetRow";
import { Sheet } from "@/components/ui/Sheet";
import { ExerciseHowToSheet } from "./ExerciseHowToSheet";
import { ExercisePicker } from "./ExercisePicker";
import { swapCandidates } from "@/lib/exercise-swapper";
import { useWorkoutCatalog } from "@/components/exercise/useWorkoutCatalog";
import { ReorderSheet } from "./ReorderSheet";
import { SupersetSheet } from "./SupersetSheet";
import { SUPERSET_COLORS, type SupersetLabel } from "@/lib/superset";
import { Button } from "@/components/ui/Button";
import { matchingLoad, formatClock, previousFor, setVolume } from "@/lib/calc";
import { useT, type T } from "@/i18n";
import { muscleText } from "@/lib/home";
import { PlateCalculatorModal } from "./PlateCalculatorModal";
import { LiveGoal } from "./WorkoutGoals";
import { OverloadBanner } from "./OverloadBanner";
import { BodyweightLoad } from "./BodyweightLoad";
import { ExerciseExtras, PreviousNote } from "./ExerciseExtras";
import { SwapNoteSheet } from "./SwapNoteSheet";
import { ExerciseSwapModal } from "./ExerciseSwapModal";
import { fromDisplay, toInput, toDisplay } from "@/lib/units";
import { feedback } from "@/lib/feedback";

const REST_OPTIONS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
/** How long Undo stays after a set is swiped away. */
const UNDO_MS = 5000;
const ACTION_ICON = "box-content rounded-md bg-accent-solid/25 p-1 text-accent";

function ExercisePhotoLink({ exercise, size }: { exercise: Exercise; size: number }) {
  const t = useT();
  return (
    <Link
      href={`/exercises/detail?id=${encodeURIComponent(exercise.id)}`}
      aria-label={t("View details for {name}", { name: exercise.name })}
      className="relative z-10 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-ctl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ExerciseThumb exercise={exercise} size={size} />
    </Link>
  );
}

const VisionSheet = dynamic(() => import("./VisionSheet"), { ssr: false });

function ExerciseCardView({
  item,
  exercise,
  previous,
  previousNote,
  unit,
  showRpe,
  prBySet,
  canDefer,
  canMoveUp,
  canMoveDown,
  movedOn = false,
  superset,
  joinedAbove,
  joinedBelow,
  preview,
  onFocus,
  onRemove,
}: {
  onRemove: (id: string, name: string) => void;
  /** Focus mode: an exercise not on the bar now shows as one line ("next" marks the one after);
   *  a tap brings it into focus. */
  preview?: "next" | "later";
  /** Brings this exercise into focus (with its id); a stable callback, so cards stay memoised. */
  onFocus?: (sessionExerciseId: string) => void;
  /** A later exercise has a set done: this one, once every set is done, folds to one line. */
  movedOn?: boolean;
  /** Letter, colour and A1/A2 place when this exercise is in a superset (see lib/superset). */
  superset?: SupersetLabel;
  /** The card above is in the same superset: the bracket runs up through the gap to it. */
  joinedAbove?: boolean;
  /** The card below is in the same superset: the bottom-left corner stays square for the bracket. */
  joinedBelow?: boolean;
  item: SessionExercise;
  exercise: Exercise | undefined;
  previous: WorkoutSet[] | null;
  previousNote?: string;
  unit: WeightUnit;
  showRpe: boolean;
  prBySet: Record<string, PRKind[]>;
  canDefer?: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const t = useT();
  // Actions only, read at call time: a whole-store subscription re-rendered every card on each keystroke.
  const store = useWorkoutStore.getState();
  const { list: library } = useWorkoutCatalog(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const [picker, setPicker] = useState<"replace" | "correct" | null>(null);
  const [pendingNote, setPendingNote] = useState<{to: Exercise; correct: boolean} | null>(null);
  function changeExercise(to: Exercise, correct: boolean) {
    if (item.exerciseId === to.id) return;
    if (item.notes?.trim()) setPendingNote({to, correct});
    else store.replaceExercise(item.id, to.id, correct);
  }
  const [correction, setCorrection] = useState<Exercise | null>(null);
  const [visionId, setVisionId] = useState<string | null>(null);
  const [keypadId, setKeypadId] = useState<string | null>(null);
  const [showLoad, setShowLoad] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [supersetOpen, setSupersetOpen] = useState(false);
  const [platesOpen, setPlatesOpen] = useState(false);
  // A finished card the lifter opened again stays open.
  const [reopened, setReopened] = useState(false);
  const [removed, setRemoved] = useState<{ set: WorkoutSet; index: number } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const id = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [removed]);
  // A set that turns into a record while you log plays the PR sound once; records already
  // there when the card appears stay quiet. A lift logged for the first time is a baseline,
  // not a record (the summary's rule), so it stays quiet too.
  const hasHistory = (previous?.length ?? 0) > 0;
  const prSets = hasHistory ? Object.keys(prBySet).filter((id) => (prBySet[id] ?? []).length > 0).sort().join(",") : "";
  const seenPrs = useRef<Set<string> | null>(null);
  useEffect(() => {
    const now = new Set(prSets ? prSets.split(",") : []);
    if (seenPrs.current && [...now].some((id) => !seenPrs.current!.has(id))) {
      const t = setTimeout(() => feedback.pr(), 120);
      seenPrs.current = now;
      return () => clearTimeout(t);
    }
    seenPrs.current = now;
  }, [prSets]);
  const ssColor = superset ? SUPERSET_COLORS[superset.color] : undefined;
  const locationId = useWorkoutStore((s) => s.active?.locationId);

  const numbers = setNumbers(item.sets);
  // Warm-up sets toward the first working weight (or last time's), once per exercise.
  const gym = useLocationStore((s) => s.locations.find((l) => l.id === locationId));
  const workKg =
    item.sets.find((x) => x.type !== "warmup" && (x.weightKg ?? 0) > 0)?.weightKg ??
    previous?.find((x) => x.type !== "warmup" && (x.weightKg ?? 0) > 0)?.weightKg ??
    0;
  const warmups =
    exercise && !item.sets.some((x) => x.type === "warmup")
      ? warmupSets(workKg, exercise, { unit, gym: gym ? gymSetup(gym, unit, exercise.equipment === "barbell" ? exercise.id : undefined) : null })
      : [];
  const logType = exercise?.logType ?? "weight_reps";
  // Plate calculator: barbells only, starting from the next set waiting to be done.
  const canCalculate = !!exercise && logType === "weight_reps" && !exercise.isBodyweight &&
    exercise.loadMode !== "per_hand" && ["barbell", "smith_machine", "machine"].includes(exercise.equipment);
  const loadsPlates = canCalculate && exercise.equipment === "barbell";
  const nextIndex = item.sets.findIndex((x) => !x.completed);
  const nextSet = nextIndex >= 0 ? item.sets[nextIndex] : undefined;
  const assisted = !!exercise?.isBodyweight && (item.assisted ?? exercise.defaultAssisted ?? false);
  const repsOnly = exercise?.isBodyweight ? exercise.equipment === "band" : logType === "reps_only";
  function complete(setId: string, done: boolean) {
    store.completeSet(item.id, setId, done);
    if (!done || item.supersetId) return;
    requestAnimationFrame(() => {
      const card = document.getElementById("ex-" + item.id)?.closest("section");
      card?.querySelector<HTMLElement>("[data-next-set]")?.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
  }
  const plateTarget =
    nextSet?.weightKg ??
    (nextIndex >= 0 ? previousFor(item.sets, nextIndex, previous)?.weightKg : null) ??
    [...item.sets].reverse().find((x) => x.weightKg !== null)?.weightKg ??
    null;

  const loadHint = exercise ? loadGuide(exercise, t) : null;
  const name = exercise?.name ?? t("Unknown exercise");
  const subtitle = exercise
    ? `${exercise.primaryMuscles.map((m) => muscleText(MUSCLE_GROUP_LABELS[m], t)).join(" / ")} · ${t(EQUIPMENT_LABELS[exercise.equipment])}`
    : t("This exercise was removed from the library");
  // The routine's range: reach its top on every set and the Coach adds weight next time.
  const range = item.repRange ? t("{lo}-{hi} reps", { lo: item.repRange[0], hi: item.repRange[1] }) : null;

  const allDone = item.sets.length > 0 && item.sets.every((x) => x.completed);
  const doneCount = item.sets.filter(st => st.completed).length;
  const last = nextSet && item.sets.slice(0, nextIndex).findLast(st =>
    st.completed && (st.type === "warmup") === (nextSet.type === "warmup") &&
    (!exercise?.isBodyweight || !st.weightKg || (st.weightKg < 0) === (item.assisted ?? exercise.defaultAssisted ?? false)));
  function defer(undo = false) {
    const id = store.deferExercise(item.id, undo);
    setMenuOpen(false);
    if (id) {
      onFocus?.(id);
      requestAnimationFrame(() => scrollToExercise(id));
    }
  }
  const foldable = allDone && movedOn;
  // Removing the last open set can fold the card or move focus on at once; the Undo for it stays
  // under the card in every form until it times out (it used to vanish with the open card).
  const undoBar = (
    <div role="status" aria-live="polite">
      {removed && (
        <div className="mt-1 flex items-center justify-between gap-3 rounded-ctl bg-surface-2 py-1 pl-3 pr-1 text-sm">
          <span>{t("Set removed")}</span>
          <Button
            variant="ghost"
            onClick={() => {
              store.restoreSet(item.id, removed.set, removed.index);
              setRemoved(null);
            }}
            className="text-accent"
          >
            {t("Undo")}
          </Button>
        </div>
      )}
    </div>
  );
  if (preview && onFocus) {
    // The name stays a heading and the superset keeps its label; the whole row is one button
    // laid over it, named for what it does.
    return (
      <section
        id={`card-${item.id}`}
        aria-labelledby={`ex-${item.id}`}
        style={ssColor ? { borderLeftColor: ssColor } : undefined}
        className={`relative scroll-mt-[calc(env(safe-area-inset-top)+12px)] rounded-card border bg-surface px-2 py-1 ${preview === "next" ? "border-accent/30" : "border-ink/[0.08]"} ${ssColor ? "border-l-[3px]" : ""}`}
      >
        <div className="flex min-h-14 items-center gap-2.5 px-1">
          {exercise && <ExercisePhotoLink exercise={exercise} size={preview === "next" ? 40 : 32} />}
          <div className="min-w-0 flex-1">
            {item.deferredFrom !== undefined ? <p className="field-label !text-accent">{t("Deferred")}</p> : preview === "next" && <p className="field-label !text-accent">{t("Up next")}</p>}
            {superset && (
              <p className="field-label ss-text !text-[10px]" style={{ "--ss": ssColor } as React.CSSProperties}>
                {superset.size > 2 ? t("Giant set") : t("Superset")} {"//"} <span className="num">{`${superset.letter}${superset.order}`}</span>
              </p>
            )}
            <h2 id={`ex-${item.id}`} className="truncate text-sm font-semibold">
              {name}
            </h2>
            <p className="num text-xs text-text-muted">{t.n(item.sets.length, "{n} set", "{n} sets")}</p>
          </div>
          <ChevronRight aria-hidden="true" size={18} className="shrink-0 text-text-muted" />
        </div>
        <button
          type="button"
          aria-label={t("Open {name}", { name })}
          onClick={() => {
            feedback.tick();
            onFocus(item.id);
          }}
          className="absolute inset-0 rounded-card hover:bg-ink/[0.03]"
        />
        {removed && <div className="relative pb-1">{undoBar}</div>}
      </section>
    );
  }
  if (foldable && !reopened) {
    // Working sets only: warm-ups would inflate the total.
    const volumeKg = item.sets.reduce((sum, x) => sum + setVolume(x, exercise), 0);
    const parts = [t.n(item.sets.length, "{n} set", "{n} sets")];
    if (volumeKg > 0) parts.push(`${Math.round(toDisplay(volumeKg, unit)).toLocaleString(t.locale)} ${unit}`);
    return (
      <section
        id={`card-${item.id}`}
        aria-labelledby={`ex-${item.id}`}
        style={ssColor ? { borderLeftColor: ssColor } : undefined}
        className={`relative scroll-mt-[calc(env(safe-area-inset-top)+12px)] rounded-card border border-ink/[0.08] bg-surface px-2 py-1 ${ssColor ? "border-l-[3px]" : ""}`}
      >
        <div className="flex items-center gap-2.5 px-1">
          {exercise && <ExercisePhotoLink exercise={exercise} size={32} />}
          <button
            type="button"
            aria-expanded={false}
            onClick={() => {
              feedback.tick();
              setReopened(true);
            }}
            className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-ctl px-1 text-left hover:bg-surface-2"
          >
            <span className="min-w-0 flex-1">
              <span id={`ex-${item.id}`} className="block truncate text-sm font-semibold">
                {name}
              </span>
              <span className="num block text-xs text-text-muted">{parts.join(" · ")}</span>
            </span>
            <Check aria-label={t("Done")} size={18} className="shrink-0 text-accent" />
            <ChevronDown aria-hidden="true" size={18} className="shrink-0 text-text-muted" />
          </button>
        </div>
        {exercise && <LiveGoal exercise={exercise} unit={unit} />}
        {undoBar}
      </section>
    );
  }

  return (
    <section
      id={`card-${item.id}`}
      aria-labelledby={`ex-${item.id}`}
      // The coloured left edge is information: it marks which cards are done back to back.
      style={ssColor ? { borderLeftColor: ssColor } : undefined}
      className={`relative scroll-mt-[calc(env(safe-area-inset-top)+12px)] rounded-card border border-ink/[0.08] bg-surface px-2 py-3 ${ssColor ? "border-l-[3px]" : ""} ${ssColor && joinedAbove ? "rounded-tl-sm" : ""} ${ssColor && joinedBelow ? "rounded-bl-sm" : ""}`}
    >
      {joinedAbove && ssColor && (
        // Bridges the gap to the card above, so a superset reads as one bracket.
        <span aria-hidden="true" className="absolute -left-[3px] -top-[13px] h-[14px] w-[3px]" style={{ backgroundColor: ssColor }} />
      )}
      <header className="flex items-start justify-between gap-2 px-1">
        {exercise && <ExercisePhotoLink exercise={exercise} size={44} />}
        <div className="min-w-0 flex-1">
          {superset && (
            <p className="field-label ss-text !text-[10px]" style={{ "--ss": ssColor } as React.CSSProperties}>
              {superset.size > 2 ? t("Giant set") : t("Superset")} {"//"}{" "}
              <span className="num">{`${superset.letter}${superset.order}`}</span>
            </p>
          )}
          <h2 id={`ex-${item.id}`} className="text-base font-semibold tracking-tight text-zinc-100">
            {exercise ? (
              <button
                type="button"
                onClick={() => setHowToOpen(true)}
                aria-haspopup="dialog"
                className="block min-h-11 max-w-full truncate text-left underline-offset-4 hover:underline"
              >
                {name}
              </button>
            ) : (
              <span className="block truncate">{name}</span>
            )}
          </h2>
          <p className="flex items-center gap-1.5 text-xs text-zinc-400">
            {exercise && <EquipmentIcon equipment={exercise.equipment} size={14} />}
            <span className="truncate">{subtitle}</span>
          </p>
          {range && <p className="num text-xs font-semibold text-accent">{range}</p>}
        </div>
        {foldable && (
          <button
            type="button"
            aria-expanded={true}
            onClick={() => setReopened(false)}
            aria-label={t("Fold {name}", { name })}
            className="-mt-1 ml-auto flex size-11 shrink-0 items-center justify-center rounded-ctl text-text-muted hover:bg-surface-2 hover:text-text"
          >
            <ChevronUp aria-hidden="true" size={20} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label={t("Options for {name}", { name })}
          aria-haspopup="dialog"
          className="glass-icon rounded-full flex size-11 shrink-0 items-center justify-center text-text"
        >
          <MoreHorizontal aria-hidden="true" size={20} />
        </button>
      </header>

      {item.deferredFrom !== undefined && !allDone && (
        <div className="flex items-center justify-between text-sm text-accent">
          {t("Deferred")}<Button variant="ghost" onClick={() => defer(true)}>{t("Undo")}</Button>
        </div>
      )}
      <div className="session-extras">
        <ExerciseExtras previousNote={previousNote} item={item} exercise={exercise} name={name} />
      </div>
      {exercise && <LiveGoal exercise={exercise} unit={unit} />}
      <OverloadBanner item={item} exercise={exercise} unit={unit} />
      <BodyweightLoad item={item} exercise={exercise} unit={unit} />
      <div className="flex flex-wrap items-center gap-1 px-1 text-xs text-text-muted">
        <Timer aria-hidden="true" size={14} />
        <span>
          {t("Rest")} <span className="num">{item.restSeconds === 0 ? t("off") : formatClock(item.restSeconds)}</span>
        </span>
        {loadHint && (
          <button type="button" aria-haspopup={canCalculate && nextSet ? "dialog" : undefined} aria-expanded={showLoad} onClick={() => setShowLoad(!showLoad)}
            className="flex min-h-11 items-center gap-1 px-2 font-semibold hover:text-text">
            {t("Weight")}
            {showLoad ? <ChevronUp aria-hidden="true" size={14} /> : <ChevronDown aria-hidden="true" size={14} />}
          </button>
        )}
        {nextSet && item.deferredFrom === undefined && supported(item.exerciseId) && (
          <button type="button" aria-haspopup="dialog" aria-label={t("Check form with ABOT Vision")}
            className="flex min-h-11 items-center gap-1 px-2 font-semibold text-accent-text"
            onClick={() => setVisionId(nextSet.id)}>
            <Camera size={16} aria-hidden="true" />{t("Check form")}
          </button>
        )}
        {nextSet && (logType === "weight_reps" || logType === "reps_only") && (
          <button type="button" aria-haspopup="dialog" className="min-h-11 px-2 font-semibold text-text"
            onClick={() => setKeypadId(nextSet.id)}>{t("Keypad")}</button>
        )}
        {exercise && (
          <button
            type="button"
            onClick={() => setSwapOpen(true)}
            aria-haspopup="dialog"
            aria-label={t("Swap {name} for another exercise", { name })}
            className={`-mr-1 flex min-h-11 items-center gap-1.5 rounded-ctl px-2 font-semibold text-text-muted hover:bg-surface-2 hover:text-text ml-auto`}
          >
            <ArrowLeftRight aria-hidden="true" size={14} />
            {t("Swap")}
          </button>
        )}
      </div>
      {nextSet && visionId === nextSet.id && supported(item.exerciseId) && <VisionSheet
        key={nextSet.id} id={item.exerciseId}
        title={name + " · " + t("Set {n}", { n: numbers[nextIndex] ?? nextIndex + 1 })}
        close={() => setVisionId(null)}
        apply={(reps, vision) => {
          setVisionId(null);
          const current = useWorkoutStore.getState().active?.exercises.find(ex => ex.id === item.id);
          if (current?.exerciseId !== item.exerciseId || current.sets.find(s => !s.completed)?.id !== nextSet.id) return;
          store.updateSet(item.id, nextSet.id, { reps, vision });
        }}
      />}
      {nextSet && keypadId === nextSet.id && <SetKeypad
        key={[nextSet.id, exercise?.id, unit, assisted, locationId].join(":")}
        title={name + " · " + t("Set {n}", { n: numbers[nextIndex] ?? nextIndex + 1 })}
        set={nextSet} unit={unit} assisted={assisted} bodyweight={!!exercise?.isBodyweight}
        weightLabel={repsOnly ? undefined : weightColumnLabel(exercise, unit, t, assisted)}
        previous={matchingLoad(previousFor(item.sets, nextIndex, previous), exercise, assisted)}
        close={() => setKeypadId(null)}
        submit={(patch, completeNow) => {
          setKeypadId(null);
          store.updateSet(item.id, nextSet.id, patch);
          if (!completeNow) return;
          feedback.setComplete();
          complete(nextSet.id, true);
        }}
      />}
      {showLoad && loadHint && !(canCalculate && nextSet) && <p className="mb-2 px-1 text-xs text-text-muted">{loadHint}</p>}
      {canCalculate && nextSet && (
        <LoadSum key={[exercise.id, locationId, unit].join(":")} open={showLoad} unit={unit}
          gym={gym} exerciseId={exercise.id} close={() => setShowLoad(false)} hint={loadHint ?? ""}
          bar={exercise.equipment === "barbell"} unilateral={exercise.loadMode === "unilateral"}
          setNumber={numbers[nextIndex] ?? nextIndex + 1}
          apply={total => {
            store.updateSet(item.id, nextSet.id, { weightKg: fromDisplay(total, unit) });
            setShowLoad(false);
          }} />
      )}
      {exercise && swapOpen && <ExerciseSwapModal open={swapOpen} onClose={() => setSwapOpen(false)} item={item} exercise={exercise} unit={unit} />}
      {loadsPlates && (
        <PlateCalculatorModal
          open={platesOpen}
          onClose={() => setPlatesOpen(false)}
          unit={unit}
          exerciseId={exercise?.id}
          locationId={locationId}
          initialTarget={plateTarget === null ? null : Number(toInput(plateTarget, unit))}
          onUse={nextSet ? (w) => store.updateSet(item.id, nextSet.id, { weightKg: fromDisplay(w, unit) }) : undefined}
          setNumber={nextIndex >= 0 ? (numbers[nextIndex] ?? null) : null}
        />
      )}

      <div
        className="field-label mt-3 grid gap-1 px-[5px]"
        style={{ gridTemplateColumns: setGridColumns(showRpe, logType) }}
        aria-hidden="true"
      >
        <span className="text-center">{t("Set")}</span>
        <span className="truncate">{t("Last time")}</span>
        {logType === "duration" ? (
          <span className="text-center">{t("Time")}</span>
        ) : logType === "distance_duration" ? (
          <>
            <span className="text-center normal-case">{distanceUnit(unit)}</span>
            <span className="text-center">{t("Time")}</span>
          </>
        ) : (
          <>
            <span className="text-center normal-case">{weightColumnLabel(exercise, unit, t, item.assisted ?? exercise?.defaultAssisted ?? false)}</span>
            <span className="text-center">{t("Reps")}</span>
          </>
        )}
        {showRpe && <span className="text-center">RPE</span>}
        {/* A tick, not a word: "Selesai" did not fit the 44 px column. */}
        <Check size={14} strokeWidth={3} className="mx-auto" />
      </div>

      <ol className="mt-1 flex flex-col gap-1" aria-label={t("Sets for {name}", { name })}>
        {item.sets.map((set, i) => (
          <SetRow
            key={set.id}
            set={set}
            number={numbers[i] ?? null}
            previous={previousFor(item.sets, i, previous)}
            unit={unit}
            showRpe={showRpe}
            isBodyweight={exercise?.isBodyweight ?? false}
            exercise={exercise}
            repsOnly={repsOnly}
            assisted={set.completed ? (set.weightKg ?? 0) < 0 : item.assisted ?? exercise?.defaultAssisted ?? false}
            logType={logType}
            prKinds={prBySet[set.id] ?? []}
            onUpdate={(patch) => store.updateSet(item.id, set.id, patch)}
            onSetType={(type) => store.setSetType(item.id, set.id, type)}
            onRemove={() => {
              store.removeSet(item.id, set.id);
              setRemoved({ set, index: i });
            }}
            onComplete={(c) => complete(set.id, c)}
            weightStep={i === nextIndex ? weightStep(exercise, unit) : undefined}
          />
        ))}
      </ol>
      {undoBar}
      {last && nextSet && (
        <button type="button" className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-ctl bg-surface-2 px-2 text-sm font-semibold"
          onClick={() => store.updateSet(item.id, nextSet.id, {
            weightKg: last.weightKg, reps: last.reps, durationSec: last.durationSec, distanceM: last.distanceM,
          })}>
          <Repeat size={16} aria-hidden="true" className="text-accent" />
          {t("Copy last set")} · {setText(last, logType, unit, { isBodyweight: exercise?.isBodyweight, reps: n => t.n(n, "{n} rep", "{n} reps") })}
        </button>
      )}

      <div className={`mt-2 grid gap-2 ${warmups.length ? "grid-cols-[minmax(0,1fr)_auto]" : ""}`}>
        <button
          type="button"
          onClick={() => store.addSet(item.id)}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink/[0.14] text-sm font-semibold text-text-muted transition-colors duration-200 hover:border-ink/30 hover:bg-ink/[0.03] hover:text-text active:bg-ink/[0.06]"
        >
          <Plus aria-hidden="true" size={16} />
          {t("Add set")}
        </button>
        {warmups.length > 0 && (
          <button
            type="button"
            onClick={() => {
              feedback.tick();
              store.addWarmups(item.id, warmups);
            }}
            aria-label={t("Add {n} warm-up sets up to {weight}", { n: warmups.length, weight: formatWeight(warmups.at(-1)?.weightKg ?? 0, unit) })}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink/[0.14] px-3 text-sm font-semibold text-text-muted transition-colors duration-200 hover:border-ink/30 hover:bg-ink/[0.03] hover:text-text active:bg-ink/[0.06]"
          >
            <Flame aria-hidden="true" size={16} />
            {t("Warm-up")}
          </button>
        )}
      </div>

      {exercise && (
        <ExerciseHowToSheet exercise={exercise} locationId={locationId} open={howToOpen} onClose={() => setHowToOpen(false)} />
      )}

      {pendingNote && (
        <SwapNoteSheet name={pendingNote.to.name} note={item.notes}
          onClose={() => setPendingNote(null)}
          onChoose={carry => {
            store.replaceExercise(item.id, pendingNote.to.id, pendingNote.correct, carry);
            setPendingNote(null);
          }} />
      )}
      {correction && (
        <Sheet open onClose={() => setCorrection(null)} title={t("Correct exercise")}>
          <p className="text-sm">{t("Move {n} completed sets from {from} to {to}? Check the load and reps after correcting.", { n: doneCount, from: name, to: correction.name })}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button onClick={() => setCorrection(null)}>{t("Cancel")}</Button>
            <Button variant="primary" onClick={() => {
              changeExercise(correction, true);
              setCorrection(null);
            }}>{t("Correct exercise")}</Button>
          </div>
        </Sheet>
      )}
      {picker && (
        <ExercisePicker
          forSession
          open
          title={picker === "correct" ? t("Correct exercise") : t("Replace {name}", { name })}
          suggestionsTitle={t("Similar to {name}", { name })}
          suggestions={
            exercise
              ? swapCandidates(exercise, library, "all", 5).map((c) => ({
                  exercise: c.exercise,
                  note:
                    c.reason.kind === "pattern"
                      ? t("Same movement · {n}% match", { n: c.match })
                      : c.reason.kind === "muscle" && c.reason.muscle
                        ? t("Same muscle: {muscle} · {n}% match", { muscle: muscleText(MUSCLE_GROUP_LABELS[c.reason.muscle], t), n: c.match })
                        : t("Related · {n}% match", { n: c.match }),
                }))
              : []
          }
          onClose={() => setPicker(null)}
          onPick={(ex) => {
            if (picker === "correct" && ex.id !== item.exerciseId) setCorrection(ex);
            else changeExercise(ex, false);
            setPicker(null);
          }}
        />
      )}
      {reorderOpen && <ReorderSheet onClose={() => setReorderOpen(false)} />}
      {supersetOpen && <SupersetSheet item={item} name={name} onClose={() => setSupersetOpen(false)} />}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={name}>
        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor={`rest-${item.id}`} className="mb-1 block text-sm font-semibold">
              {t("Rest timer after each set")}
            </label>
            <Select
              id={`rest-${item.id}`}
              value={item.restSeconds}
              onChange={(s) => store.setExerciseRest(item.id, s)}
              options={REST_OPTIONS.map((s) => ({ value: s, label: s === 0 ? t("Off") : formatClock(s) }))}
              className="w-full !text-base"
            />
            <label className="mt-2 flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={!!item.adaptiveRest} disabled={!item.restSeconds}
                onChange={e => store.setAdaptiveRest(item.id, e.target.checked)} />
              {t("Add 30s after failure or RPE 9–10")}
            </label>
          </div>

          <div>
            <PreviousNote item={item} previousNote={previousNote} />
            <label htmlFor={`notes-${item.id}`} className="mb-1 block text-sm font-semibold">
              {t("Notes for this exercise")}
            </label>
            <textarea
              id={`notes-${item.id}`}
              value={item.notes ?? ""}
              onChange={(e) => store.setExerciseNotes(item.id, e.target.value)}
              rows={2}
              placeholder={t("Seat height, grip, cues")}
              className="w-full rounded-ctl border border-line-strong bg-surface-2 px-3 py-2 text-base placeholder:text-text-muted"
            />
          </div>

          {canDefer && !allDone && item.deferredFrom === undefined && (
            <Button onClick={() => defer()}>
              <Timer aria-hidden="true" size={18} className={ACTION_ICON} /> {superset ? t("Do superset later") : t("Do later")}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => {
                setMenuOpen(false);
                setPicker(allDone ? "correct" : "replace");
              }}
            >
              <Repeat aria-hidden="true" size={18} className={ACTION_ICON} /> {allDone ? t("Correct exercise") : doneCount ? t("Replace remaining sets") : t("Replace exercise")}
            </Button>
            <Button
              onClick={() => {
                setMenuOpen(false);
                setReorderOpen(true);
              }}
            >
              <ArrowUpDown aria-hidden="true" size={18} className={ACTION_ICON} /> {t("Reorder exercises")}
            </Button>
          </div>
          {/* Looked up now and then, so they wait here instead of on every card. */}
          {exercise && (
            <div className={`grid gap-2 ${loadsPlates ? "grid-cols-2" : ""}`}>
              <Button
                aria-label={t("How to do {name}", { name })}
                onClick={() => {
                  setMenuOpen(false);
                  setHowToOpen(true);
                }}
              >
                <BookOpen aria-hidden="true" size={18} className={ACTION_ICON} /> {t("How to")}
              </Button>
              {loadsPlates && (
                <Button
                  aria-label={t("Plate calculator for {name}", { name })}
                  onClick={() => {
                    setMenuOpen(false);
                    setPlatesOpen(true);
                  }}
                >
                  <PlateIcon /> {t("Plates")}
                </Button>
              )}
            </div>
          )}
          {item.supersetId ? (
            <Button
              onClick={() => {
                store.unlinkSuperset(item.id);
                setMenuOpen(false);
              }}
            >
              <Link2Off aria-hidden="true" size={18} className={ACTION_ICON} /> {t("Remove from superset")}
            </Button>
          ) : (
            <Button
              onClick={() => {
                setMenuOpen(false);
                setSupersetOpen(true);
              }}
            >
              <Link2 aria-hidden="true" size={18} className={ACTION_ICON} /> {t("Add to superset")}
            </Button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Button
              disabled={!canMoveUp}
              onClick={() => {
                store.moveExercise(item.id, -1);
                setMenuOpen(false);
              }}
            >
              <ArrowUp aria-hidden="true" size={18} className={ACTION_ICON} /> {t("Move up")}
            </Button>
            <Button
              disabled={!canMoveDown}
              onClick={() => {
                store.moveExercise(item.id, 1);
                setMenuOpen(false);
              }}
            >
              <ArrowDown aria-hidden="true" size={18} className={ACTION_ICON} /> {t("Move down")}
            </Button>
          </div>

          {doneCount > 0 && !allDone && (
            <Button onClick={() => { setMenuOpen(false); setPicker("correct"); }}>{t("Correct exercise")}</Button>
          )}
          {confirmRemove ? (
            <div className="rounded-ctl border border-failure/60 p-3">
              <p className="text-sm">{t("Remove {name} and its {n} sets from this workout?", { name, n: item.sets.length })}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => setConfirmRemove(false)}>{t("Keep it")}</Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    onRemove(item.id, name);
                    setMenuOpen(false);
                  }}
                >
                  {t("Remove")}
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setConfirmRemove(true)}>
              <Trash2 aria-hidden="true" size={18} /> {t("Remove exercise")}
            </Button>
          )}
        </div>
      </Sheet>
    </section>
  );
}

/** Says what the number means: per dumbbell, per side, or load added to (or taken off) bodyweight. */
function weightColumnLabel(exercise: Exercise | undefined, unit: WeightUnit, t: T, assisted: boolean): string {
  if (exercise?.isBodyweight) return `${assisted ? "−" : "+"}${unit}`;
  if (exercise?.loadMode === "per_hand") return t("{unit}/hand", { unit });
  if (exercise?.loadMode === "unilateral") return t("{unit}/side", { unit });
  return unit;
}

/** A weight plate seen face on: the calculator's icon. */
function PlateIcon() {
  return (
    <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 3v2.5M12 18.5V21" strokeLinecap="round" />
    </svg>
  );
}

type CardProps = ComponentProps<typeof ExerciseCardView>;

/** Re-renders only when this card's own props change. Superset labels and the record map are
 *  rebuilt on every render of the list, so they are compared by value. */
function sameCard(a: CardProps, b: CardProps): boolean {
  if (Object.keys(a).length !== Object.keys(b).length) return false;
  for (const k of Object.keys(a) as (keyof CardProps)[]) {
    if (k === "superset" || k === "prBySet") continue;
    if (a[k] !== b[k]) return false;
  }
  const pa = a.prBySet;
  const pb = b.prBySet;
  const ka = Object.keys(pa);
  if (ka.length !== Object.keys(pb).length || ka.some((id) => (pa[id] ?? []).join() !== (pb[id] ?? []).join())) return false;
  const x = a.superset;
  const y = b.superset;
  return x === y || (!!x && !!y && x.letter === y.letter && x.color === y.color && x.order === y.order && x.size === y.size);
}

export const ExerciseCard = memo(ExerciseCardView, sameCard);
