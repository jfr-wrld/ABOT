"use client";

import { useState } from "react";
import rows from "@/data/optional-preview.generated.json";
import { useT } from "@/i18n";
import { useIncremental } from "@/lib/useIncremental";
import { EQUIPMENT_LABELS, type Equipment, type MuscleGroup } from "@/types/workout";
import { muscleLabel } from "./MuscleTags";
import { MuscleIcon } from "@/components/icons/MuscleIcon";

export default function CatalogPreview({ initialQuery }: { initialQuery: string }) {
  const t = useT();
  const [query, setQuery] = useState(initialQuery);
  const search = query.trim().toLowerCase();
  const results = rows.filter(row => !search || [
    row.name, t(EQUIPMENT_LABELS[row.equipment as Equipment]), muscleLabel(row.muscle as MuscleGroup, t),
  ].join(" ").toLowerCase().includes(search));
  const [limit, more, sentinel] = useIncremental(results.length, search, 24);
  return (
    <div className="px-4 pb-3">
      <p className="text-sm text-text-muted">{t("Free Exercise DB, older photos and exercises without photos.")}</p>
      <input type="search" aria-label={t("Search catalog")} placeholder={t("Search catalog")}
        value={query} onChange={e => setQuery(e.target.value)}
        className="my-3 min-h-11 w-full rounded-ctl bg-surface-2 px-3 text-base" />
      <p aria-live="polite" className="text-xs text-text-muted">{t("{n} exercises", { n: results.length })}</p>
      {results.slice(0, limit).map(row => (
        <div className="flex items-center gap-3 py-2" key={row.name}>
          {row.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- local thumbnails in the static app
            <img alt="" width={44} height={44} loading="lazy" className="size-11 rounded-xl" src={row.photo} />
          ) : <MuscleIcon muscle={row.muscle as MuscleGroup} size={44} />}
          <div className="min-w-0">
            <p className="text-sm font-semibold">{row.name}</p>
            <p className="text-xs text-text-muted">{muscleLabel(row.muscle as MuscleGroup, t)} · {t(EQUIPMENT_LABELS[row.equipment as Equipment])}{!row.photo && <> · {t("No photo")}</>}</p>
          </div>
        </div>
      ))}
      {more && <div ref={sentinel} className="h-px" />}
    </div>
  );
}
