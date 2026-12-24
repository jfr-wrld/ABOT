"use client";

import { useState } from "react";
import { useT } from "@/i18n";
import { useLocationStore } from "@/store/useLocationStore";
import type { GymLocation, WeightUnit } from "@/types/workout";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { fromDisplay, toDisplay } from "@/lib/units";
import { PLATE_SETS, plateColor } from "@/lib/plate-calculator";
import { gymSetup } from "@/lib/gym-equipment";
import { feedback } from "@/lib/feedback";

// Keep the calculator local to this equipment. Set weights already include the base.
export function LoadSum({ close, hint, gym, exerciseId, open, unit, bar, unilateral, setNumber, apply }: {
  close: () => void; hint: string;
  gym?: GymLocation; exerciseId: string;
  open: boolean; unit: WeightUnit; bar: boolean; unilateral: boolean;
  setNumber: number; apply: (total: number) => void;
}) {
  const t = useT();
  const saved = gym?.startingKg?.[exerciseId];
  const updateGym = useLocationStore(s => s.update);
  const [base, setBase] = useState(() => typeof saved === "number" ? String(toDisplay(saved, unit)) : "");
  const [customBar, setCustomBar] = useState(false);
  const [eachSide, setEachSide] = useState(bar && !unilateral);
  const [plates, setPlates] = useState("0");
  const [stack, setStack] = useState<{ size: number; count: number }[]>([]);
  const [manual, setManual] = useState(false);
  if (!open) return null;
  const parse = (v: string) => /^\d+([.,]\d{1,3})?$/.test(v) ? Number(v.replace(",", ".")) : NaN;
  const empty = /[.,]\d{3}$/.test(base) ? NaN : parse(base);
  const perSide = eachSide && !unilateral;
  const total = Math.round((empty + parse(plates) * (perSide ? 2 : 1)) * 100) / 100;
  const matches = typeof saved === "number" && toDisplay(saved, unit) === empty;
  function remember() {
    if (!gym) return;
    const startingKg = { ...gym.startingKg };
    if (matches) delete startingKg[exerciseId];
    else startingKg[exerciseId] = fromDisplay(empty, unit);
    updateGym(gym.id, { startingKg });
  }
  const valid = total > 0 && total <= 2000;
  const inventory = gym && gymSetup(gym, unit);
  const sizes = inventory?.plates.length ? inventory.plates : PLATE_SETS[unit].plates;
  const presets = [...new Set([inventory?.bar, ...PLATE_SETS[unit].bars.map(b => b.weight)])]
    .filter((n): n is number => !!n);
  const selectedPreset = bar && !customBar && presets.includes(empty);
  const field = "num min-h-11 min-w-0 rounded-ctl bg-well px-2 text-center text-base";
  const baseLabel = bar ? t("Empty bar") : t("Starting resistance");
  const plateLabel = perSide ? t("Plates per side") : t("All plates combined");
  function load(next: typeof stack) {
    feedback.tick();
    setStack(next);
    const combined = next.reduce((sum, tap) => sum + tap.size * tap.count, 0);
    setPlates(String(Math.round(combined * (perSide ? 500 : 1000)) / 1000));
  }
  function switchMode(side: boolean) {
    if (side === perSide) return;
    const converted = Math.round(parse(plates) * (side ? 500 : 2000)) / 1000;
    setEachSide(side);

    setPlates(Number.isFinite(converted) ? String(converted) : "");
  }
  return (
    <Sheet open onClose={close} title={t("Calculate weight")} footer={
      <div className="space-y-2">
        <div aria-live="polite" className="num flex items-center justify-between gap-2">
          <span className="text-sm text-text-muted">{Number.isFinite(empty) ? empty : "?"} + {Number.isFinite(parse(plates)) ? parse(plates) : "?"}{perSide && " × 2"}</span>
          <strong className="text-2xl">{valid ? total : "–"} {unit}</strong>
        </div>
        <Button variant="primary" disabled={!valid} onClick={() => apply(total)} className="w-full">
          {valid ? t("Use {total} {unit} for set {n}", { total, unit, n: setNumber }) : !base ? t("Enter the starting weight") : t("Enter a total between 0.01 and 2000")}
        </Button>
      </div>
    }>
      <p className="mb-3 text-sm text-text-muted">{hint}</p>
      <label className="mb-2 block text-sm font-semibold" htmlFor={`base-${exerciseId}`}>{baseLabel} ({unit})</label>
      <div className="flex gap-2">
        {bar && presets.map(n => <Button key={n} className="flex-1 !px-2" aria-pressed={selectedPreset && empty === n}
          variant={selectedPreset && empty === n ? "primary" : "secondary"} onClick={() => { setBase(String(n)); setCustomBar(false); }}>{n}</Button>)}
        <input id={`base-${exerciseId}`} className={`${field} ${bar ? "w-20" : "w-full"}`} inputMode="decimal"
          placeholder={bar ? t("Other") : t("Check the machine label")} value={selectedPreset ? "" : base} onChange={e => { setCustomBar(true); setBase(e.target.value); }} />
      </div>
      {gym && <Button variant="ghost" className="w-full" disabled={!(empty >= 0 && empty <= 2000)} onClick={remember}>
        {matches ? t("Forget saved weight · {gym}", { gym: gym.name }) : t("Save starting weight · {gym}", { gym: gym.name })}
      </Button>}
      {typeof saved === "number" && !matches && <p className="text-xs text-text-muted">{t("Saved {n} {unit}. Check the equipment before changing it.", { n: toDisplay(saved, unit), unit })}</p>}
      <div className="mt-3 border-t border-line pt-3">
        {unilateral ? <p className="text-sm">{t("Count only the load moved by one side.")}</p> :
          <div className="flex gap-1 rounded-xl bg-well p-1 shadow-[var(--sink)]">
            {[true, false].map(side => <Button key={String(side)} className="flex-1 !px-1" aria-pressed={perSide === side}
              variant={side === perSide ? "secondary" : "ghost"} onClick={() => switchMode(side)}>
              {side ? t("Per side") : t("Both sides")}
            </Button>)}
          </div>}
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>{manual ? plateLabel + " (" + unit + ")" : perSide ? t("Add one plate to each side") : t("Add plates one at a time")}</span>
          <Button variant="ghost" className="shrink-0 !px-1" onClick={() => {
            if (manual) load([]);
            setManual(!manual);
          }}>{manual ? t("Reset plates") : t("Type weight")}</Button>
        </div>
        {manual ? <input aria-label={`${plateLabel} (${unit})`} className={`${field} w-full`} value={plates}
          inputMode="decimal" onChange={e => setPlates(e.target.value)} /> : <>
          <div className="grid grid-cols-4 gap-2">
            {sizes.map(n => <Button key={n} aria-label={t("Add {n} {unit}", { n, unit })} className="num !px-1"
              onClick={() => load([...stack, { size: n, count: perSide ? 2 : 1 }])}>
              <span aria-hidden="true" className="h-6 w-1.5 rounded-full border border-line" style={{ background: plateColor(n, unit).fill }} />{n}
            </Button>)}
            <Button className="!px-1" disabled={!stack.length} onClick={() => load(stack.slice(0,-1))}>{t("Undo")}</Button>
          </div>
          <div className="mt-2 flex min-h-11 items-center justify-between gap-2 text-sm text-text-muted">
            <span className="num">{stack.length ? (unilateral ? "" : t("Both sides") + " · ") + sizes.filter(n => stack.some(tap => tap.size === n)).map(n => stack.reduce((sum, tap) => sum + (tap.size === n ? tap.count : 0), 0) + " × " + n).join(" + ") + " " + unit : t("No plates")}</span>
            {stack.length > 0 && <Button variant="ghost" onClick={() => load([])}>{t("Clear")}</Button>}
          </div>
        </>}
      </div>
    </Sheet>
  );
}
