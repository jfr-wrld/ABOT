import { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Img, Sequence, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { type StoryPresetId } from "@/lib/story-exporter";
import { STILL_TIME } from "@/lib/story-motion";
import { HookParticles, Logo, HOOK_MARK } from "./brand";
import { StoryCard, StreakCard } from "./cards";
import { MACROS, WEEKLY_VOLUME } from "./data";
import TIMELINE from "./timeline.json";
import { ProblemAct } from "./problems";
import { DataLookScreen, DataLookOverlays, END_MARK, EndCard2, ProgressOverlays, ProgressScreen, LastTimeMark, NEW_KEYS, ScoreBoard, glintAt } from "./scenes";
import { C, Dock, FPS, H, IN_OUT, K, NUM, OUT, Phone, SANS, SH, SW, Screen, Title, Touch, W, lerp, p, shot, sp, type Cam } from "./kit";

export const PROMO_SECONDS = TIMELINE.duration;

/* ------------------------------------------------------------------ */
/* Clock: film time to the original choreography's time                */
/* ------------------------------------------------------------------ */

const SEGS = TIMELINE.segments as [number, number, number, number][];
/** The segment playing at film time T, if T is in one of the reused stretches. */
function segAt(T: number) {
  return SEGS.find(([a, b]) => T >= a && T < b);
}
/** Film time to the old clock; outside the segments, the nearest edge. */
export function toOld(T: number): number {
  const s = segAt(T);
  if (s) return s[2] + ((T - s[0]) / (s[1] - s[0])) * (s[3] - s[2]);
  if (T < SEGS[0][0]) return SEGS[0][2];
  const last = SEGS[SEGS.length - 1];
  if (T >= last[1]) return last[3] + (T - last[1]);
  const prev = [...SEGS].reverse().find(([, b]) => b <= T)!;
  return prev[3];
}

/* ------------------------------------------------------------------ */
/* Camera                                                              */
/* ------------------------------------------------------------------ */

export type Key = [number, Partial<Cam>, ((n: number) => number)?];
const BASE: Cam = { x: 0, y: 1750, scale: 0.9, rx: 26, ry: -10, rz: 4 };

/** The phone's path through the film; each key eases from the one before it. */
const KEYS: Key[] = [
  [5.9, { x: 0, y: 1750, scale: 0.9, rx: 26, ry: -10, rz: 4 }],
  [7.1, { x: 0, y: 130, scale: 1, rx: 8, ry: -12, rz: 0 }],
  [9.6, { x: 0, y: 120, scale: 1, rx: 6, ry: -5, rz: 0 }, IN_OUT],
  [11.6, { x: 0, y: 120, scale: 1, rx: 4, ry: 7, rz: 0 }, IN_OUT],
  [12.9, { x: 0, y: 70, scale: 1.12, rx: 0, ry: 0, rz: 0 }, IN_OUT],
  // Macro on the next set's row (screen y 1636: 257 below the screen's centre).
  [13.9, { x: 30, y: -760, scale: 2.05, rx: 14, ry: -15, rz: -2 }, IN_OUT],
  [16.6, { x: 10, y: -720, scale: 2.0, rx: 10, ry: -9, rz: -1 }, IN_OUT],
  // Up to the top of the screen for the rest timer.
  [17.6, { x: 0, y: 180, scale: 1.32, rx: 7, ry: 9, rz: 0 }, IN_OUT],
  [24.3, { x: 0, y: 160, scale: 1.3, rx: 5, ry: -4, rz: 0 }, IN_OUT],
  // Whip pan right: the phone leaves left, the phase scene's phone arrives from the right.
  [24.65, { x: -950, y: 160, scale: 1.25, rx: 5, ry: -18, rz: 0 }, IN_OUT],
  [24.66, { x: 820, y: 140, scale: 0.92, rx: 6, ry: 22, rz: 0 }],
  [25.4, { x: -150, y: 30, scale: 0.98, rx: 6, ry: 16, rz: 0 }, OUT],
  [30.6, { x: -150, y: 30, scale: 0.98, rx: 4, ry: 12, rz: 0 }, IN_OUT],
  // Pull back for offline, then aside for the browser.
  [31.5, { x: 0, y: 140, scale: 0.84, rx: 4, ry: -6, rz: 0 }, IN_OUT],
  [33.5, { x: 0, y: 140, scale: 0.84, rx: 3, ry: -3, rz: 0 }, IN_OUT],
  [34.5, { x: -245, y: 120, scale: 0.75, rx: 3, ry: 9, rz: 0 }, OUT],
  [36.7, { x: -245, y: 120, scale: 0.75, rx: 3, ry: 7, rz: 0 }, IN_OUT],
  // Centre and closer for the summary, then back to make room for the story frame.
  [37.6, { x: 0, y: 90, scale: 1.06, rx: 4, ry: -4, rz: 0 }, OUT],
  [38.6, { x: 0, y: 90, scale: 1.06, rx: 3, ry: -2, rz: 0 }, IN_OUT],
  [39.4, { x: 0, y: 160, scale: 0.88, rx: 6, ry: 0, rz: 0 }, OUT],
  [45.0, { x: 0, y: 160, scale: 0.86, rx: 6, ry: 0, rz: 0 }, IN_OUT],
  [45.9, { x: 0, y: 1800, scale: 0.8, rx: 20, ry: 0, rz: 0 }, IN_OUT],
];

export function camAt(t: number, keys: Key[] = KEYS): Cam {
  if (t <= keys[0][0]) return { ...BASE, ...keys[0][1] } as Cam;
  for (let i = 1; i < keys.length; i++) {
    const [t1, c1, ease = OUT] = keys[i];
    const [t0, c0] = keys[i - 1];
    if (t <= t1) {
      const k = ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
      const a = { ...BASE, ...c0 };
      const b = { ...a, ...c1 };
      return {
        x: lerp(a.x, b.x, k),
        y: lerp(a.y, b.y, k),
        scale: lerp(a.scale, b.scale, k),
        rx: lerp(a.rx, b.rx, k),
        ry: lerp(a.ry, b.ry, k),
        rz: lerp(a.rz, b.rz, k),
      };
    }
  }
  return { ...BASE, ...keys[keys.length - 1][1] } as Cam;
}

/** A slow float so the phone is never dead still. */
export function drift(c: Cam, t: number): Cam {
  return { ...c, rx: c.rx + Math.sin(t * 0.9) * 1.1, ry: c.ry + Math.sin(t * 0.7 + 1) * 1.4, y: c.y + Math.sin(t * 1.1) * 6 };
}

/* ------------------------------------------------------------------ */
/* What the phone shows                                                */
/* ------------------------------------------------------------------ */

const sx = (v: number) => v * K;

/** One screen cross-fading into the next. */
export function Fade({ t, at, dur = 0.2, from, to, slide = 0 }: { t: number; at: number; dur?: number; from: React.ReactNode; to: React.ReactNode; slide?: number }) {
  const k = p(t, at, at + dur, OUT);
  return (
    <>
      {k < 1 && <div style={{ position: "absolute", inset: 0, background: C.bg }}>{from}</div>}
      {k > 0 && (
        <div style={{ position: "absolute", inset: 0, opacity: Math.min(1, k * 1.6), transform: `translateX(${(1 - k) * slide}%)`, background: C.bg }}>
          {to}
        </div>
      )}
    </>
  );
}

/** The kg cell of the next set, rolling up in +2.5 steps (77.5 to the 85 the capture shows). */
function KgRoll({ t }: { t: number }) {
  const taps = [14.15, 14.75, 15.35];
  const values = [77.5, 80, 82.5, 85];
  let idx = 0;
  let k = 1;
  taps.forEach((at, i) => {
    if (t >= at) {
      idx = i + 1;
      k = p(t, at, at + 0.32, OUT);
    }
  });
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  const bump = idx > 0 ? 1 + 0.12 * Math.sin(Math.PI * p(t, taps[idx - 1], taps[idx - 1] + 0.3, (n) => n)) : 1;
  const cell = { x: 541, y: 1494, w: 167, h: 119 };
  return (
    <div
      style={{
        position: "absolute",
        left: sx(cell.x),
        top: sx(cell.y),
        width: sx(cell.w),
        height: sx(cell.h),
        background: "#000",
        borderRadius: sx(22),
        overflow: "hidden",
        transform: `scale(${bump})`,
        boxShadow: idx > 0 && t < taps[idx - 1] + 0.5 ? `0 0 0 ${sx(4)}px rgba(204,255,0,${0.9 * (1 - p(t, taps[idx - 1], taps[idx - 1] + 0.5))})` : undefined,
      }}
    >
      {[values[Math.max(0, idx - 1)], values[idx]].map((v, i) => {
        const y = idx === 0 ? (i === 0 ? 100 : 0) : i === 0 ? -100 * k : 100 * (1 - k);
        if (idx === 0 && i === 0) return null;
        return (
          <div
            key={`${v}-${i}`}
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              fontFamily: NUM,
              fontWeight: 700,
              fontSize: sx(68),
              color: "#fff",
              transform: `translateY(${y}%)`,
            }}
          >
            {fmt(v)}
          </div>
        );
      })}
    </div>
  );
}

