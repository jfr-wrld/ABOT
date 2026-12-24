"use client";

import { useDeferredValue, useMemo } from "react";
import { useSessionState } from "@/lib/useSessionState";
import { useSyncStore } from "@/store/useSyncStore";
import { periodTotals } from "@/lib/progress";
import { formatVolume } from "@/lib/units";
import { formatDuration } from "@/lib/calc";
import Link from "next/link";
import { Dumbbell, Plus, Search } from "@/components/icons";
import { historyEditPath } from "@/lib/routes";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useLocationStore } from "@/store/useLocationStore";
import { useAllExercises } from "@/store/useExerciseStore";
import { HydrationGate } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/Select";
import { RecentCard } from "@/components/home/HomeDashboard";
import { dayKey } from "@/lib/bodyweight";
import { startOfWeek } from "@/lib/analytics";
import { byMonth, filterHistory, focusesIn } from "@/lib/history-search";
import { prCounts } from "@/lib/home";
import { feedback } from "@/lib/feedback";
import { useNow } from "@/lib/useNow";
import type { FocusLabel } from "@/lib/training-focus";
import { useT } from "@/i18n";
import { Button } from "@/components/ui/Button";
import { EmptyArt } from "@/components/ui/EmptyArt";

/** Rows drawn at first and per "Show more": a long log stays quick to open. */
const PAGE = 30;

export default function AllWorkoutsPage() {
  const owner = useSyncStore(s => s.userId) ?? "local";
  return (
    <HydrationGate>
      <AllWorkouts key={owner} prefix={"abot.history." + owner + "."} />
    </HydrationGate>
  );
}

/**
 * Every finished workout, searchable by workout or exercise name and filtered by the day's focus
 * and gym. Home lists the last ten; the whole log lives on the phone, free and without a limit.
 */
