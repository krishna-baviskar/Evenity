const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

export const IST_SCREENING_SLOTS = [
  '10:30',
  '13:30',
  '16:30',
  '19:30',
  '22:00',
] as const;

export const IST_LIVE_EVENT_SLOTS = [
  '11:00',
  '15:00',
  '18:30',
  '20:30',
  '21:30',
] as const;

export function istDateString(utcDate: Date): string {
  const ist = new Date(utcDate.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIstDate(istYmd: string, days: number): string {
  const [y, m, d] = istYmd.split('-').map(Number);
  const base = Date.UTC(y!, m! - 1, d!) + days * DAY_MS;
  const shifted = new Date(base);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`;
}

export function istSlotToUtcDate(istYmd: string, hhmm: string): Date {
  const [y, m, d] = istYmd.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const istEpoch = Date.UTC(y!, m! - 1, d!, hh!, mm!, 0, 0);
  return new Date(istEpoch - IST_OFFSET_MS);
}

export function formatEventCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '-')
    .replace(/^[^A-Z0-9]+/, '')
    .replace(/-+/g, '-')
    .slice(0, 64);
  if (!cleaned || !/^[A-Z0-9][A-Z0-9._-]{0,63}$/.test(cleaned)) {
    throw new Error(`Invalid generated event code: "${raw}"`);
  }
  return cleaned;
}

interface ScheduledInterval {
  startMs: number;
  endMs: number;
}

export class HallScheduleTracker {
  private readonly byHall = new Map<string, ScheduledInterval[]>();

  seed(
    hallId: string,
    startTime: Date,
    durationMinutes: number,
    turnaroundMinutes: number,
  ) {
    const startMs = startTime.getTime();
    const endMs = startMs + (durationMinutes + turnaroundMinutes) * 60_000;
    const list = this.byHall.get(hallId) ?? [];
    list.push({ startMs, endMs });
    this.byHall.set(hallId, list);
  }

  hasConflict(
    hallId: string,
    startTime: Date,
    durationMinutes: number,
    turnaroundMinutes: number,
  ): boolean {
    const startMs = startTime.getTime();
    const endMs = startMs + (durationMinutes + turnaroundMinutes) * 60_000;
    const existing = this.byHall.get(hallId);
    if (!existing) return false;
    return existing.some((w) => startMs < w.endMs && w.startMs < endMs);
  }

  reserve(
    hallId: string,
    startTime: Date,
    durationMinutes: number,
    turnaroundMinutes: number,
  ): boolean {
    if (
      this.hasConflict(hallId, startTime, durationMinutes, turnaroundMinutes)
    ) {
      return false;
    }
    this.seed(hallId, startTime, durationMinutes, turnaroundMinutes);
    return true;
  }
}

export interface ScheduleSlotOptions {
  tracker: HallScheduleTracker;
  hallId: string;
  durationMinutes: number;
  turnaroundMinutes: number;
  now: Date;
  preferredDayOffset: number;
  preferredSlotIndex: number;
  slots?: readonly string[] | undefined;
  minReleaseDate?: string | null | undefined;
  maxHorizonDays?: number | undefined;
}

export function scheduleFutureSlot(options: ScheduleSlotOptions): Date | null {
  const slots = options.slots ?? IST_SCREENING_SLOTS;
  const maxHorizonDays = options.maxHorizonDays ?? 90;
  const minFutureMs = options.now.getTime() + 30 * 60_000;
  const todayIst = istDateString(options.now);
  const horizonEndMs = istSlotToUtcDate(
    addDaysToIstDate(todayIst, maxHorizonDays),
    '23:59',
  ).getTime();

  let minStartMs = minFutureMs;
  if (options.minReleaseDate) {
    const releaseFloor = istSlotToUtcDate(options.minReleaseDate, '00:00');
    if (releaseFloor.getTime() > horizonEndMs) {
      return null;
    }
    minStartMs = Math.max(minStartMs, releaseFloor.getTime());
  }

  const startOffset = Math.max(
    0,
    Math.min(maxHorizonDays, options.preferredDayOffset),
  );
  const slotCount = slots.length;

  for (let delta = 0; delta <= maxHorizonDays; delta += 1) {
    const dayOffset = (startOffset + delta) % (maxHorizonDays + 1);
    const ymd = addDaysToIstDate(todayIst, dayOffset);
    for (let s = 0; s < slotCount; s += 1) {
      const slotIndex = (options.preferredSlotIndex + s) % slotCount;
      const candidate = istSlotToUtcDate(ymd, slots[slotIndex]!);
      if (
        candidate.getTime() < minStartMs ||
        candidate.getTime() > horizonEndMs
      ) {
        continue;
      }
      if (
        options.tracker.reserve(
          options.hallId,
          candidate,
          options.durationMinutes,
          options.turnaroundMinutes,
        )
      ) {
        return candidate;
      }
    }
  }

  return null;
}

// Distributed day offsets covering Today(0), Tomorrow(1), Weekend(2..6), 7d, 30d, 90d
export function buildDistributedDayOffset(index: number): number {
  const bucket = index % 6;
  if (bucket === 0) return 0; // Today (if future slot available, else wraps cleanly)
  if (bucket === 1) return 1; // Tomorrow
  if (bucket === 2) return 2 + (index % 4); // This week / weekend
  if (bucket === 3) return 5 + (index % 3); // Next 7 days
  if (bucket === 4) return 8 + (index % 22); // Next 30 days
  return 31 + (index % 58); // Next 90 days
}
