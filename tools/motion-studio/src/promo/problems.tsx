import type { ReactNode } from "react";
import { MessyNote, WifiOff } from "./brand";
import { C, IN_OUT, NUM, OUT, SANS, lerp, p } from "./kit";

/** Rows of the recap list; the burst's particles start from these (brand.tsx). */
export const RECAP_ROWS = [520, 720, 920, 1120];

const Stroke = ({ children, size }: { children: ReactNode; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round">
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

interface Problem {
  at: number;
  out: number;
  title: string;
  sub: string;
  icon: (s: number) => ReactNode;
  prop: (T: number, at: number) => ReactNode;
}

/** Scraps of paper drifting round the notepad. */
function Scraps({ T, at }: { T: number; at: number }) {
  const k = p(T, at + 0.6, at + 1.6, OUT);
  const scraps = [
    [-330, -150, -18],
    [300, -190, 14],
    [-280, 140, 10],
    [320, 120, -12],
  ];
  return (
    <>
      {scraps.map(([x, y, r], i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 540 + x * k - 70,
            top: 560 + y * k - 50,
            width: 140,
            height: 100,
            borderRadius: 14,
            border: "3px solid rgba(255,255,255,0.35)",
            transform: `rotate(${r + Math.sin(T * 1.3 + i) * 6}deg)`,
            opacity: k * 0.8,
          }}
        >
          {[26, 46, 66].map((ty) => (
            <div key={ty} style={{ position: "absolute", left: 18, right: 30 - (i * 7) % 20, top: ty, height: 3, background: "rgba(255,255,255,0.3)", borderRadius: 2 }} />
          ))}
        </div>
      ))}
    </>
  );
}

/** A loading ring that never finishes. */
function Spinner({ T, at }: { T: number; at: number }) {
  const k = p(T, at + 0.9, at + 1.3, OUT);
  return (
    <div style={{ position: "absolute", left: 540 + 150, top: 560 - 150, width: 110, height: 110, opacity: k }}>
      <svg width={110} height={110} viewBox="0 0 110 110" style={{ transform: `rotate(${T * 420}deg)` }}>
        <circle cx="55" cy="55" r="42" stroke="rgba(255,255,255,0.15)" strokeWidth="9" fill="none" />
        <circle cx="55" cy="55" r="42" stroke="#fff" strokeWidth="9" fill="none" strokeDasharray="70 300" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** "?? kg × ?" flickering where last week's figure should be. */
function Unknown({ T, at }: { T: number; at: number }) {
  const k = p(T, at + 0.5, at + 0.9, OUT);
  const flick = 0.55 + 0.45 * Math.abs(Math.sin(T * 9));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 360, textAlign: "center", fontFamily: NUM, fontWeight: 700, fontSize: 70, color: "rgba(255,255,255,0.5)", opacity: k * flick, letterSpacing: "0.02em" }}>
      ?? kg × ?
    </div>
  );
}

/** A flat line drawing itself, then a question mark. */
function FlatLine({ T, at }: { T: number; at: number }) {
  const d = p(T, at + 0.5, at + 2.0, IN_OUT);
  return (
    <svg width={700} height={160} style={{ position: "absolute", left: 190, top: 1240, overflow: "visible" }}>
      <path d="M0 90 C80 70 120 110 200 88 S330 70 400 92 S560 76 700 86" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={6} strokeLinecap="round" strokeDasharray={900} strokeDashoffset={900 * (1 - d)} />
      <text x={712} y={104} fill="#fff" fontFamily={SANS} fontWeight={800} fontSize={64} opacity={p(T, at + 1.9, at + 2.2)}>
        ?
      </text>
    </svg>
  );
}

