import { useState } from "react";
import { illustrationFrames } from "@/lib/exercise-photo";
import type { Exercise } from "@/types/workout";

/** If any pose fails, switch the whole sequence so two different demos never mix. */
export function useExerciseFrames(exercise: Exercise) {
  const [fallback, setFallback] = useState(false);
  const [failed, setFailed] = useState(false);
  const illustrations = fallback ? undefined : illustrationFrames(exercise);
  return {
    urls: illustrations ?? exercise.media.motionUrls ?? [],
    illustrated: !!illustrations,
    failed,
    onError: () => illustrations ? setFallback(true) : setFailed(true),
  };
}
