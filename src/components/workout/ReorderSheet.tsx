"use client";

import { useState } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { ChevronDown, ChevronUp, GripVertical } from "@/components/icons";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useAllExercises } from "@/store/useExerciseStore";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { ExerciseThumb } from "@/components/exercise/ExerciseThumb";
import { useT } from "@/i18n";
import type { SessionExercise } from "@/types/workout";

/** One empty list: a fresh [] on every read re-renders forever once the workout ends (Zustand 5). */
const NO_EXERCISES: SessionExercise[] = [];

/**
 * Reorder the workout's exercises: drag a row by its handle, or use the arrows (the keyboard and
 * screen reader route). Nothing changes until Done, so a stray drag can be undone with Cancel.
 */
export function ReorderSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const exercises = useWorkoutStore((s) => s.active?.exercises ?? NO_EXERCISES);
  const reorder = useWorkoutStore((s) => s.reorderExercises);
  const { byId } = useAllExercises();
  const [order, setOrder] = useState(() => exercises.map((e) => e.id));
  const byItem = new Map(exercises.map((e) => [e.id, e]));

  const move = (i: number, dir: -1 | 1) =>
    setOrder((o) => {
      const j = i + dir;
      if (j < 0 || j >= o.length) return o;
      const next = [...o];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  return (
    <Sheet
      open
      onClose={onClose}
      title={t("Reorder exercises")}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={onClose}>{t("Cancel")}</Button>
          <Button
            variant="primary"
            onClick={() => {
              reorder(order);
              onClose();
            }}
          >
            {t("Done")}
          </Button>
        </div>
      }
    >
      <Reorder.Group axis="y" values={order} onReorder={setOrder} onDragStartCapture={(e) => e.preventDefault()} className="flex select-none flex-col gap-1.5">
        {order.map((id, i) => {
          const item = byItem.get(id);
          const ex = item ? byId[item.exerciseId] : undefined;
          const name = ex?.name ?? t("Removed exercise");
          return (
            <Row key={id} id={id}>
              {(controls) => (
                <>
                  <button
                    type="button"
                    aria-hidden="true"
                    tabIndex={-1}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      window.getSelection()?.removeAllRanges();
                      controls.start(e);
                    }}
                    className="flex h-12 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-text-muted active:cursor-grabbing"
                  >
                    <GripVertical size={18} />
                  </button>
                  {ex && <ExerciseThumb exercise={ex} size={40} />}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label={t("Move {name} up", { name })}
                    className="flex size-11 items-center justify-center rounded-ctl text-text-muted hover:bg-ink/[0.06] hover:text-text disabled:opacity-30"
                  >
                    <ChevronUp aria-hidden="true" size={18} className="box-content rounded-md bg-accent-solid/25 p-1 text-accent" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === order.length - 1}
                    aria-label={t("Move {name} down", { name })}
                    className="flex size-11 items-center justify-center rounded-ctl text-text-muted hover:bg-ink/[0.06] hover:text-text disabled:opacity-30"
                  >
                    <ChevronDown aria-hidden="true" size={18} className="box-content rounded-md bg-accent-solid/25 p-1 text-accent" />
                  </button>
                </>
              )}
            </Row>
          );
        })}
      </Reorder.Group>
    </Sheet>
  );
}

function Row({ id, children }: { id: string; children: (controls: ReturnType<typeof useDragControls>) => React.ReactNode }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={id}
      dragListener={false}
      dragControls={controls}
      className="relative flex select-none items-center gap-2 rounded-xl border border-ink/[0.06] bg-surface-2 pr-1"
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 30px rgb(0 0 0 / 0.5)" }}
    >
      {children(controls)}
    </Reorder.Item>
  );
}
