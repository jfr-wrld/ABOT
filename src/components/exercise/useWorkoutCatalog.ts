import { useMemo } from "react";
import { exerciseUsage } from "@/lib/exercise-usage";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useBrowsableExercises } from "@/store/useExerciseStore";
import { useFavorites } from "./FavoriteButton";
import { availableAtHome } from "@/lib/home-workout";

export function useWorkoutCatalog(forSession = false) {
  const home = useWorkoutStore(s => forSession ? s.active?.homeSetup : undefined);
  const sessions = useWorkoutStore(s => s.sessions);
  const { favorites } = useFavorites();
  const usage = useMemo(() => exerciseUsage(sessions), [sessions]);
  const index = useBrowsableExercises(usage.lastDone, favorites);
  const list = useMemo(() => home ? index.list.filter(e => availableAtHome(e, home)) : index.list, [index.list, home]);
  return { ...index, list, usage, favorites, home };
}
