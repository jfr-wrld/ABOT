"use client";
import { useState } from "react";
import { Timer } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import type { Routine } from "@/types/workout";
import dynamic from "next/dynamic";

const Preview = dynamic(() => import("./TimeWorkoutPreview"));

export function TimeWorkout({ name, routine, compact = false, onStarted }: {
  name: string;
  routine: Routine | (() => Routine);
  compact?: boolean;
  onStarted?: () => void;
}) {
  const t = useT();
  const [selected, setSelected] = useState<Routine | null>(null);
  const busy = useWorkoutStore(s => !!s.active);
  if (busy) return null;
  return <>
    <Button aria-label={t("Choose duration for {name}", { name })} aria-haspopup="dialog"
      className={compact ? "size-12 shrink-0 !px-0" : "min-h-11 w-full !bg-transparent text-sm"}
      onClick={() => setSelected(typeof routine === "function" ? routine() : routine)}>
      <Timer size={17} aria-hidden="true" />{!compact && t("Choose duration")}
    </Button>
    {selected && <Preview routine={selected} close={() => setSelected(null)} onStarted={onStarted} />}
  </>;
}
