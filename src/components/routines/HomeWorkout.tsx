"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Home } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ExerciseThumb } from "@/components/exercise/ExerciseThumb";
import { useAllExercises, useExerciseStore, useExtendedLibrary } from "@/store/useExerciseStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useT } from "@/i18n";
import { homePlan } from "@/lib/home-workout";

export function HomeWorkout({ rest }: { rest: number }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bench, setBench] = useState(false);
  const [dumbbells, setDumbbells] = useState(false);
  useExtendedLibrary(open);
  const { byId } = useAllExercises();
  const plan = homePlan({ bench, dumbbells }).map(id => byId[id]);
  const start = (empty: boolean) => {
    const store = useWorkoutStore.getState();
    if (store.active) return;
    store.startEmpty(rest, { bench, dumbbells });
    if (!empty) {
      for (const exercise of plan) {
        useExerciseStore.getState().adopt(exercise);
        store.addExercise(exercise.id, rest);
      }
    }
    setOpen(false);
    router.push(empty ? "/workout?add=1" : "/workout");
  };
  return <>
    <Button onClick={() => setOpen(true)} aria-haspopup="dialog">
      <Home size={18} aria-hidden="true" />{t("Home workout")}
    </Button>
    <Sheet open={open} title={t("Home workout")} onClose={() => setOpen(false)}
      footer={<div className="flex gap-2">
        <Button onClick={() => start(true)}>{t("Start empty")}</Button>
        <Button variant="primary" className="flex-1" disabled={!plan.every(Boolean)} onClick={() => start(false)}>
          {t("Start workout")}
        </Button>
      </div>}>
      <div className="grid grid-cols-2 gap-2">
        <Button aria-pressed={bench} variant={bench ? "primary" : "secondary"} onClick={() => setBench(!bench)}>{t("Flat bench")}</Button>
        <Button aria-pressed={dumbbells} variant={dumbbells ? "primary" : "secondary"} onClick={() => setDumbbells(!dumbbells)}>{t("Dumbbells")}</Button>
      </div>
      <p className="mt-4 mb-1 text-sm font-semibold text-text-muted">
        {bench ? t("With bench") : t("Without bench")} · {dumbbells ? t("Dumbbells") : t("Bodyweight")}
      </p>
      <ul className="divide-y divide-line">
        {plan.map(ex => ex && <li key={ex.id} className="flex items-center gap-3 py-2 text-sm">
          <ExerciseThumb exercise={ex} size={40} />
          <span className="flex-1">{ex.name}</span>
          <span className="text-text-muted">{t("{n} sets", { n: 3 })}</span>
        </li>)}
      </ul>
    </Sheet>
  </>;
}
