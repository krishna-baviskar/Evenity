// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';

import {
  CameraHudControls,
  computeCameraTransitionDuration,
  interpolateCameraPose,
  resolveCameraTargetPose,
  shouldRenderLivePreview,
} from '../src/spatial/camera-engine.ts';
import {
  CINEMA_VENUE_CONFIG,
  generateVenueLayout,
} from '../src/spatial/venue-engine.ts';

afterEach(() => {
  cleanup();
});

test('calculates overview, section and non-clipping first-person seat camera poses with head-look support', () => {
  const layout = generateVenueLayout(CINEMA_VENUE_CONFIG);
  const seatG8 = layout.seatsById.get('G8')!;

  const overview = resolveCameraTargetPose(layout, { mode: 'overview' });
  expect(overview.position).toEqual(
    CINEMA_VENUE_CONFIG.cameras.overview.position,
  );

  const leftSection = resolveCameraTargetPose(layout, {
    mode: 'section',
    sectionId: 'left',
  });
  expect(leftSection.position[0]).toBeLessThan(0);

  const firstPerson = resolveCameraTargetPose(layout, {
    mode: 'seat',
    seatId: 'G8',
  });
  // Must sit naturally above seat base and forward of backrest (no backrest clipping)
  expect(firstPerson.position[1]).toBeGreaterThan(seatG8.position[1] + 0.7);
  expect(firstPerson.position[2]).toBeLessThan(seatG8.position[2]);
  expect(firstPerson.target).toEqual(seatG8.lookAt);

  // Supports 360-degree head-look yaw from the seated position without moving the body
  const headTurnRight = resolveCameraTargetPose(layout, {
    mode: 'seat',
    seatId: 'G8',
    yawOffsetRad: 0.45,
  });
  expect(headTurnRight.position).toEqual(firstPerson.position);
  expect(headTurnRight.target[0]).not.toBe(firstPerson.target[0]);
});

test('shortens camera transitions under reduced motion and throttles or pauses secondary preview rendering', () => {
  const layout = generateVenueLayout(CINEMA_VENUE_CONFIG);
  const from = resolveCameraTargetPose(layout, { mode: 'overview' });
  const to = resolveCameraTargetPose(layout, { mode: 'seat', seatId: 'G8' });

  expect(computeCameraTransitionDuration(true)).toBe(0);
  expect(computeCameraTransitionDuration(false)).toBeGreaterThan(400);

  const mid = interpolateCameraPose(from, to, 0.5);
  expect(mid.position[1]).toBeLessThan(from.position[1]);
  expect(mid.position[1]).toBeGreaterThan(to.position[1]);

  // Secondary live preview pauses when hidden, without WebGL, or before refresh budget elapses
  expect(
    shouldRenderLivePreview({
      visible: false,
      hasTarget: true,
      elapsedSinceLastMs: 250,
      maxFps: 12,
    }),
  ).toBe(false);
  expect(
    shouldRenderLivePreview({
      visible: true,
      hasTarget: false,
      elapsedSinceLastMs: 250,
      maxFps: 12,
    }),
  ).toBe(false);
  expect(
    shouldRenderLivePreview({
      visible: true,
      hasTarget: true,
      elapsedSinceLastMs: 30,
      maxFps: 12,
    }),
  ).toBe(false);
  expect(
    shouldRenderLivePreview({
      visible: true,
      hasTarget: true,
      elapsedSinceLastMs: 95,
      maxFps: 12,
    }),
  ).toBe(true);
});

test('provides keyboard-accessible camera mode controls and live preview toggle', async () => {
  const user = userEvent.setup();
  let currentMode = 'overview';
  let resets = 0;
  let previewOpen = true;

  render(
    <CameraHudControls
      mode="overview"
      sections={[
        { id: 'left', label: 'Left Wing' },
        { id: 'centre', label: 'Centre Orchestra' },
      ]}
      canEnterSeatView
      previewVisible={previewOpen}
      onChangeMode={(next) => {
        currentMode = next;
      }}
      onSelectSection={() => undefined}
      onReset={() => {
        resets += 1;
      }}
      onTogglePreview={() => {
        previewOpen = !previewOpen;
      }}
    />,
  );

  await user.click(
    screen.getByRole('button', { name: /First-person seat view/i }),
  );
  expect(currentMode).toBe('seat');

  await user.click(screen.getByRole('button', { name: /Reset view/i }));
  expect(resets).toBe(1);

  await user.click(screen.getByRole('button', { name: /Hide live preview/i }));
  expect(previewOpen).toBe(false);
});
