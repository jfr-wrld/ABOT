"use client";

import { founderLabel } from "@/lib/entitlements";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Download, Film, Gem, Image as ImageIcon, ImagePlus, LayoutTemplate, Lock, Share2, TextSquare, Trash2, X } from "@/components/icons";
import { useReducedMotionConfig } from "framer-motion";
import { useStoryVideo } from "./useStoryVideo";
import { FormatSwitch, VideoActions } from "./VideoActions";
import { StoryPhotoControls, useStoryPhotoGestures } from "./StoryPhotoControls";
import { WrappedEdition, useWrappedScore } from "./WrappedEdition";
import { SAMPLE_RATE, timeline, slideAt, summaryTime } from "@/lib/wrapped-audio";
import { STILL_TIME, STORY_SECONDS } from "@/lib/story-motion";
import { canShareFiles } from "@/lib/native/files";
import { useEntitlements } from "@/store/useEntitlements";
import { ProBadge } from "@/components/paywall/ProBadge";
import { tunables } from "@/lib/tunables";
import { Button } from "@/components/ui/Button";
import { formatDuration } from "@/lib/calc";
import { formatVolume } from "@/lib/units";
import type { StoryData } from "@/lib/story-data";
import { useStoryPreview } from "@/components/share/StoryPreview";
import { useSettingsStore } from "@/store/useSettingsStore";
import {
  OVERLAY_RANGE,
  STORY_HEIGHT,
  STORY_PRESETS,
  WRAPPED_PRESETS,
  isWrappedPreset,
  STORY_WIDTH,
  canShareStoryFiles,
  createStoryPhoto,
  downloadStoryPng,
  exportStoryPng,
  loadStoryFonts,
  renderStory,
  renderWrappedSlides,
  shareStoryPng,
  workoutShareText,
  storyFileName,
  type StoryFonts,
  type StoryOptions,
  type EditableStoryPhoto,
  type StoryPresetId,
  SIZE_RANGE,
  type TextPosition,
  CLEAN_EXTRAS,
  type CleanExtra,
} from "@/lib/story-exporter";
import { openSaved, type SaveResult } from "@/lib/native/files";
import { openPhotoInput } from "@/lib/native/photo-input";
import { useT } from "@/i18n";
import { feedback } from "@/lib/feedback";

const THUMB_W = 120;
const THUMB_H = (THUMB_W * STORY_HEIGHT) / STORY_WIDTH;

type Status =
  | { kind: "idle" }
  | { kind: "info"; text: string }
  | { kind: "error"; text: string };

/**
 * ABOT Story Studio, full screen with no vertical scroll: the 9:16 preview takes the free
 * height, and under it one panel at a time (layouts or background photo) picked by tabs, then
 * Share. The @username comes from the profile. Download sits in the top bar. Opened as a modal
 * <dialog>, so Escape and Android's back close it.
 */
/** A workout photo and an object URL for it that its owner keeps alive while the studio is open. */
export interface StudioPhoto {
  blob: Blob;
  url: string;
}

