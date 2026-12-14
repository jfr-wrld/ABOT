/**
 * ABOT Story Studio renderer and export engine.
 *
 * Every preset is drawn straight onto a 1080x1920 canvas (the Instagram Stories size), so the
 * preview on screen is the exported PNG pixel for pixel. Drawing on canvas instead of
 * photographing the DOM keeps it offline and dependency-free, and avoids DOM renderers that
 * cannot read Tailwind v4's oklch() colours.
 */
import { formatClock, formatDuration } from "@/lib/calc";
import { formatVolume, formatWeight } from "@/lib/units";
import { MUSCLE_GROUP_LABELS, type WeightUnit } from "@/types/workout";
import { regionsFor, type Region } from "@/components/anatomy/regions";
import { BODY_BACK, BODY_FRONT, OUTLINE_BACK, OUTLINE_FRONT } from "@/components/anatomy/bodyPaths.generated";
import type { StoryData, StorySet } from "@/lib/story-data";
import { currentT, type T } from "@/i18n";
import { accentTokens } from "@/lib/accent";
import { canShareFiles, saveFile, shareFile, type SaveResult, type ShareResult } from "@/lib/native/files";
import { MARK_PATH } from "@/components/brand/mark-path";
import { LIFT_SHAPES, type ObjectLayer, type ObjectTone } from "@/lib/story-objects";
import { AXES, AXIS_MUSCLES, type Axis } from "@/lib/symmetry-analyzer";
import { insightCard } from "./wrapped-copy";
import { COUNT_IN, timeline, slideAt } from "./wrapped-audio";
import { END_CARD_AT, STILL_TIME, backOut, beat, clamp01, countUp, easeInOut, easeOut, linear, stagger } from "@/lib/story-motion";

/**
 * Story text in the app's language (shared stories were drawn in English in Indonesian mode).
 * tl: as written; TL: upper case, for the slips and posters set in capitals. Keys: STORY_KEYS.
 */
const tl = (key: string, params?: Record<string, string | number>) => currentT()(key, params);
const TL = (key: string, params?: Record<string, string | number>) => tl(key, params).toLocaleUpperCase(currentT().locale);

/** Every text the stories pass to tl/TL, for the translation coverage test (i18n/dynamic-keys). */
export const STORY_KEYS = [
  "Workout", "Training day", "Busiest month", "Workouts by month", "Most frequent exercise", "Training days", "Workouts", "Duration",
  "Front", "Back (side)", "Fewer sets", "No muscle sets logged", "{n} working sets", "Volume", "Time", "Sets",
  "Thermal matrix // muscle load", "Lift log", "Strength receipt", "... +{n} more set", "... +{n} more sets",
  "{n} new record", "{n} new records", "{n} sets on file", "Keep this slip.", "Next time, beat it.", "Trophy vault",
  "Vault unchanged", "Also lifted", "New record", "No record fell this time. Top sets from the session:",
  "No loaded sets in this workout.", "Total volume", "Line-up", "Strength edition", "The cover story", "{n} sets",
  "Logged with ABOT", "{n} set", "Records", "Top set", "Reps", "Most worked: {axis}", "Push", "Pull", "Quads", "Hamstrings", "Arms", "Core",
  "{n} cat lifted!", "{n} cats lifted!", "Not one of them was impressed.",
  "{n} bike lifted!", "{n} bikes lifted!", "Leg day? Arms did the pedalling.",
  "{n} fridge lifted!", "{n} fridges lifted!", "Moving day, sorted.",
  "{n} motorbike lifted!", "{n} motorbikes lifted!", "No kickstand needed.",
  "{n} car lifted!", "{n} cars lifted!", "Who needs a tow truck?",
  "{n} elephant lifted!", "{n} elephants lifted!", "The whole herd felt that.",
  "{n} bus lifted!", "{n} buses lifted!", "Next stop: a new PR.",
  "{n} plane lifted!", "{n} planes lifted!", "Cleared for takeoff.",
  "{n} blue whale lifted!", "{n} blue whales lifted!", "Strength, ocean sized.",
];

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

export const WRAPPED_PRESETS = [
  { id: "wrapped", name: "Wrapped", blurb: "Your year in training" },
  { id: "photo-first", name: "Photo First", blurb: "Full photo with three stats at the bottom" },
  { id: "folio", name: "Folio", blurb: "Monthly workouts on warm paper" },
  { id: "orbit", name: "Orbit", blurb: "A ring of workouts from January to December" },
  { id: "bloom", name: "Bloom", blurb: "One petal per month, longer for more workouts" },
] as const;

type WrappedId = (typeof WRAPPED_PRESETS)[number]["id"];

export function isWrappedPreset(id: StoryPresetId): id is WrappedId {
  return WRAPPED_PRESETS.some(p => p.id === id);
}

export type StoryPresetId = WrappedId | "clean" | "headline" | "top-set" | "sidebar" | "lineup" | "grid" | "thermal-matrix" | "medal";

/**
 * The layouts, each its own look: typeface, palette, texture and the way it moves. Clean is always
 * free; of the rest, the first `tunables().story.freePresets` (2) are, so the order sets what is PRO.
 */
export const STORY_PRESETS: { id: StoryPresetId; name: string; blurb: string }[] = [
  { id: "clean", name: "Clean", blurb: "Your photo first, a few quiet lines" },
  { id: "headline", name: "Headline", blurb: "Your volume, poster size, over your photo" },
  { id: "top-set", name: "Top Set", blurb: "Your best set of the day, front and centre" },
  { id: "sidebar", name: "Sidebar", blurb: "Your photo, the numbers stacked beside it" },
  { id: "lineup", name: "Lineup", blurb: "Every lift listed under your photo" },
  { id: "grid", name: "Grid", blurb: "Four big numbers in a grid under your photo" },
  { id: "thermal-matrix", name: "Thermal Matrix", blurb: "Muscle map lit by sets worked" },
  { id: "medal", name: "Medal", blurb: "A medal on two ribbons for the day's records" },
];

/** Font stacks for `ctx.font`: the app's two faces and the five Story Studio theme faces. */
export interface StoryFonts {
  sans: string;
  mono: string;
  /** Anton: condensed poster capitals (one weight, 400). */
  display: string;
  /** Fraunces: editorial serif, 400 to 900. */
  serif: string;
  /** Silkscreen: pixel capitals, 400 and 700. */
  pixel: string;
  /** Space Grotesk: technical sans, 400 to 700. */
  grotesk: string;
  /** VT323: till-printer mono (one weight, 400). */
  receipt: string;
}

type Family = keyof StoryFonts;

/** A user photo cropped to cover 1080x1920 once, with its grayscale version made on demand. */
export interface StoryPhoto {
  layer(grayscale: boolean): CanvasImageSource;
}

export interface StoryOptions {
  preset: StoryPresetId;
  photo: StoryPhoto | null;
  /** How dark the shade over the photo is, 0 (the photo as it is) to 0.9. */
  overlay: number;
  grayscale: boolean;
  /** ABOT Pro: leave out the ABOT mark and name. */
  hideWatermark?: boolean;
  /** Founder pass holders: "FOUNDER // #0421" stamped in the top corner. */
  founderBadge?: string | null;
  /** Clean only: where its text block sits. Bottom left when not given. */
  textPosition?: TextPosition;
  /** Clean only: a muscle map or a "like lifting 2 cars" picture above the text. None when not given. */
  cleanExtra?: CleanExtra;
  /** The lifter's primary colour (Settings > Appearance); Volt when not given. */
  accent?: string;
  /** Clean only: how big the text and the picture above it are, each from SIZE_RANGE (1 is as designed). */
  textScale?: number;
  extraScale?: number;
}

export const SIZE_RANGE = { min: 0.7, max: 1.5, step: 0.05, initial: 1 } as const;

function clampSize(k: number | undefined): number {
  return Math.min(SIZE_RANGE.max, Math.max(SIZE_RANGE.min, k ?? SIZE_RANGE.initial));
}

export type CleanExtra = "none" | "muscles" | "radar" | "compare";

/** Short, so four fit across a phone. */
export const CLEAN_EXTRAS: { id: CleanExtra; label: string }[] = [
  { id: "none", label: "Text" },
  { id: "muscles", label: "Muscles" },
  { id: "radar", label: "Radar" },
  { id: "compare", label: "Compare" },
];

/** The radar's six axes, as on the Progress balance radar, with labels short enough to sit around it. */
const RADAR_LABEL: Record<Axis, string> = { push: "Push", pull: "Pull", knee: "Quads", hip: "Hamstrings", arms: "Arms", core: "Core" };

/**
 * Sets per axis from the card's muscles (secondary muscles count half), each as a share of the
 * most worked axis, and that axis. A muscle on two axes (biceps: pull and arms) counts on both.
 */
export function radarAxes(data: Pick<StoryData, "muscles">): { sets: Record<Axis, number>; share: Record<Axis, number>; dominant: Axis | null } {
  const sets = Object.fromEntries(AXES.map((a) => [a, 0])) as Record<Axis, number>;
  for (const { muscle, sets: n } of data.muscles)
    for (const a of AXES) if (AXIS_MUSCLES[a].includes(muscle)) sets[a] += n;
  const max = Math.max(0, ...AXES.map((a) => sets[a]));
  const share = Object.fromEntries(AXES.map((a) => [a, max > 0 ? sets[a] / max : 0])) as Record<Axis, number>;
  const dominant = max > 0 ? AXES.reduce((best, a) => (sets[a] > sets[best] ? a : best), AXES[0]!) : null;
  return { sets, share, dominant };
}

/**
 * Everyday things by their weight, for "2 elephants lifted!" and a line to go with it. Rounded, typical weights:
 * a house cat, a road bike, a fridge, a scooter-style motorbike, a family car, an African
 * elephant, a city bus, a narrow-body airliner empty, and a blue whale.
 */
export const LIFT_OBJECTS = [
  { id: "cat", kg: 4, one: "{n} cat lifted!", other: "{n} cats lifted!", quip: "Not one of them was impressed." },
  { id: "bicycle", kg: 15, one: "{n} bike lifted!", other: "{n} bikes lifted!", quip: "Leg day? Arms did the pedalling." },
  { id: "fridge", kg: 90, one: "{n} fridge lifted!", other: "{n} fridges lifted!", quip: "Moving day, sorted." },
  { id: "motorbike", kg: 110, one: "{n} motorbike lifted!", other: "{n} motorbikes lifted!", quip: "No kickstand needed." },
  { id: "car", kg: 1500, one: "{n} car lifted!", other: "{n} cars lifted!", quip: "Who needs a tow truck?" },
  { id: "elephant", kg: 6000, one: "{n} elephant lifted!", other: "{n} elephants lifted!", quip: "The whole herd felt that." },
  { id: "bus", kg: 12000, one: "{n} bus lifted!", other: "{n} buses lifted!", quip: "Next stop: a new PR." },
  { id: "airplane", kg: 41000, one: "{n} plane lifted!", other: "{n} planes lifted!", quip: "Cleared for takeoff." },
  { id: "whale", kg: 150000, one: "{n} blue whale lifted!", other: "{n} blue whales lifted!", quip: "Strength, ocean sized." },
] as const;

export type LiftObject = (typeof LIFT_OBJECTS)[number];

/**
 * The biggest thing the volume covers at least once, and how many of it: 9,000 kg is 1.5
 * elephants. Counts under 10 keep one decimal, so the number reads as earned, not inflated.
 * Below one cat, it is a share of a cat.
 */
export function liftComparison(volumeKg: number): { object: LiftObject; count: number } {
  const object = [...LIFT_OBJECTS].reverse().find((o) => volumeKg >= o.kg) ?? LIFT_OBJECTS[0];
  const raw = volumeKg / object.kg;
  const count = raw < 10 ? Math.round(raw * 10) / 10 : Math.round(raw);
  return { object, count };
}

/** The nine places Clean can put its text: rows top, middle, bottom by columns left, centre, right. */
export type TextPosition = "top-left" | "top" | "top-right" | "left" | "center" | "right" | "bottom-left" | "bottom" | "bottom-right";

export const TEXT_POSITIONS: { id: TextPosition; label: string }[] = [
  { id: "top-left", label: "Top left" },
  { id: "top", label: "Top" },
  { id: "top-right", label: "Top right" },
  { id: "left", label: "Left" },
  { id: "center", label: "Center" },
  { id: "right", label: "Right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom", label: "Bottom" },
  { id: "bottom-right", label: "Bottom right" },
];

export const OVERLAY_RANGE = { min: 0, max: 0.9, step: 0.05, initial: 0.55 } as const;

/* ------------------------------------------------------------------ */
/* Palette                                                             */
/* ------------------------------------------------------------------ */

const OBSIDIAN = "#09090b";
const CARBON_2 = "#1c1c21";
const STEEL = "#27272a";
const STEEL_LINE = "#71717a";
const TEXT = "#f4f4f5";
const MUTED = "#a1a1aa";
/** The accent the cards are drawn in: Volt, or the lifter's colour (StoryOptions.accent). */
let VOLT = "#ccff00";
/** Black or white, for words drawn on the accent (the Headline tape). */
let ON_VOLT = "#000000";

/**
 * Sets the colour the next cards are drawn in, made visible on the dark cards the same way the
 * app does (lib/accent). The streak cards share the closing card, so they call it too.
 */
export function setStoryAccent(hex: string | undefined): void {
  const t = accentTokens(hex);
  VOLT = t["--brand"]!;
  ON_VOLT = t["--brand-on"]!;
}

const W = STORY_WIDTH;
const H = STORY_HEIGHT;
/** Instagram draws its progress bar and avatar over the top and the reply bar over the bottom. */
const SAFE_TOP = 230;
const SAFE_BOTTOM = H - 250;

/* ------------------------------------------------------------------ */
/* Fonts and photo                                                     */
/* ------------------------------------------------------------------ */

/**
 * Plus Jakarta Sans and JetBrains Mono are served by next/font under the family names published as CSS
 * variables on <html>. Canvas cannot use a font the page has not loaded yet, so every weight
 * the cards use is loaded first. Only the real family is loaded: next/font's "Fallback" face
 * points at the system Arial, which phones without Arial reject. A weight that fails to load
 * falls back to the next family in the stack instead of blocking the card. Both families stop at
 * 800, so the cards use no heavier weight.
 */
