import { useEffect, useReducer } from 'react';

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function Time({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {dateFormat.format(new Date(value))} ({timeZone})
    </time>
  );
}

export function useStartClock(schedules: readonly string[]) {
  const [tick, refresh] = useReducer((count: number) => count + 1, 0);
  const now = Date.now();
  let next = Infinity;
  for (const schedule of schedules) {
    const start = Date.parse(schedule);
    if (start > now && start < next) next = start;
  }

  useEffect(() => {
    if (next === Infinity) return;
    const timer = window.setTimeout(
      refresh,
      Math.min(2_147_483_647, Math.max(0, next - Date.now())),
    );
    return () => window.clearTimeout(timer);
  }, [next, tick]);

  return now;
}
