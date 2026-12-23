import { describe, expect, it } from "vitest";
import { projectWeek } from "./flexible-schedule";
import { DEFAULT_SCHEDULE, dueReminders, FLEX_START, buildIcs } from "./notifications/schedule";
import { normalizeDevicePrefs } from "@/data/backup";

const at = (d: number, h = 9) => new Date(2026, 10, d, h).getTime();
const ids = new Set(["upper", "lower", "full"]);
const slot = (routineId: string) => ({ on: true, routineId });
const base = { ...DEFAULT_SCHEDULE, enabled: true, flexibleFrom: at(16), days: {
  ...DEFAULT_SCHEDULE.days, 1: slot("upper"), 3: slot("lower"), 5: slot("full"),
} };
const done = (day: number, routineId: string) => ({ startedAt: at(day, 10), routineId, status: "completed" as const });

describe("flexible training week", () => {
  it("rolls missed sessions across weeks, leaving fixed days and history intact", () => {
    const logs = [done(16, "upper"), done(18, "free"), done(13, "full")];
    const week = projectWeek(base, logs, at(20), ids);
    expect(week.days[5]).toEqual(slot("lower"));
    expect(week.days[1]).toEqual(slot("full"));
    expect(week.days[3]).toEqual(slot("upper"));
    expect(base.days[5]).toEqual(slot("full"));
    expect(projectWeek(base, logs, at(18, 12), ids).days[5]).toEqual(slot("lower"));
    expect(projectWeek(base, logs, at(30), ids).days[1]).toEqual(slot("lower"));
    const fixed = { ...base, flexibleFrom: undefined };
    expect(projectWeek(fixed, logs, at(20), ids)).toBe(fixed);
  });

  it("allows following the original day and ignores deleted routines", () => {
    expect(projectWeek(base, [done(20, "full"), done(16, "upper")], at(23), ids).days[1]).toEqual(slot("upper"));
    expect(projectWeek(base, [done(16, "upper")], at(20), new Set(["upper", "full"])).days[5]).toEqual(slot("full"));
  });

  it("keeps the current day after completion and starts with the first slot after setup", () => {
    const week = projectWeek({ ...base, flexibleFrom: at(17) }, [done(18, "lower")], at(18, 12), ids);
    expect(week.days[3]).toEqual(slot("lower"));
    expect(week.days[5]).toEqual(slot("full"));
    expect(projectWeek(base, [], at(20), ids).days[5]).toEqual(slot("upper"));
  });

  it("keeps the anchor across backup and resolves recurring reminders at tap time", () => {
    expect(normalizeDevicePrefs({ reminders: base })?.reminders).toEqual(base);
    expect(normalizeDevicePrefs({ reminders: { ...base, flexibleFrom: -1 } })?.reminders?.flexibleFrom).toBeUndefined();
    const due = dueReminders(base, at(20, 17) + 29 * 60000, at(20, 17) + 31 * 60000);
    expect(due.map(d => d.routineId)).toEqual([FLEX_START]);
    expect(buildIcs(base, { full: "Full body" }, at(16))).toContain("Next planned workout");
  });
});
