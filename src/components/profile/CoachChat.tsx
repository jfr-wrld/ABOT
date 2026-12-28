"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp } from "@/components/icons";
import { Sheet } from "@/components/ui/Sheet";
import { useWorkoutStore } from "@/store/useWorkoutStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useAllExercises } from "@/store/useExerciseStore";
import { useT } from "@/i18n";
import { answer, type Reply } from "@/lib/coach/chat";
import type { Intent } from "@/lib/coach/intents";

export default function CoachChat({close}: {close: () => void}) {
  const t = useT();
  const sessions = useWorkoutStore(s=>s.sessions);
  const {byId} = useAllExercises();
  const settings = useSettingsStore();
  const [messages,setMessages] = useState<(Reply & {question:string})[]>([]);
  const [input,setInput] = useState("");
  const [exercise,setExercise] = useState<string>();
  const bottom = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  useEffect(()=>{ bottom.current?.scrollIntoView({block:"nearest"}); },[last]);
  function send(question:string, intent?:Intent, selected = exercise) {
    if (!question.trim()) return;
    const reply = answer({t, sessions, byId, unit:settings.weightUnit, now:Date.now(),
      firstDay:settings.firstDayOfWeek, goal:settings.weeklyGoal},question,selected,intent,last?.intent);
    setMessages(old=>[...old.slice(-11),{question,...reply}]);
    setInput("");
    setExercise(reply.exercise);
  }
  const prompts: [Intent,string][] = [
    ["week",t("My week")], ["latest",t("Last workout")], ["compare",t("Compare sessions")],
    ["next",t("Next target")], ["vision",t("Vision results")],
  ];
  return <Sheet open onClose={close} title={t("Ask Coach")} footer={
    <form onSubmit={e=>{e.preventDefault();send(input.trim());}}>
      {exercise && byId[exercise] && <button type="button" className="min-h-11 max-w-full truncate text-sm text-accent-text"
        onClick={()=>setExercise(undefined)}>{byId[exercise].name} · {t("Clear selection")}</button>}
      <div className="flex gap-2">
        <input className="min-w-0 flex-1 rounded-xl bg-well px-3 text-base" maxLength={240} autoComplete="off" spellCheck={false}
          placeholder={t("Ask about training")} aria-label={t("Ask about training")} value={input} onChange={e=>setInput(e.target.value)} />
        <button className="grid size-11 place-items-center rounded-full bg-accent text-on-accent disabled:opacity-50"
          disabled={!input.trim()} type="submit" aria-label={t("Send question")}><ArrowUp aria-hidden="true" size={20}/></button>
      </div>
    </form>}>
    <p className="text-xs text-text-muted">{t("On this device · Chat clears when closed")}</p>
    <div role="log" aria-label={t("Ask Coach")} className="space-y-4">
      {messages.map((m,i)=><div key={i} className="mt-3 text-sm [overflow-wrap:anywhere]">
        <p className="ml-auto mb-3 w-fit max-w-[90%] rounded-xl bg-surface-2 px-3 py-2 font-semibold">{m.question}</p>
        <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
        {m.sources?.map(s=><Link key={s.id} href={"/history?id="+encodeURIComponent(s.id)}
          className="mr-3 inline-flex min-h-11 items-center text-accent-text underline">{t("View workout")} · {new Date(s.startedAt).toLocaleDateString(t.locale)}</Link>)}
      </div>)}
    </div>
    {last?.choices ? <select className="mt-2 h-12 w-full rounded-xl bg-well px-2" value="" aria-label={t("Which exercise?")}
      onChange={e=>{const id=e.target.value; if(byId[id]) send(byId[id].name,last.intent,id);}}>
      <option value="" disabled>{t("Which exercise?")}</option>
      {last.choices.map(id=><option key={id} value={id}>{byId[id]?.name}</option>)}
    </select> : null}
    <div className="mt-3 flex flex-wrap gap-2">
      {prompts.map(([kind,text])=><button key={kind} type="button"
        className="min-h-11 rounded-xl border border-line px-3 text-sm font-semibold"
        onClick={()=>send(text,kind,kind==="week" || kind==="latest" ? "" : exercise)}>{text}</button>)}
    </div>
    <div ref={bottom}/>
  </Sheet>;
}
