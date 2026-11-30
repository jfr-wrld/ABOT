import type { CSSProperties, ReactNode } from "react";
import { random } from "remotion";
import { MessyNote, WifiOff } from "./brand";
import { C, FPS, IN_OUT, NUM, OUT, SANS, Title, lerp, p, sp } from "./kit";

/**
 * Act one, in greys only: Volt is held back until the mark forms, so the colour arrives with
 * the answer. Four problems, each a small scene on the voice's words (film seconds), then the
 * four gathered into tiles that crack and burst (the burst is HookParticles).
 */

/** The recap tiles (centre x, centre y); the burst's particles start inside them. */
export const RECAP_TILES: [number, number][] = [
  [370, 720],
  [710, 720],
  [370, 1060],
  [710, 1060],
];
export const TILE = 290;

const PAPER = "#e7e6e1";
const INK = "#3f3f46";

const Stroke = ({ children, size, style }: { children: ReactNode; size: number; style?: CSSProperties }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" style={style}>
    {children}
  </svg>
);

/** A plate with a question mark: the weight you lifted last week, forgotten. */
export function ForgotWeight({ size }: { size: number }) {
  return (
    <Stroke size={size}>
      <circle cx="50" cy="50" r="38" />
      <circle cx="50" cy="50" r="10" />
      <path d="M40 30 q10 -10 20 0 q4 8 -6 12" />
    </Stroke>
  );
}

/** A chart whose line goes nowhere. */
export function FlatChart({ size }: { size: number }) {
  return (
    <Stroke size={size}>
      <path d="M14 14 v72 h72" />
      <path d="M24 60 l14 -6 l12 8 l14 -7 l14 5" />
    </Stroke>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Catatan berantakan: notes pile up, then scatter on "tercecer"    */
/* ------------------------------------------------------------------ */

type Note = { at: number; kind: "page" | "sticky" | "phone"; x: number; y: number; r: number; z: number; text?: string; from: [number, number] };
const NOTES: Note[] = [
  { at: 0.7, kind: "page", x: 420, y: 700, r: -9, z: 1, text: "Bench 75 × 8?", from: [-500, 300] },
  { at: 1.15, kind: "sticky", x: 700, y: 560, r: 11, z: 0.8, text: "squat ??", from: [1500, -200] },
  { at: 1.9, kind: "phone", x: 690, y: 860, r: 7, z: 1.1, text: "Senin: kaki", from: [1500, 1300] },
  { at: 2.45, kind: "sticky", x: 330, y: 470, r: -15, z: 0.7, text: "OHP 40", from: [-400, -300] },
  { at: 3.05, kind: "page", x: 560, y: 980, r: 4, z: 1.2, text: "PR? lupa", from: [540, 2300] },
  { at: 3.5, kind: "sticky", x: 820, y: 1030, r: -6, z: 0.9, text: "rest 2'", from: [1600, 900] },
];

function NoteCard({ n, T, i }: { n: Note; T: number; i: number }) {
  const s = sp(Math.round(T * FPS), n.at, { damping: 14, stiffness: 120 });
  if (s <= 0.001) return null;
  // On "tercecer" (4.4) everything is knocked outward and falls.
  const dt = Math.max(0, T - 4.35);
  const vx = (n.x - 540) * 3.2 + (random(`nvx${i}`) - 0.5) * 600;
  const vy = -900 - random(`nvy${i}`) * 500;
  const fx = vx * dt;
  const fy = vy * dt + 0.5 * 5200 * dt * dt;
  const spin = (random(`nsp${i}`) - 0.5) * 520 * dt;
  const x = lerp(n.from[0], n.x, s) + fx;
  const y = lerp(n.from[1], n.y, s) + fy;
  const rot = lerp(n.r * 4, n.r, s) + spin + Math.sin(T * 1.4 + i) * 1.5;
  const tilt = lerp(50, 14, s);
  const w = n.kind === "page" ? 300 : n.kind === "sticky" ? 210 : 250;
  const h = n.kind === "page" ? 380 : n.kind === "sticky" ? 210 : 420;
  const draw = p(T, n.at + 0.25, n.at + 0.9, IN_OUT);
  const blur = Math.abs(1 - n.z) * 7;
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        borderRadius: n.kind === "phone" ? 34 : 8,
        background: n.kind === "phone" ? "#1c1c21" : n.kind === "sticky" ? "#cfcec8" : PAPER,
        boxShadow: n.kind === "phone" ? "inset 0 0 0 2px rgba(255,255,255,0.1), 0 30px 60px rgba(0,0,0,0.6)" : "0 30px 60px rgba(0,0,0,0.55)",
        transform: `perspective(1400px) rotateX(${tilt}deg) rotateZ(${rot}deg) scale(${n.z})`,
        filter: blur > 0.5 ? `blur(${blur}px)` : undefined,
        zIndex: Math.round(n.z * 10),
        overflow: "hidden",
      }}
    >
      {n.kind === "page" &&
        [70, 120, 170, 220, 270, 320].map((ly) => <div key={ly} style={{ position: "absolute", left: 24, right: 24, top: ly, height: 2, background: "#c8c7c1" }} />)}
      {n.kind === "phone" &&
        [130, 180, 230, 280].map((ly, k) => <div key={ly} style={{ position: "absolute", left: 30, width: 150 - k * 22, top: ly, height: 16, borderRadius: 8, background: "#2c2c33" }} />)}
      <div
        style={{
          position: "absolute",
          left: n.kind === "phone" ? 30 : 26,
          top: n.kind === "phone" ? 60 : 26,
          fontFamily: SANS,
          fontWeight: 700,
          fontSize: n.kind === "sticky" ? 34 : 36,
          color: n.kind === "phone" ? "#e4e4e7" : INK,
          clipPath: `inset(0 ${(1 - draw) * 100}% 0 0)`,
          transform: n.kind === "phone" ? undefined : "rotate(-2deg)",
          whiteSpace: "nowrap",
        }}
      >
        {n.text}
      </div>
      {n.kind !== "phone" && (
        <svg width={w} height={h} style={{ position: "absolute", inset: 0 }}>
          <path
            d={n.kind === "page" ? "M30 140 q30 -24 60 0 t60 0 t60 -6 M34 200 q20 30 44 0 q22 -30 46 6 q24 30 46 -8 M40 268 l140 -14" : "M26 120 q26 -20 52 0 t52 0 M30 160 l120 -10"}
            stroke={INK}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={600}
            strokeDashoffset={600 * (1 - draw)}
            opacity={0.8}
          />
        </svg>
      )}
    </div>
  );
}

