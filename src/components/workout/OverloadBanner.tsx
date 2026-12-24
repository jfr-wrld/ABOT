"use client";

import { useLocationStore } from "@/store/useLocationStore";
import { coachPlateLoad } from "@/lib/gym-equipment";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useMemo, useState } from "react";
import { AlertTriangle, RotateCcw, Scissors, Shield, TrendingUp, Zap } from "@/components/icons";
import type { Exercise, SessionExercise, WeightUnit } from "@/types/workout";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useAllExercises } from "@/store/useExerciseStore";
import { coachConfidence, KIND_LABEL, suggestOverload, type OverloadKind } from "@/lib/progressive-overload";
import { muscleFatigue } from "@/lib/muscle-recovery";
import { formatVolume, formatWeight } from "@/lib/units";
import { feedback } from "@/lib/feedback";
import { useT } from "@/i18n";
import { useEntitlements } from "@/store/useEntitlements";
import { ProBadge } from "@/components/paywall/ProBadge";

/**
 * Each call's colour, in theme tokens so it reads on chalk and on iron: good news (more load,
 * more reps, a return) in the accent, a pause in the muted text, a step back (deload, one set
 * fewer) in the caution orange.
 */
const LOOK: Record<OverloadKind, { color: string; Icon: typeof Zap; label: string }> = {
  load: { color: "var(--color-accent-text)", Icon: Zap, label: KIND_LABEL.load },
  reps: { color: "var(--color-accent-text)", Icon: TrendingUp, label: KIND_LABEL.reps },
  deload: { color: "var(--color-caution)", Icon: AlertTriangle, label: KIND_LABEL.deload },
  hold: { color: "var(--color-text-muted)", Icon: Shield, label: KIND_LABEL.hold },
  trim: { color: "var(--color-caution)", Icon: Scissors, label: KIND_LABEL.trim },
  comeback: { color: "var(--color-accent-text)", Icon: RotateCcw, label: KIND_LABEL.comeback },
};

/**
 * The Coach Pill under an exercise's name: next target from the last three sessions
 * (lib/progressive-overload). Apply writes it into every set still to do. Hidden when there is
 * no call to make, or when the sets left already hold the target.
 */
