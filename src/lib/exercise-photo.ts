import { illustrations } from "@/data/exercise-illustrations";
import type { Exercise } from "@/types/workout";
import { BUNDLED_THUMBS } from "@/data/exercise-thumbs.generated";

type PhotoExercise = Pick<Exercise, "id" | "media">;

/** A photo the lifter added to their own exercise, stored with it as a JPEG data URL. */
export const isOwnPhoto = (url: string) => /^data:image\/(jpeg|png|webp);base64,/.test(url);

/** A still image: a dataset photo by its extension, or one of the lifter's own. */
export const isImageUrl = (url: string) => isOwnPhoto(url) || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url);

/** The lifter's own start and end photos, if they added any (custom exercises). */
export function ownPhotos(exercise: PhotoExercise): string[] {
  return (exercise.media?.motionUrls ?? []).filter(isOwnPhoto).slice(0, 2);
}

/** The first still frame from free-exercise-db, if the exercise has one (never a video file). */
export function remotePhotoOf(exercise: PhotoExercise): string | undefined {
  const url = exercise.media?.motionUrls?.[0];
  return url && !isOwnPhoto(url) && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url) ? url : undefined;
}

/**
 * The 128 px photo that ships with the app: seed exercises in /thumbs, free-exercise-db ones in
 * /thumbs/fedb. A free-exercise-db row without images has no file, so it gets none.
 */
export function bundledThumb(exercise: PhotoExercise): string | undefined {
  if (BUNDLED_THUMBS.has(exercise.id)) return `/thumbs/${exercise.id}.webp`;
  return exercise.id.startsWith("fedb-") && remotePhotoOf(exercise) ? `/thumbs/fedb/${exercise.id.slice(5)}.webp` : undefined;
}

/**
 * Whether the exercise has a real photo of the movement that works offline. The lists browse
 * only these; the rest (Atlas machines, a few without pictures) are found by searching.
 */
export function hasPhoto(exercise: PhotoExercise): boolean {
  return localPhoto(exercise) !== undefined;
}

/** A photo that shows without a connection: the bundled one, or the lifter's own start photo. */
export function localPhoto(exercise: PhotoExercise): string | undefined {
  const own = ownPhotos(exercise)[0];
  if (own) return own;
  const entry = illustrations.get(exercise.id);
  return entry ? `/illustrations/${entry[0]}-thumb.webp` : bundledThumb(exercise);
}

/** The best photo of an exercise for a larger picture: bundled first (works offline), else online. */
export function exercisePhoto(exercise: PhotoExercise): string | undefined {
  const bundled = localPhoto(exercise);
  if (bundled) return bundled;
  const online = typeof navigator === "undefined" || navigator.onLine !== false;
  return online ? remotePhotoOf(exercise) : undefined;
}

/** The catalog mapping stays outside stored sessions and synced media. */
export function illustrationFrames(exercise: PhotoExercise): string[] | undefined {
  const entry = illustrations.get(exercise.id);
  if (!entry || ownPhotos(exercise).length) return;
  const [slug, count] = entry;
  const phases = count === 1 ? ["hold"] : count === 3 ? ["start", "mid", "end"] : ["start", "end"];
  return phases.map(phase => `/illustrations/${slug}-${phase}.webp`);
}