function Notes({ T }: { T: number }) {
  return (
    <>
      {NOTES.map((n, i) => (
        <NoteCard key={i} n={n} T={T} i={i} />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Sinyal hilang: bars drop, an app stalls, the set slips away      */
/* ------------------------------------------------------------------ */

function Signal({ T }: { T: number }) {
  const bars = [70, 115, 160, 205];
  const drops = [7.35, 7.15, 6.95, 6.75];
  const inK = sp(Math.round(T * FPS), 6.1, { damping: 15, stiffness: 150 });
  const wifiK = sp(Math.round(T * FPS), 7.6, { damping: 11, stiffness: 200 });
  const awayK = p(T, 8.0, 8.4, IN_OUT);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, opacity: 1 - awayK, transform: `translateY(${-awayK * 200}px) scale(${1 - awayK * 0.3})` }}>
      {bars.map((h, i) => {
        const d = Math.max(0, T - drops[i]);
        const fall = 0.5 * 3200 * d * d;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 540 - 150 + i * 80,
              top: 860 - h * inK + fall,
              width: 56,
              height: h * inK,
              borderRadius: 16,
              background: "#fff",
              transform: `rotate(${d * (i % 2 ? 160 : -160)}deg)`,
              opacity: 1 - p(T, drops[i] + 0.15, drops[i] + 0.4, (n) => n),
            }}
          />
        );
      })}
      <div style={{ position: "absolute", left: 540 - 130, top: 600, color: "#fff", transform: `scale(${wifiK})`, opacity: Math.min(1, wifiK * 2), filter: "drop-shadow(0 0 22px rgba(255,255,255,0.3))" }}>
        <WifiOff size={260} />
      </div>
    </div>
  );
}

