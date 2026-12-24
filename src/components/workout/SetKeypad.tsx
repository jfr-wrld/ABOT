"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n";
import { feedback } from "@/lib/feedback";
import { fromDisplay, toInput } from "@/lib/units";
import type { WeightUnit, WorkoutSet } from "@/types/workout";

type Field = "weight" | "reps";

export function SetKeypad({ title, unit, weightLabel, assisted, bodyweight, set, previous, close, submit }: {
  title: string;
  unit: WeightUnit;
  weightLabel?: string;
  assisted: boolean;
  bodyweight: boolean;
  set: WorkoutSet;
  previous?: WorkoutSet;
  close: () => void;
  submit: (patch: Partial<WorkoutSet>, completeNow: boolean) => void;
}) {
  const t = useT();
  const kg = set.weightKg ?? previous?.weightKg;
  const initial = kg == null ? "" : String(toInput(Math.abs(kg), unit));
  const [values, setValues] = useState({ weight: initial, reps: String(set.reps ?? previous?.reps ?? "") });
  const [field, setField] = useState<Field>(weightLabel ? "weight" : "reps");
  const [replace, setReplace] = useState(true);
  const missingWeight = !!weightLabel && !bodyweight && !values.weight;
  const valid = !missingWeight && Number(values.reps) > 0 && Number(values.reps) <= 999 &&
    (!weightLabel || (Number(values.weight) <= 2000 && !values.weight.endsWith(".")));

  function select(next: Field) {
    setField(next);
    setReplace(true);
  }

  function type(key: string) {
    const current = values[field];
    const raw = key === "⌫" ? current.slice(0, -1) : (replace ? "" : current) + key;
    const next = raw === "." ? "0." : raw;
    if (field === "weight" ? !/^\d{0,4}(\.\d{0,2})?$/.test(next) || Number(next) > 2000 : !/^\d{0,3}$/.test(next)) return;
    feedback.tick();
    setValues({ ...values, [field]: next });
    setReplace(false);
  }

  function display(key: Field, label: string) {
    return <button type="button" aria-pressed={field === key} onClick={() => select(key)}
      className={`flex-1 rounded-xl border-2 p-2 ${field === key ? "border-accent bg-well shadow-[var(--sink)]" : "border-transparent bg-surface-2"}`}>
      <span className="block text-xs font-semibold text-text-muted">{label}</span>
      <span className="num text-2xl font-bold" aria-live="polite">{values[key] || "–"}</span>
    </button>;
  }

  function save(completeNow: boolean) {
    const magnitude = values.weight === initial && kg != null ? Math.abs(kg) : fromDisplay(Number(values.weight), unit);
    submit({
      reps: Number(values.reps) || null,
      ...(weightLabel ? { weightKg: values.weight ? (assisted ? -magnitude : magnitude) : null } : {}),
    }, completeNow);
  }

  return <Sheet open title={title} onClose={close} footer={
    <div className="flex gap-2">
      {field === "weight" ? <Button onClick={() => select("reps")}>{t("Next")}</Button> :
        <Button disabled={!values.weight && !Number(values.reps)} onClick={() => save(false)}>{t("Save draft")}</Button>}
      <Button variant="primary" className="flex-1" disabled={!valid} onClick={() => save(true)}>{missingWeight ? t("Enter weight or 0") : t("Complete set")}</Button>
    </div>
  }>
    <div className="flex gap-3 p-1">
      {weightLabel && display("weight", weightLabel)}
      {display("reps", t("Reps"))}
    </div>
    {missingWeight && <p role="status" className="px-1 pt-2 text-xs text-text-muted">
      {t("Enter 0 to record reps without weight.")}
    </p>}
    <div className="grid grid-cols-3 gap-2 px-1 pb-1 pt-3">
      {["1","2","3","4","5","6","7","8","9",".","0","⌫"].map(key =>
        <Button key={key} className="num raised min-h-12 !text-xl" aria-label={key === "⌫" ? t("Backspace") : key}
          disabled={key === "." && (field === "reps" || (!replace && values.weight.includes(".")))}
          onClick={() => type(key)}>{key}</Button>)}
    </div>
  </Sheet>;
}