export async function loadStoryFonts(): Promise<StoryFonts> {
  const root = getComputedStyle(document.documentElement);
  const first = (stack: string, fallback: string) => stack.split(",")[0]?.trim() || fallback;
  // Each face: its CSS variable, a fallback stack, and the weights the cards draw it in.
  const faces: Record<Family, { cssVar: string; name: string; fallback: string; weights: number[] }> = {
    sans: { cssVar: "--font-sans-face", name: '"Plus Jakarta Sans"', fallback: "system-ui, sans-serif", weights: [400, 600, 700, 800] },
    mono: { cssVar: "--font-jetbrains-mono", name: '"JetBrains Mono"', fallback: "ui-monospace, monospace", weights: [400, 700, 800] },
    display: { cssVar: "--font-anton", name: '"Anton"', fallback: "Impact, sans-serif", weights: [400] },
    serif: { cssVar: "--font-fraunces", name: '"Fraunces"', fallback: "Georgia, serif", weights: [400, 600, 900] },
    pixel: { cssVar: "--font-silkscreen", name: '"Silkscreen"', fallback: "ui-monospace, monospace", weights: [400, 700] },
    grotesk: { cssVar: "--font-space-grotesk", name: '"Space Grotesk"', fallback: "system-ui, sans-serif", weights: [400, 500, 700] },
    receipt: { cssVar: "--font-vt323", name: '"VT323"', fallback: "ui-monospace, monospace", weights: [400] },
  };
  const fonts = {} as StoryFonts;
  const loads: Promise<unknown>[] = [];
  for (const [family, f] of Object.entries(faces) as [Family, (typeof faces)[Family]][]) {
    const v = root.getPropertyValue(f.cssVar).trim();
    fonts[family] = `${v ? `${v}, ` : ""}${f.name}, ${f.fallback}`;
    const face = first(v, f.name);
    for (const w of f.weights) loads.push(document.fonts.load(`${w} 48px ${face}`, "ABOT abot 0123456789"));
  }
  await Promise.allSettled(loads);
  return fonts;
}

/** Reads a picked image on the device and crops it to fill the story. Nothing leaves the phone. */
export async function createStoryPhoto(file: File): Promise<StoryPhoto> {
  if (!file.type.startsWith("image/")) throw new Error("Pick a photo (JPEG, PNG or WebP).");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This photo could not be read. Try a JPEG or PNG.");
  }
  const color = document.createElement("canvas");
  color.width = W;
  color.height = H;
  const ctx = color.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("This browser cannot draw photos.");
  }
  const scale = Math.max(W / bitmap.width, H / bitmap.height);
  const dw = bitmap.width * scale;
  const dh = bitmap.height * scale;
  ctx.drawImage(bitmap, (W - dw) / 2, (H - dh) / 2, dw, dh);
  bitmap.close();

  let gray: HTMLCanvasElement | null = null;
  return {
    layer(grayscale) {
      if (!grayscale) return color;
      if (!gray) gray = toGrayscale(color);
      return gray;
    },
  };
}

/** Pixel-level grayscale, because CanvasRenderingContext2D.filter is missing in older Safari. */
function toGrayscale(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext("2d");
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    px[i] = px[i + 1] = px[i + 2] = y;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/* ------------------------------------------------------------------ */
/* Export and share                                                    */
/* ------------------------------------------------------------------ */

export function storyFileName(data: StoryData, preset: StoryPresetId): string {
  const d = new Date(data.startedAt);
  if (isWrappedPreset(preset)) return `abot-wrapped-${d.getFullYear()}${preset === "wrapped" ? "" : "-" + preset}.png`;
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return `abot-story-${day}-${preset}.png`;
}

/**
 * Renders the story at full size on its own canvas and encodes a PNG. The preview canvas may
 * be scaled by CSS, but this one is always exactly 1080x1920.
 */
export async function exportStoryPng(data: StoryData, opts: StoryOptions, fonts: StoryFonts): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the story.");
  renderStory(ctx, data, opts, fonts);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The PNG could not be made."))), "image/png");
  });
}

/** True when this device can hand a PNG to the share sheet (Instagram, WhatsApp, ...). */
export function canShareStoryFiles(): boolean {
  if (typeof File === "undefined") return false;
  return canShareFiles(new File([new Uint8Array(1)], "abot.png", { type: "image/png" }));
}

export type { ShareResult };

/**
 * Opens the system share sheet with the PNG. Call it straight from the tap: Safari only allows
 * sharing during the user's gesture, so the blob must already exist.
 */
/** What the share sheet says with a workout story, in the app's language. */
export function workoutShareText(t: T = currentT()): { title: string; text: string } {
  return { title: t("ABOT Workout Story"), text: t("Crushed today's workout with ABOT ⚡") };
}

export function shareStoryPng(
  blob: Blob,
  fileName: string,
  text: { title: string; text: string } = workoutShareText(),
): Promise<ShareResult> {
  return shareFile(new File([blob], fileName, { type: "image/png" }), text);
}

/** A browser download, or the phone's gallery (Pictures/ABOT) in the Android app. */
export function downloadStoryPng(blob: Blob, fileName: string): Promise<SaveResult> {
  return saveFile(blob, fileName);
}

/* ------------------------------------------------------------------ */
/* Drawing primitives                                                  */
/* ------------------------------------------------------------------ */

type Ctx = CanvasRenderingContext2D;

interface Scene {
  ctx: Ctx;
  fonts: StoryFonts;
  /** Seconds into the clip; a still is drawn at STILL_TIME, every beat complete. */
  time: number;
  data: StoryData;
  unit: WeightUnit;
  opts: StoryOptions;
  /** A photo is behind the text, so text gets a soft dark shadow to stay readable. */
  onPhoto: boolean;
}

interface TextOpts {
  size: number;
  weight?: number;
  family?: Family;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  maxWidth?: number;
  tracking?: number;
  shadow?: boolean;
}

function setFont(s: Scene, size: number, weight = 400, family: Family = "sans") {
  s.ctx.font = `${weight} ${size}px ${s.fonts[family]}`;
}

