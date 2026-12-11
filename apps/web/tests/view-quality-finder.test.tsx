// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';

import { HeatmapModeControl } from '../src/spatial/components/HeatmapModeControl.tsx';
import { recommendSeats } from '../src/spatial/smart-seat-finder.ts';
import {
  CINEMA_VENUE_CONFIG,
  generateVenueLayout,
  type VenueConfig,
} from '../src/spatial/venue-engine.ts';
import {
  evaluateSeatViewQuality,
  evaluateVenueViewQuality,
} from '../src/spatial/view-quality.ts';

afterEach(() => {
  cleanup();
});

test('scores centred prime cinema seats higher than extreme front corners, penalizes balcony overhang and adapts to sports fields', () => {
  const cinema = generateVenueLayout(CINEMA_VENUE_CONFIG);
  const primeCentre = cinema.seatsById.get('G8')!;
  const frontCorner = cinema.seatsById.get('A1')!;

  const primeEval = evaluateSeatViewQuality(primeCentre, cinema.config);
  const cornerEval = evaluateSeatViewQuality(frontCorner, cinema.config);

  expect(primeEval.score).toBeGreaterThan(cornerEval.score);
  expect(primeEval.score).toBeGreaterThanOrEqual(82);
  expect(primeEval.band).toBe('excellent');
  expect(primeEval.explanation.length).toBeGreaterThan(15);
  expect(primeEval.disclaimer).toMatch(/heuristic/i);
  expect(primeEval.disclaimer).toMatch(/not a.*certified/i);

  // Balcony soffit overhang reduces sightline score for deep under-balcony seats
  const withOverhang: VenueConfig = {
    ...CINEMA_VENUE_CONFIG,
    balconies: [
      {
        id: 'low-mezz',
        label: 'Low Overhang',
        position: [0, 4.4, 5.5],
        width: 20,
        depth: 8,
        overhangZ: 2.0,
        soffitHeight: 4.1,
      },
    ],
  };
  const backCentre = cinema.seatsById.get('K8')!;
  const unobstructedBack = evaluateSeatViewQuality(backCentre, cinema.config);
  const obstructedBack = evaluateSeatViewQuality(backCentre, withOverhang);
  expect(obstructedBack.factors.sightline).toBeLessThan(
    unobstructedBack.factors.sightline,
  );
  expect(obstructedBack.score).toBeLessThan(unobstructedBack.score);

  // Sports stadium profile scores midfield sideline elevation higher than low corner endzone
  const stadiumConfig: VenueConfig = {
    ...CINEMA_VENUE_CONFIG,
    venueType: 'sports',
    name: 'Northline Stadium',
    dimensions: { width: 120, depth: 100, height: 35 },
    focalGeometry: {
      kind: 'stadium-field',
      position: [0, 0, 0],
      width: 68,
      height: 0.2,
      depth: 46,
      hasRunningTrack: true,
    },
    blocks: [
      {
        id: 'midfield',
        label: 'Midfield Tier',
        level: 'grandstand',
        rowLabels: ['A', 'B', 'C'],
        seatsPerRow: 4,
        idPrefix: 'M-',
        origin: [0, 6.5, 30],
        rowSpacing: 1.2,
        seatSpacing: 0.9,
        elevationStep: 0.65,
        defaultClass: 'prime',
      },
      {
        id: 'corner',
        label: 'Low Corner',
        level: 'grandstand',
        rowLabels: ['A'],
        seatsPerRow: 2,
        idPrefix: 'C-',
        origin: [44, 0.8, 38],
        rowSpacing: 1.2,
        seatSpacing: 0.9,
        elevationStep: 0.4,
        defaultClass: 'classic',
      },
    ],
  };
  const stadium = generateVenueLayout(stadiumConfig);
  const stadiumMap = evaluateVenueViewQuality(stadium);
  const midfieldScore = stadiumMap.bySeatId.get('M-B2')!.score;
  const lowCornerScore = stadiumMap.bySeatId.get('C-A1')!.score;
  expect(midfieldScore).toBeGreaterThan(lowCornerScore);
});

test('recommends contiguous group seats without crossing aisles, enforces budget limits and breaks ties deterministically', () => {
  const cinema = generateVenueLayout(CINEMA_VENUE_CONFIG);

  const bestGroup = recommendSeats(cinema, {
    preference: 'best-overall',
    quantity: 4,
    unavailableIds: new Set(),
  });
  expect(bestGroup).not.toBeNull();
  expect(bestGroup!.seatIds).toHaveLength(4);
  expect(bestGroup!.blockId).toBe('centre');
  expect(bestGroup!.isSplit).toBe(false);
  expect(bestGroup!.explanation).toMatch(/adjacent available seats/i);
  expect(bestGroup!.explanation).not.toMatch(/\bAI\b/);

  // Block every seat except G4 (Left block) and G5 (Centre block) — separated by left aisle!
  const allExceptAislePair = new Set(
    cinema.seats
      .map((seat) => seat.id)
      .filter((id) => id !== 'G4' && id !== 'G5'),
  );
  const strictAisleCheck = recommendSeats(cinema, {
    preference: 'group',
    quantity: 2,
    unavailableIds: allExceptAislePair,
    allowSplitAcrossAisle: false,
  });
  expect(strictAisleCheck).toBeNull();

  const permittedSplit = recommendSeats(cinema, {
    preference: 'group',
    quantity: 2,
    unavailableIds: allExceptAislePair,
    allowSplitAcrossAisle: true,
  });
  expect(permittedSplit).not.toBeNull();
  expect(permittedSplit!.seatIds).toEqual(['G4', 'G5']);
  expect(permittedSplit!.isSplit).toBe(true);

  // PostgreSQL records the same event ticket price for every assigned seat.
  const unavailableExceptRecliners = new Set(
    cinema.seats
      .filter((seat) => seat.classId !== 'recliner')
      .map((seat) => seat.id),
  );
  const budgetPick = recommendSeats(cinema, {
    preference: 'budget',
    quantity: 2,
    unavailableIds: unavailableExceptRecliners,
    baseUnitPriceMinor: 40000,
    maxUnitBudgetMinor: 42000,
  });
  expect(budgetPick).not.toBeNull();
  for (const id of budgetPick!.seatIds) {
    expect(cinema.seatsById.get(id)!.classId).toBe('recliner');
  }
});

test('renders accessible heatmap mode toggle with non-colour legend descriptors', async () => {
  const user = userEvent.setup();
  let mode = 'class';

  const { rerender } = render(
    <HeatmapModeControl
      mode="class"
      onChange={(next) => {
        mode = next;
      }}
    />,
  );

  expect(screen.getByText(/Classic \(Lilac · Tier 1\)/i)).toBeTruthy();
  await user.click(screen.getByRole('radio', { name: /View quality/i }));
  expect(mode).toBe('quality');

  rerender(<HeatmapModeControl mode="quality" onChange={() => undefined} />);
  expect(screen.getByText(/Excellent \(82–100\)/i)).toBeTruthy();
});
