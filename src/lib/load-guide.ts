import type { T } from "@/i18n";
import type { Exercise } from "@/types/workout";
import { isTimed } from "./set-metrics";

export function loadGuide(exercise: Exercise, t: T) {
  if (isTimed(exercise.logType)) return null;
  return !exercise.isBodyweight && ["machine", "smith_machine"].includes(exercise.equipment)
    ? t("For plates, check the starting resistance on the machine or ask staff. For a weight stack, log the selected number directly.")
    : exercise.equipment === "cable" && !exercise.isBodyweight
    ? t("Log the selected stack weight. Do not add the handle or count the stack twice.")
    : exercise.isBodyweight && exercise.equipment === "band"
    ? t("Band assistance varies. Log reps; no fixed kg load is assumed.")
    : exercise.loadMode === "unilateral"
      ? t("Enter the total load held while training one side. Reps are per side; complete both sides. With two dumbbells, add their weights.")
      : exercise.equipment === "barbell" || exercise.equipment === "smith_machine"
        ? t("Enter total weight including the bar and all plates. Use the actual bar weight for this equipment.")
        : exercise.loadMode === "per_hand"
          ? t("Enter the weight of one dumbbell and reps per hand. Volume counts both hands.")
          : exercise.isBodyweight
          ? t("Log only added weight or assistance. Leave weight blank for bodyweight alone.")
          : t("Log the total weight moved in one rep.");
}
