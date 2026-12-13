import type { BookingResponse } from '@evenity/contracts';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

import { formatInr } from '../lib/money.ts';
import { useAppearance } from '../ui/Appearance.tsx';

function passColors(frame: HTMLElement) {
  const style = getComputedStyle(frame);
  const color = (primary: string, secondary: string, fallback: string) =>
    style.getPropertyValue(primary).trim() ||
    style.getPropertyValue(secondary).trim() ||
    fallback;
  return {
    face: color('--pass-surface', '--surface-raised', '#18262c'),
    stage: color('--pass-stage', '--surface-deep', '#091317'),
    line: color('--pass-line', '--border', '#34434a'),
    ink: color('--pass-ink', '--color-platinum', '#f5f4ed'),
    muted: color('--pass-muted', '--muted', '#c1cccf'),
    gold: color('--gold', '--color-lavender', '#f3bc68'),
    accentText: color('--color-lavender', '--gold', '#f2bf70'),
    success: color('--success-text', '--gold', '#75e0a7'),
  };
}

type PassColors = ReturnType<typeof passColors>;
type TicketProps = BookingResponse & { reducedMotion: boolean };

function drawTicketPassTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  booking: BookingResponse['booking'],
  event: BookingResponse['event'],
  colors: PassColors,
) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, colors.face);
  bg.addColorStop(1, colors.stage);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = colors.gold;
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.fillStyle = colors.gold;
  ctx.fillRect(18, 18, 12, height - 36);

  ctx.fillStyle = colors.accentText;
  ctx.font = '700 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EVENITY · EVENT TICKET', 66, 68);

  const isConfirmed = booking.status === 'CONFIRMED';
  ctx.fillStyle = colors.face;
  ctx.fillRect(width - 235, 38, 190, 44);
  ctx.strokeStyle = isConfirmed ? colors.success : colors.muted;
  ctx.lineWidth = 2;
  ctx.strokeRect(width - 235, 38, 190, 44);
  ctx.fillStyle = isConfirmed ? colors.success : colors.muted;
  ctx.font = '700 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(booking.status, width - 140, 67);

  // Event name & venue
  ctx.textAlign = 'left';
  ctx.fillStyle = colors.ink;
  ctx.font = '700 44px sans-serif';
  ctx.fillText(event.name, 66, 138, width - 114);

  ctx.fillStyle = colors.muted;
  ctx.font = '500 24px sans-serif';
  ctx.fillText(
    `${event.venue} · ${new Date(event.dateTime).toLocaleString('en-IN')}`,
    66,
    182,
    width - 114,
  );

  // Perforated stub divider
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(66, 214);
  ctx.lineTo(width - 48, 214);
  ctx.stroke();
  ctx.setLineDash([]);

  // Exact committed reservation metrics
  const fields: Array<[string, string]> = [
    [
      'QUANTITY',
      `${booking.tickets} ${booking.tickets === 1 ? 'Ticket' : 'Tickets'}`,
    ],
    ['BOOKED TOTAL', formatInr(booking.totalPriceMinor)],
    [
      booking.seatIds && booking.seatIds.length > 0
        ? 'ASSIGNED SEATS'
        : 'ADMISSION TYPE',
      booking.seatIds && booking.seatIds.length > 0
        ? booking.seatIds.join(', ')
        : 'General Admission',
    ],
  ];

  fields.forEach(([label, value], index) => {
    const x = 66 + index * 305;
    ctx.fillStyle = colors.muted;
    ctx.font = '600 17px sans-serif';
    ctx.fillText(label, x, 258);
    ctx.fillStyle = colors.ink;
    ctx.font = '700 26px sans-serif';
    ctx.fillText(value, x, 296, 285);
  });

  ctx.fillStyle = colors.muted;
  ctx.font = '600 16px sans-serif';
  ctx.fillText('BOOKING REFERENCE', 66, 358);
  ctx.fillStyle = colors.accentText;
  ctx.font = '600 21px monospace';
  ctx.fillText(booking.id, 66, 390);
}

