import { useEffect, useRef, useState } from "react";
import { FullScreen, X } from "@/components/icons";
import { useT } from "@/i18n";

// Keep the original canvas and playback controls mounted across size changes.
export function useStoryPreview() {
  const t = useT();
  const preview = useRef<HTMLCanvasElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const dialog = preview.current?.closest("dialog");
    if (!expanded || !dialog) return;
    function exit(event: Event) {
      event.preventDefault();
      setExpanded(false);
    }
    dialog.addEventListener("cancel", exit);
    return () => dialog.removeEventListener("cancel", exit);
  }, [expanded]);

  const label = expanded ? t("Exit full screen") : t("Full screen preview");
  const Icon = expanded ? X : FullScreen;
  return {
    preview, expanded,
    studioClass: expanded
      ? "relative h-full w-full bg-black [&>:not([data-preview])]:hidden"
      : "mx-auto flex h-full w-full max-w-[520px] flex-col pt-[env(safe-area-inset-top)] pb-[calc(12px+env(safe-area-inset-bottom))]",
    frameClass: expanded
      ? "grid h-full w-full place-items-center"
      : "relative flex min-h-0 flex-1 items-center justify-center px-4 py-2",
    canvasClass: expanded
      ? "block h-[min(100dvh,177.77778vw)] w-auto max-w-full object-contain"
      : "block h-full max-h-full w-auto max-w-full rounded-card border border-line bg-surface object-contain shadow-2xl",
    toggle: (
      <button type="button" aria-label={label} title={label} onClick={() => setExpanded(value => !value)}
        className="absolute right-[max(12px,env(safe-area-inset-right))] top-[max(8px,env(safe-area-inset-top))] z-10 grid size-11 place-items-center rounded-full bg-black/65 text-white">
        <Icon size={20} aria-hidden="true" />
      </button>
    ),
  };
}
