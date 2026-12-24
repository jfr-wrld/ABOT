"use client";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useT } from "@/i18n";

export function SwapNoteSheet({ name, note, routineNote, onClose, onChoose }: {
  name: string;
  note?: string;
  routineNote?: string;
  onClose: () => void;
  onChoose: (carry: boolean) => void;
}) {
  const t = useT();
  const workout = note?.trim();
  const routine = routineNote?.trim();
  return (
    <Sheet open onClose={onClose} title={t("Carry over the note?")}>
      <p className="mb-2 font-semibold wrap-anywhere">{name}</p>
      <div className="max-h-48 space-y-2 overflow-y-auto rounded-ctl bg-well p-3 text-sm whitespace-pre-wrap wrap-anywhere shadow-[var(--sink)]">
        {workout && <p>{routine && routine !== workout && <strong>{t("Workout")} · </strong>}{workout}</p>}
        {routine && routine !== workout && <p><strong>{t("Routine note")} · </strong>{routine}</p>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => onChoose(false)}>{t("Without note")}</Button>
        <Button variant="primary" onClick={() => onChoose(true)}>{t("Carry note")}</Button>
      </div>
    </Sheet>
  );
}
