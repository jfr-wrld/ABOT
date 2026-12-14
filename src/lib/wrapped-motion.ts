import { currentT } from "@/i18n";
import { MARK_PATH } from "@/components/brand/mark-path";
import { MUSCLE_GROUP_LABELS } from "@/types/workout";
import type { StoryFonts, StoryOptions } from "./story-exporter";
import type { StoryData } from "./story-data";
import { formatDuration } from "./calc";
import { beat, clamp01, easeInOut } from "./story-motion";
import { insightCard } from "./wrapped-copy";
import { COUNT_IN, slideAt, timeline } from "./wrapped-audio";

type Ctx = CanvasRenderingContext2D;
type Fill = string | CanvasGradient;
type Draw = () => void;
type Poster = "orbit" | "bloom" | "wrapped";
type Artwork = {
  summary: (elapsed: number) => void;
  poster: (preset: Poster) => void;
  heatmap: Draw;
  badge: Draw;
  volume: (kg: number) => [string, string];
};

let logo: Path2D | undefined;
const W = 1080,
  H = 1920,
  X = 540,
  Y = 960,
  pi = Math.PI,
  tau = 2 * pi;
const black = "#0a0b0e",
  white = "#f6f5ec",
  lime = "#c6fc00",
  sky = "#57c9ff",
  red = "#ff6239",
  lilac = "#c29bff",
  mint = "#5bffce",
  gold = "#ffcb44";
function chapterCut(ctx: Ctx, id: number, p: number, color: string) {
  if (p <= 0) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  switch (id) {
    case 0:
      ctx.transform(1, 0, -0.28, 1, 0, 0);
      ctx.rect(0, 0, (W + H * 0.28) * p, H);
      break;
    case 1:
      ctx.moveTo(540, 810);
      ctx.arc(540, 810, 1500, -Math.PI / 2, 2 * Math.PI * p - Math.PI / 2);
      break;
    case 2:
      ctx.rect(0, 0, (W * p) / 2, H);
      ctx.rect(W * (1 - p / 2), 0, (W * p) / 2, H);
      break;
    case 9:
      ctx.rect(0, 0, W, (H * p) / 2);
      ctx.rect(0, H * (1 - p / 2), W, (H * p) / 2);
      break;
    case 3:
    case 8:
      for (let i = 0; i < 6; i++) {
        const w = W * clamp01(p * 1.5 - i / 10);
        ctx.rect(id === 3 ? W - w : 0, i * 320, w, 321);
      }
      break;
    case 4:
      for (let i = 0; i < 7; i++) ctx.rect(i * 155, H, 156, -H * clamp01(p * 1.6 - i / 10));
      break;
    case 5:
      ctx.arc(540, 800, 1300 * p, 0, 2 * Math.PI);
      break;
    case 6:
      ctx.translate(540, 960);
      ctx.rotate(Math.PI / 4);
      ctx.rect(-1100 * p, -1100 * p, 2200 * p, 2200 * p);
      break;
    case 7:
      ctx.rect(0, 0, W, H * p);
      break;
    case 10:
      ctx.rect(W * (1 - p), 0, W * p, H);
      break;
    case 11:
      ctx.transform(1, -0.5, 0, 1, 0, 0);
      ctx.rect(0, 2500 * (1 - p), W, 2500 * p);
      break;
    case 12:
      ctx.rect(0, 960 * (1 - p), W, H * p);
      break;
  }
  ctx.fill();
  ctx.restore();
}

