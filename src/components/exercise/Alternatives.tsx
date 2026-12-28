"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/i18n";
import { swapCandidates } from "@/lib/exercise-swapper";
import { exercisePath } from "@/lib/routes";
import { useSessionState } from "@/lib/useSessionState";
import { loadGuide } from "@/lib/load-guide";
import { useLocationStore } from "@/store/useLocationStore";
import { EQUIPMENT_LABELS, type Exercise } from "@/types/workout";
import { useWorkoutCatalog } from "./useWorkoutCatalog";
import { ExerciseThumb } from "./ExerciseThumb";
import { muscleNames } from "./MuscleTags";

export function Alternatives({ exercise }: { exercise: Exercise }) {
  const t = useT();
  const { list, home } = useWorkoutCatalog(true);
  const [gymId] = useSessionState("abot.lib.gym", "");
  const gym = useLocationStore(s => s.locations.find(g => g.id === gymId));
  const allowed = home ? undefined : gym?.availableEquipment;
  const [selected, setSelected] = useState("");
  const choices = swapCandidates(exercise, allowed?.length ? list.filter(e => allowed.includes(e.equipment)) : list, "all", 3);
  const compare = choices.find(c => c.exercise.id === selected)?.exercise;
  if (!choices.length) return null;
  return (
    <section className="panel p-3">
      <h2 className="text-sm font-semibold">{t("Alternatives")}</h2>
      {!!allowed?.length && gym && <p className="text-xs text-text-muted">{t("Equipment at {gym}", { gym: gym.name })}</p>}
      {choices.map(({ exercise: other, reason }) =>
        <div key={other.id} className="mt-2 flex items-center gap-2">
          <Link href={exercisePath(other.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
            <ExerciseThumb exercise={other} size={44} />
            <div className="min-w-0 text-sm font-semibold">{other.name}
              <p className="text-xs font-normal text-text-muted">{reason.kind === "pattern" ? t("Same movement") : muscleNames(other.primaryMuscles, t)}</p>
            </div>
          </Link>
          <button type="button" className="min-h-11 rounded-xl bg-surface-2 px-2 text-xs font-semibold"
            aria-expanded={other.id === selected} onClick={() => setSelected(other.id === selected ? "" : other.id)}>
            {other.id === selected ? t("Close") : t("Compare exercises")}
          </button>
        </div>)}
      {compare && <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs leading-relaxed">
        {[exercise, compare].map(e => <div key={e.id} className="min-w-0 break-words">
          <h3 className="font-bold">{e.name}</h3>
          <p>{t(EQUIPMENT_LABELS[e.equipment])} · {muscleNames(e.primaryMuscles, t)}</p>
          <p className="mt-2 text-text-muted">{loadGuide(e, t)}</p>
        </div>)}
      </div>}
    </section>
  );
}
