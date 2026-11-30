import type { ReactNode } from "react";
import { MarkTile } from "./brand";
import { C, FPS, IN_OUT, K, OUT, SANS, Screen, Title, Touch, W, lerp, p, sp } from "./kit";
import { Browser, Callout, Fade, type Key } from "./Promo";

/**
 * The scenes made for the 87 s cut: last week's weight in the logger, Progress, Data & backup,
 * Appearance and the close. Times here are film seconds (timeline.json's voice-over lines).
 */

const sx = (v: number) => v * K;

export const NEW_KEYS: { progress: Key[]; data: Key[] } = {
  progress: [
    // In from the right after the whip, then down onto the volume card.
    [46.6, { x: 820, y: 140, scale: 0.92, rx: 6, ry: 22, rz: 0 }],
    [47.35, { x: 0, y: 80, scale: 1.0, rx: 5, ry: -8, rz: 0 }, OUT],
    [48.3, { x: 0, y: 80, scale: 1.0, rx: 4, ry: -5, rz: 0 }, IN_OUT],
    [49.2, { x: 0, y: -590, scale: 1.75, rx: 9, ry: -10, rz: 0 }, IN_OUT],
    [50.85, { x: 0, y: -570, scale: 1.72, rx: 7, ry: -6, rz: 0 }, IN_OUT],
    [51.54, { x: -150, y: 30, scale: 0.98, rx: 6, ry: 16, rz: 0 }, IN_OUT],
  ],
  data: [
    // From beside the browser to the right of centre (callouts on the left), then centred.
    [61.49, { x: -245, y: 120, scale: 0.75, rx: 3, ry: 7, rz: 0 }],
    [62.4, { x: 175, y: 170, scale: 0.86, rx: 4, ry: -9, rz: 0 }, OUT],
    [67.0, { x: 175, y: 170, scale: 0.86, rx: 4, ry: -7, rz: 0 }, IN_OUT],
    [67.9, { x: 0, y: 150, scale: 0.92, rx: 4, ry: 8, rz: 0 }, IN_OUT],
    [72.1, { x: 0, y: 150, scale: 0.92, rx: 4, ry: 5, rz: 0 }, IN_OUT],
    [72.69, { x: 0, y: 90, scale: 1.06, rx: 4, ry: -4, rz: 0 }, IN_OUT],
  ],
};

/** A Volt outline around part of the screen (capture px), breathing while it is on. */
function Ring({ T, at, out, x, y, w, h, r = 40 }: { T: number; at: number; out: number; x: number; y: number; w: number; h: number; r?: number }) {
  if (T < at || T > out + 0.4) return null;
  const k = p(T, at, at + 0.35, OUT) * (1 - p(T, out, out + 0.35, OUT));
  const pad = sx(10) + (1 - k) * sx(24);
  return (
    <div
      style={{
        position: "absolute",
        left: sx(x) - pad,
        top: sx(y) - pad,
        width: sx(w) + pad * 2,
        height: sx(h) + pad * 2,
        borderRadius: sx(r) + pad,
        boxShadow: `0 0 0 ${sx(7)}px rgba(204,255,0,${k}), 0 0 ${sx(40)}px rgba(204,255,0,${0.35 * k})`,
        transform: `scale(${1 + 0.012 * Math.sin((T - at) * 5)})`,
      }}
    />
  );
}

/** Act two, line 8: the logger's "Last time" figure, lit, with what it means. */
export function LastTimeMark({ T }: { T: number }) {
  if (T < 31.6 || T > 35.6) return null;
  const tag = p(T, 32.2, 32.6, OUT) * (1 - p(T, 35.0, 35.4, OUT));
  return (
    <>
      <Ring T={T} at={31.9} out={35.0} x={205} y={1506} w={135} h={98} r={22} />
      <div
        style={{
          position: "absolute",
          left: sx(196),
          top: sx(1446),
          padding: `${sx(10)}px ${sx(22)}px`,
          borderRadius: 999,
          background: C.volt,
          color: "#000",
          fontFamily: SANS,
          fontWeight: 800,
          fontSize: sx(28),
          opacity: tag,
          transform: `translateY(${(1 - tag) * sx(20)}px)`,
          whiteSpace: "nowrap",
        }}
      >
        Minggu lalu
      </div>
    </>
  );
}

/** Progress: Profile's volume card, then on into the phase page. */
export function ProgressScreen({ T }: { T: number }) {
  return (
    <>
      <Fade t={T} at={50.95} dur={0.35} slide={10} from={<Screen name="progress" />} to={<Screen name="phase" />} />
      {T < 51.0 && <Ring T={T} at={49.7} out={50.75} x={80} y={1760} w={800} h={85} r={30} />}
    </>
  );
}