function setTracking(ctx: Ctx, px: number) {
  if ("letterSpacing" in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`;
}

/** Draws one line of text and returns its width. Clips with an ellipsis past `maxWidth`. */
function text(s: Scene, str: string, x: number, y: number, o: TextOpts): number {
  const { ctx } = s;
  ctx.save();
  setFont(s, o.size, o.weight, o.family);
  setTracking(ctx, o.tracking ?? 0);
  ctx.fillStyle = o.color ?? TEXT;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = o.baseline ?? "alphabetic";
  if (s.onPhoto && o.shadow !== false) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = devicepx(ctx, 14);
    ctx.shadowOffsetY = devicepx(ctx, 2);
  }
  const out = o.maxWidth ? ellipsize(ctx, str, o.maxWidth) : str;
  ctx.fillText(out, x, y);
  const width = ctx.measureText(out).width;
  ctx.restore();
  return width;
}

/** Mono uppercase label: the canvas twin of the app's `field-label`. */
function caps(s: Scene, str: string, x: number, y: number, o: Partial<TextOpts> = {}): number {
  return text(s, str.toUpperCase(), x, y, { size: 26, family: "mono", color: MUTED, tracking: 3, ...o });
}

function ellipsize(ctx: Ctx, str: string, maxWidth: number): string {
  if (ctx.measureText(str).width <= maxWidth) return str;
  let lo = 0;
  let hi = str.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${str.slice(0, mid).trimEnd()}…`).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${str.slice(0, lo).trimEnd()}…`;
}

/** Largest size from `max` down to `min` at which `str` fits in `width`. */
function fitSize(s: Scene, str: string, width: number, max: number, min: number, weight: number, family: Family) {
  for (let size = max; size > min; size -= 4) {
    setFont(s, size, weight, family);
    setTracking(s.ctx, 0);
    if (s.ctx.measureText(str).width <= width) return size;
  }
  return min;
}


function hline(ctx: Ctx, x1: number, x2: number, y: number, color: string, width = 2, dash?: number[]) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}


/** Shadows ignore the transform, so story units are converted to device pixels by hand. */
function devicepx(ctx: Ctx, v: number): number {
  const t = ctx.getTransform();
  return v * Math.hypot(t.a, t.b);
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}


let markPath: Path2D | null = null;

/** The ABOT mark, the same path as components/brand/AbotMark. */
function mark(ctx: Ctx, x: number, y: number, size: number, color: string) {
  markPath ??= new Path2D(MARK_PATH);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.fillStyle = color;
  ctx.fill(markPath, "nonzero");
  ctx.restore();
}

/** Mark plus wordmark; `y` is the vertical centre. Returns the total width. */
function wordmark(s: Scene, x: number, y: number, size: number, color: string, wordColor = TEXT) {
  if (s.opts.hideWatermark) return 0;
  mark(s.ctx, x, y - size / 2, size, color);
  const w = text(s, "ABOT", x + size + size * 0.28, y, {
    size: size * 0.82,
    weight: 800,
    color: wordColor,
    baseline: "middle",
    tracking: -size * 0.02,
  });
  return size * 1.28 + w;
}


function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function dateDots(ts: number) {
  const d = new Date(ts);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** One date for a workout, "12.09 - 08.11.2026" for a range. */
function dateLabel(data: StoryData) {
  if (data.kind === "session") return dateDots(data.startedAt);
  const a = new Date(data.startedAt);
  return `${pad(a.getDate())}.${pad(a.getMonth() + 1)} - ${dateDots(data.endedAt)}`;
}


/** "12.3k kg" -> ["12.3k", "kg"] so the figure and the unit can be sized apart. */
/** The whole figure for a hero number ("12,450" and "kg"); a million and up reads "1.2M". */
function bigVolume(kg: number, unit: WeightUnit, locale: string): [string, string] {
  const v = unit === "kg" ? kg : kg / 0.45359237;
  const figure = v >= 1e6 ? `${(v / 1e6).toLocaleString(locale, { maximumFractionDigits: 1 })}M` : Math.round(v).toLocaleString(locale);
  return [figure, unit];
}

function volumeParts(kg: number, unit: WeightUnit): [string, string] {
  const v = formatVolume(kg, unit);
  const i = v.lastIndexOf(" ");
  return [v.slice(0, i), v.slice(i + 1)];
}

function setLabel(set: StorySet, unit: WeightUnit): string {
  if (set.reps === null && set.durationSec !== null) return formatClock(set.durationSec);
  if (set.weightKg === null || set.weightKg <= 0) return `${set.reps ?? 0} reps`;
  return `${formatWeight(set.weightKg, unit, false)} × ${set.reps ?? 0}`;
}

function bestLabel(s: Scene, ex: StoryData["exercises"][number]): string {
  if (ex.best) return `${setLabel(ex.best, s.unit)} ${s.unit}`;
  const top = ex.sets.reduce<StorySet | null>((b, x) => ((x.reps ?? 0) > (b?.reps ?? 0) ? x : b), null);
  return top ? setLabel(top, s.unit) : `${ex.sets.length} sets`;
}


function setsNumber(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/* ------------------------------------------------------------------ */
/* Muscle map                                                          */
/* ------------------------------------------------------------------ */

const NON_MUSCLE = new Set(["hair", "head", "hands", "feet", "ankles", "knees"]);
let bodyCache: { slug: string; paths: Path2D[] }[] | null = null;
let outlineCache: Path2D[] | null = null;

/** Working sets per drawn region, scaled 0 to 1 against the most worked region. */
function regionHeat(data: StoryData): { heat: Partial<Record<Region, number>>; max: number } {
  const raw: Partial<Record<Region, number>> = {};
  for (const { muscle, sets } of data.muscles)
    for (const r of regionsFor(muscle)) raw[r] = Math.max(raw[r] ?? 0, sets);
  const max = Math.max(0, ...Object.values(raw).map((v) => v ?? 0));
  const heat: Partial<Record<Region, number>> = {};
  if (max > 0) for (const [r, v] of Object.entries(raw)) heat[r as Region] = (v ?? 0) / max;
  return { heat, max };
}

/** Front and back figure, `w` wide, with worked muscles in Volt by how many sets they took. */
function drawBody(ctx: Ctx, x: number, y: number, w: number, heat: Partial<Record<Region, number>>) {
  bodyCache ??= [...BODY_FRONT, ...BODY_BACK].map((p) => ({ slug: p.slug, paths: p.d.map((d) => new Path2D(d)) }));
  outlineCache ??= [new Path2D(OUTLINE_FRONT), new Path2D(OUTLINE_BACK)];
  const scale = w / 1448;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(0, -30);
  for (const part of bodyCache) {
    const h = NON_MUSCLE.has(part.slug) ? undefined : heat[part.slug as Region];
    ctx.save();
    if (h === undefined) {
      ctx.fillStyle = NON_MUSCLE.has(part.slug) ? CARBON_2 : "#2c2c32";
    } else {
      ctx.fillStyle = withAlpha(VOLT, 0.28 + 0.72 * h);
      if (h >= 0.66) {
        ctx.shadowColor = withAlpha(VOLT, 0.6);
        ctx.shadowBlur = devicepx(ctx, 28);
      }
    }
    for (const p of part.paths) ctx.fill(p);
    ctx.restore();
  }
  ctx.strokeStyle = STEEL_LINE;
  ctx.lineWidth = 2.5;
  for (const p of outlineCache) ctx.stroke(p);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Presets                                                             */
/* ------------------------------------------------------------------ */

/** Thermal Matrix: HUD grid, the muscle map lit by sets worked, a real scale underneath. */
function thermalMatrix(s: Scene) {
  const { ctx, data, unit } = s;
  // The photo stays visible: a soft shade instead of a flat tint, and no grid or scanlines.
  cinematic(s, { bottomFrom: H * 0.55 });

  const x = 84;
  wordmark(s, x, SAFE_TOP - 40, 56, VOLT);
  caps(s, tl("Thermal matrix // muscle load"), x, SAFE_TOP + 20, { color: VOLT });
  caps(s, dateLabel(data), W - x, SAFE_TOP + 20, { align: "right" });
  text(s, data.title, x, SAFE_TOP + 100, { size: fitSize(s, data.title, W - 2 * x, 72, 44, 700, "grotesk"), weight: 700, family: "grotesk", maxWidth: W - 2 * x });

  const mapW = 900;
  const mapX = (W - mapW) / 2;
  const mapY = SAFE_TOP + 170;
  const mapH = (mapW * 1360) / 1448;
  const { heat: full, max } = regionHeat(data);
  // In the video the heat spreads over the body; the still shows it all.
  const spread = beat(s.time, 0.5, 2.2, easeInOut);
  const heat: typeof full = {};
  for (const [r, v] of Object.entries(full)) if ((v ?? 0) * spread > 0.02) heat[r as Region] = (v ?? 0) * spread;
  drawBody(ctx, mapX, mapY, mapW, heat);

  // Reticle brackets around the figure.
  const pad = 22;
  const b = 56;
  ctx.save();
  ctx.strokeStyle = VOLT;
  ctx.lineWidth = 4;
  const corners: [number, number, number, number][] = [
    [mapX - pad, mapY - pad, 1, 1],
    [mapX + mapW + pad, mapY - pad, -1, 1],
    [mapX - pad, mapY + mapH + pad, 1, -1],
    [mapX + mapW + pad, mapY + mapH + pad, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * b);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * b, cy);
    ctx.stroke();
  }
  ctx.restore();
  caps(s, tl("Front"), mapX + mapW * 0.25, mapY + mapH + 64, { align: "center" });
  caps(s, tl("Back (side)"), mapX + mapW * 0.75, mapY + mapH + 64, { align: "center" });

  // Scale: the colour steps are set counts, so the legend says how many.
  let y = mapY + mapH + 120;
  const barX = x;
  const barW = W - 2 * x;
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    ctx.fillStyle = withAlpha(VOLT, 0.28 + (0.72 * i) / (steps - 1));
    ctx.fillRect(barX + (barW / steps) * i, y, barW / steps - 4, 18);
  }
  caps(s, max > 0 ? tl("Fewer sets") : tl("No muscle sets logged"), barX, y + 56);
  if (max > 0) caps(s, tl("{n} working sets", { n: setsNumber(max) }), barX + barW, y + 56, { align: "right" });

  y += 110;
  for (const { muscle, sets } of data.muscles.slice(0, 3)) {
    text(s, tl(MUSCLE_GROUP_LABELS[muscle]), x, y, { size: 36, weight: 500, family: "grotesk" });
    const frac = (max > 0 ? sets / max : 0) * beat(s.time, 2.4, 1.2);
    ctx.fillStyle = CARBON_2;
    ctx.fillRect(x + 330, y - 22, 480, 16);
    ctx.fillStyle = VOLT;
    ctx.fillRect(x + 330, y - 22, 480 * frac, 16);
    text(s, setsNumber(sets), W - x, y, { size: 36, weight: 700, family: "grotesk", align: "right" });
    y += 58;
  }

  const fy = SAFE_BOTTOM + 70;
  hline(ctx, x, W - x, fy - 64, STEEL);
  const [vol, u] = volumeParts(data.volumeKg, unit);
  const cols = [
    [tl("Volume"), `${vol} ${u}`],
    [tl("Time"), formatDuration(data.durationSec)],
    [tl("Sets"), String(data.setsDone)],
  ];
  cols.forEach(([label, value], i) => {
    const cx = x + i * ((W - 2 * x) / 3);
    caps(s, label, cx, fy - 18);
    text(s, value, cx, fy + 34, { size: 40, weight: 800, family: "grotesk", maxWidth: (W - 2 * x) / 3 - 20 });
  });
}


/* ------------------------------------------------------------------ */
/* @handle                                                             */
/* ------------------------------------------------------------------ */

interface HandleSpot {
  x: number;
  y: number;
  align: CanvasTextAlign;
  color: string;
}

/**
 * Where each layout carries the lifter's @handle: a quiet line placed in that layout's own free
 * space, in the layout's text colour. `null` means the painter prints it itself.
 */
const HANDLE_SPOTS: Record<StoryPresetId, HandleSpot | null> = {
  // These draw the handle inside their own layout.
  wrapped: null,
  "photo-first": null,
  folio: null,
  orbit: null,
  bloom: null,
  clean: null,
  headline: null,
  "top-set": null,
  sidebar: null,
  lineup: null,
  // Between the load bars and the stats row.
  "thermal-matrix": { x: W - 84, y: 1652, align: "right", color: VOLT },
  grid: null,
  medal: null,
};

function drawHandle(s: Scene) {
  const handle = s.data.handle?.trim();
  if (!handle) return;
  const spot = HANDLE_SPOTS[s.opts.preset];
  if (!spot) return;
  text(s, `@${handle}`, spot.x, spot.y, {
    size: 32,
    weight: 700,
    family: "mono",
    color: spot.color,
    align: spot.align,
    maxWidth: W - 160,
  });
}

/* ------------------------------------------------------------------ */
/* Sport premium: Headline, Top Set, Sidebar, Lineup                    */
/* ------------------------------------------------------------------ */

const SOFT = "rgba(244, 244, 245, 0.66)";
const RULE = "rgba(244, 244, 245, 0.22)";

/**
 * The photo as it is, darkened only where text sits: a shade from the top and a deeper one from
 * `from` down (or from the right edge), as strong as the Overlay slider. Without a photo, a deep
 * charcoal lit softly from the top, so the numbers still have a stage.
 */
function cinematic(s: Scene, shade: { bottomFrom?: number; side?: number } = {}) {
  const { ctx, opts } = s;
  ctx.fillStyle = "#0b0b0d";
  ctx.fillRect(0, 0, W, H);
  if (opts.photo) {
    ctx.drawImage(opts.photo.layer(opts.grayscale), 0, 0, W, H);
    const a = opts.overlay;
    dimPhoto(s);
    const top = ctx.createLinearGradient(0, 0, 0, SAFE_TOP + 220);
    top.addColorStop(0, `rgba(0, 0, 0, ${Math.min(0.8, a * 0.9)})`);
    top.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, SAFE_TOP + 220);
    if (shade.bottomFrom !== undefined) {
      const g = ctx.createLinearGradient(0, shade.bottomFrom, 0, H);
      g.addColorStop(0, "rgba(0, 0, 0, 0)");
      g.addColorStop(0.45, `rgba(0, 0, 0, ${Math.min(0.92, a + 0.15)})`);
      g.addColorStop(1, `rgba(0, 0, 0, ${Math.min(0.96, a + 0.3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, shade.bottomFrom, W, H - shade.bottomFrom);
    }
    if (shade.side !== undefined) {
      const g = ctx.createLinearGradient(shade.side, 0, W, 0);
      g.addColorStop(0, "rgba(0, 0, 0, 0)");
      g.addColorStop(0.5, `rgba(0, 0, 0, ${Math.min(0.9, a + 0.15)})`);
      g.addColorStop(1, `rgba(0, 0, 0, ${Math.min(0.95, a + 0.3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(shade.side, 0, W - shade.side, H);
    }
  } else {
    const g = ctx.createRadialGradient(W * 0.7, H * 0.18, 0, W * 0.7, H * 0.18, H * 0.9);
    g.addColorStop(0, "rgba(255, 255, 255, 0.09)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

/**
 * Past about a third on the Overlay slider the whole photo darkens too, not only the shade
 * behind the text: a bright gym photo can be brought down, a dark one left as it is.
 */
function dimPhoto(s: Scene) {
  const dim = Math.max(0, s.opts.overlay - 0.35) * 0.7;
  if (dim <= 0) return;
  s.ctx.fillStyle = `rgba(0, 0, 0, ${dim})`;
  s.ctx.fillRect(0, 0, W, H);
}

/** Small spaced capitals: the labels over the numbers. */
function label(s: Scene, str: string, x: number, y: number, o: Partial<TextOpts> = {}) {
  return text(s, str.toLocaleUpperCase(currentT().locale), x, y, { size: 24, weight: 600, family: "grotesk", color: SOFT, tracking: 4, ...o });
}

/** Fades a part in while it rises into place; a still draws it where it lands. */
function arrive(s: Scene, start: number, draw: () => void, rise = 22) {
  const q = beat(s.time, start, 0.5, easeOut);
  if (q <= 0) return;
  s.ctx.save();
  s.ctx.globalAlpha *= q;
  s.ctx.translate(0, (1 - q) * rise);
  draw();
  s.ctx.restore();
}

/** The top bar shared by the four: the mark (unless hidden) on the left, the date on the right. */
function premiumHeader(s: Scene, m: number) {
  arrive(s, 0, () => {
    if (!s.opts.hideWatermark) wordmark(s, m, SAFE_TOP - 64, 40, VOLT);
    label(s, dateLabel(s.data), W - m, SAFE_TOP - 50, { align: "right", size: 22, family: "mono", tracking: 2 });
  }, 0);
}

/** The volume as a figure that counts up in the video: "12,450" and its unit. */
function volumeNow(s: Scene, start: number): [string, string, string] {
  const t = currentT();
  const run = beat(s.time, start, 1.1, easeOut);
  const [now, u] = bigVolume(countUp(s.data.volumeKg, run), s.unit, t.locale);
  const [end] = bigVolume(s.data.volumeKg, s.unit, t.locale);
  return [now, u, end];
}

/** The day's top set: a record if one fell, else the heaviest set logged. */
function topSetOf(data: StoryData): { name: string; set: StorySet; record: boolean } | null {
  const records = new Set(data.prs.map((p) => p.exerciseName));
  let best: { name: string; set: StorySet; record: boolean } | null = null;
  for (const ex of data.exercises) {
    if (!ex.best) continue;
    const record = records.has(ex.name);
    const better =
      !best ||
      (record && !best.record) ||
      (record === best.record && (ex.best.weightKg ?? 0) * 1000 + (ex.best.reps ?? 0) > (best.set.weightKg ?? 0) * 1000 + (best.set.reps ?? 0));
    if (better) best = { name: ex.name, set: ex.best, record };
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Signature elements: one per sport layout                            */
/* ------------------------------------------------------------------ */

/**
 * A strap of tape across the frame at `y`, tilted by `angle`, with `words` repeated along it.
 * It slides in from the left in the video; in the still it lies across the whole width.
 */
function tape(s: Scene, y: number, angle: number, words: string, fill: string, ink: string, start: number) {
  const { ctx } = s;
  const p = beat(s.time, start, 0.7, easeOut);
  if (p <= 0) return;
  const len = W * 1.7;
  ctx.save();
  ctx.translate(W / 2, y);
  ctx.rotate(angle);
  ctx.translate(-len / 2 - (1 - p) * len, 0);
  ctx.fillStyle = fill;
  ctx.fillRect(0, -34, len, 68);
  const seg = `${words}   •   `;
  setFont(s, 26, 700, "mono");
  setTracking(ctx, 3);
  const w = ctx.measureText(seg).width;
  setTracking(ctx, 0);
  // The words run along the strap while the clip plays.
  const drift = (s.time * 70) % w;
  for (let x = -drift; x < len; x += w) text(s, seg, x, 10, { size: 26, weight: 700, family: "mono", color: ink, tracking: 3, shadow: false });
  ctx.restore();
}

/** A plate's rim as a dial: ticks all round, the major ones longer, and a Volt arc sweeping `sweep` of it. */
function dial(s: Scene, cx: number, cy: number, r: number, sweep: number, start: number) {
  const { ctx } = s;
  const fade = beat(s.time, start, 0.5);
  if (fade <= 0) return;
  ctx.save();
  ctx.globalAlpha *= fade;
  ctx.strokeStyle = "rgba(244, 244, 245, 0.22)";
  ctx.lineCap = "round";
  for (let d = 0; d < 360; d += 5) {
    const a = (d * Math.PI) / 180;
    const len = d % 30 === 0 ? 34 : 16;
    ctx.lineWidth = d % 30 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a) * (r - len), cy + Math.sin(a) * (r - len));
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 56, 0, Math.PI * 2);
  ctx.stroke();
  const p = beat(s.time, start + 0.2, 1.2, easeInOut);
  ctx.strokeStyle = VOLT;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 18, -Math.PI / 2, -Math.PI / 2 + sweep * p * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A machine's weight stack: `count` plates from the bottom up, the first `lit` in Volt, the pin above them. */
function weightStack(s: Scene, x: number, top: number, bottom: number, count: number, lit: number, start: number) {
  const { ctx } = s;
  const gap = 8;
  const h = (bottom - top - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const y = bottom - (i + 1) * h - i * gap;
    const on = i < lit && stagger(s.time, i, start, 0.06, 0.25) > 0.5;
    ctx.fillStyle = on ? VOLT : "rgba(244, 244, 245, 0.14)";
    rrect(ctx, x, y, 46, h, 4);
    ctx.fill();
  }
  // The pin sits in the top lit plate.
  if (lit > 0 && beat(s.time, start + lit * 0.06, 0.3) > 0) {
    const y = bottom - lit * h - (lit - 1) * gap + h / 2;
    ctx.fillStyle = TEXT;
    ctx.beginPath();
    ctx.arc(x - 18, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 18, y - 2, 30, 4);
  }
}

/** L-shaped marks at the four corners of a box, like a camera's framing guides. */
function cornerMarks(ctx: Ctx, x: number, y: number, w: number, h: number, len: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  for (const [cx, cy, dx, dy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * len, cy);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Headline: the photo full screen, a deep shade along the bottom, and the volume as one huge
 * condensed figure with time, sets and records under a hairline.
 */
function headline(s: Scene) {
  const { ctx, data } = s;
  const m = 72;
  const inner = W - 2 * m;
  cinematic(s, { bottomFrom: H * 0.38 });
  // Two straps of tape crossing high on the frame, the session's name and volume on them.
  const tag = `${data.title} · ${bigVolume(data.volumeKg, s.unit, currentT().locale).join(" ")} · ABOT`.toLocaleUpperCase(currentT().locale);
  tape(s, SAFE_TOP + 250, 0.1, tag, "rgba(244, 244, 245, 0.14)", "rgba(244, 244, 245, 0.85)", 0.15);
  tape(s, SAFE_TOP + 250, -0.14, tag, VOLT, ON_VOLT, 0);
  premiumHeader(s, m);

  // From the bottom up: the stats row, the hairline, the figure, its label, the title.
  const rowY = SAFE_BOTTOM;
  const records = new Set(data.prs.map((p) => p.exerciseName)).size;
  const cols = [
    [tl("Time"), formatDuration(data.durationSec)],
    [tl("Sets"), String(data.setsDone)],
    [tl("Records"), String(records)],
  ];
  const colW = inner / 3;
  arrive(s, 1.3, () => {
    cols.forEach(([l, v], i) => {
      const x = m + i * colW;
      if (i > 0) {
        ctx.fillStyle = RULE;
        ctx.fillRect(x - 24, rowY - 110, 2, 120);
      }
      label(s, l!, x, rowY - 76);
      text(s, v!.toLocaleUpperCase(currentT().locale), x, rowY, { size: 76, family: "display", tracking: 1 });
    });
  });
  arrive(s, 1.1, () => hline(ctx, m, W - m, rowY - 150, RULE, 2), 0);

  const [now, u, end] = volumeNow(s, 0.35);
  const size = fitSize(s, end, inner - 130, 300, 140, 400, "display");
  const figY = rowY - 190;
  arrive(s, 0.3, () => {
    const w = text(s, now, m - 6, figY, { size, family: "display", tracking: -2 });
    text(s, u.toLocaleUpperCase(currentT().locale), m + Math.max(w, 0) + 18, figY, { size: Math.round(size * 0.26), family: "display", color: VOLT, tracking: 2 });
  });
  const labelY = figY - size * 0.86 - 28;
  arrive(s, 0.2, () => label(s, tl("Total volume"), m, labelY, { color: VOLT }));
  arrive(s, 0.1, () => text(s, data.title, m, labelY - 54, { size: 44, weight: 700, family: "grotesk", maxWidth: inner }));
  const handle = data.handle?.trim();
  if (handle) arrive(s, 1.5, () => text(s, `@${handle}`, W - m, rowY + 64, { size: 26, weight: 700, family: "mono", color: SOFT, align: "right" }));
}

/**
 * Top Set: the best set of the day in big condensed numerals ("100 KG x 8"), tagged as a record
 * when it was one, with the session's totals in one quiet line under it.
 */
function topSet(s: Scene) {
  const { ctx, data, unit } = s;
  const m = 72;
  const inner = W - 2 * m;
  cinematic(s, { bottomFrom: H * 0.32 });
  premiumHeader(s, m);
  arrive(s, 0, () => text(s, data.title, m, SAFE_TOP + 20, { size: 34, weight: 700, family: "grotesk", maxWidth: inner }), 0);

  const best = topSetOf(data);
  // A plate's rim behind the number: the arc runs further round when the set was a record.
  dial(s, W - 120, SAFE_BOTTOM - 520, 330, best?.record ? 0.85 : 0.6, 0.1);
  const t = currentT();
  const totals = [`${bigVolume(data.volumeKg, unit, t.locale).join(" ")}`, formatDuration(data.durationSec), t.n(data.setsDone, "{n} set", "{n} sets")].join("   ·   ");
  const bottom = SAFE_BOTTOM;
  arrive(s, 1.4, () => {
    hline(ctx, m, W - m, bottom - 66, RULE, 2);
    text(s, totals, m, bottom, { size: 30, weight: 600, family: "grotesk", color: SOFT, maxWidth: inner });
  });
  if (!best) {
    arrive(s, 0.2, () => text(s, tl("No loaded sets in this workout."), m, bottom - 140, { size: 40, weight: 700, family: "grotesk", maxWidth: inner }));
    return;
  }
  const loaded = best.set.weightKg !== null && best.set.weightKg > 0;
  const big = loaded ? formatWeight(best.set.weightKg!, unit, false) : String(best.set.reps ?? 0);
  const small = loaded ? `${unit.toUpperCase()} × ${best.set.reps ?? 0}` : TL("Reps");
  const size = fitSize(s, big, inner * 0.62, 340, 160, 400, "display");
  const figY = bottom - 130;
  const pop = beat(s.time, 0.45, 0.7, backOut);
  arrive(s, 0.4, () => {
    ctx.save();
    ctx.translate(m, figY);
    ctx.scale(0.9 + 0.1 * pop, 0.9 + 0.1 * pop);
    const w = text(s, big, -6, 0, { size, family: "display", tracking: -3 });
    text(s, small, w + 22, 0, { size: Math.round(size * 0.3), family: "display", color: VOLT, tracking: 2 });
    ctx.restore();
  });
  const nameY = figY - size * 0.86 - 36;
  arrive(s, 0.25, () => text(s, best.name, m, nameY, { size: 48, weight: 700, family: "grotesk", maxWidth: inner }));
  // The tag: an outlined pill, Volt for a record.
  arrive(s, 0.1, () => {
    const tag = best.record ? TL("New record") : TL("Top set");
    setFont(s, 22, 700, "grotesk");
    setTracking(ctx, 4);
    const tw = ctx.measureText(tag).width + 36;
    setTracking(ctx, 0);
    ctx.save();
    ctx.strokeStyle = best.record ? VOLT : "rgba(244, 244, 245, 0.7)";
    ctx.lineWidth = 2;
    rrect(ctx, m, nameY - 98, tw, 44, 22);
    ctx.stroke();
    ctx.restore();
    text(s, tag, m + 18, nameY - 68, { size: 22, weight: 700, family: "grotesk", color: best.record ? VOLT : TEXT, tracking: 4 });
  });
  const handle = data.handle?.trim();
  if (handle) arrive(s, 1.5, () => text(s, `@${handle}`, W - m, SAFE_TOP + 20, { size: 26, weight: 700, family: "mono", color: SOFT, align: "right" }));
}

/**
 * Sidebar: the photo keeps the left of the frame; the right fades to black and stacks the
 * numbers, right-aligned, each under its small label and a hairline.
 */
function sidebar(s: Scene) {
  const { ctx, data, unit } = s;
  const m = 72;
  const right = W - m;
  cinematic(s, { side: W * 0.28 });
  premiumHeader(s, m);
  const best = topSetOf(data);
  const [now, u, end] = volumeNow(s, 0.4);
  const rows: { l: string; v: string; u?: string; end?: string }[] = [
    { l: tl("Total volume"), v: now, u: u.toUpperCase(), end },
    { l: tl("Time"), v: formatDuration(data.durationSec).toUpperCase() },
    { l: tl("Sets"), v: String(data.setsDone) },
  ];
  if (best && best.set.weightKg) rows.push({ l: tl("Top set"), v: formatWeight(best.set.weightKg, unit, false), u: `${unit.toUpperCase()} × ${best.set.reps ?? 0}` });
  const rowH = 210;
  const blockH = 70 + rows.length * rowH;
  let y = Math.round((H - blockH) / 2) + 40;
  // A weight stack beside the numbers: one plate lit per set, up to the top of the stack.
  weightStack(s, W * 0.44 - 92, y + 60, y + blockH - 30, 16, Math.min(16, data.setsDone), 0.4);
  arrive(s, 0.1, () => text(s, data.title, right, y, { size: 40, weight: 700, family: "grotesk", align: "right", maxWidth: W * 0.62 }));
  y += 70;
  rows.forEach((r, i) => {
    const at = y;
    arrive(s, 0.3 + i * 0.18, () => {
      hline(ctx, W * 0.44, right, at, RULE, 2);
      label(s, r.l, right, at + 48, { align: "right" });
      const size = fitSize(s, r.end ?? r.v, W * 0.5, 132, 80, 400, "display");
      let x = right;
      if (r.u) x -= text(s, r.u, right, at + 48 + 140, { size: 40, family: "display", color: VOLT, align: "right", tracking: 2 }) + 16;
      text(s, r.v, x, at + 48 + 140, { size, family: "display", align: "right", tracking: -1 });
    });
    y += rowH;
  });
  const handle = data.handle?.trim();
  if (handle) arrive(s, 1.4, () => text(s, `@${handle}`, right, y + 30, { size: 26, weight: 700, family: "mono", color: SOFT, align: "right" }));
}

/**
 * Lineup: the photo above, and under it the session as a team sheet: title, volume, time and
 * sets, then each lift with its best set, ruled like a programme.
 */
function lineup(s: Scene) {
  const { ctx, data } = s;
  const m = 72;
  const inner = W - 2 * m;
  cinematic(s, { bottomFrom: H * 0.3 });
  premiumHeader(s, m);
  const lifts = data.exercises.slice(0, 5);
  const maxVol = Math.max(0, ...lifts.map((e) => e.volumeKg));
  const listH = lifts.length * 70;
  let y = SAFE_BOTTOM - listH - 300;
  arrive(s, 0.1, () => text(s, data.title, m, y, { size: 56, weight: 700, family: "grotesk", maxWidth: inner }));
  y += 110;
  const [now, u, end] = volumeNow(s, 0.35);
  const size = fitSize(s, end, inner * 0.5, 120, 80, 400, "display");
  // The figure's baseline sits a cap height under its label, so the two never touch.
  const figY = y + 20 + Math.round(size * 0.86);
  arrive(s, 0.3, () => {
    label(s, tl("Total volume"), m, y, { color: VOLT });
    const w = text(s, now, m - 4, figY, { size, family: "display", tracking: -1 });
    text(s, u.toUpperCase(), m + w + 12, figY, { size: 40, family: "display", color: VOLT, tracking: 2 });
  });
  const side = [
    [tl("Time"), formatDuration(data.durationSec).toUpperCase()],
    [tl("Sets"), String(data.setsDone)],
  ];
  side.forEach(([l, v], i) => {
    const x = m + inner * 0.56 + i * inner * 0.24;
    arrive(s, 0.45 + i * 0.1, () => {
      label(s, l!, x, y);
      text(s, v!, x, figY, { size: 72, family: "display", tracking: 1 });
    });
  });
  y = figY + 56;
  lifts.forEach((ex, i) => {
    const at = y + i * 70;
    arrive(s, 0.8 + i * 0.12, () => {
      hline(ctx, m, W - m, at, RULE, 2);
      const right = ex.best ? bestLabel(s, ex) : "";
      const rw = text(s, right, W - m, at + 48, { size: 28, weight: 600, family: "mono", color: SOFT, align: "right" });
      text(s, ex.name, m, at + 48, { size: 32, weight: 600, family: "grotesk", maxWidth: inner - rw - 30 });
    });
    // Each lift's share of the volume, as a bar that fills under its name.
    const share = maxVol > 0 ? ex.volumeKg / maxVol : 0;
    const grow = beat(s.time, 0.9 + i * 0.12, 0.8, easeOut);
    // Drawn on the rule under the row, so it reads as a gauge and not an underline.
    ctx.fillStyle = VOLT;
    ctx.fillRect(m, at + 69, inner * share * grow, 4);
  });
  if (data.exercises.length > lifts.length)
    arrive(s, 1.5, () => label(s, `+${data.exercises.length - lifts.length}`, m, y + lifts.length * 70 + 44, { size: 22 }));
  const handle = data.handle?.trim();
  if (handle) arrive(s, 1.6, () => text(s, `@${handle}`, W - m, SAFE_TOP + 20, { size: 26, weight: 700, family: "mono", color: SOFT, align: "right" }));
}

/**
 * Grid: the photo open above, and under it four numbers in a two-by-two grid ruled with
 * hairlines: volume, time, sets and the top set, each under its small label.
 */
function grid(s: Scene) {
  const { ctx, data, unit } = s;
  const m = 72;
  const inner = W - 2 * m;
  cinematic(s, { bottomFrom: H * 0.36 });
  premiumHeader(s, m);
  const best = topSetOf(data);
  const [now, u, end] = volumeNow(s, 0.4);
  const cells: { l: string; v: string; u?: string; end?: string }[] = [
    { l: tl("Total volume"), v: now, u: u.toUpperCase(), end },
    { l: tl("Time"), v: formatDuration(data.durationSec).toUpperCase() },
    { l: tl("Sets"), v: String(data.setsDone) },
    best && best.set.weightKg
      ? { l: tl("Top set"), v: formatWeight(best.set.weightKg, unit, false), u: `${unit.toUpperCase()} × ${best.set.reps ?? 0}` }
      : { l: tl("Records"), v: String(new Set(data.prs.map((p) => p.exerciseName)).size) },
  ];
  const cellW = inner / 2;
  const cellH = 220;
  const top = SAFE_BOTTOM - 2 * cellH;
  // The day, huge and drawn in outline only, behind the title.
  const day = new Date(data.startedAt).toLocaleDateString(currentT().locale, { weekday: "short" }).replace(".", "").toLocaleUpperCase(currentT().locale);
  arrive(s, 0, () => {
    const size = fitSize(s, day, inner + 40, 420, 200, 400, "display");
    setFont(s, size, 400, "display");
    ctx.save();
    ctx.strokeStyle = "rgba(244, 244, 245, 0.28)";
    ctx.lineWidth = 3;
    ctx.strokeText(day, m - 8, top - 130);
    ctx.restore();
  }, 0);
  arrive(s, 0.3, () => cornerMarks(ctx, m - 20, top - 20, inner + 40, 2 * cellH + 40, 44, VOLT), 0);
  arrive(s, 0.1, () => text(s, data.title, m, top - 56, { size: 52, weight: 700, family: "grotesk", maxWidth: inner }));
  arrive(s, 0.25, () => {
    hline(ctx, m, W - m, top, RULE, 2);
    hline(ctx, m, W - m, top + cellH, RULE, 2);
    hline(ctx, m, W - m, top + 2 * cellH, RULE, 2);
    ctx.fillStyle = RULE;
    ctx.fillRect(m + cellW, top + 28, 2, 2 * cellH - 56);
  }, 0);
  cells.forEach((c, i) => {
    const x = m + (i % 2) * cellW + (i % 2 ? 40 : 0);
    const y = top + Math.floor(i / 2) * cellH;
    const room = cellW - 40 - (c.u ? 0 : 0);
    arrive(s, 0.35 + i * 0.15, () => {
      label(s, c.l, x, y + 58, { color: i === 0 ? VOLT : SOFT });
      const unitW = c.u ? (setFont(s, 34, 400, "display"), ctx.measureText(c.u).width + 12) : 0;
      const size = fitSize(s, c.end ?? c.v, room - unitW, 120, 64, 400, "display");
      const w = text(s, c.v, x - 3, y + 58 + 22 + Math.round(size * 0.86), { size, family: "display", tracking: -1 });
      if (c.u) text(s, c.u, x + w + 10, y + 58 + 22 + Math.round(size * 0.86), { size: 34, family: "display", color: VOLT, tracking: 2 });
    });
  });
  const handle = data.handle?.trim();
  if (handle) arrive(s, 1.4, () => text(s, `@${handle}`, W - m, SAFE_BOTTOM + 60, { size: 26, weight: 700, family: "mono", color: SOFT, align: "right" }));
}

/**
 * Medal: a medal hanging on two ribbon straps from the top of the frame, the day's record count
 * on its face (or the volume when no record fell), the best set and the totals under it. In the
 * video it drops in and swings to rest.
 */
function medal(s: Scene) {
  const { ctx, data, unit } = s;
  const m = 72;
  const inner = W - 2 * m;
  cinematic(s, { bottomFrom: H * 0.42 });
  premiumHeader(s, m);
  const t = currentT();
  const records = new Set(data.prs.map((p) => p.exerciseName)).size;
  const cx = W / 2;
  const cy = SAFE_TOP + 470;
  const r = 165;
  const drop = beat(s.time, 0.1, 0.8, backOut);
  const swing = s.time < 3 ? Math.sin(s.time * 6) * Math.exp(-s.time * 1.6) * 0.12 * beat(s.time, 0.1, 0.3) : 0;
  ctx.save();
  ctx.translate(cx, -40);
  ctx.rotate(swing);
  ctx.translate(-cx, 40 - (1 - drop) * 500);
  // Two straps, each striped Volt and charcoal, meeting at the ring above the medal.
  for (const side of [-1, 1]) {
    const x0 = cx + side * 230;
    const x1 = cx + side * 26;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0 - 48, -10);
    ctx.lineTo(x0 + 48, -10);
    ctx.lineTo(x1 + 30, cy - r - 20);
    ctx.lineTo(x1 - 30, cy - r - 20);
    ctx.closePath();
    ctx.fillStyle = "#1c1c21";
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = VOLT;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo((x0 + x1) / 2, -10);
    ctx.lineTo(x1, cy - r - 20);
    ctx.stroke();
    ctx.restore();
  }
  // The ring and the medal: a charcoal face, a Volt rim, a hairline inside it.
  ctx.lineWidth = 10;
  ctx.strokeStyle = TEXT;
  ctx.beginPath();
  ctx.arc(cx, cy - r - 16, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#16161a";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = VOLT;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(244, 244, 245, 0.3)";
  ctx.beginPath();
  ctx.arc(cx, cy, r - 26, 0, Math.PI * 2);
  ctx.stroke();
  const face = records > 0 ? String(records) : bigVolume(data.volumeKg, unit, t.locale)[0];
  const faceLabel = records > 0 ? (records === 1 ? TL("New record") : TL("Records")) : unit.toUpperCase();
  const size = fitSize(s, face, r * 1.5, 170, 70, 400, "display");
  text(s, face, cx, cy + size * 0.32, { size, family: "display", align: "center", shadow: false });
  text(s, faceLabel, cx, cy + size * 0.32 + 46, { size: 22, weight: 700, family: "grotesk", color: VOLT, align: "center", tracking: 4, shadow: false });
  ctx.restore();

  // Under the medal: the title, the best set, the totals.
  const best = topSetOf(data);
  let y = cy + r + 150;
  arrive(s, 0.9, () => text(s, data.title, cx, y, { size: 52, weight: 700, family: "grotesk", align: "center", maxWidth: inner }));
  y += 60;
  if (best) {
    const at = y;
    const line = `${best.name} · ${best.set.weightKg ? `${formatWeight(best.set.weightKg, unit, false)} ${unit} × ${best.set.reps ?? 0}` : `${best.set.reps ?? 0}`}`;
    arrive(s, 1.0, () => text(s, line, cx, at, { size: 30, weight: 600, family: "grotesk", color: SOFT, align: "center", maxWidth: inner }));
  }
  const rowY = SAFE_BOTTOM;
  const cols = [
    [tl("Total volume"), bigVolume(data.volumeKg, unit, t.locale).join(" ").toUpperCase()],
    [tl("Time"), formatDuration(data.durationSec).toUpperCase()],
    [tl("Sets"), String(data.setsDone)],
  ];
  arrive(s, 1.2, () => {
    hline(ctx, m, W - m, rowY - 130, RULE, 2);
    cols.forEach(([l, v], i) => {
      const x = m + (i * inner) / 3;
      label(s, l!, x, rowY - 76);
      text(s, v!, x, rowY, { size: fitSize(s, v!, inner / 3 - 24, 64, 40, 400, "display"), family: "display", tracking: 1 });
    });
  });
  const handle = data.handle?.trim();
  if (handle) arrive(s, 1.4, () => text(s, `@${handle}`, W - m, rowY + 64, { size: 26, weight: 700, family: "mono", color: SOFT, align: "right" }));
}

/* ------------------------------------------------------------------ */
/* Clean                                                               */
/* ------------------------------------------------------------------ */

const CLEAN_MARGIN = 72;
const CLEAN_MAP_W = 440;
const CLEAN_MAP_H = Math.round((CLEAN_MAP_W * 1360) / 1448);
const CLEAN_OBJECT = 210;
const CLEAN_RADAR_W = 680;
const CLEAN_RADAR_H = 500;
const RADAR_R = 190;

/**
 * How far out an axis reaches: the square root of its share, so a workout that is mostly pull
 * still draws a shape and not a line, and the order of the axes stays the same.
 */
function radarReach(share: number): number {
  return 0.1 + 0.9 * Math.sqrt(share);
}

/**
 * The radar in a CLEAN_RADAR_W x CLEAN_RADAR_H box at (x, y): a steel web, the lifter's shape in
 * Volt grown to `grow` (0 to 1), and the axis labels, the dominant one in Volt.
 */
function drawRadar(s: Scene, x: number, y: number, share: Record<Axis, number>, dominant: Axis | null, grow: number, labels: number) {
  const { ctx } = s;
  const cx = x + CLEAN_RADAR_W / 2;
  const cy = y + CLEAN_RADAR_H / 2;
  const at = (i: number, r: number) => {
    const a = ((i * 60 - 90) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
  };
  const ring = (r: number) => {
    ctx.beginPath();
    AXES.forEach((_, i) => {
      const [px, py] = at(i, r);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
  };
  ctx.save();
  ctx.strokeStyle = "rgba(244, 244, 245, 0.22)";
  ctx.lineWidth = 2;
  for (const f of [1 / 3, 2 / 3, 1]) {
    ring(RADAR_R * f);
    ctx.stroke();
  }
  AXES.forEach((_, i) => {
    const [px, py] = at(i, RADAR_R);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, py);
    ctx.stroke();
  });
  // The lifter's shape.
  if (grow > 0) {
    ctx.beginPath();
    AXES.forEach((a, i) => {
      const [px, py] = at(i, radarReach(share[a]) * RADAR_R * grow);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = withAlpha(VOLT, 0.22);
    ctx.fill();
    ctx.strokeStyle = VOLT;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.stroke();
    AXES.forEach((a, i) => {
      const [px, py] = at(i, radarReach(share[a]) * RADAR_R * grow);
      ctx.beginPath();
      ctx.arc(px, py, a === dominant ? 9 : 6, 0, Math.PI * 2);
      ctx.fillStyle = VOLT;
      ctx.fill();
    });
  }
  ctx.restore();
  // Labels just outside the web, aligned away from the centre.
  if (labels > 0) {
    ctx.save();
    ctx.globalAlpha = labels;
    AXES.forEach((a, i) => {
      const [px, py] = at(i, RADAR_R + 26);
      const dx = px - cx;
      const align: CanvasTextAlign = Math.abs(dx) < 4 ? "center" : dx > 0 ? "left" : "right";
      const baseline: CanvasTextBaseline = i === 0 ? "bottom" : i === 3 ? "top" : "middle";
      const on = a === dominant;
      text(s, tl(RADAR_LABEL[a]), px, py, { size: 26, weight: on ? 700 : 500, family: "grotesk", color: on ? VOLT : "rgba(244, 244, 245, 0.75)", align, baseline });
    });
    ctx.restore();
  }
}

const shapeCache = new Map<string, { path: Path2D; layer: ObjectLayer }[]>();
const TONE: Record<Exclude<ObjectTone, "main">, string> = {
  shade: "rgba(0, 0, 0, 0.3)",
  deep: "rgba(0, 0, 0, 0.6)",
  light: "rgba(255, 255, 255, 0.92)",
};

/** A thing to lift, `size` square, from its drawing in story-objects (a 48-unit grid). */
function drawLiftObject(ctx: Ctx, id: string, x: number, y: number, size: number, color: string) {
  let parts = shapeCache.get(id);
  if (!parts) {
    parts = (LIFT_SHAPES[id] ?? []).map((layer) => ({ path: new Path2D(layer.d), layer }));
    shapeCache.set(id, parts);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 48, size / 48);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const { path, layer } of parts) {
    const paint = layer.tone === "main" ? color : TONE[layer.tone];
    if (layer.stroke) {
      ctx.strokeStyle = paint;
      ctx.lineWidth = layer.stroke;
      ctx.stroke(path);
    } else {
      ctx.fillStyle = paint;
      ctx.fill(path);
    }
  }
  ctx.restore();
}

/**
 * Where Clean's text block of height `h` goes: its anchor x, its top, and how its lines align.
 * The rows stay inside the safe area, so top sits under Instagram's top bar (and under the
 * founder badge, which ends above SAFE_TOP) and bottom above the reply box.
 */
export function cleanBlockOrigin(position: TextPosition, h: number): { x: number; top: number; align: CanvasTextAlign } {
  const row = position.startsWith("top") ? "top" : position.startsWith("bottom") ? "bottom" : "middle";
  const col = position.endsWith("left") ? "left" : position.endsWith("right") ? "right" : "center";
  const x = col === "left" ? CLEAN_MARGIN : col === "right" ? W - CLEAN_MARGIN : W / 2;
  const top = row === "top" ? SAFE_TOP : row === "bottom" ? SAFE_BOTTOM - h : Math.round((H - h) / 2);
  return { x, top, align: col };
}

/**
 * The photo itself, and a few quiet lines wherever the lifter puts them: the date, the workout's
 * name, and volume, time and sets on one line. The photo gets no flat tint: a soft shade sits
 * only on the side of the text, as strong as the Overlay slider says.
 */
function clean(s: Scene) {
  const { ctx, data, unit, opts } = s;
  const position = opts.textPosition ?? "bottom-left";
  ctx.fillStyle = OBSIDIAN;
  ctx.fillRect(0, 0, W, H);
  if (opts.photo) {
    ctx.drawImage(opts.photo.layer(opts.grayscale), 0, 0, W, H);
    dimPhoto(s);
  }

  const inner = W - 2 * CLEAN_MARGIN;
  const t = currentT();
  const extra = opts.cleanExtra ?? "none";
  const compare = extra === "compare" ? liftComparison(data.volumeKg) : null;
  // The lifter's sizes, shrunk together if the block would not fit between the safe lines.
  let kText = clampSize(opts.textScale);
  let kExtra = extra === "none" ? 1 : clampSize(opts.extraScale);
  const handle = data.handle?.trim();
  const showMark = !opts.hideWatermark;
  // Above the text, in its own units: the muscle map, or the thing lifted with its two lines.
  const radar = extra === "radar" ? radarAxes(data) : null;
  const extraH = extra === "muscles" ? CLEAN_MAP_H + 36 : radar ? CLEAN_RADAR_H + 18 + 44 + 36 : compare ? CLEAN_OBJECT + 18 + 52 + 12 + 32 + 40 : 0;
  // The workout's name and date small; volume, time and sets are the story.
  const textH = () => 34 + 32 + 56 + 128 + 56 + 72 + (handle ? 16 + 30 : 0) + (showMark ? 34 + 40 : 0);
  const room = SAFE_BOTTOM - SAFE_TOP;
  const tall = extraH * kExtra + textH() * kText;
  if (tall > room) {
    kText *= room / tall;
    kExtra *= room / tall;
  }
  const h = extraH * kExtra + textH() * kText;
  const { x, top, align } = cleanBlockOrigin(position, h);
  // Inside the block, x = 0 is the anchor: lines align to it, pictures sit beside it.
  const leftOf = (w: number) => (align === "left" ? 0 : align === "right" ? -w : -w / 2);

  // The shade behind the text (with a photo) or a faint Volt glow (without one).
  const cx = align === "left" ? x + inner * 0.35 : align === "right" ? x - inner * 0.35 : x;
  const cy = top + h / 2;
  if (opts.photo) {
    const a = opts.overlay;
    let g: CanvasGradient;
    if (top <= SAFE_TOP) {
      g = ctx.createLinearGradient(0, 0, 0, top + h + 260);
      g.addColorStop(0, `rgba(0, 0, 0, ${a})`);
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else if (top + h >= SAFE_BOTTOM) {
      g = ctx.createLinearGradient(0, top - 260, 0, H);
      g.addColorStop(0, "rgba(0, 0, 0, 0)");
      g.addColorStop(1, `rgba(0, 0, 0, ${a})`);
    } else {
      g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 640);
      g.addColorStop(0, `rgba(0, 0, 0, ${a * 0.85})`);
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 720);
    g.addColorStop(0, withAlpha(VOLT, 0.1));
    g.addColorStop(1, withAlpha(VOLT, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // In the video things arrive one after another; every beat has landed by STILL_TIME, so the
  // picture is the last frame before the closing card.
  const time = s.time;
  /** Fades a line in while it rises 18 units into place. */
  const enter = (start: number, draw: () => void) => {
    const q = beat(time, start, 0.45, easeOut);
    if (q <= 0) return;
    ctx.save();
    ctx.globalAlpha = q;
    ctx.translate(0, (1 - q) * 18);
    draw();
    ctx.restore();
  };
  ctx.save();
  ctx.translate(x, top);

  if (extraH > 0) {
    ctx.save();
    ctx.scale(kExtra, kExtra);
    const width = inner / kExtra;
    if (extra === "muscles") {
      // The figure fades in grey, then each worked muscle lights up, the most worked first.
      const { heat } = regionHeat(data);
      const order = Object.entries(heat).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
      const lit: typeof heat = {};
      order.forEach(([r, v], i) => {
        const q = stagger(time, i, 0.45, 0.09, 0.5);
        if (q > 0.02) lit[r as Region] = (v ?? 0) * q;
      });
      ctx.globalAlpha = beat(time, 0, 0.4);
      drawBody(ctx, leftOf(CLEAN_MAP_W), 0, CLEAN_MAP_W, lit);
    } else if (radar) {
      // The web fades in, the shape grows out of the centre, then the labels and the verdict.
      ctx.save();
      ctx.globalAlpha = beat(time, 0, 0.4);
      drawRadar(s, leftOf(CLEAN_RADAR_W), 0, radar.share, radar.dominant, beat(time, 0.4, 1, backOut), beat(time, 1.1, 0.4));
      ctx.restore();
      const verdict = radar.dominant ? t("Most worked: {axis}", { axis: t(RADAR_LABEL[radar.dominant]) }) : t("No muscle sets logged");
      enter(1.5, () =>
        text(s, verdict, 0, CLEAN_RADAR_H + 18 + 44, { size: 44, weight: 800, color: radar.dominant ? VOLT : "rgba(244, 244, 245, 0.75)", align, maxWidth: width, tracking: -0.5 }),
      );
    } else if (compare) {
      // The thing lands with a little bounce, then floats gently until the still.
      const pop = beat(time, 0.05, 0.6, backOut);
      const float = time > 2.4 && time < 5.8 ? Math.sin(((time - 2.4) / 3.4) * Math.PI * 2) * Math.sin(((time - 2.4) / 3.4) * Math.PI) * 6 : 0;
      const cxObj = leftOf(CLEAN_OBJECT) + CLEAN_OBJECT / 2;
      ctx.save();
      ctx.globalAlpha = clamp01(pop * 1.5);
      ctx.translate(cxObj, CLEAN_OBJECT / 2 + float);
      ctx.scale(0.55 + 0.45 * pop, 0.55 + 0.45 * pop);
      ctx.translate(-cxObj, -CLEAN_OBJECT / 2);
      drawLiftObject(ctx, compare.object.id, leftOf(CLEAN_OBJECT), 0, CLEAN_OBJECT, VOLT);
      ctx.restore();
      // The count runs up to the figure, then gives a small punch.
      let y = CLEAN_OBJECT + 18 + 52;
      const run = beat(time, 0.45, 1.1, easeOut);
      const shown = countUp(compare.count, run, compare.count < 10 ? 1 : 0);
      const n = shown.toLocaleString(t.locale, { maximumFractionDigits: 1, minimumFractionDigits: compare.count < 10 && run < 1 ? 1 : 0 });
      const punch = 1 + 0.08 * Math.sin(Math.PI * beat(time, 1.55, 0.35, linear));
      if (run > 0) {
        ctx.save();
        ctx.globalAlpha = clamp01(run * 3);
        ctx.translate(0, y);
        ctx.scale(punch, punch);
        // The plural follows the final figure, so the word does not flicker while counting.
        text(s, t.n(compare.count, compare.object.one, compare.object.other, { n }), 0, 0, { size: 56, weight: 800, color: VOLT, align, maxWidth: width, tracking: -1 });
        ctx.restore();
      }
      y += 12 + 32;
      enter(1.7, () => text(s, t(compare.object.quip), 0, y, { size: 32, weight: 600, family: "grotesk", color: "rgba(244, 244, 245, 0.9)", align, maxWidth: width }));
    }
    ctx.restore();
  }

  ctx.translate(0, extraH * kExtra);
  ctx.scale(kText, kText);
  const width = inner / kText;
  // The text follows the picture: name and date, then the figures, each counting into place.
  const from = extra === "none" ? 0.15 : extra === "muscles" ? 1.5 : extra === "radar" ? 2 : 2.05;
  const soft = "rgba(244, 244, 245, 0.62)";
  /** Where a group `w` wide starts so it sits on the block's alignment. */
  const startOf = (w: number) => (align === "left" ? 0 : align === "right" ? -w : -w / 2);
  const measure = (str: string, size: number, weight: number, family: Family = "sans") => {
    setFont(s, size, weight, family);
    return ctx.measureText(str).width;
  };
  let y = 34;
  enter(from, () => text(s, data.title, 0, 34, { size: 34, weight: 700, align, maxWidth: width }));
  y += 32;
  const dateY = y;
  enter(from + 0.06, () => text(s, dateLabel(data), 0, dateY, { size: 22, weight: 500, family: "mono", color: soft, align, tracking: 1 }));

  // Volume, the hero: its label, then the figure counting up with the unit beside it.
  y += 56;
  const volLabelY = y;
  enter(from + 0.14, () => text(s, TL("Total volume"), 0, volLabelY, { size: 22, weight: 600, family: "mono", color: VOLT, align, tracking: 3 }));
  y += 128;
  const volY = y;
  const run = beat(time, from + 0.2, 0.9, easeOut);
  const [volNow, volUnit] = bigVolume(countUp(data.volumeKg, run), unit, t.locale);
  const [volEnd] = bigVolume(data.volumeKg, unit, t.locale);
  // Sized on the final figure, so the number does not grow while it counts.
  let volSize = 136;
  while (volSize > 72 && measure(volEnd, volSize, 800) + 14 + measure(volUnit, volSize * 0.36, 700) > width) volSize -= 4;
  const unitSize = Math.round(volSize * 0.36);
  const volW = measure(volEnd, volSize, 800) + 14 + measure(volUnit, unitSize, 700);
  enter(from + 0.2, () => {
    const x0 = startOf(volW);
    const w = text(s, volNow, x0, volY, { size: volSize, weight: 800, tracking: -volSize * 0.03 });
    text(s, volUnit, x0 + Math.max(w, measure(volEnd, volSize, 800) - 2) + 14, volY, { size: unitSize, weight: 700, color: soft });
  });

  // Time and sets side by side, each with its label.
  y += 56;
  const rowLabelY = y;
  y += 72;
  const rowY = y;
  const cols = [
    { label: TL("Time"), value: formatDuration(data.durationSec) },
    { label: TL("Sets"), value: String(data.setsDone) },
  ].map((c) => ({ ...c, w: Math.max(measure(c.value, 68, 800), measure(c.label, 22, 600, "mono") + 3 * c.label.length) }));
  const gap = 72;
  const rowW = cols[0]!.w + gap + cols[1]!.w;
  enter(from + 0.4, () => {
    let cx0 = startOf(rowW);
    for (const c of cols) {
      text(s, c.label, cx0, rowLabelY, { size: 22, weight: 600, family: "mono", color: soft, tracking: 3 });
      text(s, c.value, cx0, rowY, { size: 68, weight: 800, tracking: -1.5 });
      cx0 += c.w + gap;
    }
  });
  if (handle) {
    y += 16 + 30;
    const at = y;
    enter(from + 0.5, () => text(s, `@${handle}`, 0, at, { size: 30, weight: 700, family: "mono", color: VOLT, align, maxWidth: width }));
  }
  if (showMark) {
    y += 34 + 20;
    const at = y;
    const size = 40;
    setFont(s, size * 0.82, 800, "sans");
    const w = size * 1.28 + ctx.measureText("ABOT").width;
    enter(from + 0.6, () => wordmark(s, leftOf(w), at, size, VOLT));
  }
  ctx.restore();
}

function wrapped(s: Scene) {
  const { ctx, data, time } = s;
  const stats = data.wrapped;
  if (!stats) return;
  const locale = currentT().locale;
  cinematic(s);
  if (s.opts.photo) {
    ctx.fillStyle = "rgba(0,0,0,.56)";
    ctx.fillRect(0, 0, W, H);
  }
  premiumHeader(s, 72);
  arrive(s, 0, () => {
    text(s, "WRAPPED", 72, 410, { family: "display", size: 176, tracking: 1 });
    text(s, String(new Date(data.startedAt).getFullYear()), 1008, 410, { family: "display", size: 108, align: "right", color: VOLT });
  });
  const total = String(countUp(data.workouts, beat(time, 0.2, 1.25)));
  text(s, total, 68, 763, { family: "display", size: fitSize(s, total, 925, 344, 130, 400, "display"), color: VOLT });
  const peak = Math.max(1, ...stats.months);
  if (data.workouts < 1000 && stats.months.filter(n => n === peak).length === 1) {
    const month = new Date(2020, stats.months.indexOf(peak), 1).toLocaleString(locale, { month: "long" });
    arrive(s, 0.65, () => {
      label(s, tl("Busiest month"), 1008, 652, { align: "right", tracking: 2 });
      text(s, month, 1008, 760, { align: "right", family: "display", size: fitSize(s, month, 415, 90, 42, 400, "display") });
    });
  }
  label(s, data.workouts === 1 ? tl("Workout") : tl("Workouts"), 76, 828, { size: 35, color: TEXT });
  const metrics = [
    [stats.days === 1 ? tl("Training day") : tl("Training days"), String(stats.days)],
    [tl("Sets"), String(data.setsDone)],
    [tl("Duration"), formatDuration(data.durationSec)],
    [tl("Total volume"), bigVolume(data.volumeKg, s.unit, locale).join(" ")],
  ];
  metrics.forEach(([name, value], i) => arrive(s, 1 + i * 0.22, () => {
    const x = 72 + (i % 2) * 480;
    const y = 925 + Math.floor(i / 2) * 150;
    label(s, name, x, y);
    text(s, value, x, y + 82, { family: "display", size: fitSize(s, value, 445, 72, 32, 400, "display") });
  }));
  arrive(s, 2, () => label(s, tl("Workouts by month"), 72, 1250));
  stats.months.forEach((n, i) => {
    const x = 72 + i * 79;
    const h = 155 * n / peak * beat(time, 2.1 + i * 0.09, 0.65);
    ctx.fillStyle = n ? VOLT : SOFT;
    ctx.fillRect(x, 1450 - h, 65, h || 2);
    const month = new Date(2020, i, 1).toLocaleString(locale, { month: "short" });
    text(s, month, x + 32, 1492, { align: "center", size: 25, color: SOFT });
  });
  const fav = stats.favorite;
  if (fav) arrive(s, 3.55, () => {
    label(s, tl("Most frequent exercise"), 72, 1590);
    text(s, fav.name, 72, 1668, { family: "grotesk", weight: 700, size: fitSize(s, fav.name, 768, 62, 35, 700, "grotesk"), maxWidth: 768 });
    text(s, `${fav.sessions}×`, 1008, 1668, { family: "display", size: 55, align: "right", color: VOLT });
  });
  if (data.handle) text(s, `@${data.handle}`, 72, 1750, { size: 34, color: SOFT });
}

function drawWrappedPlate(s: Scene, index: number) {
  const { ctx, time } = s;
  ctx.save();
  ctx.translate(index % 2 ? 300 : 780, 730);
  ctx.rotate((index % 2 ? -1 : 1) * (0.32 + 0.18 * beat(time, 0, 2.8)));
  const steel = ctx.createLinearGradient(-560, -560, 500, 500);
  steel.addColorStop(0, "#8a9095");
  steel.addColorStop(0.44, "#22262b");
  steel.addColorStop(0.8, "#4b5257");
  steel.addColorStop(1, "#16181c");
  const ring = (radius: number, width: number, color: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  ring(352, 548, "#1c1f22");
  ring(596, 66, steel);
  ring(558, 10, OBSIDIAN);
  ring(530, 5, VOLT);
  ring(276, 25, steel);
  ring(120, 88, steel);
  ring(78, 6, "#c4c8cb");
  for (const y of [-388, 388]) {
    ctx.save();
    ctx.translate(0, y);
    if (y > 0) ctx.rotate(Math.PI);
    text(s, String(new Date(s.data.startedAt).getFullYear()), 0, 0, {
      size: 142, family: "display", color: "#60666a", align: "center", baseline: "middle",
    });
    ctx.restore();
  }
  ctx.restore();
}

// The same frame functions drive live playback, scrubbing and offline video encoding.
const chapterColors = ["#ccff00", "#60c9ff", "#ff9252", "#ff83aa", "#bf9aff", "#40efcd", "#ffce65", "#ccff00",
  "#70eda1", "#ff675e", "#64afff", "#f5ad51", "#da9cff", "#ccff00"];

function kinetic(s: Scene, id: number, delay: number, draw: () => void) {
  const { ctx, time } = s;
  const p = beat(time, delay, 0.62);
  const d = 1 - p;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, 3 * p);
  ctx.translate(540, 1330);
  switch (id) {
    case 0: ctx.translate(-220*d, 0); break;
    case 1: ctx.rotate(-0.32*d); break;
    case 2: ctx.scale(1 + 0.42*d, 1 + 0.42*d); break;
    case 3: ctx.translate(260*d, 0); break;
    case 4: ctx.transform(1, 0, -0.7*d, 1, 0, 125*d); break;
    case 5: ctx.scale(1-0.8*d, 1); break;
    case 6: ctx.scale(1, 1-0.9*d); break;
    case 8: ctx.translate(0, -175*d); break;
    case 9: ctx.translate(0, 230*d); ctx.scale(1+0.2*d,1); break;
    case 10: ctx.beginPath(); ctx.rect(-540,-1200,W*p,2200); ctx.clip(); break;
    case 11: ctx.translate(-180*d,180*d); break;
    case 12: ctx.scale(0.6+0.4*p,0.6+0.4*p); ctx.rotate(0.18*d); break;
    case 13: ctx.translate(0, -330*d); ctx.scale(1,1+0.7*d); break;
  }
  ctx.translate(-540,-1330);
  draw();
  ctx.restore();
}

function chapterCut(ctx: Ctx, id: number, p: number) {
  if (p <= 0) return;
  ctx.save();
  ctx.fillStyle = VOLT;
  ctx.beginPath();
  switch (id) {
    case 0: ctx.transform(1,0,-0.28,1,0,0); ctx.rect(0,0,(W+H*0.28)*p,H); break;
    case 1: ctx.moveTo(540,677); ctx.arc(540,677,1500,-Math.PI/2,2*Math.PI*p-Math.PI/2); break;
    case 2:
      ctx.rect(0,0,W*p/2,H);
      ctx.rect(W*(1-p/2),0,W*p/2,H);
      break;
    case 9:
      ctx.rect(0,0,W,H*p/2);
      ctx.rect(0,H*(1-p/2),W,H*p/2);
      break;
    case 3: case 8:
      for (let i=0;i<6;i++) {
        const w = W*clamp01(p*1.5-i/10);
        ctx.rect(id === 3 ? W-w : 0, i*320, w,321);
      }
      break;
    case 4: for (let i=0;i<7;i++) ctx.rect(i*155,H,156,-H*clamp01(p*1.6-i/10)); break;
    case 5: ctx.arc(540,800,1300*p,0,2*Math.PI); break;
    case 6: ctx.translate(540,960); ctx.rotate(Math.PI/4); ctx.rect(-1100*p,-1100*p,2200*p,2200*p); break;
    case 7: ctx.rect(0,0,W,H*p); break;
    case 10: ctx.rect(W*(1-p),0,W*p,H); break;
    case 11: ctx.transform(1,-0.5,0,1,0,0); ctx.rect(0,2500*(1-p),W,2500*p); break;
    case 12: ctx.rect(0,960*(1-p),W,H*p); break;
  }
  ctx.fill();
  ctx.restore();
}

function bookend(s: Scene, opening: boolean) {
  const { ctx, data, time } = s;
  const year = String(new Date(data.startedAt).getFullYear());
  ctx.save();
  ctx.fillStyle = OBSIDIAN;
  ctx.fillRect(0,0,W,H);
  if (opening) {
    ctx.save();
    ctx.translate(540,780);
    ctx.rotate(time*0.43);
    ctx.scale(1.3-time*0.05,1.3-time*0.05);
    ctx.translate(-780,-730);
    drawWrappedPlate(s,0);
    ctx.restore();
    ctx.fillStyle = withAlpha(OBSIDIAN, 0.52);
    ctx.fillRect(0,0,W,H);
    wordmark(s,76,258,68,VOLT,"#ffffff");
    const p = beat(time,0,4.4,linear);
    ctx.fillStyle = VOLT;
    ctx.fillRect(76,1550,928*clamp01(time/COUNT_IN),12);
    text(s,"WRAPPED",70+140*(1-p),1060,{ family:"display",size:242,maxWidth:940 });
    year.split("").forEach((n,i) => arrive(s,1.46+i*0.73,() =>
      text(s,n,76+i*227,1490,{family:"display",size:410,color:VOLT}),180));
    if (time>5.86) arrive(s,5.86,() => label(s,currentT()("Year in review"),76,1660,{size:46}));
  } else {
    kinetic(s,13,0,() => text(s,"ABOT",540,1050,{family:"display",size:428,color:VOLT,align:"center"}));
    arrive(s,0.45,() => label(s,"WRAPPED  /  "+year,540,1190,{size:56,align:"center",tracking:7}));
  }
  ctx.restore();
}

export function renderWrappedSlides(ctx: Ctx, data: StoryData, opts: StoryOptions, fonts: StoryFonts, seconds: number, full = false) {
  if (!data.wrapped) return;
  const { starts, order, seconds: duration } = timeline(full);
  const position = slideAt(seconds, full);
  const index = order[position] ?? -1;
  const length = (starts[position+1] ?? duration) - (starts[position] ?? 0);
  const time = seconds - (starts[position] ?? 0);
  setStoryAccent(chapterColors[index] ?? opts.accent);
  const s: Scene = { ctx, data, opts, fonts, time, unit: data.unit, onPhoto: !!opts.photo };
  const t = currentT();
  if (index < 0) {
    if (full && seconds < COUNT_IN) {
      bookend(s, true);
      setStoryAccent(opts.accent);
      return;
    }
    const vocal = seconds - (full ? COUNT_IN : 0);
    // Vocal attacks measured from the trimmed score, in seconds.
    const cues = [0, 0.76, 1.53, 1.9, 2.26, 2.64];
    const cue = cues.filter(at => at <= vocal).length - 1;
    const punch = beat(vocal, cues[cue], 0.16);
    ctx.save();
    ctx.fillStyle = cue === 5 ? VOLT : OBSIDIAN;
    ctx.fillRect(0, 0, W, H);
    s.onPhoto = false;
    const color = cue === 5 ? ON_VOLT : VOLT;
    label(s, data.title, W / 2, 410, { align: "center", color, size: 46 });
    text(s, cue === 5 ? "GO" : String(cue + 1), W / 2, 952, {
      family: "display", size: (cue === 5 ? 540 : 770) * (1.1 - punch * 0.1), align: "center", baseline: "middle", color,
    });
    for (let n = 0; n < cues.length; n++) {
      ctx.fillStyle = withAlpha(color, n <= cue ? 1 : 0.2);
      ctx.fillRect(184 + n * 122, 1520, 102, 14);
    }
    ctx.restore();
    setStoryAccent(opts.accent);
    return;
  }
  const extra = insightCard(data, index);
  const { insights, favorites } = data.wrapped;
  const { weekdays, records } = data.wrapped;
  const maxDay = Math.max(...weekdays);
  const day = weekdays.indexOf(maxDay);
  const muscle = data.muscles[0];
  const prCount = records.reduce((n, record) => n + record.count, 0);
  const fav = data.wrapped.favorite;
  const paper = index === 1 || index === 4 || index === 6 || index === 11;
  const ink = paper ? "#10131d" : "#f7f7f2";
  const surface = VOLT;
  if (paper) VOLT = ink;
  const [caption, value, detail] = extra ? [extra.title, extra.main, extra.detail] : [
    [t("Workouts"), String(countUp(data.workouts, beat(time, 0.15, 1))), t.n(data.wrapped.days, "{n} training day", "{n} training days")],
    [t("Duration"), formatDuration(data.durationSec), t.n(data.workouts, "{n} workout", "{n} workouts")],
    [t("Total volume"), bigVolume(data.volumeKg, data.unit, t.locale).join(" "), full && data.volumeKg >= 1500 ? t("≈ {n} cars at 1,500 kg each", { n: Math.round(data.volumeKg / 1500) }) : t.n(data.setsDone, "{n} set", "{n} sets")],
    fav ? [t("Most frequent exercise"), fav.name, t.n(fav.sessions, "{n} workout", "{n} workouts")]
      : [t("Sets"), String(data.setsDone), t.n(data.workouts, "{n} workout", "{n} workouts")],
    [t("Top training day"), new Date(2023, 0, 1 + day).toLocaleString(t.locale, { weekday: "long" }), t.n(maxDay, "{n} workout", "{n} workouts") + (full ? " · " + t("Peak hour") + " " + pad(insights.hour) + ":00" : "")],
    [t("Top muscle group"), muscle ? t(MUSCLE_GROUP_LABELS[muscle.muscle]) : "—", muscle ? t.n(muscle.sets, "{n} set", "{n} sets") : t("No muscle data")],
    [t("Personal records"), String(prCount), prCount ? t("Record sessions") + " · " + records.length : t("No new records this year")],
  ][index] ?? [];
  ctx.save();
  ctx.fillStyle = OBSIDIAN;
  ctx.fillRect(0, 0, W, H);
  if (index === 13) bookend(s, false);
  else if (index === 7) {
    if (opts.photo) photoFirst(s);
    else wrapped({ ...s, time: time * 2.6 });
  } else {
    s.onPhoto = false;
    const x = 74;
    const travel = clamp01(time / length);
    const chart = index === 1 || index === 2 || index >= 4;
    if (chart) {
      ctx.fillStyle = paper ? surface : withAlpha(VOLT, index === 12 ? 0.49 : 0.24);
      ctx.fillRect(0, 0, W, H);
    } else if (opts.photo) {
      const scale = 1 + 0.07 * (index % 2 ? 1 - travel : travel);
      const layer = opts.photo.layer(true);
      const left = W * (1 - scale) / 2;
      const top = H * (1 - scale) / 2;
      ctx.drawImage(layer, left, top, W * scale, H * scale);
      if (!opts.grayscale) {
        ctx.globalAlpha = 0.22;
        ctx.drawImage(opts.photo.layer(false), left, top, W * scale, H * scale);
        ctx.globalAlpha = 1;
      }
    } else {
      drawWrappedPlate(s, index);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, withAlpha(OBSIDIAN, 0.88));
    shade.addColorStop(0.29, withAlpha(OBSIDIAN, 0.02));
    shade.addColorStop(0.45, withAlpha(OBSIDIAN, 0.15 * opts.overlay));
    shade.addColorStop(0.64, withAlpha(OBSIDIAN, 0.6 + opts.overlay * 0.35));
    shade.addColorStop(0.84, OBSIDIAN);
    ctx.fillStyle = shade;
    if (!paper) ctx.fillRect(0, 0, W, H);
    wordmark(s, x, 242, 52, VOLT, ink);
    label(s, data.title.replace(/^ABOT /, ""), W - x, 255, { size: 34, color: ink, align: "right" });

    const progress = beat(time, 0, 1.15);
    if (extra) {
      const points = extra.points;
      if (points?.length) {
        const low = Math.min(...points), high = Math.max(...points);
        const step = 912 / points.length;
        ctx.fillStyle = VOLT;
        if (index === 8 || !insights.improvement && index === 11) {
          points.forEach((v,i) => ctx.fillRect(84+i*step,850,step-9,-Math.max(6,410*v/Math.max(1,high)*beat(time,i*0.055,0.4))));
        } else {
          ctx.save();
          ctx.beginPath();
          ctx.rect(60,320,960*beat(time,0,1.45),600);
          ctx.clip();
          ctx.strokeStyle = VOLT;
          ctx.lineWidth = 10;
          ctx.beginPath();
          points.forEach((v,i) => ctx.lineTo(86+i*908/(points.length-1),810-360*(v-low)/Math.max(0.001,high-low)));
          ctx.stroke();
          ctx.restore();
        }
      } else if (index === 12) {
        ctx.save();
        ctx.translate(540,650);
        ctx.rotate(time*0.15);
        for (let i=0;i<24;i++) {
          ctx.rotate(Math.PI/12);
          ctx.fillStyle = VOLT;
          ctx.fillRect(-12,100,24,beat(time,i*0.035,0.5)*(i%3 ? 100 : 180));
        }
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(0,-70);
        ctx.globalAlpha = 0.35;
        drawWrappedPlate(s,index);
        ctx.restore();
      }
      kinetic(s,index,0.28,() => text(s,extra.sub,x,1010,{color:ink,size:fitSize(s,extra.sub,932,60,30,700,"grotesk"),weight:700,family:"grotesk",maxWidth:932}));
    } else if (index === 1) {
      // Sweep a stopwatch around the actual logged time.
      ctx.save();
      ctx.translate(540, 677);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = i < 60 * progress ? VOLT : withAlpha(ink,0.28);
        ctx.fillRect(-4, -310, 8, i % 5 ? 22 : 53);
        ctx.rotate(Math.PI / 30);
      }
      ctx.rotate(2 * Math.PI * progress);
      ctx.fillStyle = ink;
      ctx.fillRect(-6, -235, 12, 262);
      ctx.restore();
    } else if (index === 2) {
      const steel = ctx.createLinearGradient(0, 635, 0, 725);
      steel.addColorStop(0, "#50555b");
      steel.addColorStop(0.36, ink);
      steel.addColorStop(1, "#272a30");
      ctx.fillStyle = steel;
      ctx.fillRect(0, 635, W, 90);
      for (const side of [-1, 1]) {
        for (let n = 0; n < 4; n++) {
          const h = 568 - 80 * n;
          const gap = 522 * (1 - beat(time, n * 0.17, 0.4));
          const cx = W / 2 + side * (202 + n * 79 + gap);
          ctx.fillStyle = n === 0 ? VOLT : ["", "#888e91", "#565d62", "#363d42"][n];
          ctx.beginPath();
          ctx.roundRect(cx - 35, 680 - h / 2, 70, h, 12);
          ctx.fill();
        }
      }
    } else if (index === 3) {
      if (full && favorites.length) {
        ctx.fillStyle = withAlpha(OBSIDIAN,0.8);
        ctx.fillRect(52,363,976,55+116*favorites.length);
        favorites.forEach((item,i) => kinetic(s,index,0.13*i,() => {
          const y = 470+i*116;
          text(s,pad(i+1),80,y,{size:58,family:"display",color:VOLT});
          text(s,item.name,177,y,{size:47,maxWidth:670,weight:700});
          text(s,String(item.sessions),992,y,{size:58,family:"display",align:"right"});
        }));
      } else text(s, "#1", 75, 600, { size: 250, family: "display", color: VOLT });
    } else if (index === 4) {
      weekdays.forEach((n, i) => {
        const cx = 138 + 134 * i;
        const h = 395 * n / Math.max(1, maxDay) * beat(time, i * 0.08, 0.55);
        ctx.fillStyle = n === maxDay ? VOLT : withAlpha(ink,0.32);
        ctx.fillRect(cx - 46, 860, 92, -Math.max(5, h));
        text(s, String(n), cx, 830 - h, { size: 44, color: ink, weight: 700, align: "center" });
        text(s, new Date(2023, 0, i + 1).toLocaleString(t.locale, { weekday: "short" }), cx, 928, { size: 34, color: ink, align: "center" });
      });
    } else if (index === 5) {
      ctx.save();
      ctx.globalAlpha = progress;
      drawBody(ctx, 175, 332, 730, regionHeat(data).heat);
      ctx.restore();
    } else if (index === 6) {
      const gold = ink;
      ctx.save();
      ctx.translate(540, 678);
      ctx.scale(0.8 + progress * 0.2, 0.8 + progress * 0.2);
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = gold;
        ctx.fillRect(-4, -289, 8, i % 2 ? 34 : 60);
        ctx.rotate(Math.PI / 24);
      }
      text(s, "PR", 0, 0, { size: 244, family: "display", baseline: "middle", align: "center", color: gold });
      ctx.restore();
    }
    const name = index === 3 && fav ? value.match(/^(.+?)\s+\(([^()]+)\)$/) : null;
    const main = (name?.[1] ?? value).toLocaleUpperCase(t.locale);
    const secondary = name ? name[2] + "  /  " + detail : detail;
    const size = fitSize(s, main, 930, extra ? 235 : chart ? 288 : 344, 58, 400, "display");
    const bottom = 1470;
    arrive(s, 0.04, () => {
      const y = bottom - size - 48;
      ctx.save();
      ctx.translate(x + 10, y - 34);
      ctx.transform(1, 0, -0.28, 1, 0, 0);
      ctx.fillStyle = VOLT;
      ctx.fillRect(0, 0, 14, 36);
      ctx.fillRect(22, 0, 14, 36);
      ctx.restore();
      label(s, caption, x + 66, y, { size: 40, weight: 700, color: VOLT, tracking: 3, maxWidth: 865 });
    });
    kinetic(s, index, 0.12, () => {
      text(s, main, x, bottom, { size, family: "display", color: ink, maxWidth: 932 });
    });
    arrive(s, 0.42, () => {
      hline(ctx, x, W - x, 1540, withAlpha(ink, 0.35));
      text(s, secondary, x, 1630, { size: fitSize(s,secondary,790,54,31,500,"grotesk"), family: "grotesk", color: ink, weight: 500, maxWidth: 790 });
      text(s, pad(position + 1), W - x, 1630, { family: "display", size: 62, color: VOLT, align: "right" });
    });
  }
  drawFounderBadge(s);
  for (let i = 0; i < order.length; i++) {
    const width = (W - 144) / order.length;
    const x = 72 + i * width;
    ctx.fillStyle = withAlpha(ink, 0.28);
    ctx.fillRect(x, 100, width - 10, 8);
    ctx.fillStyle = VOLT;
    ctx.fillRect(x, 100, (width - 10) * clamp01(position + time / length - i), 8);
  }
  if (position < order.length - 1) chapterCut(ctx, index, beat(time, length - 0.32, 0.32, easeInOut));
  ctx.restore();
  setStoryAccent(opts.accent);
}

function photoFirst(s: Scene) {
  const { ctx, opts, data } = s;
  if (opts.photo) {
    ctx.drawImage(opts.photo.layer(opts.grayscale), 0, 0, W, H);
    // Keep the subject untouched. Only shade the lower third behind the caption.
    const shade = ctx.createLinearGradient(0, H * 0.67, 0, H);
    shade.addColorStop(0, "transparent");
    shade.addColorStop(0.32, withAlpha("#000000", opts.overlay));
    shade.addColorStop(1, withAlpha("#000000", Math.min(1, opts.overlay * 1.65)));
    ctx.fillStyle = shade;
    ctx.fillRect(0, H * 0.67, W, H * 0.33);
  } else {
    cinematic(s);
  }

  arrive(s, 0, () => {
    const width = wordmark(s, 72, 1495, 42, VOLT);
    text(s, "Wrapped " + new Date(data.startedAt).getFullYear(), width ? 96 + width : 72, 1495, {
      size: 38, family: "grotesk", weight: 500, baseline: "middle",
    });
    if (data.handle) text(s, "@" + data.handle, 1008, 1495, {
      size: 32, align: "right", baseline: "middle", maxWidth: 425,
    });
    hline(ctx, 72, 1008, 1543, "rgba(255,255,255,.5)");
  });
  const columns = [
    [data.workouts === 1 ? tl("Workout") : tl("Workouts"), String(data.workouts)],
    [tl("Duration"), formatDuration(data.durationSec)],
    [tl("Total volume"), bigVolume(data.volumeKg, s.unit, currentT().locale).join(" ")],
  ];
  const positions = [72, 323, 650];
  const widths = [230, 305, 358];
  const size = Math.min(...columns.map(([, value], i) => fitSize(s, value, widths[i], 66, 32, 600, "grotesk")));
  columns.forEach(([name, value], i) => arrive(s, 0.35 + i * 0.2, () => {
    text(s, value, positions[i], 1627, { size, family: "grotesk", weight: 600, maxWidth: widths[i] });
    label(s, name, positions[i], 1680, { size: 26, tracking: 2, color: TEXT });
  }));
}

function yearPoster(scene: Scene) {
  const s = { ...scene, onPhoto: false };
  const { ctx, data, time, opts } = s;
  const stats = data.wrapped;
  if (!stats) return;
  const folio = opts.preset === "folio";
  const orbit = opts.preset === "orbit";
  const [paper, ink, accent] = folio ? ["#f6f0e5", "#322923", "#a84323"]
    : orbit ? ["#071d21", "#edf9f2", "#7de9c4"] : ["#eee6fa", "#341d46", "#7134aa"];
  const secondary = withAlpha(ink, 0.74);
  const line = withAlpha(ink, 0.24);
  const face = orbit ? "grotesk" : "serif";
  const locale = currentT().locale;
  const year = String(new Date(data.startedAt).getFullYear());
  const total = String(countUp(data.workouts, beat(time, 0.15, 1.45)));
  const unit = data.workouts === 1 ? tl("Workout") : tl("Workouts");
  const peak = Math.max(1, ...stats.months);
  const title = (value: string, x: number, y: number, width: number, max: number, align: CanvasTextAlign = "left", color = ink) =>
    text(s, value, x, y, { family: face, size: fitSize(s, value, width, max, 32, 500, face), weight: 500, maxWidth: width, align, color });
  const note = (value: string, x: number, y: number, align: CanvasTextAlign = "left") =>
    label(s, value, x, y, { color: secondary, size: 26, tracking: 3, align });
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  if (opts.photo) {
    ctx.save();
    ctx.globalAlpha = 0.25 - opts.overlay * 0.18;
    ctx.drawImage(opts.photo.layer(opts.grayscale), 0, 0, W, H);
    ctx.restore();
  }
  wordmark(s, 80, 180, 42, accent, ink);
  if (folio) {
    hline(ctx, 80, 1000, 237, ink);
    arrive(s, 0, () => {
      title("Wrapped", 76, 407, 680, 146);
      title(year, 1000, 405, 245, 86, "right", accent);
    });
    title(total, 64, 756, 900, 350, "left", accent);
    note(unit, 84, 832);
    note(tl("Workouts by month"), 1000, 832, "right");
    const points = stats.months.map((n, i) => ({
      x: 100 + 80 * i,
      y: 1120 - 210 * n / peak * beat(time, 1 + i * 0.09, 0.8),
    }));
    ctx.beginPath();
    ctx.moveTo(100, points[0].y);
    points.slice(1).forEach(({ x, y }, i) => ctx.bezierCurveTo(x - 40, points[i].y, x - 40, y, x, y));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.lineTo(980, 1135);
    ctx.lineTo(100, 1135);
    const shade = ctx.createLinearGradient(0, 900, 0, 1135);
    shade.addColorStop(0, withAlpha(accent, 0.26));
    shade.addColorStop(1, withAlpha(accent, 0));
    ctx.fillStyle = shade;
    ctx.fill();
    points.forEach(({ x, y }, i) => {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      text(s, pad(i + 1), x, 1180, { size: 26, color: secondary, align: "center" });
      arrive(s, 2.4, () => text(s, String(stats.months[i]), x, y - 23, { size: 28, color: ink, align: "center" }));
    });
  } else {
    title("Wrapped " + year, 540, 330, 900, orbit ? 82 : 96, "center");
    const cx = 540, cy = 774;
    stats.months.forEach((n, i) => {
      const angle = i * Math.PI / 6;
      const p = beat(time, 0.25 + i * 0.12, 1);
      const length = n / peak * p;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      if (orbit) {
        for (let tick = -5; tick <= 5; tick++) {
          ctx.save();
          ctx.rotate(tick * Math.PI / 75);
          ctx.fillStyle = line;
          ctx.fillRect(-3, -347, 6, 139);
          ctx.fillStyle = accent;
          ctx.fillRect(-3, -208, 6, -139 * length);
          ctx.restore();
        }
      } else {
        const radius = 165 + 184 * length;
        ctx.beginPath();
        ctx.moveTo(0, -156);
        ctx.bezierCurveTo(-46, -175, -100, -radius, 0, -radius);
        ctx.bezierCurveTo(100, -radius, 46, -175, 0, -156);
        ctx.fillStyle = withAlpha(accent, 0.16 + 0.8 * length);
        ctx.fill();
      }
      ctx.restore();
      const month = new Date(2020, i, 1).toLocaleString(locale, { month: "short" });
      text(s, month, cx + 390 * Math.sin(angle), cy - 390 * Math.cos(angle), {
        size: 26, color: n === peak ? accent : secondary, align: "center", baseline: "middle", weight: 600,
      });
    });
    title(total, cx, cy + 20, orbit ? 345 : 264, orbit ? 164 : 135, "center");
    note(unit, cx, cy + 79, "center");
  }

  const metrics = [
    [stats.days === 1 ? tl("Training day") : tl("Training days"), String(stats.days)],
    [tl("Sets"), String(data.setsDone)],
    [tl("Duration"), formatDuration(data.durationSec)],
    [tl("Total volume"), bigVolume(data.volumeKg, s.unit, locale).join(" ")],
  ];
  metrics.forEach(([name, value], i) => arrive(s, 2.6 + i * 0.15, () => {
    const x = 80 + 476 * (i % 2);
    const y = 1240 + 153 * Math.floor(i / 2);
    hline(ctx, x, x + 444, y, line);
    note(name, x, y + 46);
    title(value, x, y + 121, 440, 66);
  }));
  const fav = stats.favorite;
  if (fav) arrive(s, 3.5, () => {
    hline(ctx, 80, 1000, 1546, line);
    note(tl("Most frequent exercise"), 80, 1596);
    title(fav.name, 80, 1675, 726, 58);
    title(fav.sessions + "×", 1000, 1675, 180, 58, "right", accent);
  });
  hline(ctx, 80, 1000, 1730, ink);
  if (data.handle) text(s, "@" + data.handle, 80, 1790, { color: ink, size: 32, maxWidth: 480 });
  note(dateLabel(data), 1000, 1790, "right");
}

const PAINTERS: Record<StoryPresetId, (s: Scene) => void> = {
  wrapped,
  "photo-first": photoFirst,
  folio: yearPoster,
  orbit: yearPoster,
  bloom: yearPoster,
  clean,
  headline,
  "top-set": topSet,
  sidebar,
  lineup,
  grid,
  "thermal-matrix": thermalMatrix,
  medal,
};

/**
 * Draws one preset in 1080x1920 units. Scale the context first to draw a thumbnail; the
 * layout does not change with size.
 */
/**
 * The founder stamp: a small plate in the top-right corner, above every layout's own top line
 * (inside Instagram's top bar margin, which only covers the progress bars and the name).
 */
function drawFounderBadge(s: Scene) {
  const code = s.opts.founderBadge;
  if (!code) return;
  const { ctx } = s;
  const label = "ABOT // FOUNDER EDITION";
  const num = code.replace(/^FOUNDER\s*\/\/\s*/, "");
  ctx.save();
  ctx.font = `700 22px ${s.fonts.mono}`;
  const w = Math.max(ctx.measureText(label).width, ctx.measureText(num).width) + 40;
  const h = 76;
  const x = W - 56 - w;
  const y = 130;
  ctx.fillStyle = "rgba(0, 0, 0, 0.82)";
  ctx.strokeStyle = VOLT;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  text(s, label, x + 20, y + 28, { size: 20, weight: 700, family: "mono", color: VOLT, baseline: "middle", tracking: 2, shadow: false });
  text(s, num, x + 20, y + 56, { size: 22, weight: 700, family: "mono", color: "#ffffff", baseline: "middle", tracking: 2, shadow: false });
}

export function renderStory(ctx: Ctx, data: StoryData, opts: StoryOptions, fonts: StoryFonts, time = STILL_TIME): void {
  setStoryAccent(opts.accent);
  const scene: Scene = { ctx, fonts, time, data, unit: data.unit, opts, onPhoto: opts.photo !== null };
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  PAINTERS[opts.preset](scene);
  drawHandle(scene);
  drawFounderBadge(scene);
  endCard(scene);
  ctx.restore();
}


/** The closing card on any canvas (the streak video uses it too). */
export function closingCard(ctx: Ctx, fonts: StoryFonts, time: number, handle: string | null, hideWatermark: boolean) {
  const data = { handle } as StoryData;
  endCard({ ctx, fonts, time, data, unit: "kg", opts: { preset: "clean", photo: null, overlay: 0, grayscale: false, hideWatermark }, onPhoto: false });
}

/** The closing seconds of a video: the ABOT mark and the @handle over the card. Skipped without the watermark. */
function endCard(s: Scene) {
  if (s.time < END_CARD_AT || s.opts.hideWatermark) return;
  const p = beat(s.time, END_CARD_AT, 0.45, easeOut);
  const { ctx } = s;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.fillStyle = "rgba(9, 9, 11, 0.92)";
  ctx.fillRect(0, 0, W, H);
  const size = 220 * (0.85 + 0.15 * p);
  mark(ctx, W / 2 - size / 2, H / 2 - size, size, VOLT);
  s.onPhoto = false;
  text(s, "ABOT", W / 2, H / 2 + 120, { size: 120, family: "display", align: "center", tracking: 6 });
  text(s, tl("Logged with ABOT"), W / 2, H / 2 + 200, { size: 40, weight: 500, family: "grotesk", color: MUTED, align: "center" });
  const handle = s.data.handle?.trim();
  if (handle) text(s, `@${handle}`, W / 2, H / 2 + 270, { size: 40, weight: 700, family: "grotesk", color: VOLT, align: "center" });
  ctx.restore();
}