const PROBLEMS: Problem[] = [
  { at: 0.3, out: 5.85, title: "Catatan Berantakan?", sub: "Buku, notes HP, screenshot. Semua tercecer.", icon: (s) => <MessyNote size={s} />, prop: (T, at) => <Scraps T={T} at={at} /> },
  { at: 6.0, out: 11.0, title: "Sinyal Gym Hilang?", sub: "Aplikasi loading terus, set keburu lupa.", icon: (s) => <WifiOff size={s} />, prop: (T, at) => <Spinner T={T} at={at} /> },
  { at: 11.2, out: 14.3, title: "Lupa Beban Minggu Lalu?", sub: "Tiap sesi mulai nebak dari nol.", icon: (s) => <ForgotWeight size={s} />, prop: (T, at) => <Unknown T={T} at={at} /> },
  { at: 14.45, out: 17.9, title: "Progres Nggak Kelihatan?", sub: "Rajin latihan, tapi naik atau nggak?", icon: (s) => <FlatChart size={s} />, prop: (T, at) => <FlatLine T={T} at={at} /> },
];

/**
 * Act one: four problems, one at a time (icon, line, the detail that makes it real), then
 * gathered into one list that snaps and bursts (the burst itself is HookParticles).
 */
export function ProblemAct({ T }: { T: number }) {
  if (T > 19.1) return null;
  const snap = T < 18.65 ? 1 : T < 18.8 ? lerp(1, 1.06, p(T, 18.65, 18.8, OUT)) : lerp(1.06, 0.9, p(T, 18.8, 18.92, IN_OUT));
  const alive = 1 - p(T, 18.88, 19.0, (n) => n);
  return (
    <>
      {PROBLEMS.map((q, i) => {
        if (T < q.at - 0.1 || T > q.out + 0.6) return null;
        const k = p(T, q.at, q.at + 0.6, OUT);
        const pop = p(T, q.at, q.at + 0.42, OUT);
        const gone = p(T, q.out, q.out + 0.5, IN_OUT);
        return (
          <div key={q.title} style={{ position: "absolute", inset: 0, opacity: 1 - gone, transform: `translateY(${gone * -120}px)` }}>
            {q.prop(T, q.at)}
            <div style={{ position: "absolute", left: 0, right: 0, top: 470, textAlign: "center" }}>
              <div
                style={{
                  display: "inline-block",
                  color: "#fff",
                  transform: `translateY(${(1 - pop) * 50}px) scale(${0.55 + 0.45 * pop}) rotate(${(1 - pop) * (i % 2 ? 14 : -14)}deg)`,
                  filter: "drop-shadow(0 0 18px rgba(255,255,255,0.35))",
                  opacity: Math.min(1, pop * 1.5),
                }}
              >
                {q.icon(190)}
              </div>
            </div>
            <div style={{ position: "absolute", left: 50, right: 50, top: 720, textAlign: "center", overflow: "hidden", paddingBottom: 14 }}>
              <div style={{ fontFamily: SANS, fontSize: q.title.length > 20 ? 74 : 100, fontWeight: 800, letterSpacing: "-0.04em", color: "#fff", whiteSpace: "nowrap", transform: `translateY(${(1 - k) * 105}%)` }}>
                {q.title}
              </div>
            </div>
            <div
              style={{
                position: "absolute",
                left: 80,
                right: 80,
                top: 880,
                textAlign: "center",
                fontFamily: SANS,
                fontSize: 42,
                fontWeight: 500,
                color: C.muted,
                opacity: p(T, q.at + 0.35, q.at + 0.9),
                transform: `translateY(${(1 - p(T, q.at + 0.35, q.at + 0.9)) * 24}px)`,
              }}
            >
              {q.sub}
            </div>
          </div>
        );
      })}
      {/* The recap: all four as one list, the moment before it breaks. */}
      {T > 17.9 && (
        <div style={{ position: "absolute", inset: 0, opacity: alive, transform: `scale(${snap})` }}>
          {PROBLEMS.map((q, i) => {
            const k = p(T, 18.0 + i * 0.09, 18.45 + i * 0.09, OUT);
            return (
              <div
                key={q.title}
                style={{
                  position: "absolute",
                  left: 150,
                  top: RECAP_ROWS[i],
                  height: 130,
                  display: "flex",
                  alignItems: "center",
                  gap: 36,
                  color: "#fff",
                  opacity: k,
                  transform: `translateX(${(1 - k) * -60}px)`,
                }}
              >
                <div style={{ width: 110, display: "grid", placeItems: "center" }}>{q.icon(104)}</div>
                <div style={{ fontFamily: SANS, fontSize: 58, fontWeight: 800, letterSpacing: "-0.03em" }}>{q.title}</div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