/** A stand-in for any app that needs a connection: a spinner, a bar that stalls at 87%. */
function StalledApp({ T }: { T: number }) {
  const inK = sp(Math.round(T * FPS), 8.05, { damping: 16, stiffness: 140 });
  if (inK <= 0.001) return null;
  const prog = Math.min(0.87, p(T, 8.3, 9.3, OUT) * 0.87);
  const stall = T > 9.3 ? 0.4 + 0.6 * Math.abs(Math.sin(T * 7)) : 1;
  const forget = p(T, 9.65, 10.7, IN_OUT);
  return (
    <div
      style={{
        position: "absolute",
        left: 540 - 280,
        top: 420,
        width: 560,
        height: 660,
        borderRadius: 48,
        background: "#141417",
        boxShadow: "inset 0 0 0 2px rgba(255,255,255,0.08), 0 50px 100px rgba(0,0,0,0.6)",
        transform: `perspective(1600px) translateY(${(1 - inK) * 900}px) rotateX(${(1 - inK) * 30 + 6}deg) rotateY(${Math.sin(T * 0.8) * 4}deg)`,
        fontFamily: SANS,
      }}
    >
      <svg width={120} height={120} viewBox="0 0 120 120" style={{ position: "absolute", left: 220, top: 110, transform: `rotate(${T * 400}deg)` }}>
        <circle cx="60" cy="60" r="46" stroke="rgba(255,255,255,0.12)" strokeWidth="10" fill="none" />
        <circle cx="60" cy="60" r="46" stroke="#fff" strokeWidth="10" fill="none" strokeDasharray="80 300" strokeLinecap="round" />
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: 262, textAlign: "center", color: C.muted, fontSize: 36, fontWeight: 600 }}>Memuat…</div>
      <div style={{ position: "absolute", left: 70, right: 70, top: 330, height: 14, borderRadius: 7, background: "#27272a" }}>
        <div style={{ width: `${prog * 100}%`, height: "100%", borderRadius: 7, background: "#a1a1aa", opacity: stall }} />
      </div>
      {/* The set that was about to be logged, dissolving. */}
      <div
        style={{
          position: "absolute",
          left: 50,
          right: 50,
          top: 430,
          height: 150,
          borderRadius: 26,
          background: "#1c1c21",
          display: "flex",
          alignItems: "center",
          padding: "0 34px",
          gap: 26,
          color: "#e4e4e7",
          fontSize: 38,
          fontWeight: 700,
          opacity: p(T, 8.6, 9.0) * (1 - forget),
          filter: `blur(${forget * 14}px)`,
          transform: `translateY(${forget * -30}px) scale(${1 + forget * 0.1})`,
          letterSpacing: `${forget * 0.4}em`,
        }}
      >
        <span style={{ color: C.muted }}>Set 3</span>
        <span style={{ fontFamily: NUM }}>__ kg × __</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Lupa beban: a loaded bar, the figure spinning like a slot         */
/* ------------------------------------------------------------------ */

