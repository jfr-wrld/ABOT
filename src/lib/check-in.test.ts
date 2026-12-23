import { it, expect } from "vitest";
import { normalizeCheckIn, checkInToday, trainingChoice, weeklyChallenge } from "./check-in";
import type { WorkoutSession } from "@/types/workout";

const now = new Date(2026,10,18,10).getTime();
it("uses only complete, current check-ins and never promotes a low energy day", () => {
  const raw = { sleep: 2, energy: 1, soreness: 1, at: now };
  const saved = normalizeCheckIn(raw);
  expect(checkInToday(saved, now)).toEqual(raw);
  expect(checkInToday(saved, now + 86400000)).toBeNull();
  expect(normalizeCheckIn({ ...raw, energy: "2" })).toBeNull();
  expect(trainingChoice(saved!)).toBe("lighter");
  expect(trainingChoice({ ...saved!, soreness: 3 })).toBe("rest");
  expect(trainingChoice({ ...saved!, energy: 3 })).toBe("usual");
});

it("counts a day once, skips warm-up only sessions, and separates milestones from weekly goals", () => {
  const log = (at: number, warm = false): WorkoutSession => ({
    id: String(at), name:"Test", startedAt:at, status:"completed",
    exercises:[{id:"a",exerciseId:"bench",restSeconds:60,sets:[{id:"s",completed:true,weightKg:40,reps:5,rpe:null,type:warm?"warmup":"normal"}]}],
  });
  expect(weeklyChallenge([log(now),log(now-1000),log(now-86400000,true),log(now-8*86400000),log(now+1)],now,1))
    .toEqual({ days: 1, total: 3, milestone: 1 });
});
