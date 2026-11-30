import { useMemo } from "react";
import { random } from "remotion";
import { MARK_A, MARK_BAR, MARK_PATH, MARK_PLATE_LEFT, MARK_PLATE_RIGHT } from "@/components/brand/mark-path";
import { C, IN_OUT, OUT, SANS, lerp, p } from "./kit";

/** The ABOT mark on its black tile (the app icon), Volt in both themes. */
export function MarkTile({ size, x, y, opacity = 1, tile = true }: { size: number; x: number; y: number; opacity?: number; tile?: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: size * 0.24,
        background: tile ? "#0b0b0d" : "transparent",
        opacity,
        display: "grid",
        placeItems: "center",
      }}
    >
      <svg width={size * 0.74} height={size * 0.74} viewBox="0 0 100 100">
        <path d={MARK_PATH} fill={C.volt} />
      </svg>
    </div>
  );
}

/** Problem icons, drawn in one stroke weight: a notepad scribbled over, and Wi-Fi struck out. */
export function MessyNote({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round">
      <rect x="20" y="14" width="56" height="74" rx="9" transform="rotate(-6 48 51)" />
      <path d="M30 8 v12 M44 7 v12 M58 6 v12" transform="rotate(-6 48 51)" />
      <path d="M32 40 q6 -6 12 0 t12 0 t12 -2" />
      <path d="M30 56 q5 7 10 0 q4 -8 9 2 q5 9 10 -3 q3 -5 8 1" />
      <path d="M33 72 l18 -3" />
    </svg>
  );
}

export function WifiOff({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth={5.5} strokeLinecap="round">
      <path d="M12 40 a54 54 0 0 1 76 0" />
      <path d="M24 53 a37 37 0 0 1 52 0" />
      <path d="M36 66 a20 20 0 0 1 28 0" />
      <circle cx="50" cy="79" r="4" fill="currentColor" stroke="none" />
      <path d="M18 16 L84 86" />
    </svg>
  );
}

const MARK_CX = 540;
const MARK_CY = 860;
const MARK_SIZE = 380;
const N = 340;

interface Particle {
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  spin: number;
  delay: number;
  size: number;
}

/** Start points spread over the two problem lines, end points inside the mark's shape. */
function useParticles(): Particle[] {
  return useMemo(() => {
    const c = document.createElement("canvas").getContext("2d")!;
    const mark = new Path2D(MARK_PATH);
    const ends: [number, number][] = [];
    let i = 0;
    while (ends.length < N && i < 20000) {
      i++;
      const x = random(`mx${i}`) * 100;
      const y = random(`my${i}`) * 100;
      if (c.isPointInPath(mark, x, y)) ends.push([MARK_CX + (x - 50) * (MARK_SIZE * 0.74 / 100), MARK_CY + (y - 50) * (MARK_SIZE * 0.74 / 100)]);
    }
    // The two lines: icon above text, line one at 560-780, line two at 1060-1280.
    const zones = [
      { x: 470, y: 470, w: 140, h: 140 },
      { x: 120, y: 650, w: 840, h: 100 },
      { x: 470, y: 960, w: 140, h: 140 },
      { x: 150, y: 1140, w: 780, h: 100 },
    ];
    return ends.map(([ex, ey], k) => {
      const z = zones[k % zones.length];
      return {
        sx: z.x + random(`sx${k}`) * z.w,
        sy: z.y + random(`sy${k}`) * z.h,
        ex,
        ey,
        spin: (1.4 + random(`sp${k}`) * 1.6) * (random(`sd${k}`) > 0.5 ? 1 : -1),
        delay: random(`dl${k}`) * 0.22,
        size: 5 + random(`sz${k}`) * 6,
      };
    });
  }, []);
}

