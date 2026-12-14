"use client";

import { useEffect, useRef, type Dispatch, type PointerEvent, type SetStateAction } from "react";
import { RotateCcw } from "@/components/icons";
import { useT } from "@/i18n";
import { MAX_ZOOM, zoomTo } from "@/lib/crop";
import { STORY_FRAME, type EditableStoryPhoto } from "@/lib/story-exporter";

type SetPhoto = Dispatch<SetStateAction<EditableStoryPhoto | null>>;
type Point = { x: number; y: number };
type Gesture = PointerEvent<HTMLCanvasElement>;

function point(event: Gesture): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * STORY_FRAME.w,
    y: ((event.clientY - bounds.top) / bounds.height) * STORY_FRAME.h,
  };
}

function measure([a, b]: Point[]) {
  if (!b) return { center: a, distance: 1 };
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
  };
}

export function useStoryPhotoGestures(photo: EditableStoryPhoto | null, setPhoto: SetPhoto) {
  const pointers = useRef(new Map<number, Point>());
  const source = photo?.close;
  useEffect(() => {
    const active = pointers.current;
    return () => active.clear();
  }, [source]);

  function move(event: Gesture) {
    const active = pointers.current;
    if (!active.has(event.pointerId)) return;
    const before = measure([...active.values()]);
    active.set(event.pointerId, point(event));
    const after = measure([...active.values()]);
    setPhoto(current => {
      if (!current) return null;
      const { view } = current;
      const zoom = Math.max(1, Math.min(MAX_ZOOM, view.zoom * after.distance / before.distance));
      // Keep the same image point under both fingers, even when the pinch also pans.
      return current.frame({
        zoom,
        x: after.center.x - (before.center.x - view.x) * zoom / view.zoom,
        y: after.center.y - (before.center.y - view.y) * zoom / view.zoom,
      });
    });
  }

  function end(event: Gesture) {
    pointers.current.delete(event.pointerId);
  }

  if (!photo) return {};
  return {
    tabIndex: 0,
    "aria-describedby": "story-photo-help",
    onPointerDown(event: Gesture) {
      if (event.button !== 0 || pointers.current.size >= 2) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointers.current.set(event.pointerId, point(event));
    },
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
      const step = event.shiftKey ? 100 : 20;
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      if (!dx && !dy) return;
      event.preventDefault();
      const { view } = photo;
      setPhoto(photo.frame({ ...view, x: view.x + dx, y: view.y + dy }));
    },
  };
}

export function StoryPhotoControls({ photo, setPhoto }: { photo: EditableStoryPhoto; setPhoto: SetPhoto }) {
  const t = useT();
  const zoom = photo.view.zoom;
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 text-xs">
      <span id="story-photo-help" className="sr-only">{t("Drag to move the photo. Pinch or use the slider to zoom.")}</span>
      <span className="shrink-0 text-text-muted">{t("Drag to move")}</span>
      <input
        aria-label={t("Zoom")}
        type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom}
        onChange={e => setPhoto(photo.frame(zoomTo(photo.view, e.currentTarget.valueAsNumber, photo.size, STORY_FRAME)))}
        className="h-11 min-w-0 flex-1 cursor-pointer accent-(--color-accent)"
      />
      <span className="num w-10 text-right">{zoom.toFixed(2)}×</span>
      <button type="button" aria-label={t("Rotate photo left")} onClick={() => setPhoto(photo.frame(undefined, (photo.turns + 1) % 4))}
        className="grid size-11 shrink-0 place-items-center rounded-ctl bg-surface-2">
        <RotateCcw size={18} aria-hidden="true" />
      </button>
      <button type="button" onClick={() => setPhoto(photo.frame(undefined, 0))} className="min-h-11 shrink-0 px-1 font-semibold text-accent">
        {t("Reset")}
      </button>
    </div>
  );
}
