import { coachChat } from "./coach-chat";
import { vision } from "./vision";
import { common } from "./common";
import { workout } from "./workout";
import { settings } from "./settings";
import { exercises } from "./exercises";
import { plates } from "./plates";
import { pro } from "./pro";
import { phase } from "./phase";

/**
 * Indonesian, keyed by the English text. Split by area so several people (or passes) can work
 * on it at once; a key in two parts must have the same translation.
 */
export const ID: Record<string, string> = {
  ...common,
  ...vision,
  ...coachChat,
  ...workout,
  ...settings,
  ...exercises,
  ...plates,
  ...pro,
  ...phase,
};
