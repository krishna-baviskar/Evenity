import type {
  BookingDetails,
  BookingEventDetails,
  BookingResponse,
} from '@evenity/contracts';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { formatInr } from '../lib/money.ts';

function drawTicketPassTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  booking: BookingDetails,
  event: BookingResponse['event'] | BookingEventDetails,
) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#131122');
  bg.addColorStop(0.55, '#1D1833');
  bg.addColorStop(1, '#0E0D18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Brushed metallic border & holographic electric-violet accent band
  ctx.strokeStyle = '#9F7AEA';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  const band = ctx.createLinearGradient(24, 0, 24, height);
  band.addColorStop(0, '#7C3AED');
  band.addColorStop(0.5, '#22D3EE');
  band.addColorStop(1, '#22C55E');
  ctx.fillStyle = band;
  ctx.fillRect(18, 18, 22, height - 36);

  // Header brand & authoritative status seal
  ctx.fillStyle = '#C6A6FF';
  ctx.font = '700 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EVENITY · ARCHITECTURAL EVENT PASS', 66, 68);

  const isConfirmed = booking.status === 'CONFIRMED';
  ctx.fillStyle = isConfirmed ? '#143322' : '#2D253E';
  ctx.fillRect(width - 235, 38, 190, 44);
  ctx.strokeStyle = isConfirmed ? '#22C55E' : '#8E84A4';
  ctx.lineWidth = 2;
  ctx.strokeRect(width - 235, 38, 190, 44);
  ctx.fillStyle = isConfirmed ? '#8BE9A8' : '#DFD8F2';
  ctx.font = '700 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(booking.status, width - 140, 67);

  // Event name & venue
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F5F5F7';
  ctx.font = '700 44px sans-serif';
  ctx.fillText(event.name.slice(0, 30), 66, 138);

  ctx.fillStyle = '#D5CCE6';
  ctx.font = '500 24px sans-serif';
  ctx.fillText(
    `${event.venue} · ${new Date(event.dateTime).toLocaleString('en-IN')}`,
    66,
    182,
  );

  // Perforated stub divider
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = 'rgba(198, 166, 255, 0.35)';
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
    ['COMMITTED TOTAL', formatInr(booking.totalPriceMinor)],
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
    ctx.fillStyle = '#A79DB7';
    ctx.font = '600 17px sans-serif';
    ctx.fillText(label, x, 258);
    ctx.fillStyle = '#F5F5F7';
    ctx.font = '700 26px sans-serif';
    ctx.fillText(value.slice(0, 22), x, 296);
  });

  // Authoritative Booking Reference UUID (no fabricated payment receipt or fake QR)
  ctx.fillStyle = '#A79DB7';
  ctx.font = '600 16px sans-serif';
  ctx.fillText('BOOKING REFERENCE', 66, 358);
  ctx.fillStyle = '#C6A6FF';
  ctx.font = '600 21px monospace';
  ctx.fillText(booking.id, 66, 390);
}

function TicketSculpture({
  booking,
  event,
  reducedMotion,
}: {
  booking: BookingDetails;
  event: BookingResponse['event'] | BookingEventDetails;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const introProgress = useRef(reducedMotion ? 1 : 0);

  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 440;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawTicketPassTexture(ctx, 1024, 440, booking, event);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [booking, event]);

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
          color="#303443"
          roughness={0.32}
          metalness={0.86}
        />
      </mesh>
      {/* Front dynamic engraved pass face */}
      <mesh position={[0, 0, 0.058]}>
        <planeGeometry args={[5.28, 2.24]} />
        <meshStandardMaterial map={texture} roughness={0.28} metalness={0.24} />
      </mesh>
      {/* Back obsidian titanium crest */}
      <mesh position={[0, 0, -0.058]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[5.28, 2.24]} />
        <meshStandardMaterial
          color="#12101F"
          roughness={0.38}
          metalness={0.68}
        />
      </mesh>
      {/* Emerald confirmation edge bar */}
      <mesh position={[0, -1.19, 0]}>
        <boxGeometry args={[5.42, 0.04, 0.13]} />
        <meshStandardMaterial
          color="#22C55E"
          emissive="#22C55E"
          emissiveIntensity={1.45}
        />
      </mesh>
    </group>
  );
}

export default function TicketRevealWebglCanvas({
  booking,
  event,
  reducedMotion,
}: {
  booking: BookingDetails;
  event: BookingResponse['event'] | BookingEventDetails;
  reducedMotion: boolean;
}) {
  return (
    <div className="ticket-3d-canvas-frame">
      <Canvas
        dpr={[1, 1.6]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: [0, 0.15, 5.2], fov: 42, near: 0.1, far: 40 }}
      >
        <color attach="background" args={['#07070D']} />
        <ambientLight intensity={0.45} color="#EAE4FA" />
        <directionalLight
          position={[4, 5, 6]}
          intensity={1.3}
          color="#FFFFFF"
        />
        <pointLight
          position={[-3.5, 1.8, 3]}
          intensity={10}
          color="#7C3AED"
          distance={14}
        />
        <pointLight
          position={[3.5, -1.4, 3]}
          intensity={8}
          color="#22C55E"
          distance={14}
        />
        <TicketSculpture
          booking={booking}
          event={event}
          reducedMotion={reducedMotion}
        />
        <OrbitControls
          enablePan={false}
          minDistance={3.4}
          maxDistance={8.5}
          minPolarAngle={Math.PI * 0.25}
          maxPolarAngle={Math.PI * 0.75}
        />
      </Canvas>
    </div>
  );
}
