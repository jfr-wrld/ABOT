"use client";

import { useState } from "react";
import { ChevronDown, NotebookPen } from "@/components/icons";
import type { Exercise, SessionExercise } from "@/types/workout";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { variationLabel, variationsFor } from "@/data/variations";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { feedback } from "@/lib/feedback";
import { VariationIcon } from "./VariationIcon";
import { useT } from "@/i18n";

/**
 * Under the exercise name: the variation chosen for today (grip, stance, angle) and the note,
 * both in view while lifting instead of behind the options menu. With neither set, two quiet
 * buttons offer them.
 */
export function ExerciseExtras({ item, exercise, name, previousNote }: { previousNote?: string; item: SessionExercise; exercise: Exercise | undefined; name: string }) {
  const t = useT();
  const [variationOpen, setVariationOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const options = variationsFor(exercise);
  const note = item.notes?.trim();

  return (
    <div className="mt-2 flex flex-col gap-1.5 px-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {options.length > 0 && (
          <button
            type="button"
            onClick={() => setVariationOpen(true)}
            aria-haspopup="dialog"
            aria-label={item.variation ? t("Variation: {variation}. Change", { variation: t(variationLabel(item.variation)) }) : t("Choose a variation")}
            className={`flex min-h-11 items-center gap-1 rounded-full border px-3 text-xs font-semibold ${
              item.variation ? "border-accent/50 bg-accent-tint text-text" : "raised text-text-muted hover:text-text"
            }`}
          >
            {item.variation && <VariationIcon variation={item.variation} size={18} />}
            {item.variation ? t(variationLabel(item.variation)) : t("Variation")}
            <ChevronDown aria-hidden="true" size={14} />
          </button>
        )}
        {!note && !previousNote && (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            aria-haspopup="dialog"
            aria-label={t("Add a note for {name}", { name })}
            className="flex min-h-11 items-center gap-1 rounded-full raised px-3 text-xs font-semibold text-text-muted hover:text-text"
          >
            <NotebookPen aria-hidden="true" size={14} />
            {t("Note")}
          </button>
        )}
      </div>
      {!note && previousNote && (
        <button type="button" aria-haspopup="dialog" onClick={() => setNoteOpen(true)}
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-ctl bg-well px-3 text-left text-xs shadow-[var(--sink)]">
          <NotebookPen aria-hidden="true" size={15} className="shrink-0 text-text-muted" />
          <span className="shrink-0 font-semibold">{t("Previous note")}</span>
          <span className="truncate text-text-muted">{previousNote}</span>
        </button>
      )}
      {note && (
        <button
          type="button"
          onClick={() => setNoteOpen(true)}
          aria-label={t("Note for {name}: {note}. Edit", { name, note })}
          className="flex min-h-11 items-start gap-1.5 rounded-ctl bg-surface-2 px-2.5 py-2 text-left text-sm text-text-muted hover:text-text"
        >
          <NotebookPen aria-hidden="true" size={14} className="mt-0.5 shrink-0" />
          <span className="line-clamp-2 min-w-0 whitespace-pre-line wrap-anywhere">{note}</span>
        </button>
      )}

      <Sheet open={variationOpen} onClose={() => setVariationOpen(false)} title={t("Variation for {name}", { name })}>
        <div role="radiogroup" aria-label={t("Variation")} className="grid grid-cols-2 gap-2">
          {[undefined, ...options].map((key) => {
            const on = item.variation === key;
            return (
              <button
                key={key ?? "none"}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  feedback.tick();
                  useWorkoutStore.getState().setExerciseVariation(item.id, key);
                  setVariationOpen(false);
                }}
                className={`chip flex min-h-14 items-center gap-2.5 rounded-ctl border px-3 text-left text-sm font-semibold ${
                  on ? "border-accent bg-accent-tint text-text" : "border-line-strong text-text hover:bg-surface-2"
                }`}
              >
                <VariationIcon variation={key} size={28} className={on ? "text-text" : "text-text-muted"} />
                {key ? t(variationLabel(key)) : t("Standard")}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-text-muted">{t("Records stay with the exercise; the variation is kept in this workout's history.")}</p>
      </Sheet>

      <Sheet open={noteOpen} onClose={() => setNoteOpen(false)} title={t("Note for {name}", { name })}>
        <PreviousNote item={item} previousNote={previousNote} />
        <textarea
          aria-label={t("Notes for this exercise")}
          value={item.notes ?? ""}
          onChange={(e) => useWorkoutStore.getState().setExerciseNotes(item.id, e.target.value)}
          rows={3}
          placeholder={t("Seat height, grip, cues")}
          className="w-full rounded-ctl border border-line-strong bg-surface-2 px-3 py-2 text-base placeholder:text-text-muted"
        />
        <Button className="mt-3 w-full" onClick={() => setNoteOpen(false)}>
          {t("Done")}
        </Button>
      </Sheet>
    </div>
  );
}

export function PreviousNote({ item, previousNote }: { item: SessionExercise; previousNote?: string }) {
  const t = useT();
  if (!previousNote || previousNote === item.notes?.trim()) return null;
  return (
    <div className="mb-3 rounded-ctl bg-well px-3 py-2 text-sm shadow-[var(--sink)]">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <strong className="text-xs text-text-muted">{t("Previous note")}</strong>
        {!item.notes?.trim() && (
          <Button variant="ghost" className="min-h-11" onClick={() => useWorkoutStore.getState().setExerciseNotes(item.id, previousNote)}>
            {t("Use note")}
          </Button>
        )}
      </div>
      <p className="max-h-32 overflow-y-auto whitespace-pre-wrap wrap-anywhere">{previousNote}</p>
    </div>
  );
}
