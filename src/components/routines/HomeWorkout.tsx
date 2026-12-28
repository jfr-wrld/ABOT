"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Home } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ExerciseThumb } from "@/components/exercise/ExerciseThumb";
import { useWorkoutCatalog } from "@/components/exercise/useWorkoutCatalog";
import { useExerciseStore, useExtendedLibrary } from "@/store/useExerciseStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useT } from "@/i18n";
import { availableAtHome, homePlan } from "@/lib/home-workout";

export function HomeWorkout({ rest }: { rest: number }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return <>
    <Button onClick={() => setOpen(true)} aria-haspopup="dialog">
      <Home size={18} aria-hidden="true" />{t("Home workout")}
    </Button>
    {open && <HomeSetupSheet rest={rest} close={() => setOpen(false)} />}
  </>;
}

function HomeSetupSheet({ rest, close }: { rest: number; close: () => void }) {
  const t = useT();
  const router = useRouter();
  const [bench, setBench] = useState(false);
  const [dumbbells, setDumbbells] = useState(false);
  const [wall, setWall] = useState(false);
  const [chair, setChair] = useState(false);
  useExtendedLibrary();
  const { byId, list } = useWorkoutCatalog();
  const chairAvailable = list.some(ex => availableAtHome(ex, { bench: false, dumbbells: false, chair: true })
    && !availableAtHome(ex, { bench: false, dumbbells: false }));
  const setup = { bench, dumbbells, wall, chair: chair && chairAvailable };
  const count = list.filter(ex => availableAtHome(ex, setup)).length;
  const plan = homePlan({ bench, dumbbells }).map(id => byId[id]);
  const start = (empty: boolean) => {
    const store = useWorkoutStore.getState();
    if (store.active) return;
    store.startEmpty(rest, setup);
    if (!empty) {
      for (const exercise of plan) {
        useExerciseStore.getState().adopt(exercise);
        store.addExercise(exercise.id, rest);
      }
    }
    close();
    router.push(empty ? "/workout?add=1" : "/workout");
  };
  return (
    <Sheet open title={t("Home workout")} onClose={close}
      footer={<div className="flex gap-2">
        <Button onClick={() => start(true)}>{t("Start empty")}</Button>
        <Button variant="primary" className="flex-1" disabled={!plan.every(Boolean)} onClick={() => start(false)}>
          {t("Start workout")}
        </Button>
      </div>}>
      <div className="grid grid-cols-2 gap-2">
        <Button aria-pressed={bench} variant={bench ? "primary" : "secondary"} onClick={() => setBench(!bench)}>{t("Flat bench")}</Button>
        <Button aria-pressed={dumbbells} variant={dumbbells ? "primary" : "secondary"} onClick={() => setDumbbells(!dumbbells)}>{t("Dumbbells")}</Button>
        <Button aria-pressed={wall} variant={wall ? "primary" : "secondary"} onClick={() => setWall(!wall)}
          className={chairAvailable ? "" : "col-span-2"}>{t("Wall")}</Button>
        {chairAvailable && <Button aria-pressed={chair} variant={chair ? "primary" : "secondary"} onClick={() => setChair(!chair)}>{t("Sturdy chair")}</Button>}
      </div>
      <p aria-live="polite" className="mt-4 mb-1 text-sm font-semibold text-text-muted">
        {t("{n} exercises available", { n: count })}
      </p>
      <ul className="divide-y divide-line">
        {plan.map(ex => ex && <li key={ex.id} className="flex items-center gap-3 py-2 text-sm">
          <ExerciseThumb exercise={ex} size={40} />
          <span className="flex-1">{ex.name}</span>
          <span className="text-text-muted">{t("{n} sets", { n: 3 })}</span>
        </li>)}
      </ul>
    </Sheet>
  );
}