/** The problems, their snap and burst into light, and the particles drawn into the mark. */
export function HookProblems({ t }: { t: number }) {
  const parts = useParticles();
  const snap = t < 2.85 ? 1 : t < 3.0 ? lerp(1, 1.07, p(t, 2.85, 3.0, OUT)) : lerp(1.07, 0.9, p(t, 3.0, 3.12, IN_OUT));
  const alive = 1 - p(t, 3.08, 3.2, (n) => n);
  const line = (at: number, top: number, icon: "note" | "wifi", text: string) => {
    const k = p(t, at, at + 0.55, OUT);
    const pop = p(t, at, at + 0.38, OUT);
    return (
      <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center", opacity: Math.min(1, k * 1.5) * alive, transform: `scale(${snap})` }}>
        <div
          style={{
            display: "inline-block",
            color: "#fff",
            transform: `translateY(${(1 - pop) * 40}px) scale(${0.6 + 0.4 * pop}) rotate(${(1 - pop) * (icon === "note" ? -14 : 14)}deg)`,
            filter: "drop-shadow(0 0 18px rgba(255,255,255,0.35))",
          }}
        >
          {icon === "note" ? <MessyNote size={150} /> : <WifiOff size={150} />}
        </div>
        <div style={{ overflow: "hidden", marginTop: 26 }}>
          <div
            style={{
              fontFamily: SANS,
              fontSize: 98,
              fontWeight: 800,
              letterSpacing: "-0.04em",
              color: "#fff",
              transform: `translateY(${(1 - k) * 100}%)`,
            }}
          >
            {text}
          </div>
        </div>
      </div>
    );
  };
  const flight = t >= 3.05 && t < 4.6;
  return (
    <>
      {t < 3.25 && line(0.25, 460, "note", "Catatan Berantakan?")}
      {t < 3.25 && line(1.45, 950, "wifi", "Sinyal Gym Hilang?")}
      {flight &&
        parts.map((q, i) => {
          const k = p(t, 3.05 + q.delay, 4.15 + q.delay * 0.5, IN_OUT);
          const burst = Math.sin(Math.PI * Math.min(1, k * 1.25)) * 140;
          let x = lerp(q.sx, q.ex, k);
          let y = lerp(q.sy, q.ey, k);
          const dx = x - MARK_CX;
          const dy = y - MARK_CY;
          const a = (1 - k) * q.spin;
          const r = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx) + a;
          x = MARK_CX + Math.cos(ang) * (r + burst);
          y = MARK_CY + Math.sin(ang) * (r + burst);
          const fade = p(t, 3.05, 3.15, (n) => n) * (1 - p(t, 4.25, 4.55, OUT));
          const s = q.size * lerp(1, 0.7, k);
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: x - s / 2,
                top: y - s / 2,
                width: s,
                height: s,
                borderRadius: s,
                background: k > 0.75 ? C.volt : "#fff",
                opacity: fade,
                boxShadow: k > 0.75 ? undefined : "0 0 10px rgba(255,255,255,0.7)",
              }}
            />
          );
        })}
    </>
  );
}

/** The mark as it forms (the A punches up, bar and plates lock), with the wordmark under it. */
export function Logo({ t, light, x = MARK_CX, y = MARK_CY, size = MARK_SIZE, word = 1 }: { t: number; light: boolean; x?: number; y?: number; size?: number; word?: number }) {
  const show = p(t, 4.1, 4.45, OUT);
  const wk = p(t, 4.35, 4.95, OUT) * word;
  const s = size / MARK_SIZE;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          borderRadius: size * 0.24,
          background: light ? "#0b0b0d" : "transparent",
          opacity: show,
          transform: `scale(${lerp(0.94, 1, show)})`,
          display: "grid",
          placeItems: "center",
        }}
      >
        <svg width={size * 0.74} height={size * 0.74} viewBox="0 0 100 100">
          <path d={MARK_A} fill={C.volt} />
          <path d={MARK_BAR} fill={C.volt} />
          <path d={MARK_PLATE_LEFT} fill={C.volt} />
          <path d={MARK_PLATE_RIGHT} fill={C.volt} />
        </svg>
      </div>
      <div
        style={{
          position: "absolute",
          left: x - 400,
          width: 800,
          top: y + size * 0.62,
          textAlign: "center",
          fontFamily: SANS,
          fontSize: 132 * s,
          fontWeight: 800,
          letterSpacing: "-0.03em",
          color: light ? C.lightText : C.text,
          opacity: wk,
          transform: `translateY(${(1 - wk) * 40}px)`,
        }}
      >
        ABOT
      </div>
    </>
  );
}

export const HOOK_MARK = { x: MARK_CX, y: MARK_CY, size: MARK_SIZE };
