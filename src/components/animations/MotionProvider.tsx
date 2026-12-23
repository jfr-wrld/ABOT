"use client";

import { useSettingsStore } from "@/store/useSettingsStore";
import { MotionConfig } from "framer-motion";
import { useEffectsMode } from "@/components/layout/EffectsController";

/**
 * With reduce-motion on, framer-motion drops movement and scale but keeps fades. Settings >
 * Visual effects on Light does the same for everyone on this phone.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const mode = useEffectsMode();
  const reduce = useSettingsStore(s => s.reduceMotion);
  return <MotionConfig reducedMotion={reduce || mode === "lite" ? "always" : "user"}>{children}</MotionConfig>;
}