function Barbell({ T }: { T: number }) {
  const inK = sp(Math.round(T * FPS), 11.35, { damping: 15, stiffness: 150 });
  const plateK = sp(Math.round(T * FPS), 11.6, { damping: 12, stiffness: 180 });
  const rolling = T > 11.7 && T < 12.55;
  const settled = T >= 12.55 && T < 12.8;
  const zero = T >= 12.8;
  const bump = zero ? 1 + 0.18 * Math.sin(Math.PI * p(T, 12.8, 13.05, (n) => n)) : 1;
  const digits = "0123456789";
  const roll = (col: number) => digits[Math.floor((T * 40 + col * 3.7) % 10)];
  const label = rolling ? `${roll(0)}${roll(1)}` : settled ? "??" : zero ? "0" : "";
  return (
    <div style={{ position: "absolute", inset: 0, transform: `translateX(${(1 - inK) * -1100}px)` }}>
      {/* Bar and plates, side view. */}
      <div style={{ position: "absolute", left: 90, right: 90, top: 935, height: 26, borderRadius: 13, background: "#71717a" }} />
      {[
        [175, 300],
        [235, 240],
      ].map(([x, h], i) => (
        <div key={`l${i}`} style={{ position: "absolute", left: x - (1 - plateK) * 260, top: 948 - h / 2, width: 52, height: h, borderRadius: 14, background: i ? "#3f3f46" : "#d4d4d8" }} />
      ))}
      {[
        [853, 300],
        [793, 240],
      ].map(([x, h], i) => (
        <div key={`r${i}`} style={{ position: "absolute", left: x + (1 - plateK) * 260, top: 948 - h / 2, width: 52, height: h, borderRadius: 14, background: i ? "#3f3f46" : "#d4d4d8" }} />
      ))}
      {/* The figure. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 470,
          textAlign: "center",
          fontFamily: NUM,
          fontWeight: 700,
          fontSize: 230,
          lineHeight: 1,
          color: "#fff",
          filter: rolling ? "blur(3px)" : undefined,
          transform: `scale(${bump})`,
        }}
      >
        {label}
        <span style={{ fontSize: 90, color: C.muted }}> kg</span>
      </div>
      {/* Question marks rising off the bar. */}
      {zero &&
        [0, 1, 2, 3, 4].map((i) => {
          const d = T - 12.9 - i * 0.18;
          if (d < 0) return null;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: 200 + i * 160 + Math.sin(d * 3 + i) * 20,
                top: 860 - d * 260,
                fontFamily: SANS,
                fontWeight: 800,
                fontSize: 70,
                color: "#fff",
                opacity: Math.max(0, 0.7 - d * 0.5),
              }}
            >
              ?
            </div>
          );
        })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Progres: bars that say nothing, fog, a search that finds nothing */
/* ------------------------------------------------------------------ */

