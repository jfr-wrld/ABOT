"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Timer } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useT } from "@/i18n";
import { timeWorkout, type WorkoutMinutes } from "@/lib/time-workout";
import { useAllExercises } from "@/store/useExerciseStore";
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
  const { byId } = useAllExercises();
  const [minutes, setMinutes] = useState<WorkoutMinutes | null>(30);
  const [priority, setPriority] = useState<string>();
  const plan = timeWorkout(routine, minutes, byId, priority);
  const counts = new Map(plan.routine.exercises.map(e => [e.id, e.sets.length]));
  function start() {
    const store = useWorkoutStore.getState();
    if (store.active || plan.over || !plan.sets) return;
    store.startFromRoutine(plan.routine, minutes ?? undefined);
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
      <div className="grid grid-cols-4 gap-1 rounded-ctl bg-surface-2 p-1">
        {([20, 30, 45, null] as const).map(n => (
          <button key={n ?? "full"} type="button" aria-pressed={minutes === n} onClick={() => setMinutes(n)}
            className="min-h-11 rounded-lg text-sm font-semibold aria-pressed:bg-accent-solid aria-pressed:text-black">
            {n ? t("{n} min", { n }) : t("Full")}
          </button>
        ))}
      </div>
      <p className="mt-4 text-lg font-bold num" aria-live="polite">
        ~{t("{n} min", { n: plan.minutes })} · {t.n(plan.sets, "{n} set", "{n} sets")}
      </p>
      {plan.over && <p role="alert" className="mt-2 text-sm text-caution">{t("Choose more time or another priority to keep the warm-up and rest.")}</p>}
      <p className="mt-1 text-sm text-text-muted">{minutes ? t("Choose the main lift to keep. Your saved routine stays the same.") : t("All exercises and sets included.")}</p>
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
