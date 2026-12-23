import { illustrations } from "./exercise-illustrations";
import type { Exercise, Equipment, MuscleGroup } from "@/types/workout";

// Order breaks ties only for unused exercises. Never rewrite a session or routine ID.
export const catalogGroups = [
  ["one-arm-row-dumbbell", "atlas-one-arm-dumbbell-row"],
  ["single-arm-seated-row-cable", "atlas-seated-one-arm-cable-row"],
  ["fedb-Band_Good_Morning", "atlas-standing-band-good-morning"],
  ["fedb-Smith_Machine_Decline_Press", "fedb-Decline_Smith_Press", "atlas-smith-machine-decline-bench-press"],
  ["fedb-Smith_Machine_Incline_Bench_Press", "atlas-smith-machine-incline-bench-press"],
  ["fedb-Smith_Machine_Close-Grip_Bench_Press", "atlas-smith-machine-close-grip-bench-press"],
  ["fedb-Smith_Machine_Pistol_Squat", "atlas-smith-machine-pistol-squat"],
  ["fedb-Smith_Machine_Overhead_Shoulder_Press", "atlas-smith-machine-shoulder-press"],
  ["fedb-Smith_Machine_Calf_Raise", "atlas-smith-machine-standing-calf-raise"],
  ["fedb-Smith_Single-Leg_Split_Squat", "atlas-smith-machine-bulgarian-split-squat"],
];

export function smithName(id: string) {
  if (!/^fedb-(Smith_|Decline_Smith_Press$)/.test(id)) return;
  const lift = id.slice(5).replace(/Smith_(Machine_)?/, "").replaceAll("_", " ");
  return (lift === "Decline Press" ? "Decline Bench Press" : lift) + " (Smith Machine)";
}

// Keep saved load rules and isMachineDependent, which determine historical PR keys.
export function catalogDisplay(e: Exercise): Exercise {
  if (e.id === "t-bar-row") return { ...e, name: "T-Bar Row (Machine)" };
  if (e.id === "atlas-t-bar-row") return { ...e, name: "T-Bar Row (Barbell)" };
  const name = smithName(e.id);
  return name ? { ...e, equipment: "smith_machine", name } : e;
}

export interface PackFilter {
  equipment?: Equipment;
  muscle?: MuscleGroup;
}

export function matchesPack(row: { equipment: string; muscle?: string }, filter: PackFilter) {
  return (!filter.equipment || row.equipment === filter.equipment) && (!filter.muscle || row.muscle === filter.muscle);
}

export function visibleCatalog(
  list: Exercise[], installed: boolean | PackFilter, lastDone: Record<string, number>, favorites: ReadonlySet<string>,
) {
  const available = installed === true ? list : list.filter(e =>
    e.isCustom || (!e.id.startsWith("fedb-") && illustrations.has(e.id)) ||
    (installed && matchesPack({ equipment: e.equipment, muscle: e.primaryMuscles[0] }, installed)));
  const ids = new Set(available.map(e => e.id));
  for (const group of catalogGroups) {
    const matches = group.filter(id => ids.has(id));
    matches.sort((a, b) => (lastDone[b] ?? 0) - (lastDone[a] ?? 0) || Number(favorites.has(b)) - Number(favorites.has(a)) || Number(illustrations.has(b)) - Number(illustrations.has(a)));
    for (const id of matches.slice(1)) ids.delete(id);
  }
  return available.filter(e => ids.has(e.id));
}