/** The rest timer: a pill drops in from the top and opens into a ring that counts down. */
function RestTimer({ t }: { t: number }) {
  if (t < 17.3 || t > 24.8) return null;
  const drop = sp(Math.round(t * FPS), 17.4, { damping: 15, stiffness: 160 });
  const morph = p(t, 18.7, 19.45, IN_OUT);
  const pillW = 330;
  const pillH = 92;
  const ring = 420;
  const w = lerp(pillW, ring, morph);
  const h = lerp(pillH, ring, morph);
  const cy = lerp(lerp(-80, 70, drop), 520, morph);
  const left = SW / 2 - w / 2;
  const elapsed = Math.max(0, t - 19.2) * 11;
  const remain = Math.max(0, 120 - elapsed);
  const frac = remain / 120;
  const mm = Math.floor(remain / 60);
  const ss = Math.floor(remain % 60);
  const label = `${mm}:${String(ss).padStart(2, "0")}`;
  const breathe = 1 + 0.018 * Math.sin(((t - 19.4) * 2 * Math.PI) / 1.7) * morph;
  const R = 176;
  const circ = 2 * Math.PI * R;
  const out = p(t, 24.2, 24.6, OUT);
  return (
    <>
      {/* The screen behind goes soft and dim while the ring is open. */}
      <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${0.55 * morph * (1 - out)})`, backdropFilter: morph > 0.02 ? `blur(${10 * morph * (1 - out)}px)` : undefined }} />
      <div
        style={{
          position: "absolute",
          left,
          top: cy - h / 2,
          width: w,
          height: h,
          borderRadius: lerp(pillH / 2, ring / 2, morph),
          background: "#000",
          boxShadow: `0 0 0 1.5px rgba(255,255,255,0.1), 0 20px 50px rgba(0,0,0,0.5)`,
          transform: `scale(${breathe})`,
          opacity: 1 - out,
        }}
      >
        {/* Pill content */}
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", gap: 14, padding: "0 30px", opacity: 1 - p(t, 18.7, 19.0, (n) => n), fontFamily: SANS }}>
          <svg width={40} height={40} viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="16" stroke="#3f3f46" strokeWidth="5" fill="none" />
            <circle cx="20" cy="20" r="16" stroke={C.volt} strokeWidth="5" fill="none" strokeDasharray={`${2 * Math.PI * 16}`} strokeDashoffset={0} transform="rotate(-90 20 20)" strokeLinecap="round" />
          </svg>
          <span style={{ color: C.muted, fontSize: 26, fontWeight: 600 }}>Rest</span>
          <span style={{ color: "#fff", fontSize: 38, fontWeight: 700, fontFamily: NUM, marginLeft: "auto" }}>2:00</span>
        </div>
        {/* Ring content */}
        {morph > 0.3 && (
          <div style={{ position: "absolute", inset: 0, opacity: p(t, 19.1, 19.5, OUT) }}>
            <svg width={w} height={h} viewBox={`0 0 ${ring} ${ring}`} style={{ position: "absolute", inset: 0 }}>
              <circle cx={ring / 2} cy={ring / 2} r={R} stroke="#27272a" strokeWidth="18" fill="none" />
              <circle
                cx={ring / 2}
                cy={ring / 2}
                r={R}
                stroke={C.volt}
                strokeWidth="18"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - frac)}
                transform={`rotate(-90 ${ring / 2} ${ring / 2})`}
              />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: SANS }}>
              <div style={{ color: C.muted, fontSize: 28, fontWeight: 600 }}>Rest</div>
              <div style={{ color: "#fff", fontSize: 118, fontWeight: 700, fontFamily: NUM, lineHeight: 1, marginTop: 6 }}>{label}</div>
              <div style={{ color: C.muted, fontSize: 24, fontWeight: 500, marginTop: 12 }}>Bench Press (Barbell)</div>
            </div>
          </div>
        )}
      </div>
      <UpNext t={t} out={out} />
    </>
  );
}

/** Under the ring, the coming sets: swiped through without leaving the timer. */
function UpNext({ t, out }: { t: number; out: number }) {
  const show = p(t, 19.6, 20.2, OUT) * (1 - out);
  if (show <= 0) return null;
  const swipe = p(t, 21.3, 21.85, OUT) + p(t, 22.6, 23.15, OUT);
  const cardW = 430;
  const gap = 24;
  const sets = [
    ["Set 2 of 4", "85 kg × 8"],
    ["Set 3 of 4", "85 kg × 8"],
    ["Set 4 of 4", "85 kg × 8"],
  ];
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 790, height: 160, opacity: show, transform: `translateY(${(1 - show) * 40}px)` }}>
      <div style={{ position: "absolute", left: SW / 2 - cardW / 2 - swipe * (cardW + gap), top: 0, display: "flex", gap }}>
        {sets.map(([a, b], i) => {
          const center = Math.abs(i - swipe);
          return (
            <div
              key={a}
              style={{
                width: cardW,
                height: 150,
                borderRadius: 26,
                background: "#121215",
                boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.09)",
                padding: "24px 30px",
                fontFamily: SANS,
                opacity: lerp(1, 0.45, Math.min(1, center)),
                transform: `scale(${lerp(1, 0.92, Math.min(1, center))})`,
                boxSizing: "border-box",
              }}
            >
              <div style={{ color: C.muted, fontSize: 24, fontWeight: 600 }}>Up next · {a}</div>
              <div style={{ color: "#fff", fontSize: 50, fontWeight: 700, fontFamily: NUM, marginTop: 6 }}>{b}</div>
            </div>
          );
        })}
      </div>
      {[21.3, 22.6].map((at) =>
        t > at - 0.3 && t < at + 0.9 ? (
          <div
            key={at}
            style={{
              position: "absolute",
              left: SW / 2 + 120 - 260 * p(t, at, at + 0.55, OUT) - 32,
              top: 75 - 32,
              width: 64,
              height: 64,
              borderRadius: 99,
              background: "rgba(255,255,255,0.5)",
              opacity: p(t, at - 0.3, at, OUT) * (1 - p(t, at + 0.55, at + 0.85, OUT)),
            }}
          />
        ) : null,
      )}
    </div>
  );
}

function ScreenContent({ t }: { t: number }) {
  // Library: home, Workout tab, Templates, scroll; Exercises, scroll; back to Workout.
  if (t < 13.4) {
    const tplScroll = lerp(0, 9600, p(t, 8.2, 10.0, IN_OUT));
    const exScroll = lerp(0, 7400, p(t, 10.3, 11.6, IN_OUT));
    const card = { x: 49, y: 216, w: 982, h: 481 };
    const grow = p(t, 12.2, 13.05, IN_OUT);
    return (
      <>
        <Fade t={t} at={7.45} slide={6} from={<Screen name="home" />} to={<Screen name="routines" />} />
        {t >= 7.95 && t < 10.15 && (
          <div style={{ position: "absolute", inset: 0, background: C.bg, opacity: p(t, 7.95, 8.15, (n) => n) * (1 - p(t, 9.95, 10.15, (n) => n)) }}>
            <Screen name="templates-full" scroll={tplScroll} />
            <Dock name="templates" />
          </div>
        )}
        {t >= 9.95 && t < 12.0 && (
          <div style={{ position: "absolute", inset: 0, background: C.bg, opacity: p(t, 10.0, 10.2, (n) => n) * (1 - p(t, 11.75, 11.95, (n) => n)) }}>
            <Screen name="exercises-full" scroll={exScroll} />
            <Dock name="exercises" />
          </div>
        )}
        {/* The routine card opens to fill the screen, and becomes the workout. */}
        {t >= 12.2 && (
          <div
            style={{
              position: "absolute",
              left: lerp(sx(card.x), 0, grow),
              top: lerp(sx(card.y), 0, grow),
              width: lerp(sx(card.w), SW, grow),
              height: lerp(sx(card.h), SH, grow),
              borderRadius: lerp(sx(48), 0, grow),
              overflow: "hidden",
              background: "#151a06",
              boxShadow: `0 ${30 * (1 - grow)}px 60px rgba(0,0,0,0.5)`,
            }}
          >
            <div style={{ position: "absolute", left: -sx(card.x), top: -sx(card.y), width: SW, opacity: 1 - p(t, 12.5, 12.9, (n) => n) }}>
              <Img src={shot("routines")} style={{ width: SW }} />
            </div>
            <div style={{ position: "absolute", inset: 0, opacity: p(t, 12.75, 13.15, (n) => n) }}>
              <Screen name="logger-0" />
            </div>
          </div>
        )}
        <Touch x={sx(332)} y={sx(2150)} t={t} at={7.35} until={7.5} />
        <Touch x={sx(553)} y={sx(1012)} t={t} at={7.85} until={8.0} />
        {/* The invisible scroll: a touch drags up the list. */}
        <Touch x={sx(700)} y={lerp(sx(1700), sx(900), p(t, 8.2, 8.9, IN_OUT))} t={t} at={8.2} until={8.9} ripple={false} />
        <Touch x={sx(742)} y={sx(2150)} t={t} at={9.9} until={10.05} />
        <Touch x={sx(700)} y={lerp(sx(1700), sx(900), p(t, 10.3, 11.0, IN_OUT))} t={t} at={10.3} until={11.0} ripple={false} />
        <Touch x={sx(332)} y={sx(2150)} t={t} at={11.7} until={11.85} />
        <Touch x={sx(540)} y={sx(450)} t={t} at={12.1} until={12.25} />
      </>
    );
  }
  // The workout: +2.5 taps, set ticked, rest timer.
  if (t < 24.7) {
    return (
      <>
        <Fade t={t} at={16.35} dur={0.22} from={<Screen name="logger-0" />} to={<Screen name="logger-1" />} />
        {t < 16.45 && <KgRoll t={t} />}
        <Touch x={sx(428)} y={sx(1718)} t={t} at={14.15} until={14.3} />
        <Touch x={sx(428)} y={sx(1718)} t={t} at={14.75} until={14.9} />
        <Touch x={sx(428)} y={sx(1718)} t={t} at={15.35} until={15.5} />
        <Touch x={sx(936)} y={sx(1554)} t={t} at={16.25} until={16.4} />
        <RestTimer t={t} />
      </>
    );
  }
  // Phase.
  if (t < 30.9) return <Screen name="phase" />;
  // Offline: logging goes on with the airplane on.
  if (t < 37.2) {
    return (
      <>
        <Fade t={t} at={30.9} from={<Screen name="phase" />} to={<Screen name="logger-1" />} />
        {t > 32.2 && <Fade t={t} at={32.35} dur={0.2} from={<Screen name="logger-1" />} to={<Screen name="logger-2" />} />}
        {t > 32.9 && <Fade t={t} at={33.05} dur={0.2} from={<Screen name="logger-2" />} to={<Screen name="logger-3" />} />}
        <Touch x={sx(936)} y={sx(1890)} t={t} at={32.25} until={32.4} />
        <Touch x={sx(936)} y={sx(2064)} t={t} at={32.95} until={33.1} />
      </>
    );
  }
  // The summary and its share button.
  return (
    <>
      <Fade t={t} at={37.2} dur={0.35} from={<Screen name="logger-3" />} to={<Screen name="summary" />} />
      <Touch x={sx(540)} y={sx(1858)} t={t} at={38.35} until={38.5} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Around the phone                                                    */
/* ------------------------------------------------------------------ */

/** A floating glass pill beside the phone, popped in on a spring. */
export function Callout({ t, at, out, x, y, text, icon, side }: { t: number; at: number; out: number; x: number; y: number; text: string; icon: React.ReactNode; side: "l" | "r" }) {
  if (t < at || t > out + 0.5) return null;
  const s = sp(Math.round(t * FPS), at, { damping: 11, stiffness: 190 });
  const gone = p(t, out, out + 0.4, IN_OUT);
  const float = Math.sin((t - at) * 2.1) * 8;
  return (
    <div
      style={{
        position: "absolute",
        left: side === "l" ? x : undefined,
        right: side === "r" ? x : undefined,
        top: y + float,
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "22px 34px 22px 22px",
        borderRadius: 999,
        background: "rgba(28,28,33,0.55)",
        backdropFilter: "blur(22px) saturate(1.4)",
        boxShadow: "inset 0 1.5px 0 rgba(255,255,255,0.22), inset 0 0 0 1.5px rgba(255,255,255,0.12), 0 24px 60px rgba(0,0,0,0.45)",
        transform: `scale(${s * (1 - gone * 0.3)}) translateX(${(side === "l" ? -1 : 1) * (1 - s) * 60}px)`,
        transformOrigin: side === "l" ? "right center" : "left center",
        opacity: Math.min(1, s * 2) * (1 - gone),
        fontFamily: SANS,
        color: "#fff",
        fontSize: 44,
        fontWeight: 700,
        letterSpacing: "-0.02em",
      }}
    >
      <div style={{ width: 64, height: 64, borderRadius: 99, background: C.volt, display: "grid", placeItems: "center", color: "#000" }}>{icon}</div>
      {text}
    </div>
  );
}

export const IconList = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </svg>
);
export const IconDumbbell = () => (
  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
  </svg>
);
export const IconPen = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
  </svg>
);

/** Weekly volume as one line drawn upward, the newest week lit. */
function TonnageCard({ t }: { t: number }) {
  if (t < 14.6 || t > 17.4) return null;
  const show = sp(Math.round(t * FPS), 14.7, { damping: 17, stiffness: 150 });
  const draw = p(t, 15.0, 16.6, IN_OUT);
  const gone = p(t, 16.95, 17.35, IN_OUT);
  const w = 860;
  const h = 250;
  const min = 20000;
  const max = 28500;
  const pts = WEEKLY_VOLUME.map((v, i) => [(i / (WEEKLY_VOLUME.length - 1)) * w, h - ((v - min) / (max - min)) * h] as const);
  // A smooth path through the points (Catmull-Rom as cubic Béziers).
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  const len = 1400;
  const value = Math.round(lerp(WEEKLY_VOLUME[0], WEEKLY_VOLUME[WEEKLY_VOLUME.length - 1], draw));
  const last = pts[pts.length - 1];
  return (
    <div
      style={{
        position: "absolute",
        left: 50,
        top: 1290,
        width: 980,
        height: 470,
        borderRadius: 40,
        background: "rgba(18,18,21,0.92)",
        boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.09), 0 40px 90px rgba(0,0,0,0.6)",
        transform: `perspective(1600px) translateY(${(1 - show) * 140 + gone * 120}px) rotateX(${(1 - show) * 25 + 8}deg) scale(${0.92 + 0.08 * show})`,
        opacity: Math.min(1, show * 1.6) * (1 - gone),
        fontFamily: SANS,
        padding: "40px 60px",
        boxSizing: "border-box",
      }}
    >
      <div style={{ color: C.muted, fontSize: 30, fontWeight: 600 }}>Weekly volume, 15 weeks</div>
      <div style={{ color: "#fff", fontSize: 76, fontWeight: 700, fontFamily: NUM, marginTop: 4 }}>
        {value.toLocaleString("en-US")} <span style={{ fontSize: 36, color: C.muted }}>kg</span>
      </div>
      <svg width={w} height={h} style={{ position: "absolute", left: 60, top: 190, overflow: "visible" }}>
        <path d={d} fill="none" stroke={C.volt} strokeWidth={8} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
        {draw > 0.97 && (
          <>
            <circle cx={last[0]} cy={last[1]} r={30 + 8 * Math.sin(t * 6)} fill={C.volt} opacity={0.18} />
            <circle cx={last[0]} cy={last[1]} r={13} fill={C.volt} />
          </>
        )}
      </svg>
    </div>
  );
}

const PHASE_SHORT = ["Cut", "Bulk", "Recomp", "Peak"];

/** The four phases, a Volt indicator sliding between them, and each phase's macros. */
function MacroPanel({ t, steps }: { t: number; steps: number[] }) {
  if (t < 25.3 || t > 31.4) return null;
  const show = sp(Math.round(t * FPS), 25.5, { damping: 16, stiffness: 140 });
  const gone = p(t, 30.7, 31.2, IN_OUT);
  let pos = 0;
  steps.forEach((at, i) => {
    if (i > 0) pos += sp(Math.round(t * FPS), at, { damping: 15, stiffness: 160 });
  });
  const active = Math.min(3, Math.round(pos));
  const from = MACROS[Math.max(0, Math.floor(pos))];
  const to = MACROS[Math.min(3, Math.ceil(pos))];
  const k = pos - Math.floor(pos);
  const m = {
    kcal: lerp(from.kcal, to.kcal, k),
    protein: lerp(from.protein, to.protein, k),
    carbs: lerp(from.carbs, to.carbs, k),
    fat: lerp(from.fat, to.fat, k),
  };
  const lit = p(t, steps[0], steps[0] + 0.4, OUT);
  const chipW = 172;
  const bars: [string, number, number, string][] = [
    ["Protein", m.protein, (m.protein * 4) / m.kcal, C.volt],
    ["Carbs", m.carbs, (m.carbs * 4) / m.kcal, "#8db300"],
    ["Fat", m.fat, (m.fat * 9) / m.kcal, "#a1a1aa"],
  ];
  return (
    <div
      style={{
        position: "absolute",
        left: 330,
        top: 1080,
        width: 720,
        borderRadius: 40,
        background: "rgba(18,18,21,0.94)",
        boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.09), 0 50px 100px rgba(0,0,0,0.65)",
        padding: 36,
        boxSizing: "border-box",
        fontFamily: SANS,
        transform: `perspective(1800px) translateX(${(1 - show) * 260 + gone * 200}px) rotateY(${-10 * (1 - show) - 6}deg)`,
        opacity: Math.min(1, show * 1.5) * (1 - gone),
      }}
    >
      <div style={{ position: "relative", display: "flex", background: "#1c1c21", borderRadius: 999, padding: 6, width: (chipW - 12) * 4 + 12, boxSizing: "border-box" }}>
        <div
          style={{
            position: "absolute",
            top: 6,
            bottom: 6,
            left: 6 + pos * (chipW - 12),
            width: chipW - 12,
            borderRadius: 999,
            background: C.volt,
            opacity: lit,
            transform: `scaleX(${1 + 0.12 * Math.sin(Math.PI * (pos % 1))})`,
          }}
        />
        {PHASE_SHORT.map((l, i) => (
          <div
            key={l}
            style={{
              position: "relative",
              width: chipW - 12,
              height: 68,
              display: "grid",
              placeItems: "center",
              fontSize: 30,
              fontWeight: 700,
              color: i === active && lit > 0.5 ? "#000" : C.muted,
            }}
          >
            {l}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 30, color: C.muted, fontSize: 28, fontWeight: 600 }}>Training day target</div>
      <div style={{ color: "#fff", fontSize: 84, fontWeight: 700, fontFamily: NUM, lineHeight: 1.05 }}>
        {Math.round(m.kcal).toLocaleString("en-US")} <span style={{ fontSize: 36, color: C.muted }}>kcal</span>
      </div>
      {bars.map(([label, g, share, color]) => (
        <div key={label} style={{ marginTop: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, fontWeight: 600, color: "#fff" }}>
            <span>{label}</span>
            <span style={{ fontFamily: NUM }}>{Math.round(g)} g</span>
          </div>
          <div style={{ marginTop: 10, height: 18, borderRadius: 99, background: "#27272a", overflow: "hidden" }}>
            <div style={{ width: `${share * 100 * 1.6}%`, maxWidth: "100%", height: "100%", borderRadius: 99, background: color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A quick-settings tile: Airplane mode switching on. */
export function AirplaneTile({ t }: { t: number }) {
  if (t < 31.1 || t > 37.4) return null;
  const show = sp(Math.round(t * FPS), 31.2, { damping: 16, stiffness: 170 });
  const on = p(t, 31.85, 32.1, OUT);
  const gone = p(t, 36.9, 37.3, IN_OUT);
  return (
    <div
      style={{
        position: "absolute",
        right: 60,
        top: 96,
        display: "flex",
        alignItems: "center",
        gap: 22,
        padding: "20px 26px 20px 20px",
        borderRadius: 999,
        background: "#18181b",
        boxShadow: `inset 0 0 0 1.5px rgba(255,255,255,0.1), 0 0 ${50 * on}px rgba(204,255,0,${0.28 * on})`,
        fontFamily: SANS,
        transform: `translateY(${(1 - show) * -160}px)`,
        opacity: Math.min(1, show * 1.5) * (1 - gone),
      }}
    >
      <div style={{ width: 76, height: 76, borderRadius: 99, background: on > 0.5 ? C.volt : "#27272a", display: "grid", placeItems: "center", color: on > 0.5 ? "#000" : "#fff" }}>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor">
          <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
        </svg>
      </div>
      <div style={{ color: "#fff", fontSize: 34, fontWeight: 700 }}>
        Mode pesawat
        <div style={{ color: on > 0.5 ? C.volt : C.muted, fontSize: 26, fontWeight: 600 }}>{on > 0.5 ? "Aktif" : "Mati"}</div>
      </div>
      <div style={{ width: 92, height: 54, borderRadius: 99, background: on > 0.5 ? C.volt : "#3f3f46", position: "relative", marginLeft: 8 }}>
        <div style={{ position: "absolute", top: 6, left: 6 + on * 38, width: 42, height: 42, borderRadius: 99, background: on > 0.5 ? "#000" : "#fff" }} />
      </div>
    </div>
  );
}

/** A mobile browser on abotapp.web.id, sliding in beside the phone. */
export function Browser({ t }: { t: number }) {
  const inK = p(t, 33.7, 34.7, OUT);
  const outK = p(t, 36.7, 37.5, IN_OUT);
  if (inK <= 0 || outK >= 1) return null;
  const w = 470;
  const barH = 92;
  const contentH = (w * 2280) / 1080;
  return (
    <div
      style={{
        position: "absolute",
        left: W / 2 + 270 - w / 2,
        top: H / 2 + 120 - (contentH + barH) / 2,
        width: w,
        height: contentH + barH,
        borderRadius: 40,
        overflow: "hidden",
        background: "#18181b",
        boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.1), 0 50px 100px rgba(0,0,0,0.6)",
        transform: `perspective(2600px) translateX(${(1 - inK) * 900 + outK * 900}px) rotateY(${-9 + (1 - inK) * -20}deg)`,
      }}
    >
      <div style={{ height: barH, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#27272a", borderRadius: 99, padding: "12px 26px", fontFamily: SANS, fontSize: 26, fontWeight: 600, color: "#e4e4e7" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          abotapp.web.id
        </div>
      </div>
      <Img src={shot("home")} style={{ width: w, display: "block" }} />
    </div>
  );
}

/** Share: the story frame grows out of the button, layouts swipe by, then it flips to the streak. */
const SLIDES: { preset: StoryPresetId; photo: boolean; at: number; video?: boolean }[] = [
  { preset: "clean", photo: true, at: 39.2 },
  { preset: "headline", photo: true, at: 40.0 },
  { preset: "top-set", photo: false, at: 40.8 },
  { preset: "grid", photo: true, at: 41.7, video: true },
];

function StoryFrame({ t, T }: { t: number; T: number }) {
  if (t < 38.45 || t > 46.4) return null;
  const fw = 600;
  const fh = (fw * 1920) / 1080;
  const cx = W / 2;
  const cy = H / 2 + 70;
  const grow = p(t, 38.45, 39.2, IN_OUT);
  // From the button (screen 49..1031 x 1787..1928 at phone scale 1.06) to the frame.
  const bw = 982 * K * 1.06;
  const bh = 141 * K * 1.06;
  const by = H / 2 + 90 + (1858 - 1140) * K * 1.06;
  const w = lerp(bw, fw, grow);
  const h = lerp(bh, fh, grow);
  const y = lerp(by, cy, grow);
  const flip = p(t, 43.0, 43.75, IN_OUT);
  const shrink = p(t, 45.35, 46.2, IN_OUT);
  const end = { size: END_MARK.size, y: END_MARK.y };
  const fy = lerp(y, end.y, shrink);
  const boxW = lerp(w, end.size, shrink);
  const boxH = lerp(h, end.size, shrink);
  let slide = 0;
  SLIDES.forEach((s, i) => {
    if (i > 0) slide += p(t, s.at - 0.45, s.at, OUT);
  });
  const cur = Math.floor(slide + 1e-6);
  const frac = slide - cur;
  const videoTime = Math.max(0, T - 75.5) * 1.15;
  const card = (i: number) => {
    const s = SLIDES[i];
    return <StoryCard preset={s.preset} withPhoto={s.photo} time={s.video ? Math.min(STILL_TIME, videoTime) : STILL_TIME} />;
  };
  const back = flip > 0.5;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: cx - boxW / 2,
          top: fy - boxH / 2,
          width: boxW,
          height: boxH,
          transform: `perspective(2400px) rotateY(${flip * 180}deg)`,
          transformStyle: "preserve-3d",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: lerp(40, 34, grow),
            overflow: "hidden",
            background: C.bg,
            boxShadow: "0 0 0 2px rgba(255,255,255,0.12), 0 60px 120px rgba(0,0,0,0.7)",
            backfaceVisibility: "hidden",
            visibility: back ? "hidden" : "visible",
          }}
        >
          <div style={{ position: "absolute", inset: 0, background: C.volt, opacity: 1 - p(t, 38.8, 39.15, (n) => n) }} />
          <div style={{ position: "absolute", inset: 0, opacity: p(t, 38.8, 39.15, (n) => n) }}>
            <div style={{ position: "absolute", left: -frac * w, top: 0, width: w, height: h }}>{card(cur)}</div>
            {frac > 0 && cur + 1 < SLIDES.length && <div style={{ position: "absolute", left: (1 - frac) * w, top: 0, width: w, height: h }}>{card(cur + 1)}</div>}
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: lerp(34, end.size * 0.24, shrink),
            overflow: "hidden",
            transform: "rotateY(180deg)",
            backfaceVisibility: "hidden",
            visibility: back ? "visible" : "hidden",
            background: C.bg,
            boxShadow: `0 0 0 2px rgba(255,255,255,0.16), 0 0 ${80 * (1 - shrink)}px rgba(204,255,0,0.22), 0 60px 120px rgba(0,0,0,0.7)`,
          }}
        >
          <div style={{ position: "absolute", left: (boxW - w) / 2, top: (boxH - h) / 2, width: w, height: h, opacity: 1 - p(t, 45.4, 45.85, (n) => n) }}>
            <StreakCard time={Math.max(0, T - 76.75)} />
          </div>
        </div>
      </div>
      {/* Format switch: Image, then Video. */}
      <FormatSwitch t={t} />
      {/* A finger swiping the layouts. */}
      {SLIDES.slice(1).map((s) => (
        <Touch key={s.at} x={lerp(cx + 180, cx - 180, p(t, s.at - 0.45, s.at, OUT))} y={cy + 300} t={t} at={s.at - 0.45} until={s.at} ripple={false} />
      ))}
    </>
  );
}

function FormatSwitch({ t }: { t: number }) {
  const show = p(t, 39.0, 39.5, OUT) * (1 - p(t, 42.8, 43.2, IN_OUT));
  if (show <= 0) return null;
  const v = p(t, 41.25, 41.55, OUT);
  return (
    <div
      style={{
        position: "absolute",
        left: W / 2 - 190,
        top: 300,
        width: 380,
        height: 84,
        borderRadius: 99,
        background: "#1c1c21",
        padding: 7,
        boxSizing: "border-box",
        fontFamily: SANS,
        opacity: show,
        transform: `translateY(${(1 - show) * 30}px)`,
      }}
    >
      <div style={{ position: "absolute", top: 7, bottom: 7, left: 7 + v * 183, width: 176, borderRadius: 99, background: "#121215", boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.1)" }} />
      {["Image", "Video"].map((l, i) => (
        <div
          key={l}
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: i * 183 + 7,
            width: 176,
            display: "grid",
            placeItems: "center",
            fontSize: 30,
            fontWeight: 700,
            color: (i === 1 ? v : 1 - v) > 0.5 ? "#fff" : C.muted,
          }}
        >
          {l}
        </div>
      ))}
      <Touch x={183 + 90} y={42} t={t} at={41.2} until={41.35} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The film                                                            */
/* ------------------------------------------------------------------ */

export function Promo() {
  const frame = useCurrentFrame();
  const T = frame / FPS;
  const t = toOld(T);
  const inOld = !!segAt(T);
  const scene = T < 18.6 ? "problems" : inOld ? "old" : T < 51.54 ? "progress" : T < 72.69 ? "data" : "end";
  const newKeys = scene === "progress" ? NEW_KEYS.progress : scene === "data" ? NEW_KEYS.data : null;
  const cam = drift(newKeys ? camAt(T, newKeys) : camAt(t), T);

  // Hook ripples: dark to light, then back to dark, from the logo.
  const r1 = p(t, 4.6, 5.3, IN_OUT) * 2300;
  const r2 = p(t, 5.4, 6.05, IN_OUT) * 2300;
  // The mark flies from the hook into the phone's header logo.
  const fly = p(t, 5.95, 6.95, IN_OUT);
  const logoX = lerp(HOOK_MARK.x, 511, fly);
  const logoY = lerp(HOOK_MARK.y, 552, fly);
  const logoSize = lerp(HOOK_MARK.size, 44, p(t, 5.95, 6.55, OUT));
  const logoOn = t < 7.0;

  // The brand faces, in before the first frame.
  const [fontHandle] = useState(() => delayRender("Loading the promo fonts"));
  useEffect(() => {
    const faces = [
      new FontFace("ABOT Jakarta", `url(${staticFile("app-fonts/plus-jakarta-sans-latin.woff2")}) format("woff2")`, { weight: "200 800" }),
      new FontFace("ABOT Saira", `url(${staticFile("promo-fonts/saira-semi-condensed-700-latin.woff2")}) format("woff2")`, { weight: "700" }),
    ];
    Promise.all(faces.map((f) => f.load().then(() => document.fonts.add(f)))).finally(() => continueRender(fontHandle));
  }, [fontHandle]);

  // Whip pan blur (old clock 24.3 to 25.0, the rest scene into Progress).
  const whip = scene === "old" || scene === "progress" ? Math.sin(Math.PI * p(scene === "progress" ? 24.66 + (T - 46.6) : t, 24.3, 25.0, (n) => n)) : 0;
  const dof = scene === "old" && t > 38.8 && t < 46 ? p(t, 38.8, 39.4, OUT) * (1 - p(t, 45.0, 45.6, OUT)) * 9 : 0;
  // Phase chips land on the words: cut, bulk, recomp, peak.
  const macroSteps = [51.9, 52.45, 52.95, 53.85].map(toOld);

  const hook = (light: boolean) => (
    <AbsoluteFill style={{ background: light ? C.lightBg : C.bg }}>
      {!light && <HookParticles t={t} />}
      {t < 5.95 && <Logo t={t} light={light} />}
    </AbsoluteFill>
  );

  const phoneOn = scene !== "problems" && (scene !== "old" || t >= 5.85) && (scene !== "end" || t < 46.2);

  return (
    <AbsoluteFill style={{ background: C.bg, overflow: "hidden" }}>
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="whip" x="-20%" y="0" width="140%" height="100%">
          <feGaussianBlur stdDeviation={`${whip * 38} 0`} />
        </filter>
      </svg>
      {/* Studio light: a soft pool behind the phone, so the dark body separates from the page. */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 45% at 50% 58%, #1b1b20 0%, rgba(9,9,11,0) 70%)", opacity: scene === "problems" ? 0 : p(t, 5.8, 7.0) }} />

      {scene !== "problems" && <ScoreBoard T={T} />}
      {scene === "old" && t < 7.1 && (
        <>
          {hook(false)}
          {r1 > 0 && t < 6.2 && (
            <AbsoluteFill style={{ clipPath: `circle(${r1}px at ${HOOK_MARK.x}px ${HOOK_MARK.y}px)` }}>{hook(true)}</AbsoluteFill>
          )}
          {r2 > 0 && <AbsoluteFill style={{ clipPath: `circle(${r2}px at ${HOOK_MARK.x}px ${HOOK_MARK.y}px)` }}>{hook(false)}</AbsoluteFill>}
          {/* The edge of each ripple, a thin Volt ring. */}
          {[r1, r2].map((r, i) =>
            r > 0 && r < 2290 ? (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: HOOK_MARK.x - r,
                  top: HOOK_MARK.y - r,
                  width: r * 2,
                  height: r * 2,
                  borderRadius: "50%",
                  boxShadow: `0 0 0 4px rgba(204,255,0,${0.8 * (1 - r / 2300)})`,
                }}
              />
            ) : null,
          )}
        </>
      )}
      <ProblemAct T={T} />
      {/* The burst also runs over the recap's last frames. */}
      {scene === "problems" && T > 18.5 && <HookParticles t={t} />}

      <AbsoluteFill style={{ filter: whip > 0.01 ? "url(#whip)" : undefined }}>
        {phoneOn && (
          <Phone cam={cam} blur={dof} glint={glintAt(T)}>
            {scene === "progress" ? (
              <ProgressScreen T={T} />
            ) : scene === "data" ? (
              <DataLookScreen T={T} />
            ) : (
              <>
                <ScreenContent t={t} />
                <LastTimeMark T={T} />
              </>
            )}
          </Phone>
        )}
        {/* Scrims keep words readable over the phone. */}
        <AbsoluteFill
          style={{
            background: "linear-gradient(180deg, rgba(9,9,11,0.97) 0%, rgba(9,9,11,0.85) 14%, rgba(9,9,11,0.0) 34%, rgba(9,9,11,0) 64%, rgba(9,9,11,0.92) 82%, rgba(9,9,11,0.97) 100%)",
            opacity:
              scene === "old"
                ? p(t, 13.4, 13.9) * (1 - p(t, 17.0, 17.5)) + p(t, 17.6, 18.0) * (1 - p(t, 24.2, 24.5))
                : scene === "progress"
                  ? p(T, 48.6, 49.1) * (1 - p(T, 50.9, 51.4))
                  : 0,
          }}
        />
        {/* The hook's mark flying into the phone's header logo. */}
        {scene === "old" && t >= 5.95 && logoOn && (
          <div style={{ opacity: 1 - p(t, 6.75, 7.0, (n) => n) }}>
            <Logo t={t} light={false} x={logoX} y={logoY} size={logoSize} word={1 - p(t, 5.95, 6.3, OUT)} />
          </div>
        )}

        {scene === "old" && (
          <>
            {/* Library */}
            <Callout t={t} at={8.3} out={12.0} x={44} y={430} side="l" text="17 Preset Program" icon={<IconList />} />
            <Callout t={t} at={10.35} out={12.0} x={40} y={870} side="r" text="870+ Gerakan" icon={<IconDumbbell />} />
            <Callout t={t} at={11.75} out={12.6} x={60} y={1440} side="l" text="Custom Routine" icon={<IconPen />} />

            {/* Workout: last week's weight first, then the +2.5 steps and the volume. */}
            <Title lines={["Beban Minggu Lalu", { text: "Selalu Ada", accent: true }]} y={130} t={T} at={31.7} out={34.9} size={92} />
            <Title lines={["+2.5 kg Precision"]} y={150} t={t} at={14.0} out={15.0} size={96} />
            <Title lines={[{ text: "Auto Tonnage", accent: true }]} y={150} t={t} at={15.55} out={16.9} size={96} sub="Volume dihitung otomatis tiap set" />
            <TonnageCard t={t} />

            {/* Rest */}
            <Title lines={["Dynamic Rest Timer"]} y={1500} t={t} at={19.6} out={24.0} size={82} sub="Jaga tempo latihan" />

            {/* Phase */}
            <Title lines={["Smart Macro", { text: "Tracking", accent: true }]} y={130} t={t} at={25.5} out={30.5} size={100} />
            <MacroPanel t={t} steps={macroSteps} />

            {/* Offline */}
            <AirplaneTile t={t} />
            <Browser t={t} />
            <Title lines={["100% Offline-First"]} y={300} t={t} at={32.0} out={36.6} size={92} sub="Set tetap tercatat, tanpa loading" />
            <Title lines={[{ text: "Web & Android", accent: true }]} y={1690} t={t} at={34.6} out={36.6} size={76} />

            {/* Share */}
            <Title lines={["Share ke IG Story"]} y={130} t={t} at={38.7} out={40.3} size={84} />
            <Title lines={["Layout Foto & Video"]} y={130} t={t} at={40.6} out={42.7} size={84} />
            <Title lines={[{ text: "Share Streak", accent: true }]} y={130} t={t} at={43.1} out={45.2} size={84} />
          </>
        )}
        {scene === "progress" && <ProgressOverlays T={T} />}
        {scene === "data" && <DataLookOverlays T={T} />}
      </AbsoluteFill>
      {(scene === "old" || scene === "end") && <StoryFrame t={t} T={T} />}
      <EndCard2 T={T} />
      {/* Fade to black at the very end. */}
      <AbsoluteFill style={{ background: "#000", opacity: p(T, PROMO_SECONDS - 0.7, PROMO_SECONDS, (n) => n), pointerEvents: "none" }} />
      <Audio src={staticFile("promo/sfx.wav")} />
      <Sequence from={Math.round(TIMELINE.voStart * FPS)}>
        <Audio src={staticFile("promo/vo.mp3")} />
      </Sequence>
    </AbsoluteFill>
  );
}
