import { useMemo } from "react";
import { exerciseUsage } from "@/lib/exercise-usage";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useBrowsableExercises } from "@/store/useExerciseStore";
import { useFavorites } from "./FavoriteButton";

export function useWorkoutCatalog() {
  const sessions = useWorkoutStore(s => s.sessions);
  const { favorites } = useFavorites();
  const usage = useMemo(() => exerciseUsage(sessions), [sessions]);
  const index = useBrowsableExercises(usage.lastDone, favorites);
  return { ...index, usage, favorites };
}