function AllWorkouts({prefix}: {prefix: string}) {
  const t = useT();
  const sessions = useWorkoutStore((s) => s.sessions);
  const unit = useSettingsStore((s) => s.weightUnit);
  const locations = useLocationStore((s) => s.locations);
  const { byId } = useAllExercises();
  const now = useNow(60_000);
  const [query, setQuery] = useSessionState(prefix + "query", "");
  const search = useDeferredValue(query);
  const [focus, setFocus] = useSessionState<FocusLabel | "">(prefix + "focus", "");
  const [gym, setGym] = useSessionState(prefix + "gym", "");
  const firstDay = useSettingsStore(s => s.firstDayOfWeek);
  const [from, setFrom] = useSessionState(prefix + "from", "");
  const [until, setUntil] = useSessionState(prefix + "until", "");
  const invalid = !!from && !!until && from > until;
  const [shown, setShown] = useSessionState(prefix + "shown", PAGE);

  const focuses = useMemo(() => focusesIn(sessions, byId), [sessions, byId]);
  const gyms = useMemo(() => {
    const used = new Set(sessions.map((s) => s.locationId).filter(Boolean));
    return locations.filter((l) => used.has(l.id));
  }, [sessions, locations]);
  const found = useMemo(() => filterHistory(sessions, byId, { query: search, focus, gym, from, until }), [sessions, byId, search, focus, gym, from, until]);
  const page = useMemo(() => found.slice(0, shown), [found, shown]);
  const prs = useMemo(() => prCounts(page, sessions, byId), [page, sessions, byId]);
  const total = sessions.filter((s) => s.status === "completed").length;
  const filtered = !!(search.trim() || focus || gym || from || until);

  const totals = useMemo(() => filtered && found.length
    ? periodTotals(found, -Infinity, Infinity, byId) : null, [filtered, found, byId]);

  function reset() {
    setQuery("");
    setFocus("");
    setGym("");
    setFrom("");
    setUntil("");
    setShown(PAGE);
  }

  return (
    <main className="flex flex-1 flex-col pb-6">
      <PageHeader title={t("All workouts")} back={{ href: "/", label: t("Home") }} />
      {/* A workout done without the app (a forgotten phone, a gym without signal) still counts. */}
      <Link href={historyEditPath()} className="section-link mx-4 -mb-2 flex min-h-11 w-fit items-center gap-1.5">
        <Plus aria-hidden="true" size={16} />
        {t("Log a past workout")}
      </Link>

      <div className="flex flex-col gap-2 px-4 pt-4">
        <label htmlFor="history-search" className="sr-only">
          {t("Search workouts")}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder={t("Workout, exercise or notes")}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 search-pill px-3 text-base placeholder:text-text-muted"
          />
        </div>

        {focuses.length > 1 && (
          <div role="group" aria-label={t("Filter by focus")} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5">
            {(["", ...focuses] as const).map((f) => (
              <button
                key={f || "all"}
                type="button"
                aria-pressed={focus === f}
                onClick={() => {
                  if (focus !== f) feedback.tick();
                  setFocus(f);
                  setShown(PAGE);
                }}
                className={`chip tap h-11 shrink-0 rounded-full border px-4 text-xs font-semibold ${
                  focus === f ? "border-accent bg-accent text-on-accent" : "border-ink/[0.12] text-text-muted hover:border-ink/25 hover:text-text"
                }`}
              >
                {f ? t(f) : t("All")}
              </button>
            ))}
          </div>
        )}

        {gyms.length > 1 && (
          <>
            <label htmlFor="history-gym" className="sr-only">
              {t("Gym")}
            </label>
            <Select
              id="history-gym"
              value={gym}
              onChange={(v) => {
                setGym(v);
                setShown(PAGE);
              }}
              options={[{ value: "", label: t("All gyms") }, ...gyms.map((g) => ({ value: g.id, label: g.name }))]}
            />
          </>
        )}

        <details open={!!(from || until) || undefined}>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
            {t("Date range")}{(from || until) && <span className="num ml-2 text-xs">{from || "…"} → {until || "…"}</span>}
          </summary>
          <div className="grid grid-cols-2 gap-2 text-xs text-text-muted">
            <label>{t("Start date")}
              <input type="date" className="mt-1 h-11 w-full min-w-0 rounded-xl bg-well px-2 text-sm text-text shadow-[var(--sink)]"
                value={from} aria-invalid={invalid} onChange={e => { setFrom(e.target.value); setShown(PAGE); }} />
            </label>
            <label>{t("End date")}
              <input type="date" className="mt-1 h-11 w-full min-w-0 rounded-xl bg-well px-2 text-sm text-text shadow-[var(--sink)]"
                value={until} aria-invalid={invalid} onChange={e => { setUntil(e.target.value); setShown(PAGE); }} />
            </label>
            <Button onClick={() => { setFrom(dayKey(startOfWeek(now, firstDay))); setUntil(dayKey(now)); setShown(PAGE); }}>{t("This week")}</Button>
            <Button onClick={() => {
              const start = new Date(now);
              start.setDate(start.getDate()-29);
              setFrom(dayKey(start.getTime())); setUntil(dayKey(now)); setShown(PAGE);
            }}>{t("Last 30 days")}</Button>
          </div>
        </details>
        <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted" role="status">
          {filtered ? t("{n} of {total} workouts", { n: found.length, total }) : t.n(total, "{n} workout", "{n} workouts")}
        </p>
        {filtered && <button className="min-h-11 text-sm font-semibold underline" onClick={reset}>{t("Clear filters")}</button>}
        </div>
      </div>

      {totals && <dl aria-label={t("Matching workout totals")} className="mx-4 mt-2 grid grid-cols-3 divide-x divide-line rounded-xl bg-well py-3 text-center shadow-[var(--sink)]">
        {[[t("Volume"),formatVolume(totals.volumeKg,unit)], [t("Sets"),totals.sets], [t("Time"),formatDuration(totals.durationSec,t)]].map(([label,value]) =>
          <div key={label} className="min-w-0 px-1">
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="num text-sm font-bold wrap-anywhere">{value}</dd>
          </div>)}
      </dl>}
      {invalid ? <p role="alert" className="px-4 py-3 text-sm">{t("End date must be on or after start date.")}</p> : found.length === 0 ? (
        <div className="mx-4 mt-3 flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-6 text-center">
          <EmptyArt icon={total === 0 ? Dumbbell : Search} />
          <p className="text-sm text-text-muted">{total === 0 ? t("No workouts yet.") : t("No workout matches. Try another name, or clear the filters.")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 px-4 pt-3">
          {byMonth(page).map((g) => (
            <section key={g.month} aria-labelledby={`m-${g.month}`} className="flex flex-col gap-2">
              <h2 id={`m-${g.month}`} className="section-title">
                {new Date(g.month).toLocaleDateString(t.locale, { month: "long", year: "numeric" })}
              </h2>
              <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border bg-surface">
                {g.sessions.map((s, i) => (
                  <RecentCard fromHistory key={s.id} session={s} pr={prs[s.id] ?? 0} unit={unit} byId={byId} now={now} order={i} />
                ))}
              </ul>
            </section>
          ))}
          {found.length > shown && (
            <button
              type="button"
              onClick={() => setShown(shown + PAGE)}
              className="min-h-11 rounded-xl border border-ink/[0.12] text-sm font-semibold text-text-muted transition-colors hover:border-ink/25 hover:text-text"
            >
              {t("Show {n} more", { n: Math.min(PAGE, found.length - shown) })}
            </button>
          )}
        </div>
      )}
    </main>
  );
}