export function ProgressOverlays({ T }: { T: number }) {
  return <Title lines={["Progres", { text: "Kelihatan Jelas", accent: true }]} y={120} t={T} at={47.25} out={50.55} size={92} sub="Volume 8 minggu vs 8 minggu sebelumnya" />;
}

type Step = { at: number; img: string; kind: "base" | "slide" | "fade" | "ripple"; dur?: number; cx?: number; cy?: number };

/** What the phone shows from Data & backup through Appearance, step by step. */
const STEPS: Step[] = [
  { at: 61.49, img: "logger-3", kind: "base" },
  { at: 61.75, img: "data-sync", kind: "slide" },
  { at: 67.85, img: "home", kind: "slide" },
  { at: 68.05, img: "home-light", kind: "ripple", dur: 0.55, cx: 114, cy: 114 },
  { at: 68.7, img: "home", kind: "ripple", dur: 0.4, cx: 114, cy: 114 },
  { at: 69.1, img: "look-volt", kind: "slide" },
  { at: 69.45, img: "look-blue", kind: "fade" },
  { at: 69.95, img: "look-orange", kind: "fade" },
  { at: 70.45, img: "look-orange-icon", kind: "fade" },
  { at: 70.9, img: "home-orange", kind: "slide" },
  { at: 71.55, img: "home-orange-light", kind: "ripple", dur: 0.5, cx: 114, cy: 114 },
  { at: 72.2, img: "summary", kind: "ripple", dur: 0.45, cx: 540, cy: 1140 },
];

export function DataLookScreen({ T }: { T: number }) {
  let i = 0;
  STEPS.forEach((s, k) => {
    if (T >= s.at) i = k;
  });
  const cur = STEPS[i];
  const prev = STEPS[Math.max(0, i - 1)];
  let view: ReactNode;
  if (cur.kind === "ripple") {
    const r = p(T, cur.at, cur.at + (cur.dur ?? 0.5), IN_OUT) * sx(2500);
    view = (
      <>
        <Screen name={prev.img} />
        <div style={{ position: "absolute", inset: 0, clipPath: `circle(${r}px at ${sx(cur.cx!)}px ${sx(cur.cy!)}px)` }}>
          <Screen name={cur.img} />
        </div>
      </>
    );
  } else if (cur.kind === "base") {
    view = <Screen name={cur.img} />;
  } else {
    view = <Fade t={T} at={cur.at} dur={cur.kind === "fade" ? 0.14 : 0.24} slide={cur.kind === "slide" ? 8 : 0} from={<Screen name={prev.img} />} to={<Screen name={cur.img} />} />;
  }
  return (
    <>
      {view}
      <Ring T={T} at={62.3} out={64.1} x={48} y={1428} w={984} h={324} />
      <Ring T={T} at={64.35} out={66.55} x={88} y={520} w={904} h={130} />
      <Ring T={T} at={66.7} out={67.55} x={48} y={933} w={984} h={132} />
      <Touch x={sx(250)} y={sx(1688)} t={T} at={63.4} until={63.55} />
      <Touch x={sx(540)} y={sx(999)} t={T} at={66.8} until={66.95} />
      <Touch x={sx(114)} y={sx(114)} t={T} at={68.0} until={68.1} />
      <Touch x={sx(114)} y={sx(114)} t={T} at={68.65} until={68.75} />
      <Touch x={sx(270)} y={sx(1110)} t={T} at={69.4} until={69.5} />
      <Touch x={sx(582)} y={sx(1110)} t={T} at={69.9} until={70.0} />
      <Touch x={sx(288)} y={sx(1794)} t={T} at={70.4} until={70.5} />
      <Touch x={sx(114)} y={sx(114)} t={T} at={71.5} until={71.6} />
    </>
  );
}

