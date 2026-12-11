// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';

import {
  ExperienceModeProvider,
  ExperienceModeSwitch,
} from '../src/spatial/experience-mode.tsx';
import {
  CINEMA_VENUE_CONFIG,
  createPreviewOccupancy,
  generateVenueLayout,
  toggleSeatSelection,
  validateVenueConfig,
} from '../src/spatial/venue-engine.ts';
import { VenueStageSurface } from '../src/spatial/VenueStageSurface.tsx';

afterEach(() => {
  cleanup();
});

test('validates venue configs and generates a deterministic 12-row cinema with stepped risers and wider recliners', () => {
  const valid = validateVenueConfig(CINEMA_VENUE_CONFIG);
  expect(valid.success).toBe(true);

  const invalid = validateVenueConfig({
    ...CINEMA_VENUE_CONFIG,
    dimensions: { width: -5, depth: 20, height: 10 },
    blocks: [],
  });
  expect(invalid.success).toBe(false);

  const first = generateVenueLayout(CINEMA_VENUE_CONFIG);
  const second = generateVenueLayout(CINEMA_VENUE_CONFIG);

  expect(first.seats.map((seat) => seat.id)).toEqual(
    second.seats.map((seat) => seat.id),
  );
  expect(first.seats.map((seat) => seat.position)).toEqual(
    second.seats.map((seat) => seat.position),
  );

  const rowLabels = [...new Set(first.seats.map((seat) => seat.rowLabel))];
  expect(rowLabels).toEqual([
    'A',
    'B',
    'C',
    'D',
    'E',
    'F',
    'G',
    'H',
    'I',
    'J',
    'K',
    'L',
  ]);

  const blockIds = [...new Set(first.seats.map((seat) => seat.blockId))];
  expect(blockIds).toEqual(['left', 'centre', 'right']);
  expect(first.config.aisles).toHaveLength(2);
  expect(first.config.aisles.every((aisle) => aisle.illuminated)).toBe(true);

  const rowA = first.seats.find(
    (seat) => seat.rowLabel === 'A' && seat.blockId === 'centre',
  )!;
  const rowG = first.seats.find(
    (seat) => seat.rowLabel === 'G' && seat.blockId === 'centre',
  )!;
  const rowL = first.seats.find(
    (seat) => seat.rowLabel === 'L' && seat.blockId === 'centre',
  )!;

  expect(rowA.classId).toBe('classic');
  expect(rowG.classId).toBe('prime');
  expect(rowL.classId).toBe('recliner');
  expect(rowG.position[1]).toBeGreaterThan(rowA.position[1]);
  expect(rowL.position[1]).toBeGreaterThan(rowG.position[1]);
  expect(rowL.seatWidth).toBeGreaterThan(rowA.seatWidth);

  // First-person eye sits naturally above the cushion and forward of the backrest toward the screen
  expect(rowG.eyePosition[1]).toBeGreaterThan(rowG.position[1] + 0.5);
  expect(rowG.eyePosition[2]).toBeLessThan(rowG.position[2]);
});

test('enforces seat availability, selection limits and deterministic preview occupancy', () => {
  const layout = generateVenueLayout(CINEMA_VENUE_CONFIG);
  const occ1 = createPreviewOccupancy(layout.seats, 'cinema-demo');
  const occ2 = createPreviewOccupancy(layout.seats, 'cinema-demo');
  expect(occ1.isPreviewData).toBe(true);
  expect([...occ1.unavailableIds]).toEqual([...occ2.unavailableIds]);

  const availableSeats = layout.seats.filter(
    (seat) => !occ1.unavailableIds.has(seat.id),
  );
  const unavailableId = [...occ1.unavailableIds][0]!;
  const unavailableSeat = layout.seats.find(
    (seat) => seat.id === unavailableId,
  )!;

  expect(
    toggleSeatSelection([], unavailableSeat, {
      maxSeats: 2,
      unavailableIds: occ1.unavailableIds,
    }),
  ).toEqual([]);

  const firstPick = toggleSeatSelection([], availableSeats[0]!, {
    maxSeats: 2,
    unavailableIds: occ1.unavailableIds,
  });
  expect(firstPick).toEqual([availableSeats[0]!.id]);

  const secondPick = toggleSeatSelection(firstPick, availableSeats[1]!, {
    maxSeats: 2,
    unavailableIds: occ1.unavailableIds,
  });
  expect(secondPick).toEqual([availableSeats[0]!.id, availableSeats[1]!.id]);

  // Exceeding maxSeats does not silently add a third seat
  const blockedThird = toggleSeatSelection(secondPick, availableSeats[2]!, {
    maxSeats: 2,
    unavailableIds: occ1.unavailableIds,
  });
  expect(blockedThird).toEqual([availableSeats[0]!.id, availableSeats[1]!.id]);

  // Clicking an already-selected seat deselects it
  const afterUnselect = toggleSeatSelection(secondPick, availableSeats[0]!, {
    maxSeats: 2,
    unavailableIds: occ1.unavailableIds,
  });
  expect(afterUnselect).toEqual([availableSeats[1]!.id]);
});

test('falls back cleanly without WebGL, switches experience modes and exposes accessible seat selection', async () => {
  const user = userEvent.setup();
  const layout = generateVenueLayout(CINEMA_VENUE_CONFIG);
  const unavailable = new Set<string>([layout.seats[0]!.id]);
  let selected: string[] = [];

  const { rerender } = render(
    <ExperienceModeProvider webglSupported={false}>
      <ExperienceModeSwitch />
      <VenueStageSurface
        layout={layout}
        unavailableSeatIds={unavailable}
        selectedSeatIds={selected}
        isPreviewData
        unitPriceMinor={45000}
        onToggleSeat={(seat) => {
          selected = toggleSeatSelection(selected, seat, {
            maxSeats: 2,
            unavailableIds: unavailable,
          });
        }}
      />
    </ExperienceModeProvider>,
  );

  expect(
    screen.getByRole('radio', { name: /Classic/i, checked: true }),
  ).toBeTruthy();
  expect(screen.getByText(/Preview layout/i)).toBeTruthy();

  const blockedButton = screen.getByRole('button', {
    name: new RegExp('^Seat ' + layout.seats[0]!.id + '\\b', 'i'),
  }) as HTMLButtonElement;
  expect(blockedButton.disabled).toBe(true);

  const openSeat = layout.seats[1]!;
  const openButton = screen.getByRole('button', {
    name: new RegExp('^Seat ' + openSeat.id + '\\b', 'i'),
  });
  await user.click(openButton);
  expect(selected).toEqual([openSeat.id]);

  rerender(
    <ExperienceModeProvider webglSupported={false}>
      <ExperienceModeSwitch />
      <VenueStageSurface
        layout={layout}
        unavailableSeatIds={unavailable}
        selectedSeatIds={selected}
        isPreviewData
        unitPriceMinor={45000}
        onToggleSeat={() => undefined}
      />
    </ExperienceModeProvider>,
  );

  expect(
    screen
      .getByRole('button', {
        name: new RegExp('^Seat ' + openSeat.id + '\\b', 'i'),
      })
      .getAttribute('aria-pressed'),
  ).toBe('true');
});
