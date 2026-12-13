import { createHash } from 'node:crypto';

export type CatalogueCategory =
  | 'cinema'
  | 'concert'
  | 'comedy'
  | 'theatre'
  | 'musical'
  | 'conference'
  | 'performing arts';

interface PriceBand {
  minMinor: number;
  maxMinor: number;
  stepsMinor: readonly number[];
}

const CATEGORY_PRICE_BANDS: Readonly<Record<CatalogueCategory, PriceBand>> = {
  cinema: {
    minMinor: 14_900,
    maxMinor: 89_900,
    stepsMinor: [
      19_900, 24_900, 29_900, 34_900, 39_900, 49_900, 59_900, 69_900, 79_900,
    ],
  },
  concert: {
    minMinor: 79_900,
    maxMinor: 499_900,
    stepsMinor: [
      79_900, 99_900, 129_900, 149_900, 199_900, 249_900, 299_900, 399_900,
      499_900,
    ],
  },
  comedy: {
    minMinor: 29_900,
    maxMinor: 149_900,
    stepsMinor: [
      29_900, 39_900, 49_900, 59_900, 79_900, 99_900, 129_900, 149_900,
    ],
  },
  theatre: {
    minMinor: 39_900,
    maxMinor: 249_900,
    stepsMinor: [
      39_900, 49_900, 69_900, 89_900, 119_900, 149_900, 199_900, 249_900,
    ],
  },
  musical: {
    minMinor: 49_900,
    maxMinor: 299_900,
    stepsMinor: [
      49_900, 69_900, 99_900, 129_900, 149_900, 199_900, 249_900, 299_900,
    ],
  },
  conference: {
    minMinor: 49_900,
    maxMinor: 399_900,
    stepsMinor: [
      49_900, 79_900, 99_900, 149_900, 199_900, 249_900, 299_900, 399_900,
    ],
  },
  'performing arts': {
    minMinor: 39_900,
    maxMinor: 249_900,
    stepsMinor: [
      39_900, 59_900, 79_900, 99_900, 129_900, 149_900, 199_900, 249_900,
    ],
  },
};

function deterministicIndex(seed: string, modulo: number): number {
  const hash = createHash('sha256').update(seed).digest();
  return hash.readUInt32BE(0) % modulo;
}

export function computeCategoryPriceMinor(
  category: CatalogueCategory,
  seed: string,
): number {
  const band = CATEGORY_PRICE_BANDS[category];
  const idx = deterministicIndex(`${category}:${seed}`, band.stepsMinor.length);
  return band.stepsMinor[idx]!;
}

const CLASS_MULTIPLIERS: Readonly<Record<string, number>> = {
  standing: 1,
  classic: 1,
  prime: 1.35,
  recliner: 1.75,
  vip: 1.85,
};

export function computeClassPrices(
  baseMinor: number,
  seatClasses: readonly string[],
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const rawClass of seatClasses) {
    const key = rawClass.trim().toLowerCase();
    const mult = CLASS_MULTIPLIERS[key] ?? 1.25;
    if (mult === 1) {
      result[key] = baseMinor;
    } else {
      // Round to clean ₹10 (1000 paise) increments while preserving exact integer paise
      const scaled = Math.round((baseMinor * mult) / 1000) * 1000;
      result[key] = Math.max(baseMinor + 1000, scaled);
    }
  }
  return result;
}