/** A file card: CSV flying into the phone, JSON flying out of it. */
function FileChip({ T, at, label, from, to, spin }: { T: number; at: number; label: string; from: [number, number]; to: [number, number]; spin: number }) {
  if (T < at || T > at + 0.9) return null;
  const k = p(T, at, at + 0.7, IN_OUT);
  const fade = Math.min(1, p(T, at, at + 0.12) * 2) * (1 - p(T, at + 0.55, at + 0.75));
  const arc = Math.sin(Math.PI * k) * -140;
  return (
    <div
      style={{
        position: "absolute",
        left: lerp(from[0], to[0], k) - 75,
        top: lerp(from[1], to[1], k) + arc - 90,
        width: 150,
        height: 180,
        borderRadius: 22,
        background: "#1c1c21",
        boxShadow: "inset 0 0 0 2px rgba(255,255,255,0.14), 0 30px 60px rgba(0,0,0,0.5)",
        transform: `rotate(${spin * (1 - k) + spin * 0.2}deg) scale(${lerp(1.1, 0.7, k)})`,
        opacity: fade,
        display: "grid",
        placeItems: "end center",
        paddingBottom: 26,
        boxSizing: "border-box",
        fontFamily: SANS,
        fontWeight: 800,
        fontSize: 34,
        color: C.volt,
      }}
    >
      <div style={{ position: "absolute", left: 28, right: 28, top: 34, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.25)" }} />
      <div style={{ position: "absolute", left: 28, right: 50, top: 56, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.18)" }} />
      <div style={{ position: "absolute", left: 28, right: 38, top: 78, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.18)" }} />
      {label}
    </div>
  );
}

/** Airplane mode going off again, before the backup. */
function AirplaneOff({ T }: { T: number }) {
  if (T > 62.9) return null;
  const on = 1 - p(T, 61.85, 62.1, OUT);
  const gone = p(T, 62.4, 62.85, IN_OUT);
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
        transform: `translateY(${gone * -160}px)`,
        opacity: 1 - gone,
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

const IconUpload = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
  </svg>
);
const IconCloud = () => (
  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18z" />
  </svg>
);
const IconDownload = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />
  </svg>
);

/** Screen point (capture px) to frame px for the data scene's resting phone (x 175, y 170, 0.86). */
const atPhone = (x: number, y: number): [number, number] => [W / 2 + 175 + (x - 540) * K * 0.86, 960 + 170 + (y - 1140) * K * 0.86];

export function DataLookOverlays({ T }: { T: number }) {
  return (
    <>
      <Browser t={36.7 + (T - 61.49)} />
      <AirplaneOff T={T} />
      <Title lines={["Datamu Aman,", { text: "Bebas Pindah", accent: true }]} y={110} t={T} at={62.5} out={67.4} size={86} />
      <Callout t={T} at={62.2} out={67.45} x={30} y={1470} side="l" text="Import Hevy & Strong" icon={<IconUpload />} />
      <Callout t={T} at={64.35} out={67.45} x={30} y={650} side="l" text="Backup Cloud via Google" icon={<IconCloud />} />
      <Callout t={T} at={66.75} out={67.45} x={30} y={1110} side="l" text="Export JSON & .tcx" icon={<IconDownload />} />
      <FileChip T={T} at={63.3} label="CSV" from={[-120, 1560]} to={atPhone(250, 1660)} spin={-24} />
      <FileChip T={T} at={66.95} label="JSON" from={atPhone(540, 999)} to={[1180, 640]} spin={20} />
      <Title lines={["Tampilan", { text: "Sesukamu", accent: true }]} y={110} t={T} at={67.95} out={72.25} size={96} sub="Tema, warna utama, ikon aplikasi" />
    </>
  );
}

/** The close, on the voice: "ABOT. Catat setiap set, tanpa sinyal. Coba sekarang di abotapp.web.id". */
export function EndCard2({ T }: { T: number }) {
  if (T < 78.5) return null;
  const mk = p(T, 78.55, 78.95, OUT);
  return (
    <>
      <MarkTile size={300} x={W / 2} y={820} opacity={mk} />
      <Title lines={["ABOT"]} y={1010} t={T} at={78.65} size={140} />
      <Title lines={["Catat setiap set,", { text: "tanpa sinyal.", accent: true }]} y={1210} t={T} at={79.0} size={66} weight={700} />
      <div
        style={{
          position: "absolute",
          left: W / 2 - 300,
          top: 1500,
          width: 600,
          height: 120,
          borderRadius: 999,
          background: C.volt,
          display: "grid",
          placeItems: "center",
          fontFamily: SANS,
          fontSize: 50,
          fontWeight: 800,
          color: "#000",
          letterSpacing: "-0.02em",
          transform: `scale(${sp(Math.round(T * FPS), 81.2, { damping: 13, stiffness: 180 })})`,
          boxShadow: "inset 0 -4px 0 #8db300",
        }}
      >
        abotapp.web.id
      </div>
      <Title lines={["Android & Web"]} y={1650} t={T} at={81.7} size={40} weight={600} color={C.muted} />
    </>
  );
}
