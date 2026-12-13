import type { Prisma } from '../generated/prisma/client.ts';

export function parseClassPrices(
  raw: Prisma.JsonValue | null | undefined,
): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0) {
      out[k.toLowerCase()] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function resolveSeatPriceMinor(
  seatClass: string,
  fallbackPriceMinor: number,
  classPrices?: Record<string, number>,
): number {
  return classPrices?.[seatClass.toLowerCase()] ?? fallbackPriceMinor;
}
