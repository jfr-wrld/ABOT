// Consumers with the same cadence share one wake-up. The last unsubscribe stops it.
type Tick = (now: number) => void;
const clocks = new Map<number, { timer: ReturnType<typeof setInterval>; listeners: Set<Tick> }>();

export function subscribeClock(ms: number, listener: Tick) {
  let clock = clocks.get(ms);
  if (!clock) {
    const listeners = new Set<Tick>();
    const timer = setInterval(() => {
      const now = Date.now();
      for (const notify of listeners) notify(now);
    }, ms);
    clock = { timer, listeners };
    clocks.set(ms, clock);
  }
  clock.listeners.add(listener);
  return () => {
    if (clock.listeners.delete(listener) && !clock.listeners.size) {
      clearInterval(clock.timer);
      clocks.delete(ms);
    }
  };
}
