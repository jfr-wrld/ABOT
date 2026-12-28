import { afterEach, expect, it, vi } from "vitest";
import { subscribeClock } from "./shared-clock";

afterEach(() => { vi.useRealTimers(); });

it("shares ticks and releases each cadence when its last listener leaves", () => {
  vi.useFakeTimers();
  const first = vi.fn(), second = vi.fn(), slow = vi.fn();
  const a = subscribeClock(1000, first);
  const b = subscribeClock(1000, second);
  const c = subscribeClock(60000, slow);
  expect(vi.getTimerCount()).toBe(2);
  vi.advanceTimersByTime(1000);
  expect(first).toHaveBeenCalledWith(Date.now());
  expect(second).toHaveBeenCalledWith(Date.now());
  a();
  vi.advanceTimersByTime(1000);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(2);
  expect(slow).not.toHaveBeenCalled();
  b();
  expect(vi.getTimerCount()).toBe(1);
  c();
  expect(vi.getTimerCount()).toBe(0);
});
