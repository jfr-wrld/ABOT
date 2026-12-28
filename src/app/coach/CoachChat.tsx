"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CoachResult } from "./CoachResult";
import { SquarePlus, ArrowLeft, ArrowUp, CalendarDays, Camera, ChevronRight, Dumbbell, ListChecks, MoreHorizontal, TrendingUp, X } from "@/components/icons";
import { useRouter } from "next/navigation";
import { useNow } from "@/lib/useNow";
import { hasPrevious } from "@/lib/nav-memory";
import { CoachMark } from "@/components/layout/CoachFab";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useAllExercises } from "@/store/useExerciseStore";
import { useT } from "@/i18n";
import { answer, type Reply } from "@/lib/coach/chat";
import type { Intent } from "@/lib/coach/intents";

const tones = {week:"text-warmup",latest:"text-caution",compare:"text-text",next:"text-pr",vision:"text-warmup"};
const icons = {week:CalendarDays, latest:Dumbbell, compare:TrendingUp, next:ListChecks, vision:Camera};

export default function CoachChat() {
  const router = useRouter();
  const now = useNow(60_000);
  const t = useT();
  const sessions = useWorkoutStore(s=>s.sessions);
  const {byId} = useAllExercises();
  const settings = useSettingsStore();
  const [messages,setMessages] = useState<(Reply & {question:string})[]>([]);
  const [input,setInput] = useState("");
  const [exercise,setExercise] = useState<string>();
  const [more,setMore] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  useEffect(() => {
    const el = thread.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last, more]);
  function send(question:string, intent?:Intent, selected = exercise) {
    if (!question.trim()) return;
    const reply = answer({t, sessions, byId, unit:settings.weightUnit, now,
      firstDay:settings.firstDayOfWeek, goal:settings.weeklyGoal},question,selected,intent,last?.intent);
    setMessages(old=>[...old.slice(-11),{question,...reply}]);
    setMore(false);
    setInput("");
    setExercise(reply.exercise);
  }
  const prompts: [Intent,string][] = [
    ["week",t("My week")], ["latest",t("Last workout")], ["compare",t("Compare sessions")],
    ["next",t("Next target")], ["vision",t("Vision results")],
  ];
  const hasVision = useMemo(() => exercise && sessions.some(s => s.status === "completed" &&
    s.exercises.some(b => b.exerciseId === exercise &&
      b.sets.some(r => r.completed && r.vision && r.vision.detected === r.reps))), [exercise,sessions]);
  const suggestions: Intent[] = exercise ? ["next",hasVision ? "vision" : "week"] : ["compare","next"];
  const compact = last && !more;
  return <main aria-labelledby="coach-title" className="flex h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--live-bar,0px)-16px)] flex-col">
    <header className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3">
      <button type="button" className="glass-icon grid size-11 place-items-center rounded-full" aria-label={t("Go back")}
        onClick={()=>hasPrevious() ? router.back() : router.replace("/")}><ArrowLeft size={21} aria-hidden="true" /></button>
      <h1 className="text-lg font-bold" id="coach-title">ABOT Coach</h1>
      <button type="button" disabled={!last && !input} aria-label={t("New chat")} title={t("New chat")}
        className="glass-icon grid size-11 place-items-center rounded-full disabled:opacity-40"
        onClick={()=>{setInput(""); setExercise(undefined); setMessages([]); setMore(false);}}>
        <SquarePlus size={21} aria-hidden="true" />
      </button>
    </header>
    <div ref={thread} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
      {!last && <div className="mb-6 mt-[clamp(1rem,7dvh,5rem)] text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-accent shadow-lg"><CoachMark /></div>
        <h2 className="mt-4 text-2xl font-bold tracking-tight">{t("What are we working on?")}</h2>
      </div>}

    <div role="log" aria-label={t("Ask Coach")} className="space-y-6">
      {messages.map((m,i)=><div key={i} className="mt-3 text-sm [overflow-wrap:anywhere]">
        <p className="ml-auto mb-3 w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-surface-2 px-4 py-3 font-semibold">{m.question}</p>
        <CoachResult reply={m} />
      </div>)}
    </div>
    {last?.choices ? <select className="mt-2 h-12 w-full rounded-xl bg-well px-2" value="" aria-label={t("Which exercise?")}
      onChange={e=>{const id=e.target.value; if(byId[id]) send(byId[id].name,last.intent,id);}}>
      <option value="" disabled>{t("Which exercise?")}</option>
      {last.choices.map(id=><option key={id} value={id}>{byId[id]?.name}</option>)}
    </select> : null}
    {!last?.choices && <div className={compact ? "mt-3 flex items-center gap-2 pb-1" : "divide-y divide-line"}>
      {prompts.filter(([kind])=>!compact || suggestions.includes(kind)).map(([kind,text])=>{
        const Icon = icons[kind];
        return <button key={kind} type="button"
          className={compact ? "min-h-11 min-w-0 flex-1 rounded-xl bg-surface-2 px-1 text-sm font-semibold" :
            "flex min-h-14 w-full items-center gap-3 text-left font-semibold"}
          onClick={()=>send(text,kind,kind==="week" || kind==="latest" ? "" : exercise)}>
          {!compact && <span className={`grid size-9 place-items-center rounded-xl bg-surface shadow-sm ${tones[kind]}`}><Icon size={20} aria-hidden="true" /></span>}
          {text}
          {!compact && <ChevronRight size={17} aria-hidden="true" className="ml-auto text-text-muted" />}
        </button>;
      })}
      {compact && <button type="button" className="raised grid size-11 place-items-center rounded-xl"
        aria-label={t("Show more")} onClick={()=>setMore(true)}><MoreHorizontal size={20} aria-hidden="true" /></button>}
    </div>}
    </div>
    <footer className="shrink-0 border-t border-line bg-bg px-4 pt-2">
    <form onSubmit={e=>{e.preventDefault();send(input.trim());}}>
      {exercise && byId[exercise] && <button type="button" aria-label={t("Clear selection")} className="flex min-h-11 max-w-full items-center gap-2 text-sm font-semibold"
        onClick={()=>{setExercise(undefined);setMore(false);}}><span className="truncate">{byId[exercise].name}</span><X size={16} aria-hidden="true" className="shrink-0" /></button>}
      <div className="flex items-center gap-2 rounded-[28px] bg-surface p-1 shadow-sm ring-1 ring-line focus-within:ring-1 focus-within:ring-text-muted">
        <input className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base outline-none" maxLength={240} autoComplete="off" spellCheck={false}
          placeholder={t("Ask about training")} aria-label={t("Ask about training")} value={input} onChange={e=>setInput(e.target.value)} />
        <button className="grid size-11 place-items-center rounded-full bg-accent text-on-accent disabled:opacity-50"
          disabled={!input.trim()} type="submit" aria-label={t("Send question")}><ArrowUp aria-hidden="true" size={20}/></button>
      </div>
    </form>
      {!last && <p className="mt-2 text-center text-xs text-text-muted">{t("On this device · Chat clears when closed")}</p>}
    </footer>
  </main>;
}
