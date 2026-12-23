"use client";

import { useEffect, useState } from "react";
import { matchesPack, type PackFilter } from "@/data/catalog-identity";
import { Select } from "@/components/ui/Select";
import rows from "@/data/optional-preview.generated.json";
import { useT } from "@/i18n";
import { useIncremental } from "@/lib/useIncremental";
import { EQUIPMENT_LABELS, type Equipment, type MuscleGroup } from "@/types/workout";
import { muscleLabel } from "./MuscleTags";
import { MuscleIcon } from "@/components/icons/MuscleIcon";

export default function CatalogPreview({ initialQuery, filter, onChange, onCount }: {
  initialQuery: string; filter: PackFilter; onChange: (filter: PackFilter) => void; onCount: (n: number) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState(initialQuery);
  const search = query.trim().toLowerCase();
  const pack = rows.filter(row => matchesPack(row, filter));
  const count = pack.length;
  useEffect(() => onCount(count), [count, onCount]);
  const results = pack.filter(row => !search || [
    row.name, t(EQUIPMENT_LABELS[row.equipment as Equipment]), muscleLabel(row.muscle as MuscleGroup, t),
  ].join(" ").toLowerCase().includes(search));
  const [limit, more, sentinel] = useIncremental(results.length, [search, filter.muscle, filter.equipment].join(":"), 24);
  return (
    <div className="pb-3">
      <p className="text-sm text-text-muted">{t("Free Exercise DB, older photos and exercises without photos.")}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Select aria-label={t("Primary muscle")} value={filter.muscle ?? ""}
          options={[{ value: "", label: t("All muscles") }, ...Array.from(new Set(rows.map(r => r.muscle as MuscleGroup))).sort().map(value => ({ value, label: muscleLabel(value, t) }))]}
          onChange={value => onChange({ ...filter, muscle: value || undefined })} />
        <Select aria-label={t("Equipment")} value={filter.equipment ?? ""}
          options={[{ value: "", label: t("All equipment") }, ...Array.from(new Set(rows.map(r => r.equipment as Equipment))).sort().map(value => ({ value, label: t(EQUIPMENT_LABELS[value]) }))]}
          onChange={value => onChange({ ...filter, equipment: value || undefined })} />
      </div>
      <p className="mt-2 text-sm font-semibold">{t("Pack size · {n} exercises", { n: count })}</p>
      <input type="search" aria-label={t("Search catalog")} placeholder={t("Search catalog")}
        value={query} onChange={e => setQuery(e.target.value)}
        className="my-3 min-h-11 w-full rounded-ctl bg-surface-2 px-3 text-base" />
      {search && <p aria-live="polite" className="text-xs text-text-muted">{t.n(results.length, "{n} match", "{n} matches")}</p>}
      {!count && <p role="status" className="text-sm">{t("No exercise matches these filters.")}</p>}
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
