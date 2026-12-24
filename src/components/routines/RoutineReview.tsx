"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/i18n";
import { useRoutineStore } from "@/store/useRoutineStore";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useAllExercises } from "@/store/useExerciseStore";
import { useTrainingSchedule } from "@/lib/useTrainingSchedule";
import { useNow } from "@/lib/useNow";
import { routineEditPath } from "@/lib/routes";
import { reviewRoutines, routineTime, scheduledRoutines } from "@/lib/routine-review";
import { BUCKET_LABEL, type Bucket } from "@/lib/training-focus";
import { muscleLabel } from "@/components/exercise/MuscleTags";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Select } from "@/components/ui/Select";

export function RoutineReview({ editing }: { editing?: string }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  return <>
    <Button className="min-h-11 w-full" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {t("Review training plan")}
    </Button>
    {open && <Sheet open title={t("Review training plan")} onClose={() => setOpen(false)}>
      <Report editing={editing} />
    </Sheet>}
  </>;
}

function Report({ editing }: { editing?: string }) {
  const t = useT();
  const routines = useRoutineStore(s => s.routines).filter(r => r.exercises.length);
  const { byId } = useAllExercises();
  const sessions = useWorkoutStore(s => s.sessions);
  const schedule = useTrainingSchedule();
  const now = useNow(60000);
  const week = scheduledRoutines(schedule, routines);
  const [choice, setChoice] = useState(editing ?? (week.slots.length ? "" : routines[0]?.id));
  const selected = routines.find(r => r.id === choice);
  const slots = selected ? [selected] : week.slots;
  const { balance, muscles, total, overlaps, unknown } = reviewRoutines(slots, byId);
  const unique = [...new Set(slots)];
  const times = new Map(unique.map(r => [r, routineTime(r, sessions, now)]));
  const minutes = slots.reduce((sum, r) => sum + times.get(r)!.minutes, 0);
  const compare = !selected && !week.unassigned && !unknown && balance.push + balance.pull > 0;
  const difference = balance.push - balance.pull;
  const options = [
    ...(week.slots.length ? [{ value: "", label: t("Scheduled week") }] : []),
    ...routines.map(r => ({ value: r.id, label: r.name })),
  ];
  return <div className="space-y-4 pb-4 text-sm">
    {options.length > 1 ?
      <Select className="w-full" aria-label={t("Plan to review")} value={choice ?? ""} onChange={setChoice} options={options} /> :
      <p className="break-words font-semibold">{selected?.name}</p>}
    <div>
      <p className="num text-lg font-bold">{t.n(total, "{n} work set", "{n} work sets")} · ~{t("{n} min", { n: minutes })}</p>
      <p className="text-xs text-text-muted">{selected ? t("One session only.") :
        t.n(slots.length, "{n} planned session over seven days", "{n} planned sessions over seven days")}</p>
      {!week.slots.length && <Link className="flex min-h-11 items-center font-semibold underline" href="/plan">{t("Set up week")}</Link>}
      {!selected && week.unassigned > 0 && <p className="mt-1 text-xs text-text-muted">{t("Days without a saved routine are excluded.")}</p>}
    </div>
    <section>
      <h3 className="font-bold">{t("Training balance")}</h3>
      <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-well p-2 text-center shadow-[var(--sink)]">
        {(Object.keys(balance) as Bucket[]).map(k => <div key={k}>
          <span className="text-xs text-text-muted">{t(BUCKET_LABEL[k])}</span>
          <strong className="num block text-lg">{balance[k]}</strong>
        </div>)}
      </div>
      {compare && difference !== 0 && balance.push > 0 && balance.pull > 0 &&
        <p className="mt-2">{difference > 0
          ? t.n(difference, "{n} more push set than pull this week.", "{n} more push sets than pull this week.")
          : t.n(-difference, "{n} more pull set than push this week.", "{n} more pull sets than push this week.")}</p>}
      {compare && (!balance.push || !balance.pull) && <p className="mt-2">{balance.push ?
        t("No pull sets planned. Consider a row or pull-up on an upper-body day.") :
        t("No push sets planned. Consider a press or push-up on an upper-body day.")}</p>}
      {unknown > 0 && <p className="mt-2">{t("Some sets have no muscle data and only count toward the total.")}</p>}
      {compare && !balance.legs && <p className="mt-2">{t("No leg sets planned. For full-body coverage, consider a squat or hinge.")}</p>}
      <p className="mt-2 text-xs text-text-muted">{t("Each work set counts once per primary muscle and group. Warm-ups are excluded.")}</p>
      <ul className="mt-2">
        {muscles.map(([m, n]) => <li key={m} className="grid grid-cols-[38%_1fr_2rem] items-center gap-2 py-1.5">
          <span>{muscleLabel(m, t)}</span>
          <span aria-hidden="true" className="h-2 rounded-full bg-well shadow-[var(--sink)]">
            <span className="block h-full rounded-full bg-accent-solid" style={{ width: (100*n/total) + "%" }} />
          </span>
          <strong className="num text-right">{n}</strong>
        </li>)}
      </ul>
    </section>
    {overlaps.length > 0 && <section className="border-t border-line pt-3">
      <h3 className="font-bold">{t("Similar exercises")}</h3>
      {overlaps.map(({ routine, names, duplicate }, i) => <div key={i} className="mt-3 break-words">
        {!selected && <p className="text-xs text-text-muted">{routine.name}</p>}
        <p className="font-semibold">{names.join(" · ")}</p>
        <p className="text-text-muted">{duplicate ?
          t("Repeated in one session. Combine the sets if the split was unintentional.") :
          t("Similar movement and muscle. If time is short, alternate these lifts between sessions.")}</p>
      </div>)}
    </section>}
    <section className="border-t border-line pt-3">
      <h3 className="font-bold">{t("Time per session")}</h3>
      {unique.map(r => {
        const time = times.get(r)!;
        const count = slots.filter(slot => slot.id === r.id).length;
        return <div key={r.id} className="mt-3">
          <div className="flex justify-between gap-2">
            <strong className="min-w-0 break-words">{r.name}</strong>
            <span className="num shrink-0">{count > 1 && count + " × "}{t("{n} min", { n: time.minutes })}</span>
          </div>
          <p className="text-xs text-text-muted">{time.count ?
            t.n(time.count, "From one matching workout, excluding pauses.", "Median of {n} matching workouts, excluding pauses.") :
            t("Estimated from sets and rest. Supersets share one rest per round.")}</p>
          {editing !== r.id && <Link className="flex min-h-11 items-center font-semibold underline" href={routineEditPath(r.id)}
            aria-label={t("Edit {name}", { name: r.name })}>{t("Edit")}</Link>}
        </div>;
      })}
    </section>
  </div>;
}
