import { it, expect } from "vitest";
import { SEED_EXERCISES } from "@/data/exercises";
import { makeT } from "@/i18n";
import { answer, type Context } from "./chat";
import { classify } from "./intents";
import type {WorkoutSession} from "@/types/workout";

const now = new Date(2026,11,24,12).getTime();
const byId = Object.fromEntries(SEED_EXERCISES.map(ex=>[ex.id,ex]));
const log = (days:number, exerciseId="bench-press-barbell", reps=8): WorkoutSession => ({
  id:String(days),status:"completed",startedAt:now-days*86400000,finishedAt:now-days*86400000+60000,name:"test",
  exercises:[{id:"e",exerciseId,restSeconds:60,sets:[{id:"a",type:"normal",reps,weightKg:40,rpe:8,completed:true}]}],
});
function context(...sessions: WorkoutSession[]):Context {
  return {sessions,byId,t:makeT("en"),now,unit:"kg",firstDay:1,goal:3};
}

it.each([
  ["gimana progres bench press?", "compare"], ["berapa volume minggu ini?", "week"],
  ["hasil vision terakhir", "vision"], ["target berikutnya?", "next"],
  ["ringkasan sesi terakhir", "latest"], ["my week", "week"], ["compare sessions", "compare"],
  ["how was my form?", "vision"], ["next target","next"], ["last workout","latest"],
  ["rekomendasi beban selanjutnya","next"], ["what is the weather?",undefined],
])("recognizes %s", (q,expected)=>expect(classify(q)).toBe(expected));

it("counts separate days and uses only completed sessions in range",()=>{
  const c = context(log(0),log(0),log(1),log(-1),{...log(2),status:"discarded"},log(7));
  expect(answer(c,"minggu ini").text).toContain("2/3 training days · 3 sets · 960 kg");
});
it("compares the last two visits by date, disambiguates names and follows up",()=>{
  const c=context(log(2),log(0,"bench-press-barbell",10),log(3,"bench-press-dumbbell"));
  const prompt=answer(c,"progres bench press");
  expect(prompt.choices).toHaveLength(2);
  const r=answer(c,"bench press barbell","bench-press-barbell",prompt.intent);
  expect(r.sources?.map(s=>s.id)).toEqual(["0","2"]);
  expect(r.text).toContain("400 kg");
  expect(r.text).toContain("320 kg");
  expect(answer(c,"target berikutnya",r.exercise).text).toContain("Suggested next set");
});
it("keeps machine comparisons within one gym and never merges repeated blocks for targets",()=>{
  const a={...log(0,"chest-press-machine"),locationId:"a"};
  const b={...log(1,"chest-press-machine"),locationId:"b"};
  expect(answer(context(a,b),"compare chest press").sources).toHaveLength(1);
  expect(answer(context({...a,exercises:[...a.exercises,...a.exercises]}),"next target chest press").text).toContain("individual blocks");
});
it("supports empty data and keeps symptom questions out of load suggestions",()=>{
  expect(answer(context(),"progress").text).toContain("Finish a workout");
  expect(answer(context(log(1)),"sakit saat bench press, naik beban?").text).toContain("healthcare");
});
it("reads only completed Vision sets and handles older aggregates",()=>{
  const s=log(1);
  const r=s.exercises[0].sets[0];
  r.vision={detected:8,spread:5,range:96,outMs:400,backMs:600};
  expect(answer(context(s),"vision").text).toContain("96°");
  r.completed=false;
  expect(answer(context(s),"vision").text).toContain("No confirmed");
});

it("keeps the pending target request when the user types the exercise instead of tapping it",()=>{
  const c=context(log(1));
  const pending=answer(c,"next target");
  expect(answer(c,"bench press",undefined,undefined,pending.intent).text).toContain("Suggested next set");
});

it("does not apply the previously selected movement to an unlogged exercise",()=>{
  const c=context(log(1));
  expect(answer(c,"next target goblet squat","bench-press-barbell").text).toContain("No matching workout");
});
