import type { CSSProperties, ReactNode } from "react";
import { Easing, Img, interpolate, spring, staticFile } from "remotion";

export const FPS = 60;
export const W = 1080;
export const H = 1920;

/** DESIGN.md tokens: obsidian and Volt, the light page, the record gold. */
export const C = {
  bg: "#09090b",
  surface: "#121215",
  surface2: "#1c1c21",
  text: "#f4f4f5",
  muted: "#a1a1aa",
  lightBg: "#f4f4f2",
  lightText: "#18181b",
  volt: "#ccff00",
  voltEdge: "#8db300",
};

export const SANS = '"ABOT Jakarta", system-ui, sans-serif';
export const NUM = '"ABOT Saira", "ABOT Jakarta", sans-serif';

/** Fast out, silky slow in: the move leaves at once and settles long. */
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);
/** For moves that start from rest and leave: gentle start, quick finish. */
export const IN_OUT = Easing.bezier(0.65, 0, 0.2, 1);

/** 0..1 between two times (seconds), eased. */
export function p(t: number, a: number, b: number, ease: (n: number) => number = OUT): number {
  return interpolate(t, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
}
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** A spring from time `at` (seconds), 0 to 1 with the given feel. */
export function sp(frame: number, at: number, cfg: { damping?: number; stiffness?: number; mass?: number } = {}): number {
  return spring({ frame: frame - at * FPS, fps: FPS, config: { damping: 16, stiffness: 170, mass: 1, ...cfg } });
}

/** Screens are captured at 1080 x 2280 (360 x 760 css at 3x). */
export const SCREEN = { w: 1080, h: 2280 };
export const SW = 620;
export const SH = (SW * SCREEN.h) / SCREEN.w;
export const K = SW / SCREEN.w;

export const shot = (name: string) => staticFile(`promo/${name}.png`);

/** A screen image filling the phone's display, optionally scrolled (a full-page capture). */
export function Screen({ name, scroll = 0, opacity = 1, style }: { name: string; scroll?: number; opacity?: number; style?: CSSProperties }) {
  return (
    <Img
      src={shot(name)}
      style={{ position: "absolute", left: 0, top: -scroll * K, width: SW, display: "block", opacity, ...style }}
    />
  );
}

/** The fixed bottom dock of a capture, laid over a scrolling full page. */
export function Dock({ name }: { name: string }) {
  const cut = 300;
  return (
    <div style={{ position: "absolute", left: 0, bottom: 0, width: SW, height: cut * K, overflow: "hidden" }}>
      <Img src={shot(name)} style={{ position: "absolute", left: 0, bottom: 0, width: SW }} />
    </div>
  );
}

export interface Cam {
  x: number;
  y: number;
  scale: number;
  rx: number;
  ry: number;
  rz: number;
}

/**
 * The phone: frameless, a thin graphite edge and a rim of light along the top left, floating in
 * perspective. Positioned by its screen's centre (x, y from the frame's centre).
 */
export function Phone({ cam, children, light = false, blur = 0, glint = -1 }: { cam: Cam; children: ReactNode; light?: boolean; blur?: number; glint?: number }) {
  const edge = 11;
  const r = 74;
  return (
    <div style={{ position: "absolute", inset: 0, perspective: 2600, perspectiveOrigin: "50% 45%" }}>
      <div
        style={{
          position: "absolute",
          left: W / 2 - SW / 2 - edge,
          top: H / 2 - SH / 2 - edge,
          width: SW + edge * 2,
          height: SH + edge * 2,
          transform: `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.scale}) rotateX(${cam.rx}deg) rotateY(${cam.ry}deg) rotateZ(${cam.rz}deg)`,
          transformStyle: "preserve-3d",
          filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
        }}
      >
        {/* Soft contact shadow under the floating body. */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: r + edge,
            transform: "translateZ(-40px) translateY(60px) scale(0.92)",
            background: "rgba(0,0,0,0.55)",
            filter: "blur(60px)",
            opacity: light ? 0.35 : 0.9,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: r + edge,
            background: light ? "linear-gradient(145deg,#f7f7f5,#cfcfcc 55%,#e9e9e6)" : "linear-gradient(145deg,#3a3a40,#141417 45%,#232328)",
            boxShadow: light
              ? "inset 0 0 0 1.5px rgba(0,0,0,0.08)"
              : "inset 0 0 0 1.5px rgba(255,255,255,0.07), inset 2px 3px 0 rgba(255,255,255,0.10)",
          }}
        />
        <div style={{ position: "absolute", left: edge, top: edge, width: SW, height: SH, borderRadius: r, overflow: "hidden", background: C.bg }}>
          {children}
          {/* A band of light crossing the glass as a new scene lands (glint 0..1). */}
          {glint >= 0 && glint <= 1 && (
            <div
              style={{
                position: "absolute",
                left: -SW,
                top: 0,
                width: SW * 3,
                height: SH,
                background: "linear-gradient(105deg, rgba(255,255,255,0) 42%, rgba(255,255,255,0.16) 49%, rgba(255,255,255,0.05) 52%, rgba(255,255,255,0) 58%)",
                transform: `translateX(${lerp(-SW * 0.8, SW * 0.8, glint)}px)`,
                pointerEvents: "none",
              }}
            />
          )}
          {/* The glass: one soft reflection across the top. */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "linear-gradient(115deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.02) 28%, rgba(255,255,255,0) 40%)",
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** A finger's touch: a soft disc that presses in, with a ring going out on the tap. */
export function Touch({ x, y, t, at, until, ripple = true }: { x: number; y: number; t: number; at: number; until: number; ripple?: boolean }) {
  if (t < at - 0.25 || t > until + 0.3) return null;
  const show = p(t, at - 0.25, at, OUT) * (1 - p(t, until, until + 0.3, OUT));
  const press = 1 - 0.18 * Math.sin(Math.PI * p(t, at, at + 0.22, (n) => n));
  const ring = p(t, at, at + 0.55, OUT);
  return (
    <>
      {ripple && t >= at && (
        <div
          style={{
            position: "absolute",
            left: x - 60,
            top: y - 60,
            width: 120,
            height: 120,
            borderRadius: 999,
            border: "3px solid rgba(255,255,255,0.75)",
            transform: `scale(${0.4 + ring * 1.1})`,
            opacity: 1 - ring,
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          left: x - 34,
          top: y - 34,
          width: 68,
          height: 68,
          borderRadius: 999,
          background: "rgba(255,255,255,0.55)",
          boxShadow: "0 0 0 2px rgba(255,255,255,0.35)",
          opacity: show,
          transform: `scale(${press})`,
        }}
      />
    </>
  );
}

/** A headline in the brand face; `accent` words are Volt. */
export function Title({
  lines,
  y,
  t,
  at,
  out,
  size = 92,
  color = C.text,
  align = "center",
  x = 0,
  weight = 800,
  sub,
}: {
  lines: (string | { text: string; accent?: boolean })[];
  y: number;
  t: number;
  at: number;
  out?: number;
  size?: number;
  color?: string;
  align?: "center" | "left";
  x?: number;
  weight?: number;
  sub?: string;
}) {
  if (t < at - 0.05 || (out !== undefined && t > out + 0.6)) return null;
  const gone = out === undefined ? 0 : p(t, out, out + 0.45, IN_OUT);
  return (
    <div
      style={{
        position: "absolute",
        left: align === "center" ? 60 : x,
        right: align === "center" ? 60 : undefined,
        top: y,
        textAlign: align,
        fontFamily: SANS,
        color,
      }}
    >
      {lines.map((l, i) => {
        const line = typeof l === "string" ? { text: l } : l;
        const words = line.text.split(" ");
        return (
          <div key={i} style={{ paddingBottom: size * 0.1, perspective: 900 }}>
            {/* Word by word: each flips up from below the line, the next a beat after. */}
            {words.map((w, j) => {
              const d = at + i * 0.12 + j * 0.055;
              const k = p(t, d, d + 0.55, OUT);
              const o = out === undefined ? 0 : p(t, out + j * 0.03, out + j * 0.03 + 0.4, IN_OUT);
              return (
                <span
                  key={j}
                  style={{
                    display: "inline-block",
                    whiteSpace: "pre",
                    fontSize: size,
                    fontWeight: weight,
                    lineHeight: 1.02,
                    letterSpacing: "-0.035em",
                    color: line.accent ? C.volt : undefined,
                    transformOrigin: "50% 100%",
                    transform: `translateY(${(1 - k) * 60 - o * 50}%) rotateX(${(1 - k) * -85 + o * 70}deg) scale(${0.92 + 0.08 * k})`,
                    opacity: Math.min(k * 1.6, 1) * (1 - o),
                    filter: k < 0.6 ? `blur(${(1 - k / 0.6) * 6}px)` : undefined,
                  }}
                >
                  {w}
                  {j < words.length - 1 ? " " : ""}
                </span>
              );
            })}
          </div>
        );
      })}
      {sub && (
        <div
          style={{
            marginTop: 14,
            fontSize: size * 0.38,
            fontWeight: 500,
            color: C.muted,
            letterSpacing: "-0.01em",
            opacity: p(t, at + 0.25, at + 0.8) * (1 - gone),
            transform: `translateY(${(1 - p(t, at + 0.25, at + 0.8)) * 20}px)`,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
