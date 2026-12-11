import { useEffect, useReducer } from 'react';

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function toLocalInput(iso: string) {
  const value = new Date(iso);
  const pad = (number: number) => String(number).padStart(2, '0');
  const date = [
    String(value.getFullYear()).padStart(4, '0'),
    pad(value.getMonth() + 1),
    pad(value.getDate()),
  ].join('-');
  const hourMinute = [pad(value.getHours()), pad(value.getMinutes())].join(':');
  const milliseconds = value.getMilliseconds();
  const seconds = value.getSeconds();
  const fraction = milliseconds
    ? '.' + String(milliseconds).padStart(3, '0').replace(/0+$/, '')
    : '';
  return (
    date +
    'T' +
    hourMinute +
    (seconds || fraction ? ':' + pad(seconds) + fraction : '')
  );
}

export function localToUtc(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(value))
    return undefined;
  const date = new Date(value);
  const year = date.getUTCFullYear();
  if (!Number.isFinite(year) || year < 1 || year > 9999) return undefined;
  const iso = date.toISOString();
  // Reject normalized calendar dates and wall times skipped at daylight-saving changes.
  const normalized = value.includes('.')
    ? value.replace(/0+$/, '').replace(/\.$/, '')
    : value;
  return toLocalInput(iso) === normalized.replace(/^(.*T\d\d:\d\d):00$/, '$1')
    ? iso
    : undefined;
}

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