function TicketSculpture({
  booking,
  event,
  reducedMotion,
  colors,
}: TicketProps & { colors: PassColors }) {
  const groupRef = useRef<THREE.Group>(null);
  const introProgress = useRef(reducedMotion ? 1 : 0);

  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 440;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawTicketPassTexture(
        ctx,
        canvas.width,
        canvas.height,
        booking,
        event,
        colors,
      );
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [booking, event, colors]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    if (reducedMotion) {
      group.rotation.set(0.03, -0.08, 0);
      group.position.y = 0;
      return;
    }

    introProgress.current = Math.min(1, introProgress.current + delta * 1.35);
    const ease = 1 - Math.pow(1 - introProgress.current, 3);
    const t = state.clock.elapsedTime;
    group.rotation.y =
      THREE.MathUtils.lerp(-Math.PI * 0.65, -0.08, ease) +
      Math.sin(t * 0.65) * 0.08;
    group.rotation.x = Math.sin(t * 0.45) * 0.035;
    group.position.y =
      THREE.MathUtils.lerp(-0.55, 0, ease) + Math.sin(t * 0.9) * 0.04;
  });

  return (
    <group ref={groupRef} name="three-dimensional-ticket">
      {/* Brushed titanium slab */}
      <mesh castShadow>
        <boxGeometry args={[5.4, 2.34, 0.11]} />
        <meshStandardMaterial
          color={colors.line}
          roughness={0.32}
          metalness={0.86}
        />
      </mesh>
      {/* Front dynamic engraved pass face */}
      <mesh position={[0, 0, 0.058]}>
        <planeGeometry args={[5.28, 2.24]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {/* Back obsidian titanium crest */}
      <mesh position={[0, 0, -0.058]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[5.28, 2.24]} />
        <meshStandardMaterial
          color={colors.face}
          roughness={0.38}
          metalness={0.68}
        />
      </mesh>
      <mesh position={[0, -1.19, 0]}>
        <boxGeometry args={[5.42, 0.04, 0.13]} />
        <meshStandardMaterial
          color={colors.gold}
          metalness={0.45}
          roughness={0.3}
        />
      </mesh>
    </group>
  );
}

export default function TicketRevealWebglCanvas({
  booking,
  event,
  reducedMotion,
}: TicketProps) {
  const { light } = useAppearance();
  const frame = useRef<HTMLDivElement>(null);
  const [colors, setColors] = useState<PassColors>();
  useLayoutEffect(() => {
    if (frame.current) setColors(passColors(frame.current));
  }, [light]);
  return (
    <div
      ref={frame}
      className="ticket-3d-canvas-frame"
      role="img"
      aria-label={`Ticket for ${event.name}, ${event.venue}. ${booking.seatIds?.length ? 'Seats ' + booking.seatIds.join(', ') : 'General admission'}. ${formatInr(booking.totalPriceMinor)}. Booking reference ${booking.id}.`}
    >
      {colors && (
        <Canvas
          dpr={[1, 1.6]}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
          camera={{ position: [0, 0.15, 5.2], fov: 35, near: 0.1, far: 40 }}
        >
          <ambientLight intensity={0.8} />
          <directionalLight
            position={[4, 5, 6]}
            intensity={1.3}
            color="#FFFFFF"
          />
          <pointLight
            position={[-3.5, 1.8, 3]}
            intensity={10}
            color={colors.gold}
            distance={14}
          />
          <pointLight
            position={[3.5, -1.4, 3]}
            intensity={8}
            color={colors.ink}
            distance={14}
          />
          <TicketSculpture
            booking={booking}
            event={event}
            reducedMotion={reducedMotion}
            colors={colors}
          />
          <OrbitControls
            enablePan={false}
            minDistance={3.4}
            maxDistance={8.5}
            minPolarAngle={Math.PI * 0.25}
            maxPolarAngle={Math.PI * 0.75}
          />
        </Canvas>
      )}
    </div>
  );
}