function FoggedChart({ T }: { T: number }) {
  const inK = sp(Math.round(T * FPS), 14.55, { damping: 16, stiffness: 140 });
  const heights = [0.42, 0.5, 0.38, 0.47, 0.41, 0.49, 0.4, 0.45];
  const fog = p(T, 15.7, 16.3, IN_OUT);
  const glass = p(T, 16.1, 17.5, IN_OUT);
  const gx = lerp(140, 620, glass);
  const gy = 640 + Math.sin(glass * Math.PI * 2) * 90;
  return (
    <div
      style={{
        position: "absolute",
        left: 120,
        top: 420,
        width: 840,
        height: 640,
        borderRadius: 48,
        background: "#141417",
        boxShadow: "inset 0 0 0 2px rgba(255,255,255,0.08), 0 50px 100px rgba(0,0,0,0.6)",
        transform: `perspective(1600px) translateY(${(1 - inK) * 800}px) rotateX(${(1 - inK) * 25 + 8}deg)`,
        overflow: "hidden",
      }}
    >
      {heights.map((hh, i) => {
        const g = p(T, 14.75 + i * 0.07, 15.3 + i * 0.07, OUT);
        return <div key={i} style={{ position: "absolute", left: 70 + i * 92, bottom: 70, width: 62, height: hh * 460 * g, borderRadius: 14, background: "#52525b" }} />;
      })}
      {/* The fog. */}
      <div style={{ position: "absolute", inset: 0, backdropFilter: `blur(${fog * 22}px)`, background: `rgba(20,20,23,${fog * 0.55})` }} />
      {/* The magnifier finds nothing. */}
      {glass > 0 && (
        <div style={{ position: "absolute", left: gx - 90, top: gy - 420 - 90, width: 180, height: 180, borderRadius: 99, boxShadow: "inset 0 0 0 10px #e4e4e7", display: "grid", placeItems: "center", fontFamily: SANS, fontWeight: 800, fontSize: 96, color: "#fff" }}>
          ?
          <div style={{ position: "absolute", left: 150, top: 150, width: 90, height: 22, borderRadius: 11, background: "#e4e4e7", transform: "rotate(45deg)", transformOrigin: "0 50%" }} />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The act                                                             */
/* ------------------------------------------------------------------ */

const SCENES = [
  { at: 0.3, out: 5.85, title: "Catatan Berantakan?", body: (T: number) => <Notes T={T} />, icon: (s: number) => <MessyNote size={s} /> },
  { at: 6.0, out: 11.05, title: "Sinyal Gym Hilang?", body: (T: number) => <><Signal T={T} /><StalledApp T={T} /></>, icon: (s: number) => <WifiOff size={s} /> },
  { at: 11.3, out: 14.35, title: "Lupa Beban Minggu Lalu?", body: (T: number) => <Barbell T={T} />, icon: (s: number) => <ForgotWeight size={s} /> },
  { at: 14.5, out: 17.6, title: "Progres Nggak Kelihatan?", body: (T: number) => <FoggedChart T={T} />, icon: (s: number) => <FlatChart size={s} /> },
];

export function ProblemAct({ T }: { T: number }) {
  if (T > 19.1) return null;
  const snap = T < 18.62 ? 1 : T < 18.76 ? lerp(1, 1.06, p(T, 18.62, 18.76, OUT)) : lerp(1.06, 0.9, p(T, 18.76, 18.9, IN_OUT));
  const alive = 1 - p(T, 18.86, 18.98, (n) => n);
  const glitch = T > 9.55 && T < 10.05 ? Math.sin(T * 90) * 6 : 0;
  return (
    <>
      {/* A soft key light that drifts with the act. */}
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 55% 40% at ${50 + Math.sin(T * 0.6) * 12}% 42%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 70%)` }} />
      {SCENES.map((q, i) => {
        if (T < q.at - 0.1 || T > q.out + 0.7) return null;
        const gone = p(T, q.out, q.out + 0.6, IN_OUT);
        return (
          <div key={q.title} style={{ position: "absolute", inset: 0, opacity: 1 - gone, transform: `translateY(${gone * -160}px) scale(${1 - gone * 0.08})` }}>
            {q.body(T)}
            <div style={{ textShadow: i === 1 && glitch ? `${glitch}px 0 rgba(255,80,80,0.7), ${-glitch}px 0 rgba(80,220,255,0.7)` : undefined }}>
              <Title lines={[q.title]} y={1290} t={T} at={q.at + 0.15} size={q.title.length > 20 ? 80 : 96} color="#fff" />
            </div>
          </div>
        );
      })}
      {/* The recap: four tiles, a crack each, the moment before they break. */}
      {T > 17.85 && (
        <div style={{ position: "absolute", inset: 0, opacity: alive, transform: `scale(${snap})` }}>
          {SCENES.map((q, i) => {
            const k = sp(Math.round(T * FPS), 17.95 + i * 0.08, { damping: 13, stiffness: 190 });
            const [cx, cy] = RECAP_TILES[i];
            const crack = p(T, 18.45 + i * 0.04, 18.6 + i * 0.04, OUT);
            return (
              <div
                key={q.title}
                style={{
                  position: "absolute",
                  left: cx - TILE / 2,
                  top: cy - TILE / 2,
                  width: TILE,
                  height: TILE,
                  borderRadius: 52,
                  background: "rgba(255,255,255,0.06)",
                  boxShadow: "inset 0 1.5px 0 rgba(255,255,255,0.2), inset 0 0 0 1.5px rgba(255,255,255,0.12)",
                  display: "grid",
                  placeItems: "center",
                  color: "#fff",
                  transform: `perspective(1200px) translateY(${(1 - k) * 300}px) rotateX(${(1 - k) * 40}deg) scale(${k})`,
                  opacity: Math.min(1, k * 2),
                }}
              >
                {q.icon(150)}
                <svg width={TILE} height={TILE} style={{ position: "absolute", inset: 0 }}>
                  <path d={`M${40 + i * 20} 30 L 140 120 L 120 160 L 210 ${250 - i * 10}`} stroke="#fff" strokeWidth={4} fill="none" strokeDasharray={420} strokeDashoffset={420 * (1 - crack)} />
                </svg>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
