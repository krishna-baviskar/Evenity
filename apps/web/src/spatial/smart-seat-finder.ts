import type { GeneratedSeat, GeneratedVenueLayout } from './venue-engine.ts';
import {
  evaluateVenueViewQuality,
  type VenueViewQualitySummary,
} from './view-quality.ts';

export type SeatFinderPreference =
  | 'best-overall'
  | 'closest'
  | 'most-centred'
  | 'budget'
  | 'premium-comfort'
  | 'group'
  | 'balanced';

export interface SeatFinderRequest {
  preference: SeatFinderPreference;
  quantity: number;
  unavailableIds: ReadonlySet<string>;
  allowSplitAcrossAisle?: boolean | undefined;
  baseUnitPriceMinor?: number | undefined;
  maxUnitBudgetMinor?: number | undefined;
  precomputedQuality?: VenueViewQualitySummary | undefined;
}

export interface SeatRecommendation {
  seatIds: string[];
  blockId: string;
  blockLabel: string;
  rowLabel: string;
  averageQuality: number;
  rankingScore: number;
  isSplit: boolean;
  explanation: string;
}

function seatFitsBudget(
  seat: GeneratedSeat,
  baseUnitPriceMinor: number | undefined,
  maxUnitBudgetMinor: number | undefined,
): boolean {
  if (
    baseUnitPriceMinor === undefined ||
    maxUnitBudgetMinor === undefined ||
    maxUnitBudgetMinor <= 0
  ) {
    return true;
  }
  const estimatedSeatPrice = Math.round(
    baseUnitPriceMinor * seat.priceMultiplier,
  );
  return estimatedSeatPrice <= maxUnitBudgetMinor;
}

function scoreSingleSeatForPreference(
  seat: GeneratedSeat,
  preference: SeatFinderPreference,
  quality: VenueViewQualitySummary,
  layout: GeneratedVenueLayout,
): number {
  const evaluation = quality.bySeatId.get(seat.id);
  const viewScore = evaluation?.score ?? 70;
  const horizontal = evaluation?.factors.horizontal ?? 70;
  const focal = layout.config.focalGeometry.position;
  const dist = Math.hypot(
    seat.position[0] - focal[0],
    seat.position[1] - focal[1],
    seat.position[2] - focal[2],
  );
  const maxDim = Math.hypot(
    layout.config.dimensions.width,
    layout.config.dimensions.depth,
  );
  const closenessScore = Math.max(0, 100 - (dist / (maxDim || 40)) * 100);
  const comfortBonus =
    seat.classId === 'recliner' || seat.classId === 'vip'
      ? 100
      : seat.classId === 'prime'
        ? 72
        : 40;
  const economyScore = Math.max(0, 140 - seat.priceMultiplier * 55);

  switch (preference) {
    case 'best-overall':
    case 'group':
      return viewScore;
    case 'closest':
      return closenessScore * 0.72 + viewScore * 0.28;
    case 'most-centred':
      return horizontal * 0.74 + viewScore * 0.26;
    case 'budget':
      return economyScore * 0.68 + viewScore * 0.32;
    case 'premium-comfort':
      return comfortBonus * 0.58 + viewScore * 0.42;
    case 'balanced':
      return (viewScore / Math.pow(seat.priceMultiplier, 0.45)) * 0.95;
  }
}

function describeRecommendation(
  seats: readonly GeneratedSeat[],
  preference: SeatFinderPreference,
  avgQuality: number,
  isSplit: boolean,
): string {
  const first = seats[0]!;
  const count = seats.length;
  const rangeText =
    count === 1
      ? `Seat ${first.id}`
      : `Row ${first.rowLabel} (${first.id}–${seats[count - 1]!.id})`;

  const focusPhrase =
    preference === 'closest'
      ? 'immediate stage proximity'
      : preference === 'most-centred'
        ? 'a centred viewing angle'
        : preference === 'budget'
          ? 'accessible tier value'
          : preference === 'premium-comfort'
            ? `${first.classLabel.toLowerCase()} comfort spacing`
            : preference === 'balanced'
              ? 'balanced sightline quality and tier value'
              : 'a centred viewing angle and comfortable distance';

  if (isSplit) {
    return `${rangeText} provides ${focusPhrase} with ${count} available seats split across an aisle boundary (average view ${avgQuality}/100).`;
  }

  if (count === 1) {
    return `${rangeText} in ${first.blockLabel} provides ${focusPhrase} (view score ${avgQuality}/100).`;
  }

  return `Row ${first.rowLabel} provides ${focusPhrase} and ${count} adjacent available seats in ${first.blockLabel} (${first.id}–${seats[count - 1]!.id}, view ${avgQuality}/100).`;
}

