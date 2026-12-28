import Link from "next/link";
import { ExerciseThumb } from "@/components/exercise/ExerciseThumb";
import { useAllExercises } from "@/store/useExerciseStore";
import { CalendarCheck, ChevronRight, Dumbbell, Gauge, Repeat, Timer, TrendingUp, type IconComponent } from "@/components/icons";
import { VisionDetails } from "@/components/workout/VisionDetails";
import { useT } from "@/i18n";
import { duration } from "@/lib/vision/analysis";
import type { Reply } from "@/lib/coach/chat";

function Bar({ value, max, muted = false }: {value:number; max:number; muted?:boolean}) {
  if (!max) return null;
  return <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-well">
    <div className={`h-full rounded-full ${muted ? "bg-text-muted" : "bg-accent"}`}
      style={{width: (100 * value / max) + "%"}} />
  </div>;
}

function Metric({ icon: Icon, label, value }: { icon: IconComponent; label:string; value:string | number }) {
  return <div className="min-w-0 flex-1 text-center">
    <dt className="text-xs text-text-muted"><Icon size={19} aria-hidden="true" className="mx-auto mb-1 text-warmup" />{label}</dt>
    <dd className="num text-xl font-bold">{value}</dd>
  </div>;
}

export function CoachResult({reply}: {reply: Reply}) {
  const t = useT();
  const {week, workout, target, vision, comparison, sources} = reply;
  const {byId} = useAllExercises();
  const exercise = reply.exercise ? byId[reply.exercise] : undefined;
  const title = comparison?.title ?? target?.name ?? vision?.name;
  const date = (time:number) => new Date(time).toLocaleDateString(t.locale,{day:"numeric",month:"short",year:"numeric"});
  const links = sources?.map((s,i)=><Link key={s.id} href={"/history?id="+encodeURIComponent(s.id)}
    className="flex min-h-11 items-center gap-2 border-t border-line py-2 text-sm">
    <span className="min-w-0 flex-1">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-text-muted">{date(s.startedAt)}</span>
        <strong className="num">{comparison ? comparison.totals[i] : t("View workout")}</strong>
      </span>
      {comparison && <>
        <Bar value={comparison.volumes[i]} max={Math.max(...comparison.volumes)} muted={i>0} />
        <span className="num mt-1 block text-xs">{comparison.sets[i]}</span>
      </>}
    </span>
    <ChevronRight size={16} aria-hidden="true" />
  </Link>);
  if (!week && !workout && !target && !vision && !comparison)
    return <><p className="whitespace-pre-line leading-relaxed">{reply.text}</p>{links}</>;
  return <section className="panel space-y-3 px-4 py-3">
    {title && <div className="flex items-center gap-3">
      {exercise && <ExerciseThumb exercise={exercise} size={48}/>}
      <h3 className="min-w-0 text-base font-bold">{title}</h3>
    </div>}
    {week && <>
      <div className="flex items-baseline justify-between">
        <h3 className="flex items-center gap-2 font-semibold"><CalendarCheck size={20} aria-hidden="true" className="text-warmup"/>{t("Training days")}</h3>
        <strong className="num text-2xl">{week.days}{!!week.goal && <span className="text-base text-text-muted"> / {week.goal}</span>}</strong>
      </div>
      {!!week.goal && <div className="flex gap-1" aria-hidden="true">{Array.from({length:week.goal},(_,i)=>
        <span key={i} className={`h-2 flex-1 rounded-full ${i<week.days?"bg-accent":"bg-well"}`} />)}</div>}
      {week.rows.map((r,i)=><div key={i}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs">{i ? t("Last week") : t("This week")} · {t.n(r.sets,"{n} set","{n} sets")}</span>
          <strong className="num">{r.volume}</strong>
        </div>
        <Bar value={r.kg} max={Math.max(...week.rows.map(w=>w.kg))} muted={i>0}/>
      </div>)}
    </>}
    {workout && <>
      <div className="flex items-baseline justify-between"><h3 className="flex items-center gap-2 font-semibold"><Dumbbell size={20} aria-hidden="true" />{t("Work volume")}</h3><strong className="num text-2xl">{workout.volume}</strong></div>
      <ul className="divide-y divide-line">{workout.rows.map((r,i)=><li key={i} className="flex items-center justify-between gap-3 py-2">
        <span className="flex min-w-0 items-center gap-2">{byId[r.id] && <ExerciseThumb exercise={byId[r.id]} size={36} />}{r.name}</span><strong className="num shrink-0">{t.n(r.count,"{n} set","{n} sets")}</strong>
      </li>)}</ul>
    </>}
    {target && <>

      <div><p className="flex items-center gap-1 text-xs text-text-muted"><TrendingUp size={16} aria-hidden="true" />{t("Suggested next set")}</p><strong className="num text-3xl">{target.value}</strong></div>
      <details className="border-t border-line">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t("Why this target?")}</summary>
        <p className="pb-2">{target.why}</p>{links}
      </details>
    </>}
    {comparison && <>

      {comparison.delta && <p className="num font-semibold">{comparison.delta}</p>}
    </>}
    {vision && <>
      <dl className="flex items-start divide-x divide-line">
        <Metric icon={Repeat} label={t("Reps")} value={vision.data.detected} />
        <Metric icon={Gauge} label={t("Average range")} value={vision.data.range+"°"} />
        <Metric icon={Timer} label={t("s/rep")} value={(duration(vision.data)/1000).toLocaleString(t.locale,{maximumFractionDigits:2})} />
      </dl>
      <VisionDetails result={vision.data} review />
    </>}
    {!target && links}
    {comparison?.note && <p className="text-xs text-text-muted">{comparison.note}</p>}
  </section>;
}
