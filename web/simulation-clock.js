// Active play runs in real time. Count whole ticks so a minute cannot drift
// across a pause or an instant time change (for example, a completed order).
export const TICKS_PER_SECOND = 60;
const TICKS_PER_MINUTE = TICKS_PER_SECOND * 60;

export function createClock() {
  let ticks = 9 * 60 * TICKS_PER_MINUTE;
  return {
    get minutes() { return Math.floor(ticks / TICKS_PER_MINUTE); },
    tick() { ticks++; },
    advanceMinutes(minutes) {
      if (!Number.isSafeInteger(minutes) || minutes < 0) throw new RangeError('Invalid duration');
      ticks += minutes * TICKS_PER_MINUTE;
    },
  };
}