export function recommendSeats(
  layout: GeneratedVenueLayout,
  request: SeatFinderRequest,
): SeatRecommendation | null {
  const quantity = Math.floor(request.quantity);
  if (quantity <= 0 || layout.seats.length === 0) return null;

  const quality =
    request.precomputedQuality ?? evaluateVenueViewQuality(layout);

  // Group eligible seats by (blockId + rowLabel) ordered by seatIndexInBlock
  const blockRows = new Map<string, GeneratedSeat[]>();
  for (const seat of layout.seats) {
    if (request.unavailableIds.has(seat.id)) continue;
    if (
      !seatFitsBudget(
        seat,
        request.baseUnitPriceMinor,
        request.maxUnitBudgetMinor,
      )
    ) {
      continue;
    }
    const key = `${seat.blockId}::${seat.rowLabel}`;
    const list = blockRows.get(key) ?? [];
    list.push(seat);
    blockRows.set(key, list);
  }

  const candidates: SeatRecommendation[] = [];

  for (const rowSeats of blockRows.values()) {
    rowSeats.sort((a, b) => a.seatIndexInBlock - b.seatIndexInBlock);
    for (let i = 0; i + quantity <= rowSeats.length; i += 1) {
      const slice = rowSeats.slice(i, i + quantity);
      const firstIdx = slice[0]!.seatIndexInBlock;
      const lastIdx = slice[slice.length - 1]!.seatIndexInBlock;
      // Must be strictly contiguous within the same block (no missing seat in between)
      if (lastIdx - firstIdx !== quantity - 1) continue;

      const avgRank =
        slice.reduce(
          (sum, seat) =>
            sum +
            scoreSingleSeatForPreference(
              seat,
              request.preference,
              quality,
              layout,
            ),
          0,
        ) / quantity;
      const avgQuality = Math.round(
        slice.reduce(
          (sum, seat) => sum + (quality.scoresBySeatId.get(seat.id) ?? 70),
          0,
        ) / quantity,
      );

      candidates.push({
        seatIds: slice.map((seat) => seat.id),
        blockId: slice[0]!.blockId,
        blockLabel: slice[0]!.blockLabel,
        rowLabel: slice[0]!.rowLabel,
        averageQuality: avgQuality,
        rankingScore: Math.round(avgRank * 1000) / 1000,
        isSplit: false,
        explanation: describeRecommendation(
          slice,
          request.preference,
          avgQuality,
          false,
        ),
      });
    }
  }

  // Only consider cross-aisle same-row pairs when no single-block group exists AND customer explicitly opted in
  if (candidates.length === 0 && request.allowSplitAcrossAisle) {
    const byRow = new Map<string, GeneratedSeat[]>();
    for (const seat of layout.seats) {
      if (request.unavailableIds.has(seat.id)) continue;
      if (
        !seatFitsBudget(
          seat,
          request.baseUnitPriceMinor,
          request.maxUnitBudgetMinor,
        )
      ) {
        continue;
      }
      const list = byRow.get(seat.rowLabel) ?? [];
      list.push(seat);
      byRow.set(seat.rowLabel, list);
    }

    for (const rowSeats of byRow.values()) {
      rowSeats.sort((a, b) => a.position[0] - b.position[0]);
      for (let i = 0; i + quantity <= rowSeats.length; i += 1) {
        const slice = rowSeats.slice(i, i + quantity);
        const avgRank =
          slice.reduce(
            (sum, seat) =>
              sum +
              scoreSingleSeatForPreference(
                seat,
                request.preference,
                quality,
                layout,
              ),
            0,
          ) / quantity;
        const avgQuality = Math.round(
          slice.reduce(
            (sum, seat) => sum + (quality.scoresBySeatId.get(seat.id) ?? 70),
            0,
          ) / quantity,
        );
        const distinctBlocks = new Set(slice.map((seat) => seat.blockId));
        candidates.push({
          seatIds: slice.map((seat) => seat.id),
          blockId: slice[0]!.blockId,
          blockLabel: slice[0]!.blockLabel,
          rowLabel: slice[0]!.rowLabel,
          averageQuality: avgQuality,
          rankingScore: Math.round(avgRank * 1000) / 1000,
          isSplit: distinctBlocks.size > 1,
          explanation: describeRecommendation(
            slice,
            request.preference,
            avgQuality,
            distinctBlocks.size > 1,
          ),
        });
      }
    }
  }

  if (candidates.length === 0) return null;

  // Deterministic ranking & lexicographical tie-breaking
  candidates.sort((a, b) => {
    if (b.rankingScore !== a.rankingScore) {
      return b.rankingScore - a.rankingScore;
    }
    if (b.averageQuality !== a.averageQuality) {
      return b.averageQuality - a.averageQuality;
    }
    return a.seatIds.join(',').localeCompare(b.seatIds.join(','));
  });

  return candidates[0] ?? null;
}
