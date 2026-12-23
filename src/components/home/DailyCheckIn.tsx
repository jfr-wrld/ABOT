"use client";

import { useState } from "react";
import { useT } from "@/i18n";
import { checkInToday, trainingChoice, type CheckIn, type Rating } from "@/lib/check-in";
import { useSettingsStore } from "@/store/useSettingsStore";
import { Button } from "@/components/ui/Button";

const questions = [
  ["sleep", "Sleep quality", ["Poor", "Fair", "Good"]],
  ["energy", "Energy today", ["Low", "Moderate", "High"]],
  ["soreness", "Muscle soreness", ["None", "Mild", "High"]],
] as const;
const guidance = {
  rest: "Consider a rest day. Your plan stays unchanged.",
  lighter: "For a lighter day, open Choose duration and reduce work sets.",
  usual: "Review your usual session before starting.",
};

export function DailyCheckIn({ now }: { now: number }) {
  const t = useT();
  const latest = useSettingsStore(s => s.checkIn);
  const saved = checkInToday(latest, now);
  const update = useSettingsStore(s => s.update);
  const [editing, setEditing] = useState(false);
  const [answers, setAnswers] = useState<Partial<CheckIn>>({});
  const { sleep, energy, soreness } = answers;
  return <section className="mb-3 border-b border-line pb-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-bold">{t("Daily check-in")}</h3>
      <Button variant="ghost" onClick={() => {
        setAnswers(saved ?? {});
        setEditing(!editing);
      }}>{editing ? t("Cancel") : saved ? t("Edit") : t("Check in")}</Button>
    </div>
    {editing ? <div className="space-y-3">
      {questions.map(([key, title, options]) => <fieldset key={key}>
        <legend className="mb-1 text-sm">{t(title)}</legend>
        <div className="grid grid-cols-3 gap-2">
          {options.map((label,i) => {
            const rating = (i + 1) as Rating;
            return <Button key={label} className="!px-1" aria-pressed={answers[key] === rating}
              variant={answers[key] === rating ? "primary" : "secondary"}
              onClick={() => setAnswers({ ...answers, [key]: rating })}>{t(label)}</Button>;
          })}
        </div>
      </fieldset>)}
      <p className="text-xs text-text-muted">{t("Only the latest check-in is saved with settings, including backups and optional sync.")}</p>
      <Button variant="primary" className="w-full" disabled={!sleep || !energy || !soreness} onClick={() => {
        if (!sleep || !energy || !soreness) return;
        update({ checkIn: { at: Date.now(), sleep, energy, soreness } });
        setEditing(false);
      }}>{t("Save check-in")}</Button>
    </div> : saved && <>
      <p role="status" className="text-sm">{t(guidance[trainingChoice(saved)])}</p>
    </>}
    {latest && (!editing || !saved) && <Button variant="ghost" onClick={() => update({ checkIn: null })}>{t("Clear check-in")}</Button>}
  </section>;
}
