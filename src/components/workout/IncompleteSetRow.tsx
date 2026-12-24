import { useT } from "@/i18n";
import type { WorkoutSet } from "@/types/workout";
import { SetTypeChip, setTypeA11yName } from "./SetTypeChip";

/** A saved plan in older history has no measured bar or effort badge. */
export function IncompleteSetRow({ set, number, text }: {
  set: WorkoutSet; number: number | null; text: string;
}) {
  const t = useT();
  return (
    <li className="flex min-h-10 items-center gap-3 text-sm text-text-muted">
      <SetTypeChip type={set.type} number={number} />
      <span className="sr-only">{setTypeA11yName(set.type,number,t)}</span>
      <span className="num min-w-0 flex-1 wrap-anywhere">{text}</span>
      <span className="max-w-[45%] text-right text-xs font-semibold">{t("Not completed")}</span>
    </li>
  );
}
