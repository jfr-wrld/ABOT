import { useEffect, useState } from "react";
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
  return <div className="flex shrink-0 justify-center gap-1">
    {[t("Quick · 27s"), t("Full · 61s")].map((label, i) =>
      <button type="button" key={label} aria-pressed={full === !!i}
        className="min-h-11 rounded-full px-4 text-xs font-semibold aria-pressed:bg-accent-solid aria-pressed:text-black"
        onClick={() => { if (full !== !!i) select(!!i); }}>{label}</button>)}
  </div>;
}