export function OverloadBanner({ item, exercise, unit }: { item: SessionExercise; exercise: Exercise | undefined; unit: WeightUnit }) {
  const t = useT();
  const sessions = useWorkoutStore((s) => s.sessions);
  const active = useWorkoutStore((s) => s.active);
  const applyCoach = useWorkoutStore(state => state.applyCoach);
  const { byId } = useAllExercises();
  const { canAccessPro, openPaywall } = useEntitlements();
  const startedAt = active?.startedAt;
  const repeated = !!active?.routineId && active.exercises.some(other =>
    other.id !== item.id && other.exerciseId === item.exerciseId);
  const s = useMemo(() => {
    // Lean bulk adds a set only when every muscle the lift trains is fully recovered.
    const fatigue = exercise ? muscleFatigue(sessions, byId, startedAt ?? 0) : {};
    const fresh = !!exercise && exercise.primaryMuscles.every((m) => (fatigue[m] ?? 0) < 1);
    return suggestOverload(exercise, sessions, {
      unit, excludeSessionId: active?.id, variant: { byId, locationId: active?.locationId }, fresh, now: startedAt,
      routineId: active?.routineId, routineBlockId: item.routineBlockId, repeated,
    });
  }, [exercise, sessions, unit, active?.id, active?.locationId, byId, startedAt, active?.routineId, item.routineBlockId, repeated]);
  const [details, setDetails] = useState(false);
  const gym = useLocationStore(state => state.locations.find(g => g.id === active?.locationId));
  const kg = s?.kind !== "trim" ? s?.weightKg : null;
  const plates = useMemo(() => gym && kg && exercise?.equipment === "barbell"
    ? coachPlateLoad(gym, kg, exercise?.id) : null, [gym, kg, exercise?.equipment, exercise?.id]);
  const mismatch = plates && (plates.belowBar || plates.remainder > 0);
  const alternative = mismatch && !plates.belowBar && plates.loadedKg > 0 ? plates.loadedKg : null;
  const todo = item.sets.filter((x) => !x.completed && x.type !== "warmup");
  if (!s || todo.length === 0) return null;
  // Trim needs a set to drop; the extra set is shown until one has been added this session.
  if (s.kind === "trim" && (todo.length < 2 || item.coachSetAdjusted)) return null;
  const extraDue = !!s.extraSet && !item.coachSetAdjusted && !active?.timeBudgetMin && !active?.adaptedRoutine;
  if (s.kind !== "trim" && !extraDue && todo.every((x) => x.reps === s.reps && (s.weightKg === null || x.weightKg === s.weightKg))) return null;

  if (!extraDue && alternative !== null && todo.every(x => x.weightKg === alternative && x.reps === s.reps)) return null;

  const confidence = coachConfidence(s);
  const why = t(s.why, { n: s.reps });
  const look = { ...LOOK[s.kind], label: s.label ?? LOOK[s.kind].label };
  const describe = (weight: number | null) => !weight ? t("Bodyweight") : weight < 0
    ? `${t("Assisted")} ${formatWeight(-weight, unit)}`
    : exercise?.loadMode === "per_hand" ? t("{weight} / hand", { weight: formatWeight(weight, unit) }) : formatWeight(weight, unit);
  const w = describe(s.weightKg);
  const target = `${w} × ${s.reps}`;
  const change =
    s.kind === "deload" || s.kind === "comeback"
      ? `${(100 * s.deltaKg / s.last.topKg).toLocaleString(t.locale, { maximumFractionDigits: 1 })}%`
      : s.kind === "trim"
        ? t("−1 set")
        : s.kind === "hold"
          ? t("hold")
          : s.deltaKg !== 0
            ? `${s.deltaKg > 0 ? "+" : "−"}${formatWeight(Math.abs(s.deltaKg), unit)}`
            : s.deltaReps !== 0
              ? t.n(s.deltaReps, "+{n} rep", "+{n} reps")
              : "";
  const delta = [change, extraDue ? t("+1 set") : ""].filter(Boolean).join(", ");

  function apply(weightKg: number | null) {
    setDetails(false);
    if (!canAccessPro("progressive_overload_coach")) {
      openPaywall("progressive_overload_coach");
      return;
    }
    feedback.tick();
    applyCoach(item.id, weightKg, s!.reps, s!.kind === "trim" ? "trim" : extraDue ? "extra" : undefined);
  }

  return (
    <div
      role="group"
      aria-label={t("Coach: {label}", { label: t(look.label) })}
      className="session-coach mx-1 flex items-center gap-2 border-b border-line"
    >
      <button type="button" className="min-h-11 min-w-0 flex-1 text-left" aria-haspopup="dialog"
        aria-label={t("Why this target?")} onClick={() => setDetails(true)}>
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-semibold" style={{ color: look.color }}>
          {t(look.label)}
          <ProBadge />
        </span>
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="num text-base font-bold text-text">{target}</span>
          {delta && <span className="num text-xs font-semibold" style={{ color: look.color }}>{delta}</span>}
        </span>
        <span className="sr-only">{t("Why this target?")}</span>
      </button>
      <button
        type="button"
        onClick={() => mismatch ? setDetails(true) : apply(s.weightKg)}
        title={why}
        aria-label={s.kind === "trim" ? t("Remove one remaining work set") : mismatch ? t("Check plates") : t("Apply {target} to the sets left", { target })}
        className="raised min-h-11 shrink-0 rounded-ctl px-3.5 text-sm font-semibold"
        style={{ color: look.color }}
      >
        {mismatch ? t("Check plates") : t("Apply")}
      </button>
      {details && (
        <Sheet open onClose={() => setDetails(false)} title={t("Why this target?")}>
          <div className="grid gap-3 text-sm">
            <div>
              <p className="font-semibold text-accent-text">{t(look.label)} · {target}{repeated && <> · {t("This block only")}</>}</p>
              <p className="mt-1">{why}</p>
              {extraDue && <p>{t("Lean bulk adds one work set while your muscles appear recovered.")}</p>}
            </div>
            <div className="border-y border-line py-3">
              <p className="font-semibold">{t(confidence.level)}</p>
              <p className="mt-1 text-text-muted">{t(confidence.reason)}</p>
            </div>
            <ol className="divide-y divide-line">
              {s.history.map((entry, index) => (
                <li key={index} className="py-2 first:pt-0">
                  <div className="flex flex-wrap justify-between gap-1 text-xs text-text-muted">
                    <time>{new Date(entry.startedAt).toLocaleDateString(t.locale, { day: "numeric", month: "short", year: "numeric" })}</time>
                    <span>{entry.avgRpe === null ? t("No RPE") : t("Avg RPE {n}", { n: entry.avgRpe.toLocaleString(t.locale, { maximumFractionDigits: 1 }) })}</span>
                  </div>
                  <p className="num font-semibold">{index === 0 ? t("Last top sets") + " · " : ""}{describe(entry.topKg)} × {entry.topReps.join(", ")}</p>
                  {entry.volume > 0 && <span className="num text-xs text-text-muted">{t("Work volume")} · {formatVolume(entry.volume, unit)}</span>}
                </li>
              ))}
            </ol>
            {s.kind !== "trim" && <p className="text-xs text-text-muted">
              {t.n(todo.length, "Updates {n} remaining work set.", "Updates {n} remaining work sets.")}
            </p>}
            {plates && gym && (
              <div className="rounded-ctl bg-surface-2 p-3">
                <p className="font-semibold">{gym.name} · {t("Bar")} {plates.bar} {plates.unit}</p>
                {plates.belowBar ? <p>{t("The empty bar exceeds the target.")}</p> : <>
                  {mismatch && <p>{t("These plates cannot make the target.")}</p>}
                  <p>{t("Per side")} · {plates.perSide.map(p => `${p.count} × ${p.plate} ${plates.unit}`).join(" + ") || t("Empty bar")}</p>
                </>}
              </div>
            )}
            {alternative !== null && (
              <Button variant="primary" onClick={() => apply(alternative)}>
                {t("Use {target}", { target: `${describe(alternative)} × ${s.reps}` })}
              </Button>
            )}
            <Button variant={mismatch ? "ghost" : "primary"} onClick={() => apply(s.weightKg)}>
              {s.kind === "trim" ? t("−1 set") : t("Use {target}", { target })}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