// All motion is derived from the audio position, including after a seek or a skipped frame.
export function paintWrappedMotion(
  c: Ctx,
  data: StoryData,
  opts: StoryOptions,
  fonts: StoryFonts,
  seconds: number,
  full: boolean,
  art: Artwork,
) {
  const stats = data.wrapped;
  if (!stats) return;
  const { order, starts, seconds: duration } = timeline(full);
  const pos = slideAt(seconds, full);
  const id = order[pos] ?? -1;
  const elapsed = seconds - (starts[pos] ?? 0);
  const length = (starts[pos + 1] ?? duration) - (starts[pos] ?? 0);
  const t = currentT();
  const upper = (v: string) => v.toLocaleUpperCase(t.locale);
  const year = String(new Date(data.startedAt).getFullYear());
  const title = opts.hideWatermark ? "WRAPPED " + year : upper(data.title);
  const { insights, weekdays, favorites, days, records: prSessions } = stats;
  const extra = insightCard(data, id);
  function layer(x: number, y: number, a: number, z: number, fn: Draw) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(z, z);
    fn();
    c.restore();
  }
  function fade(op: number, fn: Draw) {
    c.save();
    c.globalAlpha *= clamp01(op);
    fn();
    c.restore();
  }
  function box(x: number, y: number, w: number, h: number, f: Fill, r = 0) {
    c.fillStyle = f;
    if (r) {
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    } else c.fillRect(x, y, w, h);
  }
  const bg = (f: Fill) => box(0, 0, W, H, f);
  function grad(x: number, y: number, x1: number, y1: number, ...colors: string[]) {
    const g = c.createLinearGradient(x, y, x1, y1);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function ring(x: number, y: number, r: number, w: number, f: Fill, a = 0, b = tau) {
    c.strokeStyle = f;
    c.lineWidth = w;
    c.beginPath();
    c.arc(x, y, r, a, b);
    c.stroke();
  }
  function disk(x: number, y: number, r: number, f: Fill) {
    c.fillStyle = f;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }

  function txt(
    str: string,
    x: number,
    y: number,
    size: number,
    f = white,
    mw = 920,
    font: keyof StoryFonts = "display",
    align: CanvasTextAlign = "center",
    ls = 0,
    outline = 0,
  ) {
    if (!str) return;
    c.save();
    c.font = (font === "display" ? "400 " : font === "mono" ? "700 " : "800 ") + size + "px " + fonts[font];
    c.letterSpacing = ls + "px";
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    const m = c.measureText(str),
      z = Math.min(1, mw / Math.max(1, m.width));
    const height = Math.min(1, z * 1.52);
    c.translate(x, y + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * height) / 2);
    c.scale(z, height);
    if (outline) {
      c.strokeStyle = f;
      c.lineWidth = outline;
      c.strokeText(str, 0, 0);
    } else {
      c.fillStyle = f;
      c.fillText(str, 0, 0);
    }
    c.restore();
  }
  function tag(s: string, y: number, color = white, sz = 46) {
    txt(upper(s), X, y, sz, color, 904, "mono", "center", 2);
  }
  function brand(y: number, sz: number, f: string, accent = f) {
    if (opts.hideWatermark) return;
    layer(X - sz * 1.52, y, 0, (sz * 1.04) / 100, () => {
      c.translate(-50, -50);
      c.fillStyle = accent;
      c.fill((logo ??= new Path2D(MARK_PATH)));
    });
    txt("ABOT", X + sz * 0.58, y, sz, f, sz * 2.9, "sans", "center", -sz * 0.06);
  }
  function ticks(x: number, y: number, r: number, n: number, depth: number, w: number, col: string, phase = 0, p = 1) {
    layer(x, y, phase, 1, () => {
      for (let i = 0; i < n * p; i++) {
        box(-w / 2, -r, w, depth * (i % 5 ? 0.57 : 1), col);
        c.rotate(tau / n);
      }
    });
  }
  function plate(x: number, y: number, R: number, ang: number, color: string) {
    layer(x, y, 0, R / 500, () => {
      const steel = grad(
        -340,
        -430,
        380,
        405,
        "#767f8a",
        "#f3f4f4",
        "#383c41",
        "#101115",
        "#7b8086",
        "#101116",
        "#c4c8cb",
      );
      disk(0, 0, 499, steel);
      disk(0, 0, 487, black);
      disk(0, 0, 472, grad(-400, -400, 385, 380, "#373a40", "#121417", "#24272d", "#08090b"));
      ring(0, 0, 456, 4, color);
      ring(0, 0, 434, 2, "#52565a");
      layer(0, 0, ang, 1, () => {
        for (let i = 0; i < 2; i++) {
          txt(opts.hideWatermark ? year : "ABOT", 0, -333, 116, white, 332, "sans", "center", -6);
          txt(year, 335, 0, 58, color, 142, "mono");
          for (const a of [-0.85, 0.85]) {
            c.lineCap = "round";
            ring(0, 0, 327, 87, "#50545a", a - 0.22, a + 0.22);
            ring(0, -5, 327, 87, "#040507", a - 0.22, a + 0.22);
          }
          c.rotate(pi);
        }
        ticks(0, 0, 204, 80, 18, 4, "#62666b");
      });
      disk(0, 0, 174, "#050506");
      disk(0, 0, 152, steel);
      ring(0, 0, 119, 5, black);
      disk(0, 0, 97, black);
      ring(0, 0, 94, 4, color);
    });
  }
  function pop(s: string, y: number, size: number, f: string, at = 0, dir = 1, width = 904) {
    const p = beat(elapsed, at, 0.39);
    c.save();
    c.beginPath();
    c.rect(0, y - size * 0.57, W, size * 1.14);
    c.clip();
    txt(s, X, y + dir * (1 - p) * size * 1.16, size, f, width);
    c.restore();
  }
  function stream(s: string, y: number, f: string, speed: number, sz = 43) {
    c.save();
    c.font = "800 " + sz + "px " + fonts.sans;
    const w = c.measureText(s).width + 82;
    for (let x = ((speed * elapsed) % w) - w; x < W + w; x += w) {
      txt(s, x, y, sz, f, w, "sans", "left", -1);
      disk(x - 44, y, 8, f);
    }
    c.restore();
  }
  function card(preset: Poster, x: number, y: number, w: number, rot: number) {
    layer(x, y, rot, w / 1080, () => {
      c.shadowColor = "#0008";
      c.shadowBlur = 54;
      c.shadowOffsetY = 45;
      box(-540, -960, 1080, 1920, black, 64);
      c.shadowColor = "transparent";
      c.beginPath();
      c.roundRect(-540, -960, 1080, 1920, 64);
      c.clip();
      c.translate(-540, -960);
      art.poster(preset);
    });
  }
  function barbell(y: number, p: number) {
    box(-10, y - 40, 1100, 80, grad(0, y - 40, 0, y + 40, "#171819", "#e3e6ea", "#87878b", "#141418", "#bcc1c7"));
    for (const side of [-1, 1])
      layer(X, y, 0, 1, () => {
        c.scale(side, 1);
        for (let i = 0; i < 4; i++) {
          const h = 668 - i * 93,
            x = 120 + 92 * i + 550 * (1 - beat(p, 0.13 * i, 0.32));
          box(x, -h / 2, 93, h, grad(x, 0, x + 93, 0, "#45444a", "#15171a", "#09090b", "#303135", "#07080b"), 27);
          box(x + 9, -h / 2 + 16, 4, h - 32, i === 0 ? white : red, 2);
          box(x + 13, -h / 2 + 6, 65, h - 12, grad(0, -h / 2, 0, h / 2, "#ffffff33", "#0000", "#0000", "#0007"), 20);
        }
      });
  }

  function photo() {
    const image = opts.photo;
    if (!image) return;
    const zoom = 1 + 0.04 * clamp01(elapsed / length);
    layer(X, Y, 0, zoom, () => c.drawImage(image.layer(opts.grayscale), -X, -Y, W, H));
    fade(0.16 + 0.54 * opts.overlay, () => bg(black));
    bg(grad(0, 0, 0, H, "#000a", "#0000", "#0001", "#0009", "#000e"));
  }

  function titleCard(opening: boolean) {
    const localTime = opening ? elapsed - 2.92 : elapsed;
    bg(opening ? lime : black);
    const p = beat(localTime, 0, 0.54);
    if (opening) {
      for (let i = -3; i <= 3; i++)
        txt(year, X + 130 * Math.sin(elapsed * 2 + i), Y + 420 * i, 501, "#0c110c42", 1240, "display", "center", 0, 3);
    } else {
      fade(1 - p, () => {
        for (let i = 0; i < 8; i++) ring(X, Y, i * 125 + p * 990, 13, lime);
      });
    }
    layer(X, Y, opening ? -0.065 + 0.031 * localTime : 0, 0.58 + 0.42 * p, () => {
      if (opening) box(-830, -553, 1660, 1106, black);
      layer(-X, 0, 0, 1, () => brand(-392, opening ? 109 : 142, white, lime));
      txt("WRAPPED", 0, -98, 252, white, 904);
      txt(year, 0, 232, 382, lime, 857);
      const line = !opening && data.handle ? "@" + data.handle : t("Your year in training");
      txt(line, 0, 465, 57, white, 874, "sans");
    });
  }

  function opening() {
    if (elapsed < 2.92) {
      bg(black);
      plate(796 - 256 * beat(elapsed, 0, 2.9), 1170, 845 - 240 * beat(elapsed, 0.14, 0.7), elapsed * 1.28, lime);
      fade(0.43, () => bg(black));
      brand(245, 78, white, lime);
      const words = [t("Every rep"), t("tells a story.")];
      layer(X, 878, -0.065, 1, () => {
        txt(upper(words[0]), -270 * (1 - beat(elapsed, 0, 0.4)), -230, 258, white, 880);
        if (elapsed > 0.67)
          layer(0, 98, 0, 1 + 0.16 * (1 - beat(elapsed, 0.67, 0.4)), () => {
            box(-850, -157, 1700, 314, lime);
            txt(upper(words[1]), 0, 0, 223, black, 874);
          });
      });
    } else if (elapsed < 5.85) {
      titleCard(true);
    } else {
      bg("#14141a");
      const a = elapsed - 5.85;
      const offset = beat(a, 0.41, 0.91) + beat(a, 1.36, 0.97);
      const presets: Poster[] = ["orbit", "bloom", "wrapped"];
      tag(title, 253, lime, 51);
      for (const i of [0, 1, 2].sort((i, j) => Math.abs(j - offset) - Math.abs(i - offset))) {
        const d = i - offset;
        card(
          presets[i],
          X + d * 557,
          981 + Math.abs(d) * 119 + (1 - beat(a, 0, 0.54)) * 1460,
          672 - 130 * Math.abs(d),
          d * 0.174 + 0.018 * Math.sin(3 * elapsed),
        );
      }
      stream(upper(t("Your year in training")), 1734, lime, 140);
    }
  }

  function countdown() {
    const vocal = seconds - (full ? COUNT_IN : 0);
    const cues = [0, 0.76, 1.53, 1.9, 2.26, 2.64];
    const n = Math.max(0, cues.filter((at) => at <= vocal).length - 1);
    const p = beat(vocal, cues[n], 0.32);
    const color = [lime, sky, lilac, red, gold, lime][n];
    bg(n === 5 ? lime : black);
    if (n === 5) {
      layer(X, Y, -0.09, 0.92 + 0.12 * p, () => txt("GO!", 0, 0, 634, black, 859));
      return;
    }
    for (let i = 0; i <= n; i++) ring(X, Y, 555 + i * 78 + 82 * p, 9, color);
    plate(X, Y, 448 + 65 * (1 - p), n * pi * 0.5 + 0.54 * p, color);
    disk(X, Y, 128, black);
    txt(String(n + 1), X, Y, 203, color);
  }

  function workouts() {
    const p = beat(elapsed, 0, 1.14);
    bg(lime);
    const label = t.n(days, "{n} training day", "{n} training days");
    if (opts.photo) {
      photo();
      tag(title, 270);
      txt(String(Math.round(data.workouts * p)), X, 1070, 566, lime, 874);
      pop(workoutLabel, 1430, 154, white, 0.27);
      tag(label, 1620);
      return;
    }
    stream(title, 255, black, -167);
    const dots = Math.min(data.workouts, 240);
    const columns = Math.max(1, Math.ceil(dots / 4));
    const stride = Math.min(43, 912 / columns);
    for (let i = 0; i < dots; i++) {
      const row = Math.floor(i / columns);
      box(
        X + ((i % columns) - columns / 2) * stride,
        388 + row * 31,
        stride * 0.72,
        23,
        i < dots * p ? black : "#0002",
      );
    }
    txt(String(Math.round(data.workouts * p)), X, 916, 742, black, 892);
    pop(workoutLabel, 1402, 192, black, 0.37);
    tag(label, 1624, black);
  }

  function clock(main: string, caption: string, detail: string) {
    bg(sky);
    brand(245, 64, black);
    const p = beat(elapsed, 0, 1.58);
    ticks(X, 810, 442, 60, 72, 10, "#0c0c1633");
    ticks(X, 810, 442, 60, 72, 10, black, 0, p);
    layer(X, 810, tau * p * 0.94, 1, () => box(-11, -350, 22, 415, black, 10));
    layer(X, 810, p * 2.26, 1, () => box(-17, -239, 34, 274, black, 16));
    disk(X, 810, 36, black);
    disk(X, 810, 17, sky);
    layer(X, 810, 0, 0.57 + 0.43 * beat(elapsed, 0, 0.4), () => {
      box(-479, -146, 958, 292, black, 12);
      txt(upper(main), 0, 0, 223, white, 878);
    });
    pop(upper(caption), 1440, 162, black, 0.38, -1);
    tag(detail, 1624, black);
  }

  function volume() {
    bg(red);
    brand(245, 64, black);
    barbell(755, elapsed);
    const [n, unit] = art.volume(data.volumeKg * beat(elapsed, 0.1, 1.13));
    txt(n, X, 1267, 259, black, 904);
    pop(upper(t("Total volume") + " · " + unit), 1496, 113, black, 0.49);
    const detail =
      full && data.volumeKg >= 1500
        ? t("≈ {n} cars at 1,500 kg each", { n: Math.round(data.volumeKg / 1500) })
        : t.n(data.setsDone, "{n} set", "{n} sets");
    tag(detail, 1644, black, 41);
  }

  function favorite() {
    bg("#331324");
    const pink = "#ff99bf";
    if (opts.photo) photo();
    else {
      plate(777, 693, 562, elapsed * 0.48, pink);
      bg(grad(0, 0, 0, 1350, "#210916", "#210916cf", "#21091640", "#210916bb", "#210916"));
    }
    const top = favorites[0];
    tag(top ? t("Most frequent exercise") : t("Sets"), 269, pink);
    if (full && top) {
      box(56, 364, 968, 74 + favorites.length * 120, "#0a0b0ee6", 18);
      favorites.forEach((lift, i) => {
        const y = 460 + i * 120;
        const p = beat(elapsed, i * 0.14, 0.42);
        fade(p, () =>
          layer(161 * (1 - p), 0, 0, 1, () => {
            txt(String(i + 1).padStart(2, "0"), 127, y, 55, pink);
            txt(lift.name, 193, y, 47, white, 639, "sans", "left");
            txt(String(lift.sessions), 988, y, 57, pink, 133, "display", "right");
          }),
        );
      });
    } else if (top) {
      layer(281, 765, -0.12, beat(elapsed, 0, 0.4), () => txt("#1", 0, 0, 337, pink));
    }
    const name = top?.name.match(/^(.+?)\s+\(([^()]+)\)$/);
    if (name) tag(name[2], 1114, pink);
    pop(upper(name?.[1] ?? top?.name ?? String(data.setsDone)), 1353, 254, white, 0.33);
    tag(t.n(top?.sessions ?? data.workouts, "{n} workout", "{n} workouts"), 1623, pink);
  }

  function weekday() {
    bg(lilac);
    tag(t("Top training day"), 263, black);
    const max = Math.max(...weekdays);
    const date = (i: number, weekday: "short" | "long") =>
      new Date(2023, 0, 1 + i).toLocaleString(t.locale, { weekday });
    weekdays.forEach((n, i) => {
      const x = 144 + i * 132;
      const h = Math.max(5, ((516 * n) / Math.max(1, max)) * beat(elapsed, i * 0.087, 0.68));
      box(x - 49, 994 - h, 98, h, n === max ? black : "#0a0b0e4d");
      txt(String(n), x, 936 - h, 51, black, 116, "sans");
      txt(date(i, "short"), x, 1051, 38, black, 125, "mono");
    });
    pop(upper(date(weekdays.indexOf(max), "long")), 1356, 253, black, 0.34);
    tag(
      t.n(max, "{n} workout", "{n} workouts") +
        (full ? " · " + t("Peak hour") + " " + String(insights.hour).padStart(2, "0") + ":00" : ""),
      1616,
      black,
    );
  }

  function muscle() {
    bg("#071916");
    const top = data.muscles[0];
    tag(t("Top muscle group"), 262, mint, 48);
    layer(X, 824, 0, 0.79 + 0.21 * beat(elapsed, 0, 0.83), () => {
      c.translate(-X, -824);
      fade(beat(elapsed, 0, 0.67), art.heatmap);
    });
    pop(top ? upper(t(MUSCLE_GROUP_LABELS[top.muscle])) : "—", 1407, 228, mint, 0.4);
    tag(top ? t.n(top.sets, "{n} set", "{n} sets") : t("No muscle data"), 1622);
  }

  function records() {
    const count = prSessions.reduce((sum, item) => sum + item.count, 0);
    bg(gold);
    brand(245, 64, black);
    layer(X, 825, elapsed * 0.24, 1, () => {
      ticks(0, 0, 490, 72, 146, 12, black, 0, beat(elapsed, 0, 0.79));
      ring(0, 0, 334, 4, black);
    });
    layer(X, 825, 0, 1 + 0.65 * (1 - beat(elapsed, 0, 0.31)), () => txt(String(count), 0, 0, 457, black, 569));
    pop(upper(t("Personal records")), 1461, 119, black, 0.31);
    tag(count ? t("Record sessions") + " · " + prSessions.length : t("No new records this year"), 1626, black);
  }

  function personality(style: string, reason: string, detail: string) {
    bg(lilac);
    tag(t("Training personality"), 272, black);
    const choices = [
      "The Machine",
      "The Architect",
      "The Powerhouse",
      "The Explorer",
      "The Specialist",
      "The Comeback",
      "The Night Warrior",
      "The Early Beast",
      "The Volume King",
      "The Starter",
    ];
    const selected = choices.indexOf(style);
    const q = 4 * beat(elapsed, 0, 1.62);
    layer(X, 887, -0.071, 1, () => {
      box(-800, -146, 1600, 292, black);
      for (let i = -1; i <= 5; i++) {
        const dy = (i - q) * 269;
        if (Math.abs(dy) >= 465) continue;
        const name = i === 4 ? style : choices[(selected + i - 4 + choices.length) % choices.length];
        fade(1 - Math.abs(dy) / 465, () => {
          txt(upper(name), 0, dy, 155, Math.abs(dy) < 135 ? white : black, 884);
        });
      }
    });
    pop(upper(reason), 1467, 98, black, 0.93);
    tag(detail, 1624, black);
  }

  function insight() {
    if (!extra) return;
    const { main, title: heading, sub, detail, points } = extra;
    if (id === 12) return personality(main, sub, detail);
    if (id === 10 && !points) return clock(main, heading, sub);
    const monthView = id === 8 || (id === 11 && !insights.improvement);
    const color = id === 8 ? mint : id === 9 ? red : id === 10 ? sky : gold;
    bg(black);
    tag(heading, 270, color, 48);
    if (id === 9) {
      plate(X, 741, 398 + 110 * (1 - beat(elapsed, 0, 0.74)), elapsed * 0.62, color);
      disk(X, 741, 112, black);
      txt(insights.heaviest ? "×" + insights.heaviest.reps : upper(t("Reps")), X, 741, 85, color, 171);
    } else if (points) {
      const count = Math.min(points.length, monthView ? 12 : 22);
      const step = 900 / count;
      const sampled = Array.from(
        { length: count },
        (_, i) => points[Math.round((i * (points.length - 1)) / Math.max(1, count - 1))],
      );
      const low = Math.min(0, ...sampled);
      const high = Math.max(0, ...sampled);
      const peak = high - low;
      sampled.forEach((value, i) => {
        // Negative loads represent assistance and extend down from zero.
        const h = Math.max(5, 500 * (peak ? Math.abs(value) / peak : 0));
        const baseline = value < 0 ? 500 : 1000;
        const bar = value < 0 ? h : -h;
        const x = 90 + i * step;
        const p = beat(elapsed, (i * 0.91) / count, 0.54);
        box(x, baseline, step * 0.87, bar, "#28292b");
        box(x, baseline, step * 0.87, bar * p, color);
        if (monthView) {
          const month = new Date(2020, i, 1).toLocaleString(t.locale, { month: "short" });
          txt(month, x + step * 0.43, 1049, 27, white, step * 0.92, "mono");
          fade(p, () => txt(String(value), x + step * 0.43, 957 - h, 38, white, step * 0.85, "sans"));
        }
      });
      if (!monthView) fade(beat(elapsed, 0.38, 0.4), () => txt(detail, X, 1107, 61, color, 887, "sans"));
    }
    pop(upper(main), 1341, 302, color, 0.34, id === 11 ? -1 : 1);
    txt(sub, X, monthView || id === 9 ? 1541 : 1601, 59, white, 898, "sans");
    if (monthView || id === 9) tag(detail, 1653, color, 40);
  }

  const workoutLabel = upper(data.workouts === 1 ? t("Workout") : t("Workouts"));
  c.save();
  try {
    if (id < 0) {
      if (full && seconds < COUNT_IN) opening();
      else countdown();
      return;
    }
    const chapters = [
      workouts,
      () => clock(formatDuration(data.durationSec), t("Duration"), t.n(data.workouts, "{n} workout", "{n} workouts")),
      volume,
      favorite,
      weekday,
      muscle,
      records,
      () => art.summary(elapsed),
      insight,
      insight,
      insight,
      insight,
      insight,
      () => titleCard(false),
    ];
    chapters[id]();
    art.badge();
    const light = (id === 0 && !opts.photo) || [1, 2, 4, 6, 12].includes(id) || (id === 10 && !extra?.points);
    const ink = light ? black : white;
    const width = (W - 144) / order.length;
    for (let i = 0; i < order.length; i++) {
      const x = 72 + i * width;
      fade(0.26, () => box(x, 100, width - 10, 8, ink));
      box(x, 100, (width - 10) * clamp01(pos + elapsed / length - i), 8, ink);
    }
    if (pos < order.length - 1) {
      const surfaces = [
        opts.photo ? black : lime,
        sky,
        red,
        "#331324",
        lilac,
        "#071916",
        gold,
        black,
        black,
        black,
        black,
        black,
        lilac,
        black,
      ];
      const next = surfaces[order[pos + 1]];
      chapterCut(c, id, beat(elapsed, length - 0.28, 0.28, easeInOut), next === surfaces[id] ? lime : next);
    }
  } finally {
    c.restore();
  }
}
