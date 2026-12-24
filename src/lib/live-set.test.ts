import { describe, expect, it } from "vitest";
import type { SessionExercise, WorkoutSession, WorkoutSet } from "@/types/workout";
import { liveSet, setProgress } from "./live-set";

const set = (completed: boolean, type: WorkoutSet["type"] = "normal"): WorkoutSet => ({
  id: Math.random().toString(36),
  type,
  weightKg: 60,
  reps: 8,
  rpe: null,
  completed,
});
const exercise = (id: string, sets: WorkoutSet[]): SessionExercise => ({ id, exerciseId: id, sets, restSeconds: 90 });
const session = (exercises: SessionExercise[]): WorkoutSession => ({ id: "w", name: "Push", startedAt: 0, status: "active", exercises });

describe("liveSet", () => {
  it("is the first set not done, counted without warm-ups", () => {
    const s = session([
      exercise("bench", [set(true, "warmup"), set(true), set(false), set(false)]),
      exercise("row", [set(false)]),
    ]);
    const live = liveSet(s)!;
    expect(live.exercise.id).toBe("bench");
    expect(live.number).toBe(2);
    expect(live.of).toBe(3);
    expect(live.last).toBe(s.exercises[0]!.sets[1]);
  });

  it("moves to the next exercise once one is finished", () => {
    const s = session([exercise("bench", [set(true)]), exercise("row", [set(false, "warmup"), set(false)])]);
    expect(liveSet(s)).toMatchObject({ number: null, of: 1, exercise: { id: "row" } });
  });

  it("uses the matching historical set before today's previous set", () => {
    const active = session([exercise("bench", [set(true), { ...set(false), weightKg: null, reps: null }])]);
    const history = { ...session([exercise("bench", [
      { ...set(true), weightKg: 40, reps: 12 },
      { ...set(true), weightKg: 50, reps: 10 },
      { ...set(true), weightKg: 70, reps: 6 },
    ])]), id: "past", status: "completed" as const };
    expect(liveSet(active, [history])?.last).toMatchObject({ weightKg: 50, reps: 10 });
  });

  it("starts the next exercise at its own first historical set", () => {
    const active = session([exercise("bench", [{ ...set(true), weightKg: 100, reps: 3 }]), exercise("row", [{ ...set(false), weightKg: null, reps: null }])]);
    const history = { ...session([exercise("row", [{ ...set(true), weightKg: 25, reps: 12 }, { ...set(true), weightKg: 35, reps: 6 }])]), id: "past", status: "completed" as const };
    expect(liveSet(active, [history])?.last).toMatchObject({ weightKg: 25, reps: 12 });
    expect(liveSet(active, [])?.last).toBeNull();
  });

  it("is null when every set is done or there is nothing yet", () => {
    expect(liveSet(session([exercise("bench", [set(true)])]))).toBeNull();
    expect(liveSet(session([]))).toBeNull();
  });
});

describe("setProgress", () => {
  it("counts every set, warm-ups included", () => {
    const s = session([exercise("bench", [set(true, "warmup"), set(true), set(false)]), exercise("row", [set(false)])]);
    expect(setProgress(s)).toEqual({ done: 2, total: 4 });
  });
});

it("uses original routine order with legacy history and keeps warmups separate", () => {
  const heavy = {...exercise("press",[set(false)]),id:"a",routineBlockId:"a",routineOrder:0};
  const light = {...heavy,id:"b",routineBlockId:"b",routineOrder:1};
  const active = {...session([light,heavy]),routineId:"r"};
  const past = {...session([exercise("press",[
    {...set(true,"warmup"),weightKg:30}, {...set(true),weightKg:80}, {...set(true),weightKg:55},
  ])]),id:"old",status:"completed" as const};
  expect(liveSet(active,[past])?.last?.weightKg).toBe(55);
});

it("does not borrow a sibling block when a linked visit skipped this block", () => {
  const heavy = {...exercise("press",[set(true)]),id:"a",routineBlockId:"a"};
  const light = {...heavy,id:"b",routineBlockId:"b",sets:[set(false)]};
  const active = {...session([light,heavy]),routineId:"r"};
  const past = {...session([heavy]),routineId:"r",id:"old",status:"completed" as const};
  expect(liveSet(active,[past])?.last).toBeNull();
});

it("uses the same routine and machine location even with a newer unrelated visit", () => {
  const block = {...exercise("press",[set(false)]),routineBlockId:"a"};
  const active = {...session([block]),startedAt:10,routineId:"r",locationId:"A"};
  const visit = (startedAt:number,routineId:string,locationId:string) => ({
    ...active,id:String(startedAt),status:"completed" as const,startedAt,routineId,locationId,
    exercises:[{...block,sets:[{...set(true),weightKg:startedAt*10}]}],
  });
  const visits = [visit(1,"r","A"),visit(2,"other","A"),visit(3,"r","B"),visit(11,"r","A")];
  expect(liveSet(active,visits,{byId:{press:{id:"press",isMachineDependent:true} as import("@/types/workout").Exercise}})?.last?.weightKg).toBe(10);
});
