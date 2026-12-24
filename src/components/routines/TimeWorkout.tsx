"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Timer } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useT } from "@/i18n";
import { timeWorkout, type WorkoutMinutes } from "@/lib/time-workout";
import { useWorkoutCatalog } from "@/components/exercise/useWorkoutCatalog";
import { useLocationStore } from "@/store/useLocationStore";
import { swapCandidates } from "@/lib/exercise-swapper";
import { routineTime } from "@/lib/routine-review";
import { useNow } from "@/lib/useNow";
import { adaptSession } from "@/lib/time-workout";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import type { Routine } from "@/types/workout";

export function TimeWorkout({ name, routine, compact = false, onStarted }: {
  name: string;
  routine: Routine | (() => Routine);
  compact?: boolean;
  onStarted?: () => void;
}) {
  const t = useT();
  const [selected, setSelected] = useState<Routine | null>(null);
  const busy = useWorkoutStore(s => !!s.active);
  if (busy) return null;
  return <>
    <Button aria-label={t("Choose duration for {name}", { name })} aria-haspopup="dialog"
      className={compact ? "size-12 shrink-0 !px-0" : "min-h-11 w-full !bg-transparent text-sm"}
      onClick={() => setSelected(typeof routine === "function" ? routine() : routine)}>
      <Timer size={17} aria-hidden="true" />{!compact && t("Choose duration")}
    </Button>
    {selected && <Preview routine={selected} close={() => setSelected(null)} onStarted={onStarted} />}
  </>;
}

function Preview({ routine, close, onStarted }: { routine: Routine; close: () => void; onStarted?: () => void }) {
  const t = useT();
  const router = useRouter();
  const { list, byId } = useWorkoutCatalog();
  const gym = useLocationStore(s => s.locations.find(g => g.isDefault));
  const equipment = gym?.availableEquipment;
  const [reduction, setReduction] = useState<0 | 25 | 50>(0);
  const [useSwaps, setUseSwaps] = useState(false);
  const swaps = new Map<string, string>();
  const occupied = new Set(routine.exercises.map(e => e.exerciseId));
  const missing = equipment?.length ? routine.exercises.filter(e => {
    const def = byId[e.exerciseId];
    return def && !equipment.includes(def.equipment);
  }) : [];
  for (const block of missing) {
    const from = byId[block.exerciseId]!;
    const options = list.filter(e => equipment?.includes(e.equipment) && !occupied.has(e.id) && e.logType === from.logType);
    const next = swapCandidates(from, options, "all").find(c => c.reason.kind === "pattern");
    if (next) {
      swaps.set(block.id, next.exercise.id);
      occupied.add(next.exercise.id);
    }
  }
  const [minutes, setMinutes] = useState<WorkoutMinutes | null>(30);
  const [priority, setPriority] = useState<string>();
  const adapted = adaptSession(routine, reduction, useSwaps ? swaps : undefined);
  const plan = timeWorkout(adapted, minutes, byId, priority);
  const sessions = useWorkoutStore(s => s.sessions);
  const now = useNow(60000);
  const estimate = !minutes && !reduction && !useSwaps ? routineTime(routine, sessions, now).minutes : plan.minutes;
  const counts = new Map(plan.routine.exercises.map(e => [e.id, e.sets.length]));
  function start() {
    const store = useWorkoutStore.getState();
    if (store.active || plan.over || !plan.sets) return;
    store.startFromRoutine(plan.routine, minutes ?? undefined, reduction > 0 || (useSwaps && swaps.size > 0));
    close();
    onStarted?.();
    router.push("/workout");
  }
  return (
    <Sheet open onClose={close} title={t("Choose duration")} footer={
      <Button className="min-h-12 w-full" variant="primary" disabled={plan.over || !plan.sets} onClick={start}>
        {t("Start workout")}
      </Button>
    }>
      <p className="mb-3 text-sm font-semibold">{routine.name}</p>
      <div className="grid grid-cols-5 gap-1 rounded-ctl bg-surface-2 p-1">
        {([15, 20, 30, 45, null] as const).map(n => (
          <button key={n ?? "full"} type="button" aria-pressed={minutes === n} onClick={() => setMinutes(n)}
            className="min-h-11 rounded-lg text-xs font-semibold aria-pressed:bg-accent-solid aria-pressed:text-black">
            {n ? t("{n} min", { n }) : t("Full")}
          </button>
        ))}
      </div>
      <details className="mt-2 border-b border-line" open={missing.length > 0 || undefined}>
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t("Adjust this session")}</summary>
        <p className="mb-2 text-xs text-text-muted">{t("Deload by reducing work sets. Keep warm-ups, weight and rest.")}</p>
        <div className="grid grid-cols-3 gap-2 pb-3" role="group" aria-label={t("Deload")}>
          {([0, 25, 50] as const).map(n => <Button key={n} aria-pressed={reduction === n}
            variant={reduction === n ? "primary" : "secondary"} onClick={() => setReduction(n)}>
            {n ? "−" + n + "%" : t("Off")}
          </Button>)}
        </div>
        {gym && missing.length > 0 && <div className="pb-3 text-sm">
          <p className="font-semibold">{t("Missing at {gym}", { gym: gym.name })}</p>
          {missing.map(e => <p key={e.id} className="mt-1 text-xs text-text-muted">
            {byId[e.exerciseId]?.name} → {byId[swaps.get(e.id) ?? ""]?.name ?? t("No match · kept")}
          </p>)}
          {swaps.size > 0 && <label className="flex min-h-11 items-center gap-2">
            <input className="size-5 accent-accent" type="checkbox" checked={useSwaps} onChange={e => setUseSwaps(e.target.checked)} />
            {t("Use alternatives for this session")}
          </label>}
        </div>}
      </details>
      <p className="mt-4 text-lg font-bold num" aria-live="polite">
        ~{t("{n} min", { n: estimate })} · {t.n(plan.sets, "{n} set", "{n} sets")}
      </p>
      {plan.over && <p role="alert" className="mt-2 text-sm text-caution">{t("Choose more time or another priority to keep the warm-up and rest.")}</p>}
      {(reduction > 0 || useSwaps) && <p className="text-xs text-text-muted">{t("Your saved routine stays the same.")}</p>}
      <p className="mt-1 text-sm text-text-muted">{minutes ? t("Choose the main lift to keep. Your saved routine stays the same.") : reduction ? null : t("All exercises and sets included.")}</p>
      <ul className="mt-3 divide-y divide-line">
        {plan.blocks.map(block => (
          <li key={block[0]!.id}>
            <label className="flex min-h-12 items-center gap-3 py-2">
              {minutes && <input type="radio" name="priority" className="size-5 shrink-0 accent-accent" checked={plan.main === block}
                onChange={() => setPriority(block[0]!.id)} />}
              <span className="min-w-0 flex-1">
                {block.length > 1 && <span className="field-label text-accent-text">{t("Superset")}</span>}
                {block.map(ex => {
                  const count = counts.get(ex.id) ?? 0;
                  return <span key={ex.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0">{byId[ex.exerciseId]?.name ?? ex.exerciseId}</span>
                    <span className="shrink-0 text-xs text-text-muted num">{!count ? t("Skip today") :
                      count === ex.sets.length ? t.n(count, "{n} set", "{n} sets") : t("{kept} of {total} sets", { kept: count, total: ex.sets.length })}</span>
                  </span>;
                })}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-text-muted">{t("Estimate includes setup, 45 seconds per set and planned rests. The workout ends when you finish.")}</p>
    </Sheet>
  );
}
