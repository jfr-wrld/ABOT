import { useEffect, useState } from "react";
import { ChevronDown } from "@/components/icons";
import { useT } from "@/i18n";
import { loadWrappedScore } from "@/lib/wrapped-audio";

export function useWrappedScore(full: boolean, enabled = true) {
  const [track, setTrack] = useState<{ full: boolean; samples: Float32Array }>();
  useEffect(() => {
    let active = true;
    if (enabled) void loadWrappedScore(full).then(samples => {
      if (active) setTrack({ full, samples });
    });
    return () => { active = false; };
  }, [full, enabled]);
  return enabled && track?.full === full ? track.samples : undefined;
}

export function WrappedEdition({ full, select }: { full: boolean; select: (full: boolean) => void }) {
  const t = useT();
  return (
    <label className="relative inline-flex min-h-11 items-center">
      <select aria-label={t("Slideshow duration")} value={full ? "full" : "quick"}
        onChange={e => select(e.target.value === "full")}
        className="h-11 appearance-none rounded-full bg-transparent pl-3 pr-7 text-xs font-semibold text-white [color-scheme:dark]">
        <option value="quick">{t("Quick · 27s")}</option>
        <option value="full">{t("Full · 61s")}</option>
      </select>
      <ChevronDown aria-hidden="true" size={14} className="pointer-events-none absolute right-2" />
    </label>
  );
}