export function StoryCardStudio({
  open,
  initialFull = false,
  startWithSlides = false,
  onClose,
  data,
  photos,
}: {
  open: boolean;
  initialFull?: boolean;
  startWithSlides?: boolean;
  onClose: () => void;
  data: StoryData | null;
  /** The workout's own photos: offered as backgrounds, and the first one is used to start with. */
  photos?: StudioPhoto[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // Mounted only after a tap, so navigator exists on the first render.
  const [shareable] = useState(canShareStoryFiles);
  const t = useT();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={t("Share to Instagram Story")}
      onClose={() => {
        setStatus({ kind: "idle" });
        onClose();
      }}
      className="force-dark m-0 h-dvh max-h-dvh w-full max-w-none bg-bg p-0 text-text backdrop:bg-black/80"
    >
      {open && data && <Studio initialFull={initialFull} startWithSlides={startWithSlides && !!data.wrapped} data={data} workoutPhotos={photos} status={status} setStatus={setStatus} shareable={shareable} onClose={() => ref.current?.close()} />}
    </dialog>
  );
}

interface PngState {
  blob: Blob | null;
  fileName: string;
  busy: boolean;
}

interface ActionResult {
  /** The PNG the result is about; a new layout or photo makes a new PNG and hides it. */
  forBlob: Blob;
  kind: "info" | "error";
  text: string;
  saved?: Extract<SaveResult, { kind: "saved" }>;
}

/** Share and download, and what happened, shown over the bottom of the preview. */
function usePngActions(png: PngState) {
  const { blob, fileName, busy } = png;
  const ready = blob !== null && !busy;
  const [result, setResult] = useState<ActionResult | null>(null);
  const shown = result && result.forBlob === blob ? result : null;
  const t = useT();

  async function share() {
    if (!blob) return;
    try {
      const r = await shareStoryPng(blob, fileName);
      if (r === "shared") setResult({ forBlob: blob, kind: "info", text: t("Sent to the share sheet.") });
      else if (r === "cancelled") setResult(null);
      else setResult({ forBlob: blob, kind: "error", text: t("This browser cannot share images. Download the PNG and post it from your gallery.") });
    } catch (err) {
      setResult({ forBlob: blob, kind: "error", text: t("Sharing failed{reason}. Download the PNG and post it from your gallery.", { reason: reason(err) }) });
    }
  }

  async function download() {
    if (!blob) return;
    setResult({ forBlob: blob, kind: "info", text: t("Saving PNG…") });
    try {
      const saved = await downloadStoryPng(blob, fileName);
      setResult(
        saved.kind === "saved"
          ? { forBlob: blob, kind: "info", text: t("Saved to your gallery, album ABOT."), saved }
          : { forBlob: blob, kind: "info", text: t("Saved {file} (1080 × 1920).", { file: fileName }) },
      );
    } catch (err) {
      const denied = err instanceof Error && /permission/i.test(err.message);
      setResult({
        forBlob: blob,
        kind: "error",
        text: denied
          ? t("ABOT needs storage access to save the PNG. Allow it in Android settings.")
          : t("The PNG could not be saved{reason}.", { reason: reason(err) }),
      });
    }
  }

  async function openInGallery(saved: Extract<SaveResult, { kind: "saved" }>) {
    try {
      await openSaved(saved);
    } catch (err) {
      if (blob) setResult({ forBlob: blob, kind: "error", text: t("The gallery could not open it{reason}.", { reason: reason(err) }) });
    }
  }

  return { ready, share, download, openInGallery, shown, dismiss: () => setResult(null) };
}

/** ": <reason>" from a thrown error, so a failure on a phone says what went wrong. */
function reason(err: unknown): string {
  return err instanceof Error && err.message ? `: ${err.message.replace(/\.$/, "")}` : "";
}

const WRAPPED_LAYOUTS = [...WRAPPED_PRESETS, ...STORY_PRESETS];

function Studio({
  initialFull,
  startWithSlides,
  data,
  workoutPhotos = [],
  status,
  setStatus,
  shareable,
  onClose,
}: {
  initialFull: boolean;
  startWithSlides: boolean;
  data: StoryData;
  workoutPhotos?: StudioPhoto[];
  status: Status;
  setStatus: (s: Status) => void;
  shareable: boolean;
  onClose: () => void;
}) {
  // The PNG remembers which card it was made from; any other card means it is being remade.
  const [made, setMade] = useState<{ from: object | null; blob: Blob | null; fileName: string }>({ from: null, blob: null, fileName: "" });
  const [tab, setTab] = useState<Tab>("layout");
  const layouts = data.wrapped ? WRAPPED_LAYOUTS : STORY_PRESETS;
  const [preset, setPreset] = useState<StoryPresetId>(data.wrapped ? "wrapped" : "clean");
  const [textPosition, setTextPosition] = useState<TextPosition>("bottom-left");
  const [cleanExtra, setCleanExtra] = useState<CleanExtra>("none");
  const [textScale, setTextScale] = useState<number>(SIZE_RANGE.initial);
  const [extraScale, setExtraScale] = useState<number>(SIZE_RANGE.initial);
  const [fonts, setFonts] = useState<StoryFonts | null>(null);
  const [fontsFailed, setFontsFailed] = useState(false);
  const [photo, setPhoto] = useState<EditableStoryPhoto | null>(null);
  const { preview, expanded, studioClass, frameClass, canvasClass, toggle } = useStoryPreview();
  const editingPhoto = !expanded && tab === "photo" && !!photo;
  const gestures = useStoryPhotoGestures(editingPhoto ? photo : null, setPhoto);
  const closePhoto = photo?.close;
  useEffect(() => closePhoto, [closePhoto]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [overlay, setOverlay] = useState<number>(OVERLAY_RANGE.initial);
  const [grayscale, setGrayscale] = useState(false);
  const [hideWatermark, setHideWatermark] = useState(false);
  const [founderBadgeOn, setFounderBadgeOn] = useState(false);
  const { proActive, isFounder, founderUnitCode, openPaywall } = useEntitlements();
  const t = useT();
  // The card carries the lifter's @handle from the profile (Profile > About).
  const handle = useSettingsStore((st) => st.profileHandle);
  // Cards are drawn in the lifter's colour (Settings > Appearance).
  const accent = useSettingsStore((st) => st.accentColor);
  const card = useMemo<StoryData>(() => ({ ...data, handle: handle || null }), [data, handle]);

  const thumbs = useRef<Partial<Record<StoryPresetId, HTMLCanvasElement | null>>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    loadStoryFonts()
      .then((f) => alive && setFonts(f))
      .catch(() => alive && setFontsFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  // Clean and the next two layouts are free; the rest, and a card without the ABOT mark, are PRO.
  const presetLocked = !proActive && isProPreset(preset);
  const founderBadge = founderBadgeOn && isFounder ? founderUnitCode : null;
  const opts = useMemo<StoryOptions>(
    () => ({ preset, photo, overlay, grayscale, hideWatermark: hideWatermark && proActive, founderBadge, textPosition, cleanExtra, textScale, extraScale, accent }),
    [preset, photo, overlay, grayscale, hideWatermark, proActive, founderBadge, textPosition, cleanExtra, textScale, extraScale, accent],
  );
  const [slides, setSlides] = useState(startWithSlides);
  const [sfx, setSfx] = useState(true);
  const [full, setFull] = useState(initialFull);
  const score = useWrappedScore(full, slides);
  const { seconds } = timeline(full);
  const audio = slides && sfx ? score : undefined;
  const exportKey = useMemo(() => ({ card, opts, slides, full, audio }), [card, opts, slides, full, audio]);
  // Image (the PNG, as before) or Video (the same card in motion, PRO for a workout).
  const [format, setFormat] = useState<"image" | "video">(startWithSlides ? "video" : "image");
  const reduceMotion = useReducedMotionConfig();
  const drawFrame = useMemo(
    () => (fonts ? (ctx: CanvasRenderingContext2D, time: number) => (slides ? renderWrappedSlides(ctx, card, opts, fonts, time, full) : renderStory(ctx, card, opts, fonts, time)) : null),
    [card, opts, fonts, slides, full],
  );
  const videoFile = storyFileName(card, opts.preset).replace(/\.png$/, "");
  const clip = useStoryVideo({
    key: exportKey,
    draw: drawFrame,
    seconds: slides ? seconds : STORY_SECONDS,
    audio,
    fileName: slides ? `abot-wrapped-${new Date(data.startedAt).getFullYear()}-${full ? "full-" : ""}slideshow` : videoFile,
    shareText: workoutShareText(t),
  });
  const [videoShareable] = useState(() => canShareFiles(new File([new Uint8Array(1)], "abot.mp4", { type: "video/mp4" })));
  const png: PngState = made.from === exportKey ? { blob: made.blob, fileName: made.fileName, busy: false } : { blob: null, fileName: "", busy: true };
  const actions = usePngActions(png);

  // Video preview: the card plays in a loop, with a short hold on the last frame. With reduced
  // motion it stays on the finished card.
  useEffect(() => {
    if (slides || editingPhoto || !fonts || format !== "video" || reduceMotion) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const t = ((now - start) / 1000) % (STORY_SECONDS + 0.8);
      const ctx = preview.current?.getContext("2d");
      if (ctx) renderStory(ctx, card, opts, fonts, Math.min(t, STORY_SECONDS));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [preview, card, opts, fonts, format, reduceMotion, slides, editingPhoto]);

  // Preview: redraw on the next frame, so dragging the slider never queues stale frames.
  useEffect(() => {
    if (slides) {
      const ctx = preview.current?.getContext("2d");
      if (ctx && drawFrame) {
        if (!expanded && tab !== "layout") drawFrame(ctx, summaryTime(full));
        else if (!score) drawFrame(ctx, 0);
      }
      return;
    }
    if (!fonts || (format === "video" && !reduceMotion && !editingPhoto)) return;
    const raf = requestAnimationFrame(() => {
      const ctx = preview.current?.getContext("2d");
      if (!ctx) return;
      try {
        renderStory(ctx, card, opts, fonts, STILL_TIME);
      } catch {
        setStatus({ kind: "error", text: t("The card could not be drawn. Close this and try again.") });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [preview, card, opts, fonts, setStatus, t, format, reduceMotion, slides, drawFrame, tab, score, full, expanded, editingPhoto]);

  // Thumbnails show each layout with the same data and photo, so the choice is made on the real thing.
  // The thumbnail canvases remount after leaving Slideshow or another tab.
  useEffect(() => {
    if (!fonts || slides || tab !== "layout") return;
    const raf = requestAnimationFrame(() => {
      for (const p of layouts) {
        const c = thumbs.current[p.id];
        const ctx = c?.getContext("2d");
        if (!c || !ctx) continue;
        ctx.setTransform(c.width / STORY_WIDTH, 0, 0, c.width / STORY_WIDTH, 0, 0);
        renderStory(ctx, card, { ...opts, preset: p.id }, fonts);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    });
    return () => cancelAnimationFrame(raf);
    // The preset itself does not change any thumbnail.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card, photo, overlay, grayscale, fonts, tab, slides, layouts, textPosition, cleanExtra, textScale, extraScale, accent, founderBadge, hideWatermark, proActive]);

  // The PNG is made ahead of the tap: Safari only opens the share sheet inside the tap itself.
  useEffect(() => {
    if (!fonts) return;
    const from = exportKey;
    let alive = true;
    const timer = setTimeout(() => {
      exportStoryPng(card, opts, fonts)
        .then((blob) => alive && setMade({ from, blob, fileName: storyFileName(card, opts.preset) }))
        .catch(() => {
          if (!alive) return;
          setMade({ from, blob: null, fileName: "" });
          setStatus({ kind: "error", text: t("The PNG could not be made on this device.") });
        });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [exportKey, card, opts, fonts, setStatus, t]);

  const photoRequest = useRef(0);
  const usedInitial = useRef(false);
  useEffect(() => () => { photoRequest.current++; usedInitial.current = false; }, []);
  const pickPhoto = useCallback(async (file: File | undefined) => {
    if (!file) return;
    const request = ++photoRequest.current;
    setPhotoBusy(true);
    setStatus({ kind: "idle" });
    try {
      const next = await createStoryPhoto(file);
      if (photoRequest.current === request) setPhoto(next);
      else next.close();
    } catch (err) {
      if (photoRequest.current === request) setStatus({ kind: "error", text: err instanceof Error ? t(err.message) : t("This photo could not be read.") });
    } finally {
      if (photoRequest.current === request) setPhotoBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }, [setStatus, t]);

  // The workout's own photos as background choices; the first is used on opening, so a photo
  // layout shows it without picking again. `chosen` is null once the photo comes from elsewhere.
  const [chosen, setChosen] = useState<number | null>(null);
  // The page that opened the studio owns these object URLs (useWorkoutPhotos) and keeps them alive.
  const photoThumbs = workoutPhotos.map((p) => p.url);
  const pickWorkoutPhoto = useCallback(
    (i: number) => {
      const blob = workoutPhotos[i]?.blob;
      if (!blob) return;
      setChosen(i);
      void pickPhoto(new File([blob], "workout.jpg", { type: blob.type || "image/jpeg" }));
    },
    [workoutPhotos, pickPhoto],
  );
  useEffect(() => {
    if (workoutPhotos.length === 0 || usedInitial.current) return;
    usedInitial.current = true;
    pickWorkoutPhoto(0);
  }, [workoutPhotos, pickWorkoutPhoto]);

  const current = layouts.find((p) => p.id === preset) ?? STORY_PRESETS[0];
  const description =
    (preset === "photo-first" ? t("{title}, {workouts}, {duration}, {volume}", {
      title: data.title,
      workouts: t.n(data.workouts, "{n} workout", "{n} workouts"),
      duration: formatDuration(data.durationSec),
      volume: formatVolume(data.volumeKg, data.unit),
    }) : t("{layout} story card: {title}, {volume}, {duration}, {sets} sets", {
      layout: current.name,
      title: data.title,
      volume: formatVolume(data.volumeKg, data.unit),
      duration: formatDuration(data.durationSec),
      sets: data.setsDone,
    })) +
    (!isWrappedPreset(preset) && data.prs.length ? t(", {n} new records", { n: data.prs.length }) : "") +
    (handle ? `, @${handle}` : "") +
    ".";

  if (fontsFailed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert" className="text-sm text-failure">
          {t("The card fonts could not be loaded. Close this and try again.")}
        </p>
        <Button onClick={onClose}>{t("Close")}</Button>
      </div>
    );
  }

  const video = format === "video";
  const message =
    status.kind !== "idle"
      ? { kind: status.kind, text: status.text }
      : video
        ? clip.video.kind === "error"
          ? { kind: "error" as const, text: clip.video.text }
          : clip.note
            ? { kind: clip.note.kind, text: clip.note.text }
            : null
        : actions.shown
          ? { kind: actions.shown.kind, text: actions.shown.text }
          : null;
  // Gates, in order: a PRO layout, then the video itself (PRO for a workout).
  const gate = !slides && presetLocked ? "story_studio_pro_presets" : video && !proActive ? "story_video" : null;

  return (
    <div className={studioClass}>
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 px-2">
        <button type="button" onClick={onClose} aria-label={t("Close")} className="flex size-11 items-center justify-center rounded-full text-text-muted hover:bg-surface-2 hover:text-text">
          <X aria-hidden="true" size={22} />
        </button>
        {slides ? <WrappedEdition full={full} select={setFull} /> : <div className="min-w-0 text-center">
          <h2 className="text-sm font-semibold">{t("Share story")}</h2>
          <p className="truncate text-xs text-text-muted">
            {current.name}
            {handle ? ` · @${handle}` : ""}
          </p>
        </div>}
        <button
          type="button"
          onClick={() => (gate ? openPaywall(gate) : video ? void clip.download() : void actions.download())}
          disabled={video ? clip.video.kind !== "ready" && !gate : !actions.ready}
          aria-label={video ? t("Save video") : t("Download High-Res PNG")}
          className="flex size-11 items-center justify-center rounded-full text-text hover:bg-surface-2 disabled:opacity-40"
        >
          <Download aria-hidden="true" size={20} />
        </button>
      </header>

      {/* Image or video: the same card, still or in motion. */}
      <div className="mx-auto flex shrink-0 items-center gap-1">
        <FormatSwitch value={slides ? null : format} onChange={v => { setSlides(false); setFormat(v); }} videoPro={!proActive} />
        {data.wrapped && (
          <button type="button" aria-pressed={slides} onClick={() => {
            setSlides(true);
            setFormat("video");
            setTab("layout");
          }} className="min-h-11 rounded-full bg-surface-2 px-3 text-xs font-semibold aria-pressed:bg-accent-solid aria-pressed:text-black">
            {t("Slideshow")}
          </button>
        )}
      </div>

      {/* The preview takes whatever height is left, at 9:16. */}
      <div data-preview className={frameClass}>
        <canvas
          ref={preview}
          {...gestures}
          width={STORY_WIDTH}
          height={STORY_HEIGHT}
          role="img"
          aria-label={slides ? data.title : description}
          className={`${canvasClass} ${editingPhoto ? "touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-accent" : ""}`}
          style={{ aspectRatio: `${STORY_WIDTH} / ${STORY_HEIGHT}` }}
        />
        {!slides && presetLocked && (
          <div className="force-dark absolute inset-x-8 top-1/2 flex -translate-y-1/2 flex-col items-center gap-2 rounded-card border border-accent/50 bg-black/85 p-4 text-center backdrop-blur">
            <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-accent-text">
              <Lock aria-hidden="true" size={12} /> {t("PRO layout preview")}
            </p>
            <button
              type="button"
              onClick={() => openPaywall("story_studio_pro_presets")}
              className="min-h-11 rounded-ctl bg-accent px-4 font-mono text-xs font-black uppercase tracking-[0.1em] text-on-accent"
            >
              {t("Unlock with ABOT Pro")}
            </button>
          </div>
        )}
        {toggle}
        {!fonts && (
          <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-text-muted">
            {t("Preparing the card")}
          </p>
        )}
        {!expanded && message && (
          <div className="absolute inset-x-6 bottom-4 flex items-center gap-2 rounded-ctl border border-line bg-black/85 px-3 py-2 backdrop-blur">
            <p role={message.kind === "error" ? "alert" : "status"} className={`min-w-0 flex-1 text-xs ${message.kind === "error" ? "text-failure" : "text-text"}`}>
              {message.text}
            </p>
            {status.kind === "idle" && video && clip.note?.saved && (
              <Button variant="ghost" onClick={() => clip.openSaved(clip.note!.saved!)} className="min-h-9 shrink-0 px-2 text-xs">
                <Film aria-hidden="true" size={14} />
                {t("Open")}
              </Button>
            )}
            {status.kind === "idle" && !video && actions.shown?.saved && (
              <Button variant="ghost" onClick={() => void actions.openInGallery(actions.shown!.saved!)} className="min-h-9 shrink-0 px-2 text-xs">
                <ImageIcon aria-hidden="true" size={14} />
                {t("Open")}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* One panel at a time, fixed height, so nothing below the preview scrolls. */}
      <div data-preview={slides ? "" : undefined} className={expanded
        ? "absolute inset-x-0 bottom-0 mx-auto max-w-[520px] bg-gradient-to-t from-black via-black/80 to-transparent px-4 pt-5 pb-[max(12px,env(safe-area-inset-bottom))]"
        : "h-[152px] shrink-0 px-4 pt-2"}>
        {slides && score && (expanded || tab === "layout") && (
          <SlideControls key={String(full)} full={full} preview={preview} draw={drawFrame} audio={audio} setSfx={setSfx} />
        )}
        {tab === "layout" && !slides && (
          <ul aria-label={t("Layouts")} className="-mx-4 flex h-full snap-x gap-2 overflow-x-auto px-4 pb-1">
            {layouts.map((p) => {
              const selected = p.id === preset;
              const pro = isProPreset(p.id);
              return (
                <li key={p.id} className="relative h-full shrink-0 snap-start">
                  {pro && <ProBadge className="pointer-events-none absolute bottom-1.5 left-1/2 z-10 -translate-x-1/2 scale-90" />}
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={p.name}
                    title={t(p.blurb)}
                    onClick={() => {
                      if (p.id !== preset) feedback.tick();
                      setPreset(p.id);
                    }}
                    className={`h-full rounded-ctl border-2 p-0.5 transition-colors ${selected ? "border-accent" : "border-transparent hover:border-line-hover"}`}
                  >
                    <canvas
                      ref={(el) => {
                        thumbs.current[p.id] = el;
                      }}
                      width={THUMB_W}
                      height={THUMB_H}
                      aria-hidden="true"
                      className="block h-full w-auto rounded-md bg-surface"
                      style={{ aspectRatio: `${STORY_WIDTH} / ${STORY_HEIGHT}` }}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {!expanded && tab === "text" && preset === "clean" && (
          <CleanTextControls
            position={textPosition}
            onPosition={setTextPosition}
            extra={cleanExtra}
            onExtra={setCleanExtra}
            textScale={textScale}
            onTextScale={setTextScale}
            extraScale={extraScale}
            onExtraScale={setExtraScale}
          />
        )}

        {!expanded && tab === "pro" && (
          <div className="flex h-full flex-col justify-center gap-2">
            <ProRow
              label={t("Hide ABOT watermark")}
              badge={<ProBadge />}
              checked={hideWatermark && proActive}
              onChange={(v) => (proActive ? setHideWatermark(v) : openPaywall("remove_story_watermark"))}
            />
            {isFounder ? (
              <ProRow
                label={t("Show founder badge")}
                badge={<span className="font-mono text-[10px] tabular-nums text-text-muted">{founderLabel(founderUnitCode)}</span>}
                checked={founderBadgeOn}
                onChange={setFounderBadgeOn}
              />
            ) : (
              <p className="text-xs text-text-muted">{t("The founder badge is for Founder pass holders.")}</p>
            )}
          </div>
        )}

        {!expanded && tab === "photo" && (
          <div className="flex h-full flex-col justify-center gap-1">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
              {photoThumbs.length > 0 && (
                <div role="radiogroup" aria-label={t("Photos from this workout")} className="flex shrink-0 gap-2">
                  {photoThumbs.map((url, i) => (
                    <button
                      key={url}
                      type="button"
                      role="radio"
                      aria-checked={chosen === i}
                      aria-label={t("Workout photo {n}", { n: i + 1 })}
                      onClick={() => pickWorkoutPhoto(i)}
                      disabled={photoBusy}
                      className={`size-11 shrink-0 overflow-hidden rounded-ctl border-2 disabled:cursor-not-allowed ${
                        chosen === i ? "border-accent" : "border-transparent hover:border-line-hover"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob URL */}
                      <img src={url} alt="" width={44} height={44} className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              <Button
                onClick={() => openPhotoInput(fileInput.current, "camera")}
                disabled={photoBusy}
                className={photoThumbs.length > 0 ? "shrink-0 px-3" : "flex-1"}
              >
                <Camera aria-hidden="true" size={18} />
                {t("Camera")}
              </Button>
              <Button
                onClick={() => openPhotoInput(fileInput.current, "gallery")}
                disabled={photoBusy}
                className={photoThumbs.length > 0 ? "shrink-0 px-3" : "flex-1"}
              >
                <ImagePlus aria-hidden="true" size={18} />
                {photoBusy ? t("Reading…") : t("Gallery")}
              </Button>
              {photo && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setPhoto(null);
                    setChosen(null);
                  }}
                  disabled={photoBusy}
                  aria-label={t("Remove background photo")}
                  className="shrink-0 px-3"
                >
                  <Trash2 aria-hidden="true" size={18} />
                </Button>
              )}
            </div>
            {photo && <StoryPhotoControls photo={photo} setPhoto={setPhoto} />}
            {photo ? (
              <div className="flex items-center gap-3">
                <label htmlFor="story-overlay" className="shrink-0 text-xs text-text-muted">
                  {t("Darken photo")}
                </label>
                <input
                  id="story-overlay"
                  type="range"
                  min={OVERLAY_RANGE.min}
                  max={OVERLAY_RANGE.max}
                  step={OVERLAY_RANGE.step}
                  value={overlay}
                  onChange={(e) => setOverlay(Number(e.target.value))}
                  className="h-11 min-w-0 flex-1 cursor-pointer accent-(--color-accent)"
                />
                <span className="num w-9 shrink-0 text-right text-xs text-text-muted">{Math.round(overlay * 100)}%</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={grayscale}
                  aria-label={t("Grayscale photo")}
                  onClick={() => setGrayscale((g) => !g)}
                  className={`h-9 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    grayscale ? "border-accent bg-accent text-black" : "border-line-strong bg-surface-2 text-text"
                  }`}
                >
                  B&amp;W
                </button>
              </div>
            ) : (
              <p className="text-xs text-text-muted">{t("A mirror selfie or the gym floor works best. It stays on this phone.")}</p>
            )}
          </div>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e) => {
          setTab("photo");
          if (e.target.files?.[0]) setChosen(null);
          void pickPhoto(e.target.files?.[0]);
        }}
      />

      <div role="tablist" aria-label={t("Edit")} className={`mx-4 mt-2 grid shrink-0 gap-1 rounded-ctl bg-surface-2 p-1 ${!slides && preset === "clean" ? "grid-cols-4" : "grid-cols-3"}`}>
        {TABS.filter(({ id }) => id !== "text" || (!slides && preset === "clean")).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[10px] text-xs font-semibold transition-colors ${
              tab === id ? "bg-surface text-text" : "text-text-muted hover:text-text"
            }`}
          >
            <Icon aria-hidden="true" size={15} />
            {slides && id === "layout" ? t("Slideshow") : t(label)}
            {id === "photo" && photo && <span aria-label={t("(added)")} className="size-1.5 rounded-full bg-accent" />}
          </button>
        ))}
      </div>

      <div className="shrink-0 px-4 pt-3">
        {video ? (
          <VideoActions clip={clip} gate={gate} onGate={() => gate && openPaywall(gate)} shareable={videoShareable} ready={drawFrame !== null && (!slides || !sfx || !!score)} />
        ) : (
          <>
            <Button
              variant="primary"
              onClick={() => (presetLocked ? openPaywall("story_studio_pro_presets") : void actions.share())}
              disabled={!actions.ready || !shareable}
              aria-label={t("Share to Instagram / System Share")}
              className="min-h-12 w-full text-base"
            >
              <Share2 aria-hidden="true" size={18} />
              {t("Share to Instagram")}
            </Button>
            {!shareable && <p className="mt-1.5 text-center text-xs text-text-muted">{t("This browser cannot hand images to other apps. Download the PNG instead.")}</p>}
          </>
        )}
      </div>
    </div>
  );
}

function SlideControls({ preview, draw, audio, setSfx, full }: {
  full: boolean;
  preview: React.RefObject<HTMLCanvasElement | null>;
  draw: ((ctx: CanvasRenderingContext2D, time: number) => void) | null;
  audio?: Float32Array;
  setSfx: (enabled: boolean) => void;
}) {
  const t = useT();
  const { seconds: duration, order } = timeline(full);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const clock = useRef<AudioContext | null>(null);
  const offset = useRef(0);
  const [error, setError] = useState(false);

  const still = playing ? null : position;
  useEffect(() => () => { void clock.current?.close(); }, []);
  useEffect(() => {
    const ctx = preview.current?.getContext("2d");
    if (!ctx || !draw) return;
    if (still !== null) {
      draw(ctx, still);
      return;
    }
    const ac = clock.current;
    let frame = 0;
    const tick = () => {
      const seconds = Math.min(duration, (ac ? ac.currentTime : performance.now() / 1000) - offset.current);
      draw(ctx, seconds);
      setPosition(seconds);
      if (seconds >= duration) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [preview, draw, still, duration]);

  function pause() {
    void clock.current?.close();
    clock.current = null;
    setPlaying(false);
  }
  function play() {
    const start = position >= duration ? 0 : position;
    pause();
    setError(false);
    if (audio) {
      try {
        const ac = new AudioContext();
        clock.current = ac;
        void ac.resume();
        const source = ac.createBufferSource();
        source.buffer = ac.createBuffer(1, audio.length, SAMPLE_RATE);
        source.buffer.getChannelData(0).set(audio);
        source.connect(ac.destination);
        source.start(0, start);
      } catch {
        pause();
        setError(true);
        return;
      }
    }
    offset.current = (clock.current ? clock.current.currentTime : performance.now() / 1000) - start;
    setPlaying(true);
  }
  return (
    <div className="flex h-full flex-col justify-center gap-2">
      <div className="flex items-center justify-between text-sm">
        <button type="button" className="min-h-11 rounded-full bg-surface-2 px-5 font-semibold" disabled={!draw} onClick={playing ? pause : play}>
          {playing ? t("Pause slideshow") : t("Play slideshow")}
        </button>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={!!audio} onChange={e => { pause(); setSfx(e.target.checked); }} />
          {t("Music and effects")}
        </label>
      </div>
      <input type="range" aria-label={t("Slideshow")} min={0} max={duration} step={0.01} value={position}
        onChange={e => { pause(); setPosition(Number(e.target.value)); }} />
      <p className="text-center text-xs text-text-muted">{error ? t("Turn off sound effects to preview.") :
        (slideAt(position, full) < 0 ? t("Countdown") : t("Slide {n} of {total}", { n: slideAt(position, full) + 1, total: order.length })) + " · " + Math.floor(position) + " / " + duration + "s"}</p>
    </div>
  );
}

type Tab = "layout" | "text" | "photo" | "pro";
const TABS: { id: Tab; label: string; icon: typeof Camera }[] = [
  { id: "layout", label: "Layout", icon: LayoutTemplate },
  // Only while Clean is chosen: the other layouts place their own text.
  { id: "text", label: "Text", icon: TextSquare },
  { id: "photo", label: "Photo", icon: ImagePlus },
  { id: "pro", label: "Pro", icon: Gem },
];

/**
 * Clean is always free. Of the other layouts, those after the free ones (two by default; Mission
 * Control sets it) are ABOT Pro. Counting Clean apart keeps the first two sport layouts free.
 */
function isProPreset(id: StoryPresetId): boolean {
  if (id === "clean" || isWrappedPreset(id)) return false;
  return STORY_PRESETS.filter((p) => p.id !== "clean").findIndex((p) => p.id === id) >= tunables().story.freePresets;
}

type Row = "top" | "middle" | "bottom";
type Col = "left" | "center" | "right";
const ROWS: { id: Row; label: string }[] = [
  { id: "top", label: "Top" },
  { id: "middle", label: "Middle" },
  { id: "bottom", label: "Bottom" },
];
const COLS: { id: Col; label: string }[] = [
  { id: "left", label: "Left" },
  { id: "center", label: "Center" },
  { id: "right", label: "Right" },
];

function splitPosition(p: TextPosition): [Row, Col] {
  const row: Row = p.startsWith("top") ? "top" : p.startsWith("bottom") ? "bottom" : "middle";
  const col: Col = p.endsWith("left") ? "left" : p.endsWith("right") ? "right" : "center";
  return [row, col];
}

function joinPosition(row: Row, col: Col): TextPosition {
  if (row === "middle") return col;
  return (col === "center" ? row : `${row}-${col}`) as TextPosition;
}

/** Three small buttons in one pill; arrow keys move between them, as in any radio group. */
function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
  glyph,
}: {
  label: string;
  options: { id: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
  glyph?: (v: V, on: boolean) => React.ReactNode;
}) {
  const t = useT();
  const group = useRef<HTMLDivElement>(null);
  const pick = (v: V, focus = false) => {
    if (v !== value) feedback.tick();
    onChange(v);
    if (focus) group.current?.querySelector<HTMLButtonElement>(`[data-v="${v}"]`)?.focus();
  };
  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => {
        const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const i = options.findIndex((o) => o.id === value);
        pick(options[Math.min(options.length - 1, Math.max(0, i + step))]!.id, true);
      }}
      className="flex min-w-0 flex-1 gap-0.5 rounded-ctl bg-surface-2 p-0.5"
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            data-v={o.id}
            aria-checked={on}
            aria-label={glyph ? t(o.label) : undefined}
            title={glyph ? t(o.label) : undefined}
            tabIndex={on ? 0 : -1}
            onClick={() => pick(o.id)}
            className={`flex h-10 min-w-0 flex-1 items-center justify-center rounded-[10px] px-1 text-xs font-semibold transition-colors ${
              on ? "bg-surface text-text" : "text-text-muted hover:text-text"
            }`}
          >
            {glyph ? glyph(o.id, on) : <span className="truncate">{t(o.label)}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** A tiny story frame with a bar where the text would sit. */
function SpotGlyph({ row, col, on }: { row?: Row; col?: Col; on: boolean }) {
  const bar = on ? "bg-accent" : "bg-text-muted";
  return (
    <span
      aria-hidden="true"
      className={`flex h-5 w-4 flex-col rounded-[3px] border p-[2px] ${on ? "border-text" : "border-text-muted/60"} ${
        row === "top" ? "justify-start" : row === "bottom" ? "justify-end" : "justify-center"
      } ${col === "left" ? "items-start" : col === "right" ? "items-end" : "items-center"}`}
    >
      <span className={`block h-[3px] rounded-full ${bar} ${row ? "w-full" : "w-[6px]"}`} />
    </span>
  );
}

function SizeSlider({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <label htmlFor={id} className="shrink-0 text-xs text-text-muted">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={SIZE_RANGE.min}
        max={SIZE_RANGE.max}
        step={SIZE_RANGE.step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 min-w-0 flex-1 cursor-pointer accent-(--color-accent)"
      />
      <span className="num w-9 shrink-0 text-right text-xs text-text-muted">{Math.round(value * 100)}%</span>
    </div>
  );
}

/**
 * Clean's text controls in three slim rows: what sits above the text, where the block goes
 * (row and column, so nine spots in six buttons), and how big the text and the picture are.
 */
function CleanTextControls({
  position,
  onPosition,
  extra,
  onExtra,
  textScale,
  onTextScale,
  extraScale,
  onExtraScale,
}: {
  position: TextPosition;
  onPosition: (p: TextPosition) => void;
  extra: CleanExtra;
  onExtra: (e: CleanExtra) => void;
  textScale: number;
  onTextScale: (v: number) => void;
  extraScale: number;
  onExtraScale: (v: number) => void;
}) {
  const t = useT();
  const [row, col] = splitPosition(position);
  return (
    <div className="flex h-full flex-col justify-center gap-1.5">
      <Segmented label={t("Above the text")} options={CLEAN_EXTRAS} value={extra} onChange={onExtra} />
      <div className="flex gap-2">
        <Segmented
          label={t("Vertical position")}
          options={ROWS}
          value={row}
          onChange={(r) => onPosition(joinPosition(r, col))}
          glyph={(r, on) => <SpotGlyph row={r} on={on} />}
        />
        <Segmented
          label={t("Horizontal position")}
          options={COLS}
          value={col}
          onChange={(c) => onPosition(joinPosition(row, c))}
          glyph={(c, on) => <SpotGlyph col={c} on={on} />}
        />
      </div>
      <div className="flex gap-3">
        <SizeSlider id="clean-text-size" label={t("Text")} value={textScale} onChange={onTextScale} />
        {extra !== "none" && (
          <SizeSlider id="clean-extra-size" label={extra === "muscles" ? t("Map") : extra === "radar" ? t("Radar") : t("Picture")} value={extraScale} onChange={onExtraScale} />
        )}
      </div>
    </div>
  );
}

/** One switch row in the Pro tab: label, its badge, and the switch. */
function ProRow({ label, badge, checked, onChange }: { label: string; badge: React.ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <span className="truncate">{label}</span>
        {badge}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full border transition-colors ${checked ? "border-accent bg-accent" : "border-line-strong bg-surface-2"}`}
      >
        <span aria-hidden="true" className={`absolute top-0.5 size-6 rounded-full transition-[left] ${checked ? "left-7 bg-on-accent" : "left-0.5 bg-text"}`} />
      </button>
    </label>
  );
}

